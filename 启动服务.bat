@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PORT=3080"

powershell -NoProfile -Command "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3080); $c.Close(); exit 0 } catch { exit 1 }"
if not errorlevel 1 goto :openbrowser

start "YunYueJuan Server" /D "%~dp0" cmd /k "set PORT=3080 && node server.js"

for /L %%i in (1,1,20) do (
    powershell -NoProfile -Command "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3080); $c.Close(); exit 0 } catch { exit 1 }"
    if not errorlevel 1 goto :openbrowser
    timeout /t 1 /nobreak >nul
)

:openbrowser
start "" "http://127.0.0.1:3080"
exit /b 0
