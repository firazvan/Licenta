import streamlit as st
import pandas as pd
import plotly.express as px
import sqlite3
import os
from datetime import datetime, timedelta
import json
from config import DB_PATH

# Set page configuration
st.set_page_config(
    page_title="ClubSportiv Admin Dashboard",
    page_icon="⚽",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Custom CSS
st.markdown("""
<style>
    .main {
        background-color: #f9f9f9;
    }
    .st-emotion-cache-16idsys {
        font-size: 2rem;
        color: #0047AB;
        margin-bottom: 1rem;
    }
    .metric-card {
        background-color: white;
        border-radius: 5px;
        box-shadow: 0 2px 5px rgba(0,0,0,0.1);
        padding: 20px;
        margin-bottom: 20px;
    }
    .metric-value {
        font-size: 2.5rem;
        font-weight: bold;
        color: #0047AB;
    }
    .metric-label {
        font-size: 1rem;
        color: #666;
    }
</style>
""", unsafe_allow_html=True)

# Check database file exists
if not os.path.exists(DB_PATH):
    st.error(f"Database file not found at: {DB_PATH}")
else:
    st.sidebar.success(f"Database file found at: {DB_PATH}")

# Database functions - removed @st.cache_resource to prevent thread issues
def get_db_connection():
    """Create a new database connection each time"""
    try:
        return sqlite3.connect(DB_PATH, check_same_thread=False)
    except sqlite3.Error as e:
        st.error(f"Error connecting to database: {e}")
        return None

# Function to execute read query and return DataFrame
def execute_read_query(query, params=()):
    """Execute a read query and return the results as a DataFrame"""
    conn = None
    try:
        conn = get_db_connection()
        if conn:
            return pd.read_sql_query(query, conn, params=params)
        return pd.DataFrame()
    except Exception as e:
        st.error(f"Database error: {e}")
        return pd.DataFrame()
    finally:
        if conn:
            conn.close()

# Function to execute a write query (insert, update, delete)
def execute_write_query(query, params=()):
    """Execute a write query"""
    conn = None
    success = False
    try:
        conn = get_db_connection()
        if conn:
            cursor = conn.cursor()
            cursor.execute(query, params)
            conn.commit()
            success = True
    except Exception as e:
        st.error(f"Database write error: {e}")
        if conn:
            conn.rollback()
    finally:
        if conn:
            conn.close()
    return success

# Function to get all fields
def get_fields():
    return execute_read_query("SELECT * FROM fields")

# Function to get all reservations
def get_reservations():
    return execute_read_query("""
        SELECT r.*, f.name as field_name 
        FROM reservations r 
        JOIN fields f ON r.field_id = f.id
        ORDER BY r.date DESC, r.start_time ASC
    """)

# Function to get all users
def get_users():
    return execute_read_query("SELECT * FROM users")

# Function to add a new field
def add_field(name, description, hourly_rate):
    return execute_write_query(
        "INSERT INTO fields (name, description, hourly_rate) VALUES (?, ?, ?)",
        (name, description, hourly_rate)
    )

# Function to update a field
def update_field(field_id, name, description, hourly_rate):
    return execute_write_query(
        "UPDATE fields SET name = ?, description = ?, hourly_rate = ? WHERE id = ?",
        (name, description, hourly_rate, field_id)
    )

# Function to delete a field
def delete_field(field_id):
    return execute_write_query("DELETE FROM fields WHERE id = ?", (field_id,))

# Function to delete a reservation
def delete_reservation(reservation_id):
    return execute_write_query("DELETE FROM reservations WHERE id = ?", (reservation_id,))

# Function to toggle admin status
def toggle_admin_status(user_id, make_admin=True):
    admin_status = 1 if make_admin else 0
    return execute_write_query(
        "UPDATE users SET is_admin = ? WHERE id = ?",
        (admin_status, user_id)
    )

# Test database connection
conn = get_db_connection()
if conn:
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = cursor.fetchall()
        st.sidebar.success(f"Connected successfully! Tables found: {[t[0] for t in tables]}")
    except Exception as e:
        st.sidebar.error(f"Error testing database: {e}")
    finally:
        conn.close()

# Sidebar navigation
st.sidebar.image("https://img.icons8.com/color/96/000000/football2--v1.png", width=80)
st.sidebar.title("ClubSportiv Admin")

page = st.sidebar.radio(
    "Navigation",
    ["Dashboard", "Fields Management", "Reservations", "User Management"]
)

# Dashboard page
if page == "Dashboard":
    st.title("Admin Dashboard")
    
    # Load data
    fields_df = get_fields()
    reservations_df = get_reservations()
    users_df = get_users()
    
    # Convert date strings to datetime
    if not reservations_df.empty and 'date' in reservations_df.columns:
        reservations_df['date'] = pd.to_datetime(reservations_df['date'])
    
    # Metrics row
    col1, col2, col3, col4 = st.columns(4)
    
    with col1:
        st.markdown('<div class="metric-card">', unsafe_allow_html=True)
        st.markdown(f'<div class="metric-value">{len(fields_df)}</div>', unsafe_allow_html=True)
        st.markdown('<div class="metric-label">Total Fields</div>', unsafe_allow_html=True)
        st.markdown('</div>', unsafe_allow_html=True)
    
    with col2:
        # Today's reservations
        today = datetime.now().date()
        today_reservations = 0
        if not reservations_df.empty and 'date' in reservations_df.columns:
            today_reservations = reservations_df[reservations_df['date'].dt.date == today].shape[0]
        
        st.markdown('<div class="metric-card">', unsafe_allow_html=True)
        st.markdown(f'<div class="metric-value">{today_reservations}</div>', unsafe_allow_html=True)
        st.markdown('<div class="metric-label">Today\'s Reservations</div>', unsafe_allow_html=True)
        st.markdown('</div>', unsafe_allow_html=True)
    
    with col3:
        # Total reservations
        total_reservations = len(reservations_df)
        
        st.markdown('<div class="metric-card">', unsafe_allow_html=True)
        st.markdown(f'<div class="metric-value">{total_reservations}</div>', unsafe_allow_html=True)
        st.markdown('<div class="metric-label">Total Reservations</div>', unsafe_allow_html=True)
        st.markdown('</div>', unsafe_allow_html=True)
    
    with col4:
        # Total users
        total_users = len(users_df)
        
        st.markdown('<div class="metric-card">', unsafe_allow_html=True)
        st.markdown(f'<div class="metric-value">{total_users}</div>', unsafe_allow_html=True)
        st.markdown('<div class="metric-label">Registered Users</div>', unsafe_allow_html=True)
        st.markdown('</div>', unsafe_allow_html=True)
    
    # Charts
    st.subheader("Analytics")
    
    chart1, chart2 = st.columns(2)
    
    with chart1:
        if not reservations_df.empty and 'date' in reservations_df.columns:
            # Reservations by day of week
            reservations_df['day_of_week'] = reservations_df['date'].dt.day_name()
            day_order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
            day_counts = reservations_df['day_of_week'].value_counts().reindex(day_order).fillna(0)
            
            fig = px.bar(
                x=day_counts.index,
                y=day_counts.values,
                title="Reservations by Day of Week",
                labels={'x': 'Day', 'y': 'Number of Reservations'},
                color_discrete_sequence=['#0047AB']
            )
            st.plotly_chart(fig, use_container_width=True)
        else:
            st.info("No reservation data available")
    
    with chart2:
        if not reservations_df.empty and 'field_name' in reservations_df.columns:
            # Reservations by field
            field_counts = reservations_df['field_name'].value_counts()
            
            fig = px.pie(
                values=field_counts.values,
                names=field_counts.index,
                title="Reservations by Field",
                color_discrete_sequence=px.colors.qualitative.Bold
            )
            st.plotly_chart(fig, use_container_width=True)
        else:
            st.info("No field reservation data available")
    
    # Recent reservations
    st.subheader("Recent Reservations")
    if not reservations_df.empty:
        recent = reservations_df.head(10)
        st.dataframe(
            recent[['id', 'date', 'start_time', 'end_time', 'field_name', 'client_name', 'client_phone']],
            use_container_width=True
        )
    else:
        st.info("No reservation data available")

# Fields Management page
elif page == "Fields Management":
    st.title("Fields Management")
    
    # Load fields data
    fields_df = get_fields()
    
    # Add new field form
    with st.expander("Add New Field", expanded=False):
        with st.form("new_field_form"):
            col1, col2 = st.columns(2)
            with col1:
                name = st.text_input("Field Name")
            with col2:
                hourly_rate = st.number_input("Hourly Rate (lei)", min_value=0, value=100)
            
            description = st.text_area("Description")
            submitted = st.form_submit_button("Add Field")
            
            if submitted:
                if name and hourly_rate >= 0:
                    if add_field(name, description, hourly_rate):
                        st.success(f"Field '{name}' added successfully!")
                        # Refresh data
                        fields_df = get_fields()
                    else:
                        st.error("Failed to add field")
                else:
                    st.warning("Please enter a name and valid hourly rate")
    
    # Display fields table
    if not fields_df.empty:
        st.subheader("Current Fields")
        for i, row in fields_df.iterrows():
            with st.expander(f"{row['name']} - {row['hourly_rate']} lei/hour"):
                col1, col2 = st.columns([3, 1])
                with col1:
                    st.write(f"**Description:** {row['description']}")
                    st.write(f"**ID:** {row['id']}")
                
                with col2:
                    # Edit button
                    if st.button("Edit", key=f"edit_{row['id']}"):
                        st.session_state[f"edit_mode_{row['id']}"] = True
                    
                    # Delete button
                    if st.button("Delete", key=f"delete_{row['id']}"):
                        if delete_field(row['id']):
                            st.success(f"Field '{row['name']}' deleted successfully!")
                            st.rerun()
                        else:
                            st.error("Failed to delete field")
                
                # Edit form (conditionally displayed)
                if st.session_state.get(f"edit_mode_{row['id']}", False):
                    with st.form(f"edit_form_{row['id']}"):
                        edit_name = st.text_input("Field Name", value=row['name'])
                        edit_description = st.text_area("Description", value=row['description'])
                        edit_hourly_rate = st.number_input("Hourly Rate (lei)", 
                                                          min_value=0, 
                                                          value=float(row['hourly_rate']))
                        
                        col1, col2 = st.columns(2)
                        with col1:
                            if st.form_submit_button("Save Changes"):
                                if update_field(row['id'], edit_name, edit_description, edit_hourly_rate):
                                    st.success("Field updated successfully!")
                                    st.session_state[f"edit_mode_{row['id']}"] = False
                                    st.rerun()
                                else:
                                    st.error("Failed to update field")
                        
                        with col2:
                            if st.form_submit_button("Cancel"):
                                st.session_state[f"edit_mode_{row['id']}"] = False
                                st.rerun()
    else:
        st.info("No fields found. Add your first field using the form above.")

# Reservations page
elif page == "Reservations":
    st.title("Reservations Management")
    
    # Load data
    reservations_df = get_reservations()
    
    # Filters
    col1, col2 = st.columns(2)
    
    with col1:
        # Date filter
        if not reservations_df.empty and 'date' in reservations_df.columns:
            reservations_df['date'] = pd.to_datetime(reservations_df['date'])
            min_date = reservations_df['date'].min().date()
            max_date = reservations_df['date'].max().date()
            
            date_range = st.date_input(
                "Filter by date range",
                value=(datetime.now().date(), datetime.now().date() + timedelta(days=7)),
                min_value=min_date,
                max_value=max_date + timedelta(days=30)
            )
            
            if len(date_range) == 2:
                start_date, end_date = date_range
                filtered_df = reservations_df[(reservations_df['date'].dt.date >= start_date) & 
                                             (reservations_df['date'].dt.date <= end_date)]
            else:
                filtered_df = reservations_df
        else:
            filtered_df = reservations_df
    
    with col2:
        # Field filter
        if not reservations_df.empty and 'field_name' in reservations_df.columns:
            fields = ['All'] + list(reservations_df['field_name'].unique())
            selected_field = st.selectbox("Filter by field", fields)
            
            if selected_field != 'All':
                filtered_df = filtered_df[filtered_df['field_name'] == selected_field]
    
    # Search box
    search_query = st.text_input("Search by client name or phone number")
    if search_query:
        search_query = search_query.lower()
        filtered_df = filtered_df[
            (filtered_df['client_name'].str.lower().str.contains(search_query)) | 
            (filtered_df['client_phone'].str.lower().str.contains(search_query))
        ]
    
    # Display reservations
    if not filtered_df.empty:
        st.write(f"Showing {len(filtered_df)} reservations")
        
        for i, row in filtered_df.iterrows():
            with st.expander(f"{row['field_name']} - {row['date'].strftime('%d/%m/%Y')} - {row['start_time']} to {row['end_time']}"):
                col1, col2 = st.columns([3, 1])
                
                with col1:
                    st.write(f"**Client:** {row['client_name']}")
                    st.write(f"**Phone:** {row['client_phone']}")
                    if 'user_id' in row and row['user_id']:
                        st.write(f"**User ID:** {row['user_id']}")
                    st.write(f"**Reservation ID:** {row['id']}")
                
                with col2:
                    # Delete button
                    if st.button("Cancel Reservation", key=f"delete_res_{row['id']}"):
                        if delete_reservation(row['id']):
                            st.success("Reservation cancelled successfully!")
                            st.rerun()
                        else:
                            st.error("Failed to cancel reservation")
    else:
        st.info("No reservations found matching your criteria.")

# User Management page
elif page == "User Management":
    st.title("User Management")
    
    # Load users data
    users_df = get_users()
    
    if not users_df.empty:
        # Filter by admin/non-admin
        user_type = st.radio("Filter by user type", ["All Users", "Admins Only", "Regular Users Only"])
        
        if user_type == "Admins Only":
            filtered_users = users_df[users_df['is_admin'] == 1]
        elif user_type == "Regular Users Only":
            filtered_users = users_df[users_df['is_admin'] == 0]
        else:
            filtered_users = users_df
        
        # Search box
        search_query = st.text_input("Search users by name or email")
        if search_query:
            search_query = search_query.lower()
            filtered_users = filtered_users[
                (filtered_users['name'].str.lower().str.contains(search_query)) | 
                (filtered_users['email'].str.lower().str.contains(search_query))
            ]
        
        # Display users
        st.write(f"Showing {len(filtered_users)} users")
        
        for i, row in filtered_users.iterrows():
            with st.expander(f"{row['name']} - {row['email']} {'(Admin)' if row['is_admin'] == 1 else ''}"):
                col1, col2 = st.columns([3, 1])
                
                with col1:
                    st.write(f"**ID:** {row['id']}")
                    if 'phone' in row and row['phone']:
                        st.write(f"**Phone:** {row['phone']}")
                    st.write(f"**Created:** {row.get('created_at', 'Unknown')}")
                
                with col2:
                    # Make admin/remove admin buttons
                    if row['is_admin'] == 0:
                        if st.button("Make Admin", key=f"make_admin_{row['id']}"):
                            if toggle_admin_status(row['id'], make_admin=True):
                                st.success(f"User {row['name']} is now an administrator")
                                st.rerun()
                            else:
                                st.error("Failed to update admin status")
                    else:
                        if row['id'] != 1:  # Prevent removing admin status from the default admin
                            if st.button("Remove Admin", key=f"remove_admin_{row['id']}"):
                                if toggle_admin_status(row['id'], make_admin=False):
                                    st.success(f"Admin privileges removed from {row['name']}")
                                    st.rerun()
                                else:
                                    st.error("Failed to update admin status")
    else:
        st.info("No users found in the database.")
