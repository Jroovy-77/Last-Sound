@echo off
chcp 65001 >nul
rem Turn Bedrock off in ~/.claude/settings.json (backup kept), then start Claude Code.
cd /d "%~dp0.."
node scripts\leave-bedrock.mjs
set CLAUDE_CODE_USE_BEDROCK=
set AWS_BEARER_TOKEN_BEDROCK=
echo.
echo In Claude Code type /login and choose your personal account.
claude
