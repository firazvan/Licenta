# GoalMaster Admin Dashboard with Streamlit

This folder contains the Streamlit application for the GoalMaster admin dashboard, providing advanced data visualization and management features.

## Getting Started

### Prerequisites

- Python 3.8 or higher
- Node.js and npm (already required for the main application)
- pip (Python package manager)

### Installation

1. Install the required Python packages:
```bash
npm run streamlit-install
```
Or manually with:
```bash
pip install -r streamlit-admin/requirements.txt
```

## Running the Application

### Development Mode

To run the full application with both Express backend and Streamlit:

```bash
npm run dev-all
```

This will start both the Node.js server and the Streamlit application concurrently.

### Running Streamlit Separately

If you want to run only the Streamlit dashboard:

```bash
npm run streamlit
```

## Usage

1. Log in as an administrator account
2. Access the admin dashboard at: http://localhost:3000/admin
3. The Streamlit application will be embedded in the page
4. Use the navigation in the sidebar to access different management sections:
   - Dashboard: Overview and statistics
   - Fields Management: Add, edit, and delete football fields
   - Reservations: View and manage all reservations
   - User Management: View and manage user accounts

## Troubleshooting

If you encounter issues with the Streamlit application:

1. Make sure the Streamlit server is running (check for messages in the terminal)
2. Refresh the iframe with the button provided on the admin page
3. Try opening Streamlit in a new window using the dedicated button
4. Check the terminal for any error messages from Streamlit
5. Verify that the SQLite database is accessible to both the Node.js and Streamlit applications

### Installation Issues

If you encounter errors during the installation of dependencies:

1. Try installing the packages directly:
   ```bash
   pip install streamlit pandas matplotlib plotly pillow
   ```

2. Check your Python version (Streamlit requires Python 3.7 or newer)
   ```bash
   python --version
   ```

3. Make sure your pip is up to date:
   ```bash
   python -m pip install --upgrade pip
   ```

4. If using a virtual environment, make sure it's activated properly:
   ```bash
   # Windows
   .venv\Scripts\activate
   
   # Linux/Mac
   source .venv/bin/activate
   ```

### Using Virtual Environments (Recommended)

For the best experience, we recommend using a virtual environment:

1. Create a virtual environment (run this in the project root):
   ```bash
   # Windows
   python -m venv .venv
   .venv\Scripts\activate
   
   # Linux/Mac
   python -m venv .venv
   source .venv/bin/activate
   ```

2. Install the requirements:
   ```bash
   pip install -r streamlit-admin/requirements_simple.txt
   ```

3. Now you can run the application:
   ```bash
   npm run dev-all
   ```

4. When you're done, deactivate the virtual environment:
   ```bash
   # Both Windows and Linux/Mac
   deactivate
   ```

The start-admin.bat and start-admin.sh scripts will attempt to activate the virtual environment if it exists.
