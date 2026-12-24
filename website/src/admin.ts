import { openDb, type Db } from './db.ts';
import { isEmail } from './web.ts';

/** Makes the first admin. After that, they give roles on the site, where every change is recorded. */
export async function firstAdmin(db: Db, email: string, name: string) {
  if (!isEmail(email) || !name) throw new Error('Use it like this: npm run first-admin -- name@example.com "Full Name"');
  await db.tx(async t => {
    if (await t.one(`SELECT 1 FROM live_grants WHERE role='admin'`)) throw new Error('There is already an admin. They can give roles under People and roles.');
    const u = await t.one(`INSERT INTO users(email,name) VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET name=excluded.name RETURNING id`, [email.toLowerCase(), name]);
    await t.q(`INSERT INTO grants(user_id,role) VALUES($1,'admin')`, [u!.id]);
    await t.q(`INSERT INTO audit(actor_id,action,target,reason) VALUES(NULL,'gave role',$1,'First admin, set up from the server')`, ['Admin to ' + name]);
  });
}
if (import.meta.main) {
  const db = await openDb();
  try { await firstAdmin(db, process.argv[2] ?? '', process.argv[3] ?? ''); console.log('Done. They can now sign in with an email code.') } catch (e: any) { console.error(e.message); process.exitCode = 1 } finally { await db.close() }
}
