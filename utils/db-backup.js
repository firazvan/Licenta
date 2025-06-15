const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// Cale către fișierul bazei de date (ajustează după nevoi)
const DB_PATH = path.resolve(__dirname, '../backend/database.db');

/**
 * Creează o copie de backup a bazei de date SQLite
 */
function backupDatabase() {
  try {
    // Verifică dacă fișierul bazei de date există
    if (!fs.existsSync(DB_PATH)) {
      console.error(`Eroare: Baza de date nu a fost găsită la ${DB_PATH}`);
      return false;
    }

    // Creează un director pentru backup dacă nu există
    const backupDir = path.resolve(__dirname, '../backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
      console.log(`Director backup creat: ${backupDir}`);
    }

    // Generează nume de fișier cu timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFilename = `database-${timestamp}.db`;
    const backupPath = path.join(backupDir, backupFilename);

    // Fă o copie a bazei de date
    fs.copyFileSync(DB_PATH, backupPath);
    
    // Verifică dacă copia s-a creat cu succes
    if (fs.existsSync(backupPath)) {
      const originalSize = fs.statSync(DB_PATH).size;
      const backupSize = fs.statSync(backupPath).size;
      
      console.log(`Backup creat cu succes: ${backupPath}`);
      console.log(`Dimensiune fișier original: ${(originalSize / 1024).toFixed(2)} KB`);
      console.log(`Dimensiune fișier backup: ${(backupSize / 1024).toFixed(2)} KB`);
      
      return backupPath;
    } else {
      console.error('Eroare: Nu s-a putut verifica fișierul de backup');
      return false;
    }
  } catch (error) {
    console.error(`Eroare la crearea backup-ului: ${error.message}`);
    return false;
  }
}

// Rulează backup-ul când scriptul este executat direct
if (require.main === module) {
  console.log('Se începe crearea backup-ului pentru baza de date...');
  const result = backupDatabase();
  
  if (result) {
    console.log('Backup încheiat cu succes.');
  } else {
    console.error('Backup eșuat.');
    process.exit(1);
  }
}

module.exports = { backupDatabase };
