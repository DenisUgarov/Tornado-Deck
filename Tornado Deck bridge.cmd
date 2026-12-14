@echo off
chcp 65001 >nul
title Tornado Deck
set "PY=%USERPROFILE%\DevTools\pyenv\Scripts\python.exe"
if not exist "%PY%" set "PY=python"
"%PY%" "%~dp0bridge\bridge.py"
pause
