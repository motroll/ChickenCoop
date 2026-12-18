@echo off
setlocal
cd /d "%~dp0"
rem 存档在 MongoDB：先确认服务在跑，否则 go run 会直接报连不上
sc query MongoDB | find "RUNNING" >nul
if errorlevel 1 (
  echo [启动] MongoDB 服务未运行，正在尝试启动…
  net start MongoDB >nul 2>&1
)
go run .
if errorlevel 1 pause