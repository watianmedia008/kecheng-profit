"""课程盈亏统计工具 — Flask 后端"""
import os, sqlite3, base64, datetime, json, re
from flask import Flask, request, jsonify, send_from_directory
import ocr

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE, 'data.db')
app = Flask(__name__, static_folder=None)

PAY_MODES = {'head20': '人头 20 元', 'head25': '人头 25 元', 'fixed300': '固定 300 元', 'fixed400': '固定 400 元', 'fixed500': '固定 500 元'}


def db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = db()
    conn.executescript('''
    CREATE TABLE IF NOT EXISTS classes(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        teacher TEXT DEFAULT '',
        teacher_id INTEGER,
        pay_mode TEXT DEFAULT 'head20',
        price REAL DEFAULT 50,
        subject TEXT DEFAULT '',
        created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS records(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        lesson_date TEXT NOT NULL,
        attended INTEGER NOT NULL,
        income REAL, cost REAL, profit REAL,
        pay_mode TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS students(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        remaining INTEGER DEFAULT 0,
        updated_at TEXT DEFAULT (datetime('now','localtime')),
        UNIQUE(class_id, name)
    );
    CREATE TABLE IF NOT EXISTS teachers(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        pay_mode TEXT DEFAULT 'head20',
        created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    ''')
    # 迁移：加字段（幂等）
    cols = [r['name'] for r in conn.execute('PRAGMA table_info(classes)')]
    if 'teacher_id' not in cols:
        conn.execute('ALTER TABLE classes ADD COLUMN teacher_id INTEGER')
    cols2 = [r['name'] for r in conn.execute('PRAGMA table_info(records)')]
    if 'pay_mode' not in cols2:
        conn.execute('ALTER TABLE records ADD COLUMN pay_mode TEXT')
    if 'attendance' not in cols2:
        conn.execute('ALTER TABLE records ADD COLUMN attendance TEXT')
    # 迁移：把 classes 里已有的老师名归档进 teachers
    for row in conn.execute("SELECT DISTINCT teacher, pay_mode FROM classes WHERE teacher IS NOT NULL AND teacher != ''"):
        name = (row['teacher'] or '').strip()
        if not name:
            continue
        conn.execute('INSERT OR IGNORE INTO teachers(name, pay_mode) VALUES(?,?)', (name, row['pay_mode'] or 'head20'))
        t = conn.execute('SELECT id FROM teachers WHERE name=?', (name,)).fetchone()
        if t:
            conn.execute('UPDATE classes SET teacher_id=? WHERE teacher=?', (t['id'], name))
    conn.commit()
    conn.close()


def parse_attendance(attendance):
    """attendance: {name: '1'|'1.5'|'2'|'3'|'*'|'***'|'0'|''} → (实到人数, 计费人头)
    实到人数 = 格值>0 的学员数；计费人头 = Σ格值（格值即该生这节课扣的课时数，支持小数 1.5）。"""
    attended = 0
    bill_units = 0.0
    for v in (attendance or {}).values():
        s = str(v or '').strip()
        try:
            f = float(s)
        except (ValueError, TypeError):
            continue
        if f > 0:
            attended += 1
            bill_units += f
    return attended, bill_units


def _grid_value(v):
    """单个学生某节课的格值 → float（到课=扣的课时数），未到/请假/0/空 → 0。"""
    s = str(v or '').strip()
    if s == '':
        return 0.0
    try:
        f = float(s)
    except (ValueError, TypeError):
        return 0.0
    return f if f > 0 else 0.0


def calc_income(bill_units, price):
    # 收入 = 计费人头(Σ格值) × 每课时单价
    return round(bill_units * price, 2)


def calc_cost(bill_units, pay_mode):
    """老师课时费（成本）。head 档按计费人头(含小数1.5)倍乘；fixed 档固定；0 人头不发工资。"""
    if bill_units <= 0:
        return 0.0  # 无计费人头，当天不发工资
    if pay_mode == 'head20':
        return round(bill_units * 20, 2)
    if pay_mode == 'head25':
        return round(bill_units * 25, 2)
    if pay_mode == 'fixed300':
        return 300.0
    if pay_mode == 'fixed400':
        return 400.0
    if pay_mode == 'fixed500':
        return 500.0
    return 0.0


def bill_units_from(row):
    """从记录行算出计费人头(含小数1.5)：有 attendance 用 parse_attendance，否则退回 attended。"""
    att_json = row['attendance'] if 'attendance' in row.keys() else None
    if att_json:
        try:
            att = json.loads(att_json)
            if att:
                _, bu = parse_attendance(att)
                return bu
        except (ValueError, TypeError):
            pass
    return float(row['attended'] or 0)


@app.route('/')
def index():
    return send_from_directory(BASE, 'index.html')


# ===== 老师 =====
@app.route('/api/teachers', methods=['GET'])
def list_teachers():
    conn = db()
    rows = conn.execute('SELECT * FROM teachers ORDER BY name').fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route('/api/teachers', methods=['POST'])
def add_teacher():
    d = request.get_json(force=True)
    name = (d.get('name') or '').strip()
    if not name:
        return jsonify({'error': '老师姓名不能为空'}), 400
    conn = db()
    try:
        cur = conn.execute('INSERT INTO teachers(name, pay_mode) VALUES(?,?)',
                           (name, d.get('pay_mode', 'head20')))
        conn.commit()
        tid = cur.lastrowid
    except sqlite3.IntegrityError:
        conn.close()
        return jsonify({'error': '这个老师已经存在'}), 400
    conn.close()
    return jsonify({'id': tid})


@app.route('/api/teachers/<int:tid>', methods=['PUT'])
def edit_teacher(tid):
    d = request.get_json(force=True)
    name = (d.get('name') or '').strip()
    pay_mode = d.get('pay_mode', 'head20')
    conn = db()
    old = conn.execute('SELECT pay_mode FROM teachers WHERE id=?', (tid,)).fetchone()
    conn.execute('UPDATE teachers SET name=?, pay_mode=? WHERE id=?', (name, pay_mode, tid))
    # 同步该老师名下所有班级的冗余老师名 + 结算方式
    conn.execute('UPDATE classes SET teacher=?, pay_mode=? WHERE teacher_id=?', (name, pay_mode, tid))
    # 如果提成方式变了，重算该老师名下所有历史记录的成本/利润
    if old and old['pay_mode'] != pay_mode:
        rows = conn.execute('''
            SELECT r.id, r.attended, r.attendance, r.income, c.price FROM records r
            JOIN classes c ON c.id = r.class_id
            WHERE c.teacher_id = ?
        ''', (tid,)).fetchall()
        for r in rows:
            cost = calc_cost(bill_units_from(r), pay_mode)
            profit = round((r['income'] or 0) - cost, 2)
            conn.execute('UPDATE records SET cost=?, profit=?, pay_mode=? WHERE id=?',
                         (cost, profit, pay_mode, r['id']))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})


@app.route('/api/teachers/<int:tid>', methods=['DELETE'])
def del_teacher(tid):
    conn = db()
    conn.execute('DELETE FROM teachers WHERE id=?', (tid,))
    conn.execute('UPDATE classes SET teacher_id=NULL WHERE teacher_id=?', (tid,))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})


# ===== 班级 =====
@app.route('/api/classes', methods=['GET'])
def list_classes():
    conn = db()
    rows = conn.execute('SELECT * FROM classes ORDER BY id').fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route('/api/classes', methods=['POST'])
def add_class():
    d = request.get_json(force=True)
    name = (d.get('name') or '').strip()
    if not name:
        return jsonify({'error': '班级名不能为空'}), 400
    conn = db()
    # 二元组查重：同名（去时间）+ 同时间 的班级已存在 → 幂等返回已有 id，避免重复上传重复建班
    TIMERX = re.compile(r'(\d{1,2}[:：]\d{2})\s*[-~—–～]\s*(\d{1,2}[:：]\d{2})')
    def _key(n):
        m = TIMERX.search(n or '')
        t = m.group(0).replace('：', ':').replace(' ', '') if m else None
        b = TIMERX.sub('', n or '').strip()
        return b, t
    base, t = _key(name)
    for row in conn.execute('SELECT id, name FROM classes').fetchall():
        rb, rt = _key(row['name'])
        if t and rt and rb == base and rt == t:
            conn.close()
            return jsonify({'id': row['id'], 'existed': True})
        if not t and not rt and row['name'] == name:
            conn.close()
            return jsonify({'id': row['id'], 'existed': True})
    teacher_id = d.get('teacher_id') or None
    teacher_name = ''
    if teacher_id:
        t = conn.execute('SELECT name FROM teachers WHERE id=?', (teacher_id,)).fetchone()
        teacher_name = t['name'] if t else ''
    cur = conn.execute(
        'INSERT INTO classes(name,teacher,teacher_id,pay_mode,price,subject) VALUES(?,?,?,?,?,?)',
        (name, teacher_name, teacher_id, d.get('pay_mode', 'head20'), d.get('price', 50), d.get('subject', '')),
    )
    conn.commit()
    cid = cur.lastrowid
    conn.close()
    return jsonify({'id': cid})


@app.route('/api/classes/<int:cid>', methods=['PUT'])
def edit_class(cid):
    d = request.get_json(force=True)
    conn = db()
    teacher_id = d.get('teacher_id') or None
    teacher_name = ''
    if teacher_id:
        t = conn.execute('SELECT name FROM teachers WHERE id=?', (teacher_id,)).fetchone()
        teacher_name = t['name'] if t else ''
    new_pay_mode = d.get('pay_mode', 'head20')
    old = conn.execute('SELECT pay_mode FROM classes WHERE id=?', (cid,)).fetchone()
    conn.execute(
        'UPDATE classes SET name=?, teacher=?, teacher_id=?, pay_mode=?, price=?, subject=? WHERE id=?',
        (d.get('name'), teacher_name, teacher_id, new_pay_mode, d.get('price', 50), d.get('subject', ''), cid),
    )
    # 结算方式变了就重算该班所有历史记录的成本/利润，并同步 pay_mode
    if old and old['pay_mode'] != new_pay_mode:
        rows = conn.execute('SELECT r.id, r.attended, r.attendance, r.income, c.price FROM records r JOIN classes c ON c.id = r.class_id WHERE r.class_id=?', (cid,)).fetchall()
        for r in rows:
            cost = calc_cost(bill_units_from(r), new_pay_mode)
            profit = round((r['income'] or 0) - cost, 2)
            conn.execute('UPDATE records SET cost=?, profit=?, pay_mode=? WHERE id=?',
                         (cost, profit, new_pay_mode, r['id']))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})


@app.route('/api/classes/<int:cid>', methods=['DELETE'])
def del_class(cid):
    conn = db()
    conn.execute('DELETE FROM classes WHERE id=?', (cid,))
    conn.execute('DELETE FROM students WHERE class_id=?', (cid,))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})


# ===== 识别 =====
@app.route('/api/recognize', methods=['POST'])
def recognize():
    d = request.get_json(force=True)
    b64 = d.get('image_base64') or ''
    if not b64:
        return jsonify({'error': '缺少图片'}), 400
    if ',' in b64:
        b64 = b64.split(',', 1)[1]
    try:
        img = base64.b64decode(b64)
    except Exception:
        return jsonify({'error': '图片解码失败'}), 400
    try:
        result = ocr.recognize(img)
    except Exception as e:
        return jsonify({'error': f'识别失败：{e}'}), 500
    return jsonify(result)


# ===== 记录 =====
@app.route('/api/records', methods=['POST'])
def add_record():
    d = request.get_json(force=True)
    class_id = int(d.get('class_id'))
    lesson_date = d.get('lesson_date')
    conn = db()
    cls = conn.execute('SELECT * FROM classes WHERE id=?', (class_id,)).fetchone()
    if not cls:
        conn.close()
        return jsonify({'error': '班级不存在'}), 404
    # 去重：同班级同日期已保存过则跳过（循环保存会多次调用，避免重复记录）
    if conn.execute('SELECT id FROM records WHERE class_id=? AND lesson_date=?', (class_id, lesson_date)).fetchone():
        conn.close()
        return jsonify({'ok': True, 'skipped': True, 'income': 0, 'cost': 0, 'profit': 0})
    # 结算方式：现场可选，默认用班级的
    pay_mode = d.get('pay_mode') or cls['pay_mode'] or 'head20'
    attendance = d.get('attendance') or {}
    # 从格值算「实到人数」与「计费人头(Σ格值)」；若无格值则退回前端传的 attended
    attended, bill_units = parse_attendance(attendance)
    if not attendance and d.get('attended') is not None:
        attended = int(d.get('attended'))
        bill_units = attended
    income = calc_income(bill_units, cls['price'])
    cost = calc_cost(bill_units, pay_mode)
    profit = round(income - cost, 2)
    # 记住本次结算方式到班级（下次默认带出上次选择）
    if pay_mode != (cls['pay_mode'] or 'head20'):
        conn.execute('UPDATE classes SET pay_mode=? WHERE id=?', (pay_mode, class_id))
    conn.execute(
        'INSERT INTO records(class_id,lesson_date,attended,income,cost,profit,pay_mode,attendance) VALUES(?,?,?,?,?,?,?,?)',
        (class_id, lesson_date, attended, income, cost, profit, pay_mode, json.dumps(attendance, ensure_ascii=False)),
    )
    students = d.get('students') or []
    for s in students:
        nm = (s.get('name') or '').strip()
        if not nm:
            continue
        rem = s.get('remaining')
        if rem is None or rem == '':
            continue
        try:
            rem = float(rem)
        except (ValueError, TypeError):
            continue
        g = _grid_value(attendance.get(nm))  # 本节课扣的课时（1.5 就扣 1.5）
        existing = conn.execute('SELECT remaining FROM students WHERE class_id=? AND name=?', (class_id, nm)).fetchone()
        if existing is None:
            # 新学生：表底剩余(课前) − 本节课格值
            new_rem = rem - g
        else:
            # 老学生：累计扣减，忽略表底数字（库值已是扣减后的剩余）
            new_rem = (float(existing['remaining'] or 0)) - g
        conn.execute(
            'INSERT INTO students(class_id,name,remaining,updated_at) VALUES(?,?,?,datetime(\'now\',\'localtime\')) '
            'ON CONFLICT(class_id,name) DO UPDATE SET remaining=excluded.remaining, updated_at=excluded.updated_at',
            (class_id, nm, new_rem),
        )
    conn.commit()
    conn.close()
    return jsonify({'ok': True, 'income': income, 'cost': cost, 'profit': profit, 'pay_mode': pay_mode})


@app.route('/api/records', methods=['GET'])
def list_records():
    conn = db()
    rows = conn.execute('''
        SELECT r.*, c.name AS class_name, c.teacher, c.subject,
               COALESCE(r.pay_mode, c.pay_mode) AS pay_mode
        FROM records r JOIN classes c ON c.id=r.class_id
        ORDER BY r.lesson_date DESC, r.id DESC
    ''').fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route('/api/records/<int:rid>', methods=['DELETE'])
def del_record(rid):
    conn = db()
    rec = conn.execute('SELECT class_id, attendance FROM records WHERE id=?', (rid,)).fetchone()
    if rec:
        # 删除记录时，把该节扣掉的课时加回对应学生的剩余课时
        try:
            att = json.loads(rec['attendance'] or '{}')
        except Exception:
            att = {}
        if isinstance(att, dict):
            for nm, v in att.items():
                g = _grid_value(v)
                if g > 0:
                    conn.execute(
                        'UPDATE students SET remaining=remaining+?, updated_at=datetime(\'now\',\'localtime\') WHERE class_id=? AND name=?',
                        (g, rec['class_id'], nm),
                    )
    conn.execute('DELETE FROM records WHERE id=?', (rid,))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})


@app.route('/api/students/<int:cid>', methods=['GET'])
def list_students(cid):
    conn = db()
    rows = conn.execute('SELECT * FROM students WHERE class_id=? ORDER BY remaining ASC', (cid,)).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route('/api/students/<int:sid>/renew', methods=['POST'])
def renew_student(sid):
    d = request.get_json(force=True)
    try:
        n = int(d.get('n') or 0)
    except (TypeError, ValueError):
        return jsonify({'error': '节数必须是数字'}), 400
    conn = db()
    row = conn.execute('SELECT * FROM students WHERE id=?', (sid,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': '学生不存在'}), 404
    new_rem = (row['remaining'] or 0) + n
    conn.execute(
        "UPDATE students SET remaining=?, updated_at=datetime('now','localtime') WHERE id=?",
        (new_rem, sid),
    )
    conn.commit()
    conn.close()
    return jsonify({'ok': True, 'id': sid, 'name': row['name'], 'remaining': new_rem, 'added': n})


@app.route('/api/leave-stats', methods=['GET'])
def leave_stats():
    """请假统计 + 连续请假提醒：按班级（可空=全部）统计最近 window 节正常课里每个学生的请假次数与连续请假段。"""
    cid = request.args.get('class_id', type=int)
    window = request.args.get('window', type=int) or 12
    conn = db()
    if cid:
        classes = conn.execute('SELECT * FROM classes WHERE id=?', (cid,)).fetchall()
    else:
        classes = conn.execute('SELECT * FROM classes ORDER BY id').fetchall()

    out = []
    for c in classes:
        recs = conn.execute(
            'SELECT lesson_date, attended, attendance FROM records '
            'WHERE class_id=? AND attendance IS NOT NULL '
            'ORDER BY lesson_date ASC, id ASC', (c['id'],)).fetchall()
        names = set()
        normal = []  # (date, attendance)，排除放假/停课（实到 0 且无人请假）
        seen_dates = set()
        for r in recs:
            att = json.loads(r['attendance'] or '{}')
            names.update(att.keys())
            has_qj = any(str(v).strip() in ('*', '***') for v in att.values())
            if r['attended'] > 0 or has_qj:
                # 同一天可能有「上课+加课」两条记录，按课次去重只算一次
                if r['lesson_date'] in seen_dates:
                    continue
                seen_dates.add(r['lesson_date'])
                normal.append((r['lesson_date'], att))
        recent = normal[-window:] if len(normal) > window else normal

        for name in sorted(names):
            qj = 0
            dao = 0
            seq = []
            for date, att in recent:
                v = str((att or {}).get(name, '')).strip()
                if v in ('*', '***'):
                    qj += 1
                    seq.append(('qj', date))
                elif v.isdigit() and int(v) > 0:
                    dao += 1
                    seq.append(('dao', date))
                else:
                    seq.append(('o', date))
            runs = []
            cur = []
            for st, date in seq:
                if st == 'qj':
                    cur.append(date)
                else:
                    if len(cur) >= 2:
                        runs.append({'start': cur[0], 'end': cur[-1], 'count': len(cur)})
                    cur = []
            if len(cur) >= 2:
                runs.append({'start': cur[0], 'end': cur[-1], 'count': len(cur)})
            max_cons = max((r['count'] for r in runs), default=0)
            out.append({
                'class_id': c['id'],
                'class_name': c['name'],
                'student': name,
                'absences': qj,
                'attended': dao,
                'max_consecutive': max_cons,
                'runs': runs,
                'total_lessons': len(recent),
            })
    conn.close()
    return jsonify(out)


if __name__ == '__main__':
    init_db()
    app.run(host='0.0.0.0', port=8894, debug=False)
