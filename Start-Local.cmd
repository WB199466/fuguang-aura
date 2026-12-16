@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 浮光宇宙 · 本地验收入口

if not exist "node_modules\next" (
  echo [浮光宇宙] 首次运行，先安装依赖...
  call npm install
  if errorlevel 1 goto :fail
)

if not exist ".next\BUILD_ID" (
  echo [浮光宇宙] 正在构建本地生产包...
  call npm run build
  if errorlevel 1 goto :fail
)

start "" "http://127.0.0.1:3100/"
echo [浮光宇宙] 已启动：http://127.0.0.1:3100/ （关闭本窗口即停止服务）
call npm run start
goto :eof

:fail
echo.
echo [浮光宇宙] 启动失败，请把上面的报错发给小黄鱼。
pause
exit /b 1
