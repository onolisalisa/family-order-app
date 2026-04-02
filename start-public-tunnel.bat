@echo off
cd /d %~dp0
chcp 65001 >nul
set CLOUDFLARED_EXE=%~dp0cloudflared.exe

echo 正在准备家用点菜系统公网分享...
if not exist "%CLOUDFLARED_EXE%" (
  echo 首次运行，正在下载 cloudflared...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile 'cloudflared.exe'"
)

start "family-order-server" cmd /k "cd /d %~dp0 && py -3 server_public.py || python server_public.py"
timeout /t 3 /nobreak >nul
start "family-order-tunnel" cmd /k "cd /d %~dp0 && cloudflared.exe tunnel --url http://127.0.0.1:8000"

echo.
echo 已启动本地服务和公网隧道。
echo 请在新打开的 cloudflared 窗口中找到 trycloudflare.com 的网址。
echo 把那个网址发给家人即可访问。
echo.
pause
