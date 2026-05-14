@echo off
echo Starting AI Forex Analyzer...

echo Starting Python Backend...
start "AI Forex Backend" cmd /k "cd backend && venv\Scripts\python.exe -m uvicorn main:app --reload"

echo Starting React Frontend...
start "AI Forex Frontend" cmd /k "cd frontend && npm.cmd run dev"

echo.
echo Both services have been started in new terminal windows!
echo The frontend will be available at http://localhost:5173
echo.
echo To stop the servers, simply close the two new windows.
pause
