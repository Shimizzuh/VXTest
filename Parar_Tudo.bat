@echo off
chcp 65001 >nul
title Encerrar VXA-OS
cd /d "%~dp0"

echo Encerrando processos nas portas 5000 (Servidor Ruby), 5001 (WS-Bridge) e 5173 (Cliente)...
for %%P in (5000 5001 5173) do (
  for /f "tokens=5" %%A in ('netstat -ano -p tcp ^| findstr ":%%P " ^| findstr "LISTENING"') do (
    taskkill /F /T /PID %%A >nul 2>nul
  )
)
echo Tudo encerrado com sucesso!
timeout /t 2 >nul
