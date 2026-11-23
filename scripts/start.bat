@echo off
cd /d "%~dp0\.."
docker compose up --build -d --wait
echo Project Management MVP is running at http://localhost:8000
