const app    = require('./app');
const config = require('./config');
const { runMigrations } = require('../scripts/migrate');

async function start() {
  // Terapkan migration yang belum jalan sebelum menerima request,
  // supaya kolom/tabel baru (mis. period_year) selalu tersedia.
  await runMigrations();

  app.listen(config.app.port, () => {
    console.log(`[${config.app.name}] running on port ${config.app.port} (${config.app.env})`);

    if (config.app.env === 'development' && config.dev.authEnabled) {
      console.log(`[${config.app.name}] DEV_AUTH_ENABLED — auto-login as: ${config.dev.authUsername}`);
    }
  });
}

start().catch((error) => {
  console.error(`[${config.app.name}] gagal start: ${error.message}`);
  process.exit(1);
});
