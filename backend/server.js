const express = require('express');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { createProxyMiddleware } = require('http-proxy-middleware');
const { dbConfig } = require('./config');

const app = express();
const PORT = process.env.PORT || 3000;
const SERVER_URL = process.env.SERVER_URL || `http://localhost:${PORT}`;
const JWT_SECRET = 'your_jwt_secret_key'; // In production, use environment variables

// Middleware
app.use(cors({ credentials: true, origin: SERVER_URL }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '../frontend')));

// Database connection
const db = new sqlite3.Database(dbConfig.path, (err) => {
  if (err) {
    console.error('Error connecting to database:', err.message);
  } else {
    console.log('Connected to the SQLite database at:', dbConfig.path);
    createTables();
  }
});

// Authentication middleware
function authenticateToken(req, res, next) {
  const token = req.cookies.token;
  
  if (!token) return res.status(401).json({ error: 'Access denied' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    
    req.user = user;
    next();
  });
}

// Admin middleware
function isAdmin(req, res, next) {
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Access denied. Admin privileges required.' });
  }
  next();
}

// Create database tables
function createTables() {
  const createFieldsTable = `
    CREATE TABLE IF NOT EXISTS fields (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      hourly_rate REAL NOT NULL
    )`;
    
  const createReservationsTable = `
    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      field_id INTEGER NOT NULL,
      client_name TEXT NOT NULL,
      client_phone TEXT NOT NULL,
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      user_id INTEGER,
      FOREIGN KEY (field_id) REFERENCES fields (id),
      FOREIGN KEY (user_id) REFERENCES users (id)
    )`;
    
  const createUsersTable = `
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      phone TEXT,
      is_admin INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`;
    
  db.run(createUsersTable, (err) => {
    if (err) {
      console.error('Error creating users table:', err.message);
    } else {
      console.log('Users table created or already exists');
      // Check if admin exists
      db.get('SELECT * FROM users WHERE is_admin = 1', (err, row) => {
        if (!err && !row) {
          // Create default admin
          const salt = bcrypt.genSaltSync(10);
          const hashedPassword = bcrypt.hashSync('admin123', salt);
          db.run('INSERT INTO users (name, email, password, is_admin) VALUES (?, ?, ?, ?)', 
            ['Administrator', 'admin@goalmaster.com', hashedPassword, 1]);
          console.log('Default admin user created');
        }
      });
    }
  });
    
  db.run(createFieldsTable, (err) => {
    if (err) {
      console.error('Error creating fields table:', err.message);
    } else {
      console.log('Fields table created or already exists');
      // Insert some demo fields if the table is empty
      db.get('SELECT COUNT(*) as count FROM fields', (err, row) => {
        if (!err && row.count === 0) {
          db.run('INSERT INTO fields (name, description, hourly_rate) VALUES (?, ?, ?)', 
            ['Teren 1', 'Teren de dimensiune standard cu gazon artificial', 100]);
          db.run('INSERT INTO fields (name, description, hourly_rate) VALUES (?, ?, ?)', 
            ['Teren 2', 'Teren de dimensiune mică cu gazon natural', 80]);
        }
      });
    }
  });
    
  db.run(createReservationsTable, (err) => {
    if (err) {
      console.error('Error creating reservations table:', err.message);
    } else {
      console.log('Reservations table created or already exists');
    }
  });
}

// API Routes
// User registration
app.post('/api/register', async (req, res) => {
  const { name, email, password, phone } = req.body;
  
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Numele, emailul și parola sunt obligatorii' });
  }
  
  try {
    // Check if user already exists
    db.get('SELECT * FROM users WHERE email = ?', [email], async (err, row) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      if (row) {
        return res.status(400).json({ error: 'Email deja înregistrat' });
      }
      
      // Hash password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      
      // Create user
      db.run(
        'INSERT INTO users (name, email, password, phone) VALUES (?, ?, ?, ?)',
        [name, email, hashedPassword, phone || null],
        function(err) {
          if (err) {
            return res.status(500).json({ error: err.message });
          }
          
          // Create token
          const token = jwt.sign(
            { id: this.lastID, email, name, isAdmin: 0 },
            JWT_SECRET,
            { expiresIn: '24h' }
          );
          
          res.cookie('token', token, { 
            httpOnly: true,
            maxAge: 24 * 60 * 60 * 1000 // 24 hours
          });
          
          res.status(201).json({ 
            message: 'Cont creat cu succes',
            user: { id: this.lastID, name, email }
          });
        }
      );
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// User login
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: 'Email și parola sunt necesare' });
  }
  
  db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    if (!user) {
      return res.status(400).json({ error: 'Credențiale invalide' });
    }
    
    // Validate password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: 'Credențiale invalide' });
    }
    
    // Create token
    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, isAdmin: user.is_admin },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    
    res.cookie('token', token, { 
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    });
    
    res.json({
      message: 'Autentificare reușită',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        isAdmin: user.is_admin === 1
      }
    });
  });
});

// Logout
app.post('/api/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Delogare reușită' });
});

// Get current user
app.get('/api/user', authenticateToken, (req, res) => {
  res.json({
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    isAdmin: req.user.isAdmin === 1
  });
});

// Get user details
app.get('/api/user-details', authenticateToken, (req, res) => {
  db.get('SELECT id, name, email, phone FROM users WHERE id = ?', [req.user.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    if (!row) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json(row);
  });
});

// Get all fields
app.get('/api/fields', (req, res) => {
  db.all('SELECT * FROM fields', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get field by ID
app.get('/api/fields/:id', (req, res) => {
  const { id } = req.params;
  db.get('SELECT * FROM fields WHERE id = ?', [id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Field not found' });
      return;
    }
    res.json(row);
  });
});

// Admin: Create a new field
app.post('/api/fields', authenticateToken, isAdmin, (req, res) => {
  const { name, description, hourly_rate } = req.body;
  
  if (!name || !hourly_rate) {
    return res.status(400).json({ error: 'Name and hourly rate are required' });
  }
  
  db.run(
    'INSERT INTO fields (name, description, hourly_rate) VALUES (?, ?, ?)',
    [name, description || '', hourly_rate],
    function(err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      res.status(201).json({
        id: this.lastID,
        name,
        description,
        hourly_rate
      });
    }
  );
});

// Admin: Update a field
app.put('/api/fields/:id', authenticateToken, isAdmin, (req, res) => {
  const { id } = req.params;
  const { name, description, hourly_rate } = req.body;
  
  if (!name || !hourly_rate) {
    return res.status(400).json({ error: 'Name and hourly rate are required' });
  }
  
  db.run(
    'UPDATE fields SET name = ?, description = ?, hourly_rate = ? WHERE id = ?',
    [name, description || '', hourly_rate, id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      if (this.changes === 0) {
        return res.status(404).json({ error: 'Field not found' });
      }
      
      res.json({
        id: parseInt(id),
        name,
        description,
        hourly_rate
      });
    }
  );
});

// Admin: Delete a field
app.delete('/api/fields/:id', authenticateToken, isAdmin, (req, res) => {
  const { id } = req.params;
  
  db.run('DELETE FROM fields WHERE id = ?', [id], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Field not found' });
    }
    
    res.json({ message: 'Field deleted successfully' });
  });
});

// Get reservations for a field on a specific date
app.get('/api/reservations', (req, res) => {
  const { field_id, date } = req.query;
  
  if (!field_id || !date) {
    res.status(400).json({ error: 'Field ID and date are required' });
    return;
  }
  
  db.all(
    'SELECT id, field_id, client_name, date, start_time, end_time, user_id FROM reservations WHERE field_id = ? AND date = ?',
    [field_id, date],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    }
  );
});

// Get user's reservations
app.get('/api/my-reservations', authenticateToken, (req, res) => {
  db.all(
    `SELECT r.*, f.name as field_name 
     FROM reservations r 
     JOIN fields f ON r.field_id = f.id 
     WHERE r.user_id = ? 
     ORDER BY r.date DESC, r.start_time ASC`,
    [req.user.id],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json(rows);
    }
  );
});

// Admin: Get all reservations
app.get('/api/reservations/all', authenticateToken, isAdmin, (req, res) => {
  db.all(
    `SELECT r.*, f.name as field_name 
     FROM reservations r 
     JOIN fields f ON r.field_id = f.id 
     ORDER BY r.date DESC, r.start_time ASC`,
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json(rows);
    }
  );
});

// Create a new reservation
app.post('/api/reservations', (req, res) => {
  const { field_id, client_name, client_phone, date, start_time, end_time } = req.body;
  let user_id = null;
  
  // Get user_id from cookie token instead of Authorization header
  const token = req.cookies.token;
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      user_id = decoded.id;
    } catch (error) {
      // If token is invalid, continue as guest
      console.error('Invalid token when creating reservation:', error);
    }
  }
  
  console.log(`Creating reservation for user_id: ${user_id}`);
  
  if (!field_id || !client_name || !client_phone || !date || !start_time || !end_time) {
    res.status(400).json({ error: 'All fields are required' });
    return;
  }
  
  // Check if the time slot is available
  db.all(
    `SELECT * FROM reservations 
     WHERE field_id = ? AND date = ? AND 
     ((start_time <= ? AND end_time > ?) OR
      (start_time < ? AND end_time >= ?) OR
      (start_time >= ? AND end_time <= ?))`,
    [field_id, date, start_time, start_time, end_time, end_time, start_time, end_time],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      if (rows.length > 0) {
        res.status(409).json({ error: 'Time slot is already booked' });
        return;
      }
      
      // Time slot is available, create the reservation
      const sql = `
        INSERT INTO reservations (field_id, client_name, client_phone, date, start_time, end_time, user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      
      db.run(sql, [field_id, client_name, client_phone, date, start_time, end_time, user_id], function(err) {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        
        res.status(201).json({
          id: this.lastID,
          field_id,
          client_name,
          client_phone,
          date,
          start_time,
          end_time,
          user_id
        });
      });
    }
  );
});

// Delete a reservation
app.delete('/api/reservations/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  
  // Check if user owns this reservation or is admin
  db.get('SELECT * FROM reservations WHERE id = ?', [id], (err, reservation) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    if (!reservation) {
      return res.status(404).json({ error: 'Reservation not found' });
    }
    
    if (reservation.user_id !== req.user.id && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Not authorized to delete this reservation' });
    }
    
    // Delete the reservation
    db.run('DELETE FROM reservations WHERE id = ?', [id], function(err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      res.json({ message: 'Reservation deleted successfully' });
    });
  });
});

// Reservation statistics for dashboard
app.get('/api/reservations/stats', authenticateToken, isAdmin, (req, res) => {
  const { date } = req.query;
  
  let dateFilter = '';
  let params = [];
  
  if (date) {
    dateFilter = 'WHERE date = ?';
    params.push(date);
  }
  
  db.all(
    `SELECT COUNT(*) as count, SUM((strftime('%H', end_time) - strftime('%H', start_time))) as hours 
     FROM reservations ${dateFilter}`,
    params,
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      res.json(rows[0]);
    }
  );
});

// API endpoint for Streamlit chart data
app.get('/api/reservations/stats/charts', authenticateToken, isAdmin, (req, res) => {
  // Get reservations grouped by day of week
  db.all(
    `SELECT strftime('%w', date) as day_of_week, COUNT(*) as count
     FROM reservations
     GROUP BY day_of_week
     ORDER BY day_of_week`,
    [],
    (err, dayRows) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      // Get reservations by field
      db.all(
        `SELECT f.name as field_name, COUNT(r.id) as count
         FROM reservations r
         JOIN fields f ON r.field_id = f.id
         GROUP BY r.field_id`,
        [],
        (err, fieldRows) => {
          if (err) {
            return res.status(500).json({ error: err.message });
          }
          
          // Format day data (0=Sunday to 6=Saturday)
          const dayMap = {0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 
                          4: 'Thursday', 5: 'Friday', 6: 'Saturday'};
          const byDay = Array(7).fill(0);
          
          dayRows.forEach(row => {
            const dayIndex = parseInt(row.day_of_week);
            byDay[dayIndex] = row.count;
          });
          
          // Format field data
          const fieldLabels = fieldRows.map(row => row.field_name);
          const fieldCounts = fieldRows.map(row => row.count);
          
          res.json({
            byDay,
            fieldLabels,
            fieldCounts
          });
        }
      );
    }
  );
});

// Admin: Get all users
app.get('/api/users', authenticateToken, isAdmin, (req, res) => {
  db.all('SELECT id, name, email, phone, is_admin, created_at FROM users', [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
  });
});

// Admin: Change user admin status
app.put('/api/users/:id/admin-status', authenticateToken, isAdmin, (req, res) => {
  const { id } = req.params;
  const { isAdmin } = req.body;
  
  // Prevent changing the default admin account (ID 1)
  if (parseInt(id) === 1) {
    return res.status(403).json({ error: 'Cannot modify the default administrator account' });
  }

  db.run(
    'UPDATE users SET is_admin = ? WHERE id = ?',
    [isAdmin ? 1 : 0, id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      if (this.changes === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      res.json({ message: 'User admin status updated successfully' });
    }
  );
});

// Proxy middleware for Streamlit admin dashboard
// Only allow access for admins
app.use('/streamlit-admin', authenticateToken, isAdmin, createProxyMiddleware({
  target: 'http://localhost:8501',
  changeOrigin: true,
  pathRewrite: {
    '^/streamlit-admin': '/'
  },
  ws: true, // Support WebSockets
  onError: (err, req, res) => {
    res.writeHead(502, {
      'Content-Type': 'text/plain'
    });
    res.end('Streamlit admin service is not available. Please run "npm run streamlit" in another terminal.');
  }
}));

// Serve the HTML files
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/login.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/register.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/admin_streamlit.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dashboard.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on ${SERVER_URL}`);
});