// Starts the self-contained Node server built by `next build` (output: standalone): copies the static files beside it
// (Next leaves that to the host) and runs it. PORT and HOSTNAME as usual. Used by the container and by the smoke test.
import { cpSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.next', 'standalone');
if (!existsSync(join(out, 'server.js'))) { console.error('Build first: npm run build'); process.exit(1); }
cpSync(join(root, '.next', 'static'), join(out, '.next', 'static'), { recursive: true });
if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), join(out, 'public'), { recursive: true });
const child = spawn(process.execPath, [join(out, 'server.js')], { stdio: 'inherit', env: { ...process.env, PORT: process.env.PORT ?? '3106', HOSTNAME: process.env.HOSTNAME ?? '0.0.0.0' } });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code) => process.exit(code ?? 0));
