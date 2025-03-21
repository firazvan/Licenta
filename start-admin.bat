@echo off
echo === Starting GoalMaster with Streamlit Admin ===
echo.
echo Installing requirements...
call npm run streamlit-install
echo.
echo Starting Node.js server and Streamlit...
call npm run dev-all
