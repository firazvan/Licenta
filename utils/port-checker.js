const net = require('net');

/**
 * Check if a port is in use
 * @param {number} port - The port to check
 * @returns {Promise<boolean>} - True if port is available, false if in use
 */
function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close();
      resolve(true);
    });
    server.listen(port);
  });
}

/**
 * Find an available port starting from the provided port
 * @param {number} startPort - The port to start checking from
 * @param {number} maxTries - Maximum number of ports to check
 * @returns {Promise<number>} - Returns an available port or -1 if none found
 */
async function findAvailablePort(startPort = 3000, maxTries = 10) {
  for (let i = 0; i < maxTries; i++) {
    const port = startPort + i;
    const available = await isPortAvailable(port);
    if (available) {
      return port;
    }
  }
  return -1; // No port found
}

module.exports = {
  isPortAvailable,
  findAvailablePort
};

// If called directly from command line
if (require.main === module) {
  const port = parseInt(process.argv[2]) || 3000;
  findAvailablePort(port)
    .then(availablePort => {
      console.log(`Available port: ${availablePort}`);
      process.exit(0);
    })
    .catch(err => {
      console.error('Error finding available port:', err);
      process.exit(1);
    });
}
