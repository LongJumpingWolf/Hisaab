@echo off
cd /d "%~dp0"
echo Hisaab is running at http://localhost:8080  (close this window to stop)
where python >nul 2>nul && (python -m http.server 8080 --bind 127.0.0.1 & goto :eof)
where py >nul 2>nul && (py -m http.server 8080 --bind 127.0.0.1 & goto :eof)
npx --yes http-server -p 8080 -a 127.0.0.1
