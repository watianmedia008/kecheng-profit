"""课表截图识别 — 调豆包视觉 API（火山方舟 ARK）"""
import os, base64, json, tempfile, urllib.request, subprocess, re, time

ARK_KEY = None


def _is_pos(v):
    """格值是否 > 0（视为到课）——支持小数 1.5；'***'/'0'/'' 等返回 False。"""
    try:
        return float(str(v).strip()) > 0
    except (ValueError, TypeError):
        return False


def _load_key():
    global ARK_KEY
    if ARK_KEY:
        return ARK_KEY
    env = os.path.expanduser('~/video-distill/.env')
    if os.path.exists(env):
        with open(env) as f:
            for line in f:
                if line.strip().startswith('ARK_API_KEY'):
                    ARK_KEY = line.strip().split('=', 1)[1].strip().strip('"').strip("'")
                    return ARK_KEY
    return None


def _resize(in_path, out_path, width=1600):
    subprocess.run(
        ['ffmpeg', '-y', '-i', in_path, '-vf', f'scale={width}:-1', '-q:v', '4', out_path],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )


def _extract_json(text):
    """从模型返回文本里抠出 JSON（容忍 markdown 代码块、前后废话）。"""
    text = text.strip()
    m = re.search(r'```(?:json)?\s*(.*?)\s*```', text, re.S)
    if m:
        text = m.group(1)
    start = text.find('{')
    end = text.rfind('}')
    if start == -1 or end == -1 or end <= start:
        raise ValueError('未识别到 JSON')
    return json.loads(text[start:end + 1], strict=False)


PROMPT = """你是一张培训机构学期考勤表的识别器。请把这张考勤表完整、精确地提取成 JSON。

表格结构（请先仔细看整张图）：
- 顶部标题 = 班级名（完整文字，务必包含末尾的上课时间，如「新祝桥周三自然拼读 18:00-19:00」；时间照抄，不要省略，全角冒号也照抄）
- 表头：第一行是学生姓名（列标题），每个姓名下方紧跟着一个数字是"初始购课数"
- 左侧是"序号 / 课程安排 / 日期"三列，日期列是每节课的日期
- 每一行 = 一节课；中间每个学生那一列对应一格考勤标记：
  数字（1、2、3…，代表这节课扣的课时数）= 实际签到（到课），照原样输出该数字（1 就写 "1"，2 就写 "2"，3 就写 "3"，不要改写）
  `***` = 请假（没来）
  `0` = 未签到（没来）
  （空白）= 还没到该日期（预考勤/未来），用 "" 表示
- 底部有汇总行（已上课程 / 剩余课程）

请输出 JSON（只输出 JSON，不要任何解释文字）：
{
  "class_name": "班级全名",
  "class_time": "上课时间段，如 17:00-18:00",
  "students": [{"name":"学生名","purchased":初始购课数,"remaining":剩余课程数}],
  "lessons": [
    {"seq":1,"date":"YYYY-MM-DD","attended":该行到课人数,"is_future":true/false,
     "attendance":{"学生名":"1/2/3或***或0"}}
  ]
}

规则：
1. students 按表头从左到右顺序，每个学生 name/purchased/remaining；remaining 负数照抄（如 -5）。
2. lessons 按日期从上到下顺序；attended=该行「数字格值」的学员个数（正整数格值都算到课，1、2、3 都算到课）；is_future=该行几乎全空白（预考勤）标 true，否则 false。
3. attendance 字典 key 用学生姓名，value 是该学生这节课的考勤（"1"/"2"/"3"/"***"/"0"）。空白的格（还没上课的未来日期）不要写进字典，只写有实际标记的格，这样能大幅缩短输出。数字要照抄原值不要改。
4. 日期统一成 YYYY-MM-DD 格式，月、日补零（如 2026-09-02）。
5. 只输出真实存在的内容，不要编造任何格子。
6. class_name 必须包含标题末尾的上课时间（如「18:00-19:00」），这样不同上课时段的同名班级才能被区分开。
7. class_time = 标题末尾的上课时间段（如「17:00-18:00」），统一用半角冒号；若标题里没有时间就输出空字符串 ""。"""


def recognize(image_bytes):
    """识别课表，返回 dict（含完整考勤矩阵）。"""
    key = _load_key()
    if not key:
        raise RuntimeError('ARK_API_KEY 未找到')

    with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as f:
        raw = f.name
        f.write(image_bytes)
    small = raw + '.s.jpg'
    try:
        _resize(raw, small, width=1600)
        with open(small, 'rb') as f:
            b64 = base64.b64encode(f.read()).decode()

        payload = {
            'model': 'doubao-seed-2-1-pro-260915',
            'thinking': {'type': 'disabled'},
            'max_tokens': 8192,
            'messages': [{
                'role': 'user',
                'content': [
                    {'type': 'image_url', 'image_url': {'url': f'data:image/jpeg;base64,{b64}'}},
                    {'type': 'text', 'text': PROMPT},
                ],
            }],
        }
        req = urllib.request.Request(
            'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
            data=json.dumps(payload).encode(),
            headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {key}'},
        )
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        last_err = None
        for attempt in range(3):
            try:
                resp = opener.open(req, timeout=180)
                data = json.loads(resp.read().decode())
                content = data['choices'][0]['message']['content']
                result = _extract_json(content)
                # class_time 兜底：模型没给就从 class_name 里提取
                if not result.get('class_time'):
                    m = re.search(r'(\d{1,2}[:：]\d{2})\s*[-~—–～]\s*(\d{1,2}[:：]\d{2})', result.get('class_name') or '')
                    if m:
                        result['class_time'] = m.group(0).replace('：', ':')
                # 后端兜底：保留数字格值（1/2/3…=扣的课时数），含*=请假→'***'，'0'=未到，空=未来
                # 并重算 attended（格值为正整数的学员数 = 实到人数）
                for l in result.get('lessons', []):
                    raw_att = l.get('attendance') or {}
                    att = {}
                    for k, v in raw_att.items():
                        s = str(v).strip() if v is not None else ''
                        if s == '':
                            att[k] = ''
                        elif any(ch in s for ch in '*×x'):
                            att[k] = '***'
                        else:
                            try:
                                f = float(s)
                                if f <= 0:
                                    att[k] = '0'
                                elif f == int(f):
                                    att[k] = str(int(f))  # 整数：1/2/3
                                else:
                                    att[k] = ('%.2f' % f).rstrip('0').rstrip('.')  # 小数：1.5 保留原值
                            except ValueError:
                                att[k] = '1'
                    l['attendance'] = att
                    l['attended'] = sum(1 for v in att.values() if _is_pos(v))
                    if l.get('is_future') is None:
                        l['is_future'] = len(att) == 0 or all(v == '' for v in att.values())
                return result
            except Exception as e:
                last_err = e
                if attempt < 2:
                    time.sleep(3)
        raise RuntimeError(f'识别失败（已重试3次）：{last_err}')
    finally:
        for p in (raw, small):
            if os.path.exists(p):
                os.remove(p)
