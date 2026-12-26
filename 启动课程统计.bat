@echo off
chcp 65001 >nul
wsl -d Ubuntu bash -c "bash ~/kecheng-profit/start.sh"
start http://localhost:8894
exit
