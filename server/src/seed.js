import { db } from './db/db.js';

export async function seedDatabase() {
  try {
    const existingUsers = await db.find('users');
    if (existingUsers.length > 0) {
      console.log('[Seed] Database already contains records. Skipping seed.');
      return;
    }

    // Demo accounts and default passwords (password123) have been permanently disabled.
    // Administrators and students register through standard verified authentication.
    console.log('[Seed] Demo user seeding is disabled.');
  } catch (err) {
    console.error('[Seed] Error during seed check:', err);
  }
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  db.init()
    .then(() => seedDatabase())
    .then(() => db.close())
    .catch((err) => {
      console.error('[Seed] Fatal error:', err);
      process.exit(1);
    });
}
