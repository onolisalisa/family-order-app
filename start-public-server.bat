@echo off
cd /d %~dp0
chcp 65001 >nul
if "%APP_TOKEN%"=="" (
  echo 未设置 APP_TOKEN，将以无鉴权模式启动。
) else (
  echo 已设置 APP_TOKEN，启用 Bearer Token 鉴权。
)
py -3 server_public.py
if errorlevel 1 (
  python server_public.py
)
pause
