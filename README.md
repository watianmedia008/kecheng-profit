# 课程盈亏统计工具

面向培训机构 / 工作室的课程盈亏统计与结算工具。支持班级、老师、科目多维盈亏统计，考勤表截图 OCR 自动录入，老师工资结算。

> 蛙田文化自用工具，现已开源。

## 功能特性

- 📊 多维报表：今日盈亏 / 区间盈亏 / 本月消课金额 / 成本 四卡总览
- 🏫 按班级、老师、科目拆分盈亏与消课明细
- 💰 老师工资结算：支持「人头计费」「固定课时费」等多种结算方式
- 📷 考勤表截图 OCR：上传纸质 / 电子考勤表照片，自动识别学生与出勤（基于豆包视觉模型）
- 📅 区间灵活筛选，支持自然月、自定义日期范围

## 技术栈

- 后端：Python + Flask
- 数据库：SQLite（零配置，启动自动建表）
- 前端：原生 HTML / CSS / JS（无外部依赖，单页应用）
- OCR：火山方舟豆包视觉模型（可选功能）

## 快速开始

### 环境要求

- Python 3.8+
- 仅 OCR 功能需要：ffmpeg 与火山方舟 ARK API Key

### 安装与启动

```bash
# 1. 安装依赖
python3 -m venv .venv
.venv/bin/pip install flask

# 2. 启动（二选一）
bash start.sh
# 或
.venv/bin/python app.py
```

启动后浏览器访问 http://localhost:8894

### Windows（WSL）一键启动

双击 `启动课程统计.bat`（需已安装 WSL 并配置好 Ubuntu 发行版，项目位于 `~/kecheng-profit/`）。

## OCR 配置（可选）

考勤表截图识别需要火山方舟豆包视觉 API：

1. 申请火山方舟 ARK API Key
2. 在 `~/video-distill/.env` 中配置 `ARK_API_KEY=你的key`
3. 安装 ffmpeg（用于图片缩放）

不配置 OCR 不影响其它功能，可手动录入考勤。

## 目录结构

```
kecheng-profit/
├── app.py            # Flask 后端（建表、统计、结算逻辑）
├── index.html        # 前端单页应用
├── ocr.py            # 考勤表截图 OCR（豆包视觉）
├── start.sh          # Linux / WSL 启动脚本
├── 启动课程统计.bat    # Windows 一键启动
├── requirements.txt  # 依赖清单
└── dev/              # 开发期验证脚本（可忽略）
```

## 数据安全说明

- 所有业务数据保存在本地 `data.db`（SQLite），本仓库**不含**任何真实数据
- `data.db`、考勤表 `*.xlsx` 等文件已通过 `.gitignore` 排除，不会提交到仓库

## 版权

© 蛙田文化
