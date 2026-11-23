@echo off
cd /d "%~dp0\.."
docker compose up --build -d
echo Project Management MVP is running at http://localhost:8000
