@echo off
chcp 65001 >nul
title VXA-OS - Sincronizar Dados do RPG Maker VX Ace
cd /d "%~dp0"

echo ============================================================================
echo   SINCRONIZADOR DE DADOS E ASSETS (RPG MAKER VX ACE -^> CLIENTE MODERNO)
echo ============================================================================
call npm.cmd run sync-data
echo.
echo Sincronizacao concluida!
pause
