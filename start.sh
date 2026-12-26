#!/bin/bash
# 课程盈亏统计工具 — 一键启动
cd "$(dirname "$0")"

if curl -s -o /dev/null --noproxy '*' --connect-timeout 2 http://127.0.0.1:8894/ ; then
  echo "✅ 服务已在运行"
  echo "   手机访问: http://192.168.3.248:8895"
  echo "   电脑访问: http://localhost:8894"
else
  nohup env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY \
    .venv/bin/python app.py > /tmp/kecheng.log 2>&1 &
  sleep 2
  if curl -s -o /dev/null --noproxy '*' --connect-timeout 2 http://127.0.0.1:8894/ ; then
    echo "✅ 服务已启动"
    echo "   手机访问: http://192.168.3.248:8895"
    echo "   电脑访问: http://localhost:8894"
  else
    echo "❌ 启动失败，日志见 /tmp/kecheng.log"
    tail -5 /tmp/kecheng.log
  fi
fi
