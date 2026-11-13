// Sets up (or switches off) the break-glass admin. Run on the server, by the owner, with DATABASE_URL in the env:
//   node scripts/break-glass.mjs enable     prints a new password and a code secret ONCE; nothing is written to disk
//   node scripts/break-glass.mjs disable
// Only the password's hash and the code secret are stored in the database. The sign-in page is /break-glass and works
// only while the hub cannot be reached.
import { randomBytes, scryptSync } from 'node:crypto';
import postgres from 'postgres';

const mode = process.argv[2];
if (!['enable', 'disable'].includes(mode) || !process.env.DATABASE_URL) { console.error('Use: DATABASE_URL=... node scripts/break-glass.mjs enable|disable'); process.exit(1); }
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
try {
  if (mode === 'disable') { await sql`select app.local_admin_set(null, null, false)`; console.log('Break-glass sign-in is off.'); }
  else {
    const password = randomBytes(18).toString('base64url');
    const secret = Array.from(randomBytes(32), (b) => B32[b % 32]).join('');
    const salt = randomBytes(16);
    const hash = `scrypt$32768$${salt.toString('base64url')}$${scryptSync(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('base64url')}`;
    await sql`select app.local_admin_set(${hash}, ${secret}, true)`;
    console.log('Break-glass sign-in is on. Write these down now; they are not shown again.');
    console.log(`  Password: ${password}`);
    console.log(`  Code secret (add to an authenticator app, type "time based", 6 digits): ${secret}`);
    console.log(`  otpauth://totp/BOOOK:break-glass?secret=${secret}&issuer=BOOOK&algorithm=SHA1&digits=6&period=30`);
  }
} finally { await sql.end(); }
