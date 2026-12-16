@echo off
chcp 65001 >nul
cd /d "%~dp0.."
node scripts\export-claude-sessions.mjs --dry > scripts\export-result.txt 2>&1
echo exit=%errorlevel% >> scripts\export-result.txt
