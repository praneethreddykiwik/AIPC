import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './config.ts';
// Clears the built-in demo database and its sample documents. It never touches your own PostgreSQL server.
if (config.databaseUrl || !config.demo) { console.error('Reset works only for the built-in demo database.'); process.exit(1) }
for (const d of ['pg', 'private', 'photos']) rmSync(join(config.dataDir, d), { recursive: true, force: true });
console.log('Demo data cleared. Start the site to add fresh samples.');
