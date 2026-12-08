import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// JSON Server's development watcher can reload an older file during related API
// writes. Disable that watcher; API changes still persist normally to db.json.
// Stop this server before editing/seeding db.json manually, then restart it.
const cli = fileURLToPath(new URL('../node_modules/json-server/lib/bin.js', import.meta.url));
const args = process.argv.slice(2);
const child = spawn(process.execPath, [cli, ...(args.length ? args : ['db.json', '--port', '3000'])], {
  stdio: 'inherit', windowsHide: true, env: { ...process.env, NODE_ENV: 'production' },
});
child.on('error', error => { console.error('Unable to start JSON Server:', error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 0; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
