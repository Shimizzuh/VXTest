@echo off
Title VXA-OS Server
cd /d "%~dp0"
if exist "..\.tools\ruby\bin\ruby.exe" (
  "..\.tools\ruby\bin\ruby.exe" Scripts/main.rb
) else (
  ruby Scripts/main.rb
)
pause
@echo on
