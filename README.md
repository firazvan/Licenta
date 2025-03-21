# GoalMaster - Football Field Reservation System

## Prerequisites

- Node.js v14+ and npm
- Python 3.7+
- pip (Python package manager)

## Setup Instructions

Run the setup script to install all dependencies:

### Windows

```bash
setup.bat
```

### Linux/Mac

```bash
chmod +x setup.sh
./setup.sh
```

Or install dependencies manually:

```bash
# Node.js dependencies
npm install

# Python dependencies
pip install -r streamlit-admin/requirements_simple.txt
```

## Running the Application

### Windows

```bash
start-admin.bat
```

### Linux/Mac

```bash
chmod +x start-admin.sh
./start-admin.sh
```

Or use npm scripts:

```bash
# Install dependencies
npm run setup

# Start both services
npm run dev-all
```

## Troubleshooting

If you encounter the error: `Error: Cannot find module 'http-proxy-middleware'`, make sure to run:

```bash
npm install
```

### Port Already in Use (EADDRINUSE)

If you see this error:
```
