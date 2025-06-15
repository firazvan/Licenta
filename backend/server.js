const express = require('express');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { createProxyMiddleware } = require('http-proxy-middleware');
const { dbConfig } = require('./config');
const {
  createStripePaymentIntent,
  createPayPalOrder,
  capturePayPalPayment,
  verifyStripePayment,
  stripePublicKey,
  paypalClientId
} = require('./payment-handlers');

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
function ensureCreatedAtColumn() {
  db.get(`PRAGMA table_info(reservations)`, (err, rows) => {
    if (err) {
      console.error('Error checking reservations table schema:', err);
      return;
    }
    
    db.get(`SELECT COUNT(*) as count FROM pragma_table_info('reservations') WHERE name = 'created_at'`, (err, row) => {
      if (err) {
        console.error('Error checking for created_at column:', err);
        return;
      }
      
      if (row.count === 0) {
        console.log('Adding created_at column to reservations table');
        
        // Add the column without a default value first
        db.run(`ALTER TABLE reservations ADD COLUMN created_at TEXT`, (err) => {
          if (err) {
            console.error('Error adding created_at column:', err);
          } else {
            console.log('Successfully added created_at column');
            
            // Update existing rows with the current timestamp
            const now = new Date().toISOString();
            db.run(`UPDATE reservations SET created_at = ? WHERE created_at IS NULL`, [now], (err) => {
              if (err) {
                console.error('Error updating created_at values:', err);
              } else {
                console.log('Successfully updated created_at values for existing records');
              }
            });
          }
        });
      } else {
        console.log('created_at column already exists');
      }
    });
  });
}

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
      payment_status TEXT DEFAULT 'pending',
      payment_method TEXT,
      payment_intent_id TEXT,
      amount REAL,
      status TEXT DEFAULT 'pending',
      created_at TEXT,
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
      created_at TEXT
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
          const now = new Date().toISOString();
          db.run('INSERT INTO users (name, email, password, is_admin, created_at) VALUES (?, ?, ?, ?, ?)', 
            ['Administrator', 'admin@goalmaster.com', hashedPassword, 1, now]);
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
      
      // Add update to existing database if it already exists
      db.run(`PRAGMA table_info(reservations)`, (err, rows) => {
        if (!err) {
          db.get(`SELECT COUNT(*) as count FROM pragma_table_info('reservations') WHERE name = 'payment_status'`, (err, row) => {
            if (!err && row.count === 0) {
              // The payment columns don't exist, add them
              db.run(`ALTER TABLE reservations ADD COLUMN payment_status TEXT DEFAULT 'pending'`);
              db.run(`ALTER TABLE reservations ADD COLUMN payment_method TEXT`);
              db.run(`ALTER TABLE reservations ADD COLUMN payment_intent_id TEXT`);
              db.run(`ALTER TABLE reservations ADD COLUMN amount REAL`);
              console.log("Added payment columns to reservations table");
            }
          });
          db.get(`SELECT COUNT(*) as count FROM pragma_table_info('reservations') WHERE name = 'status'`, (err, row) => {
            if (!err && row.count === 0) {
              // The status column doesn't exist, add it
              db.run(`ALTER TABLE reservations ADD COLUMN status TEXT DEFAULT 'pending'`);
              console.log("Added status column to reservations table");
            }
          });
        }
      });
    }
  });

  setTimeout(ensureCreatedAtColumn, 1000);

  setTimeout(() => {
    db.get(`PRAGMA table_info(users)`, (err, rows) => {
      if (err) {
        console.error('Error checking users table schema:', err);
        return;
      }
      
      db.get(`SELECT COUNT(*) as count FROM pragma_table_info('users') WHERE name = 'created_at'`, (err, row) => {
        if (err) {
          console.error('Error checking for created_at column in users:', err);
          return;
        }
        
        if (row.count === 0) {
          console.log('Adding created_at column to users table');
          
          db.run(`ALTER TABLE users ADD COLUMN created_at TEXT`, (err) => {
            if (err) {
              console.error('Error adding created_at column to users:', err);
            } else {
              console.log('Successfully added created_at column to users');
              
              const now = new Date().toISOString();
              db.run(`UPDATE users SET created_at = ? WHERE created_at IS NULL`, [now], (err) => {
                if (err) {
                  console.error('Error updating users created_at values:', err);
                } else {
                  console.log('Successfully updated users created_at values');
                }
              });
            }
          });
        }
      });
    });
  }, 1500);

  setTimeout(setupPaymentCleanupTask, 2000);
}

// Task-ul pentru curățare automată a rezervărilor cu plată nefinalizată
function setupPaymentCleanupTask() {
  console.log('Setting up automatic cleanup for pending payment reservations');
  
  // Executăm această funcție la fiecare 30 de minute
  setInterval(() => {
    const threeHoursAgo = new Date();
    threeHoursAgo.setHours(threeHoursAgo.getHours() - 3);
    const timestamp = threeHoursAgo.toISOString();
    
    console.log(`Running payment cleanup task - checking reservations older than ${timestamp}`);
    
    // Adjust query to handle TEXT format
    db.all(
      `SELECT * FROM reservations 
       WHERE status = 'pending_payment' 
       AND payment_status = 'pending' 
       AND created_at < ?`,
      [timestamp],
      (err, rows) => {
        if (err) {
          console.error('Error finding pending reservations:', err);
          return;
        }
        
        console.log(`Found ${rows.length} pending reservations to clean up`);
        
        // Ștergem aceste rezervări
        rows.forEach(reservation => {
          db.run(
            'DELETE FROM reservations WHERE id = ?',
            [reservation.id],
            function(err) {
              if (err) {
                console.error(`Error deleting expired reservation ID ${reservation.id}:`, err);
              } else {
                console.log(`Deleted expired reservation ID ${reservation.id}`);
              }
            }
          );
        });
      }
    );
  }, 30 * 60 * 1000); // 30 de minute
}

// API Routes
// Modificăm ruta pentru crearea comenzii PayPal fără rezervare pentru a crea rezervarea cu status "pending_payment"
app.post('/api/payment/paypal/create-order-pending', authenticateToken, async (req, res) => {
  try {
    const { amount, metadata } = req.body;
    
    if (!amount) {
      return res.status(400).json({ error: 'Amount is required' });
    }
    
    console.log(`Creating PayPal order with amount ${amount} and creating PROVISIONAL reservation`);
    
    // Extract reservation data from metadata
    const { field_id, field_name, date, start_time, end_time, client_name, client_phone } = metadata;
    
    // Verificăm disponibilitatea înainte de a crea rezervarea
    const availabilityCheck = await new Promise((resolve, reject) => {
      db.all(
        `SELECT * FROM reservations 
         WHERE field_id = ? AND date = ? AND 
         ((start_time <= ? AND end_time > ?) OR
          (start_time < ? AND end_time >= ?) OR
          (start_time >= ? AND end_time <= ?))`,
        [field_id, date, start_time, start_time, end_time, end_time, start_time, end_time],
        (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows.length === 0);
          }
        }
      );
    });
    
    if (!availabilityCheck) {
      return res.status(409).json({ error: 'Time slot is already booked' });
    }
    
    // Include the return URL
    const returnUrl = `${SERVER_URL}/paypal-return.html`;
    console.log(`PayPal return URL: ${returnUrl}`);
    
    // Creăm comanda PayPal
    const result = await createPayPalOrder(amount, 'pending', metadata, returnUrl);
    
    // Acum creăm rezervarea în baza de date cu status "pending_payment"
    const user_id = req.user.id;
    
    const insertResult = await new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO reservations (
          field_id, client_name, client_phone, date, start_time, end_time, 
          user_id, payment_status, payment_method, payment_intent_id, amount, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      // Add the current time in ISO format
      const now = new Date().toISOString();
      
      db.run(sql, [
        field_id, client_name, client_phone, date, start_time, end_time, 
        user_id, 'pending', 'paypal', result.orderId, amount, 'pending_payment', now
      ], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({
            id: this.lastID,
            success: true
          });
        }
      });
    });
    
    console.log(`Created provisional reservation ID ${insertResult.id} for PayPal order ${result.orderId}`);
    
    // Returnăm rezultatul cu ID-ul rezervării
    res.json({
      ...result,
      reservationId: insertResult.id
    });
  } catch (error) {
    console.error("Error creating PayPal order:", error);
    res.status(500).json({ error: 'Failed to create PayPal order: ' + error.message });
  }
});

// Modificăm capturarea plății PayPal pentru a actualiza statusul rezervării existente
app.post('/api/payment/paypal/capture', async (req, res) => {
  try {
    const { orderId } = req.body;
    
    if (!orderId) {
      return res.status(400).json({ error: 'Order ID is required' });
    }
    
    console.log(`Capturing PayPal payment for order ${orderId}`);
    
    // Verificăm dacă avem deja o rezervare asociată cu acest orderId
    const existingReservation = await new Promise((resolve, reject) => {
      db.get(
        'SELECT * FROM reservations WHERE payment_intent_id = ? AND payment_method = ?',
        [orderId, 'paypal'],
        (err, row) => {
          if (err) reject(err);
          else resolve(row);
        }
      );
    });
    
    if (!existingReservation) {
      return res.status(404).json({ 
        success: false, 
        error: 'No reservation found for this order ID' 
      });
    }
    
    console.log(`Found existing reservation ID ${existingReservation.id} for order ${orderId}`);
    
    // Verificăm dacă rezervarea este deja confirmată
    if (existingReservation.status === 'confirmed' && existingReservation.payment_status === 'completed') {
      console.log(`Reservation ${existingReservation.id} already confirmed and payment completed`);
      return res.json({
        success: true,
        reservationId: existingReservation.id,
        message: 'Payment already captured and reservation confirmed',
        alreadyProcessed: true
      });
    }
    
    // Încercăm să capturăm plata
    try {
      const captureResult = await capturePayPalPayment(orderId);
      
      if (captureResult.success) {
        // Actualizăm statusul rezervării la "confirmed" și payment_status la "completed"
        await new Promise((resolve, reject) => {
          db.run(
            'UPDATE reservations SET status = ?, payment_status = ? WHERE id = ?',
            ['confirmed', 'completed', existingReservation.id],
            function(err) {
              if (err) reject(err);
              else resolve(this.changes);
            }
          );
        });
        
        console.log(`Updated reservation ${existingReservation.id} status to confirmed`);
        
        res.json({
          success: true,
          transactionId: captureResult.transactionId,
          reservationId: existingReservation.id,
          details: captureResult.details
        });
      } else {
        res.status(400).json({ 
          success: false, 
          error: 'Failed to capture payment',
          reservationId: existingReservation.id
        });
      }
    } catch (captureError) {
      // Verificăm diferite tipuri de erori
      console.log('PayPal capture error details:', JSON.stringify(captureError, null, 2));
      
      if (captureError.details && Array.isArray(captureError.details)) {
        const orderNotApproved = captureError.details.some(d => 
          d.issue === 'ORDER_NOT_APPROVED' || 
          (d.description && d.description.includes('not yet approved'))
        );
        
        if (orderNotApproved) {
          console.log(`Order ${orderId} not yet approved by payer`);
          
          // Această eroare este normală când utilizatorul nu a aprobat încă plata
          // Nu ștergem rezervarea, dar marcăm că plata nu a fost făcută încă
          return res.status(400).json({
            success: false,
            error: 'Payment not yet approved by payer',
            code: 'ORDER_NOT_APPROVED',
            reservationId: existingReservation.id
          });
        }
      }
      
      // Verificare pentru ORDER_ALREADY_CAPTURED
      let isAlreadyCapturedError = false;
      
      if (captureError.message && captureError.message.includes('ORDER_ALREADY_CAPTURED')) {
        isAlreadyCapturedError = true;
      } else if (captureError.details) {
        if (Array.isArray(captureError.details)) {
          isAlreadyCapturedError = captureError.details.some(d => d && d.issue === 'ORDER_ALREADY_CAPTURED');
        } else if (typeof captureError.details === 'object') {
          isAlreadyCapturedError = captureError.details.issue === 'ORDER_ALREADY_CAPTURED';
        }
      }
      
      if (isAlreadyCapturedError) {
        console.log('Payment was already captured, updating reservation status');
        
        // Actualizăm statusul rezervării la "confirmed" și payment_status la "completed"
        await new Promise((resolve, reject) => {
          db.run(
            'UPDATE reservations SET status = ?, payment_status = ? WHERE id = ?',
            ['confirmed', 'completed', existingReservation.id],
            function(err) {
              if (err) reject(err);
              else resolve(this.changes);
            }
          );
        });
        
        res.json({
          success: true,
          reservationId: existingReservation.id,
          message: 'Payment was already captured, reservation confirmed',
          alreadyCaptured: true
        });
      } else {
        // Alte erori - nu ștergem rezervarea, ci marcăm plata ca eșuată
        // Administratorul trebuie să gestioneze manual aceste cazuri
        await new Promise((resolve, reject) => {
          db.run(
            'UPDATE reservations SET payment_status = ? WHERE id = ?',
            ['failed', existingReservation.id],
            function(err) {
              if (err) reject(err);
              else resolve(this.changes);
            }
          );
        });
        
        console.error("PayPal capture error:", captureError);
        res.status(500).json({ 
          error: 'Failed to capture PayPal payment: ' + (captureError.message || 'Unknown error'),
          details: captureError,
          reservationId: existingReservation.id
        });
      }
    }
  } catch (error) {
    console.error("Error in PayPal capture endpoint:", error);
    res.status(500).json({ error: 'Failed to process payment: ' + error.message });
  }
});

// Adăugăm rută pentru anularea rezervărilor cu plată neaprobată
app.delete('/api/reservations/:id/cancel-pending-payment', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Verificăm dacă utilizatorul are permisiunea să anuleze această rezervare
    const reservation = await new Promise((resolve, reject) => {
      db.get('SELECT * FROM reservations WHERE id = ?', [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    if (!reservation) {
      return res.status(404).json({ error: 'Reservation not found' });
    }
    
    // Verificăm permisiunile (utilizatorul propriu sau admin)
    if (reservation.user_id !== req.user.id && !req.user.isAdmin) {
      return res.status(403).json({ error: 'You do not have permission to cancel this reservation' });
    }
    
    // Verificăm că statusul de plată este pending sau failed
    if (!['pending', 'failed'].includes(reservation.payment_status)) {
      return res.status(400).json({ 
        error: 'Cannot cancel a reservation with completed payment. Please contact an administrator.'
      });
    }
    
    // Ștergem rezervarea
    await new Promise((resolve, reject) => {
      db.run('DELETE FROM reservations WHERE id = ?', [id], function(err) {
        if (err) reject(err);
        else resolve(this.changes);
      });
    });
    
    res.json({ 
      success: true, 
      message: 'Pending reservation cancelled successfully' 
    });
    
  } catch (error) {
    console.error('Error cancelling pending reservation:', error);
    res.status(500).json({ error: 'Failed to cancel reservation: ' + error.message });
  }
});

// Adăugăm rută pentru a verifica și obține detaliile rezervării din PayPal
app.get('/api/payment/paypal/reservation-status/:orderId', authenticateToken, async (req, res) => {
  try {
    const { orderId } = req.params;
    
    if (!orderId) {
      return res.status(400).json({ error: 'Order ID is required' });
    }
    
    // Căutăm rezervarea asociată cu acest orderId
    db.get(
      'SELECT * FROM reservations WHERE payment_intent_id = ? AND payment_method = ?',
      [orderId, 'paypal'],
      async (err, reservation) => {
        if (err) {
          return res.status(500).json({ error: 'Database error: ' + err.message });
        }
        
        if (!reservation) {
          return res.status(404).json({ error: 'No reservation found for this order ID' });
        }
        
        // Returnăm rezervarea și statusul ei
        res.json({
          reservation,
          paymentStatus: reservation.payment_status,
          reservationStatus: reservation.status
        });
      }
    );
  } catch (error) {
    console.error('Error checking PayPal reservation status:', error);
    res.status(500).json({ error: 'Failed to check reservation status: ' + error.message });
  }
});

// Modificăm secțiunea de pornire a serverului pentru a gestiona portul ocupat
const startServer = (port) => {
  const server = app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
  }).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} is already in use. Trying port ${port + 1}...`);
      startServer(port + 1);
    } else {
      console.error('Server error:', err);
    }
  });
};

// Pornește serverul cu funcția nouă
startServer(PORT);

// Modificăm și User registration pentru a adăuga created_at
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
      
      // Create user with created_at
      const now = new Date().toISOString();
      
      db.run(
        'INSERT INTO users (name, email, password, phone, created_at) VALUES (?, ?, ?, ?, ?)',
        [name, email, hashedPassword, phone || null, now],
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