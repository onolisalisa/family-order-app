@echo off
cd /d %~dp0
chcp 65001 >nul
echo 正在启动家用点菜系统局域网服务...
py -3 server.py
if errorlevel 1 (
  python server.py
)
pause
