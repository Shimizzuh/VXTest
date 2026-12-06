@echo off
chcp 65001 >nul
title VXA-OS Modern Cross-Platform - Servidor + Bridge + Cliente
cd /d "%~dp0"

echo ============================================================================
echo   VXA-OS v2.1.6 - INICIALIZADOR COMPLETO (SERVIDOR + BRIDGE + CLIENTE NOVO)
echo ============================================================================
echo   Contas prontas para teste imediato:
echo     [1] Admin (Grupo Admin + VIP):  Usuario: admin   ^|  Senha: admin
echo     [2] Jogador Padrao:             Usuario: lola    ^|  Senha: 123456
echo ============================================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado no PATH do Windows!
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [SETUP] Instalando dependencias pela primeira vez...
  call npm.cmd install
)

if not exist "apps\client\public\data\System.json" (
  echo [SYNC] Extraindo banco de dados .rvdata2 e graficos...
  call npm.cmd run sync-data
)

echo [START] Iniciando Servidor Ruby (:5000), WS-Bridge (:5001) e Cliente Moderno (:5173)...
echo         O navegador abrira automaticamente em http://localhost:5173 assim que ficar pronto!
echo         Pressione Ctrl+C ou feche esta janela para encerrar.
echo.

node tools/dev-runner.mjs --open
pause
