#!/bin/bash
echo "=== Starting GoalMaster with Streamlit Admin ==="
echo

# Check if a virtual environment exists and activate it
if [ -f ".venv/bin/activate" ]; then
    echo "Activating virtual environment..."
    source .venv/bin/activate
else
    echo "No virtual environment found at .venv, continuing with system Python..."
fi

echo "Installing Node.js dependencies..."
npm install
echo

echo "Installing Python requirements..."
pip install -r streamlit-admin/requirements_simple.txt
if [ $? -ne 0 ]; then
    echo "Failed to install requirements, trying direct installation..."
    pip install streamlit pandas matplotlib plotly pillow
fi
echo

echo "Starting Node.js server and Streamlit..."
npx concurrently "npm run dev" "npm run streamlit"
if [ $? -ne 0 ]; then
    echo "Failed to run with concurrently, starting processes in separate terminal sessions..."
    gnome-terminal -- npm run dev || xterm -e "npm run dev" || konsole -e "npm run dev" || open -a Terminal.app npm run dev || npm run dev &
    gnome-terminal -- npm run streamlit || xterm -e "npm run streamlit" || konsole -e "npm run streamlit" || open -a Terminal.app npm run streamlit || npm run streamlit &
fi

# If we activated a virtual environment, deactivate it when done
if [ -f ".venv/bin/activate" ]; then
    deactivate
fi
