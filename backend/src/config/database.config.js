const mysql = require('mysql2/promise');
const config = require('./index');

const db = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.name,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '+07:00',
  // Kolom DATE dikembalikan apa adanya (YYYY-MM-DD). Tanpa ini mysql2 mengubahnya menjadi
  // Date tengah malam WIB, yang saat diserialisasi ke JSON (UTC) mundur 1 hari.
  dateStrings: ['DATE'],
});

async function testConnection(pool, label, dbName, host) {
  try {
    const conn = await pool.getConnection();
    console.log(`[db] connected to ${label}: ${dbName}@${host}`);
    conn.release();
  } catch (err) {
    console.error(`[db] ${label} connection failed: ${dbName}@${host}`);
    console.error(`[db] error: ${err.message}`);
    process.exit(1);
  }
}

testConnection(db, config.app.slug, config.db.name, config.db.host);

module.exports = { db };