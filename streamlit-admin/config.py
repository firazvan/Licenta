import os

# Get the absolute path to the project root directory
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

# Database configuration
DB_PATH = os.path.join(ROOT_DIR, 'backend', 'database.db')
