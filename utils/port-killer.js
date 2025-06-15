const { exec } = require('child_process');

// Determină comanda în funcție de sistemul de operare
const isWindows = process.platform === 'win32';

/**
 * Eliberează un port prin oprirea procesului care îl folosește
 * @param {number} port - Portul care trebuie eliberat
 */
function freePort(port) {
  console.log(`Încercare de eliberare a portului ${port}...`);
  
  if (isWindows) {
    // Comanda pentru Windows
    const findCommand = `netstat -ano | findstr :${port}`;
    exec(findCommand, (error, stdout, stderr) => {
      if (error) {
        console.error(`Eroare la găsirea procesului: ${error.message}`);
        return;
      }
      
      if (stderr) {
        console.error(`Stderr: ${stderr}`);
        return;
      }
      
      const lines = stdout.trim().split('\n');
      if (lines.length > 0) {
        // Extractă PID-ul din ultima linie (ar trebui să fie ultima coloană)
        const lastLine = lines[0];
        const pidMatch = lastLine.match(/(\d+)$/);
        
        if (pidMatch && pidMatch[1]) {
          const pid = pidMatch[1];
          console.log(`Procesul cu PID ${pid} utilizează portul ${port}. Se încearcă oprirea...`);
          
          // Oprește procesul
          exec(`taskkill /PID ${pid} /F`, (err, stdout, stderr) => {
            if (err) {
              console.error(`Nu s-a putut opri procesul: ${err.message}`);
              return;
            }
            console.log(`Procesul a fost oprit cu succes. Portul ${port} este acum liber.`);
          });
        }
      } else {
        console.log(`Nu s-a găsit niciun proces care să utilizeze portul ${port}.`);
      }
    });
  } else {
    // Comanda pentru Linux/macOS
    const findCommand = `lsof -i :${port} -t`;
    exec(findCommand, (error, stdout, stderr) => {
      if (error && error.code !== 1) {
        console.error(`Eroare la găsirea procesului: ${error.message}`);
        return;
      }
      
      const pid = stdout.trim();
      if (pid) {
        console.log(`Procesul cu PID ${pid} utilizează portul ${port}. Se încearcă oprirea...`);
        
        // Oprește procesul
        exec(`kill -9 ${pid}`, (err, stdout, stderr) => {
          if (err) {
            console.error(`Nu s-a putut opri procesul: ${err.message}`);
            return;
          }
          console.log(`Procesul a fost oprit cu succes. Portul ${port} este acum liber.`);
        });
      } else {
        console.log(`Nu s-a găsit niciun proces care să utilizeze portul ${port}.`);
      }
    });
  }
}

// Portul pe care vrei să-l eliberezi
const port = process.argv[2] || 3000;
freePort(port);

module.exports = { freePort };
