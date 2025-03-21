const path = require('path');

// Database configuration
const dbConfig = {
  // Use an absolute path to the database file
  path: path.resolve(__dirname, 'database.db'),
};

// Export configuration
module.exports = {
  dbConfig,
};
