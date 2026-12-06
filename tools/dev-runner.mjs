import { execSync, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const shouldOpenBrowser = process.argv.includes('--open');

function freeStalePortsWin32(ports) {
  if (!isWin) return;
  try {
    const out = execSync('netstat -ano -p tcp', { encoding: 'utf8' });
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      if (!line.includes('LISTENING')) continue;
      const parts = line.trim().split(/\s+/);
      const localAddr = parts[1] || '';
      const pid = Number(parts[4]);
      if (!pid || pid === process.pid) continue;
      for (const port of ports) {
        if (localAddr.endsWith(`:${port}`)) {
          pids.add(pid);
        }
      }
    }
    for (const pid of pids) {
      try {
        execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' });
      } catch {}
    }
  } catch {}
}

freeStalePortsWin32([5000, 5001, 5173]);

const procs = [];
let shuttingDown = false;

function launch(tag, color, cmd, args, opts = {}) {
  const spawnCmd = isWin && cmd.endsWith('.cmd') ? 'cmd.exe' : cmd;
  const spawnArgs = isWin && cmd.endsWith('.cmd') ? ['/d', '/s', '/c', cmd, ...args] : args;

  const p = spawn(spawnCmd, spawnArgs, {
    cwd: opts.cwd || rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  procs.push(p);
  const prefix = `\x1b[${color}m[${tag}]\x1b[0m `;
  p.stdout.on('data', (d) => {
    for (const line of d.toString().split(/\r?\n/)) {
      if (line.trim()) process.stdout.write(prefix + line + '\n');
    }
  });
  p.stderr.on('data', (d) => {
    for (const line of d.toString().split(/\r?\n/)) {
      if (line.trim()) process.stderr.write(prefix + line + '\n');
    }
  });
  p.on('exit', (code) => {
    console.log(`${prefix}Encerrado (código ${code})`);
    if (!shuttingDown && opts.restartOnCrash) {
      console.log(`${prefix}Reiniciando automaticamente em 1s...`);
      setTimeout(() => {
        if (!shuttingDown) launch(tag, color, cmd, args, opts);
      }, 1000);
    }
  });
  return p;
}

console.log('==================================================================');
console.log('  VXA-OS v2.1.6 MODERN CROSS-PLATFORM FULL STACK');
console.log('  • Servidor Ruby EventMachine : TCP 127.0.0.1:5000');
console.log('  • Gateway WebSocket Bridge   : WS  ws://localhost:5001');
console.log('  • Cliente Moderno Web/PWA    : URL http://localhost:5173');
console.log('==================================================================');

launch('SERVIDOR', '35', process.execPath, ['tools/run-ruby-server.mjs'], {
  restartOnCrash: true,
});

const npmBin = isWin ? 'npm.cmd' : 'npm';
setTimeout(() => {
  launch('WS-BRIDGE', '36', npmBin, ['--workspace', '@vxaos/ws-bridge', 'run', 'dev']);
  launch('CLIENTE', '32', npmBin, ['--workspace', '@vxaos/client', 'run', 'dev']);
}, 700);

if (shouldOpenBrowser) {
  (async () => {
    for (let attempt = 0; attempt < 40; attempt++) {
      await new Promise((r) => setTimeout(r, 500));
      try {
        const [clientRes, bridgeRes] = await Promise.all([
          fetch('http://127.0.0.1:5173'),
          fetch('http://127.0.0.1:5001/health'),
        ]);
        if (clientRes.ok && bridgeRes.ok) {
          const health = await bridgeRes.json();
          if (health.online) {
            console.log(
              '\x1b[33m[LAUNCHER]\x1b[0m Servidor + Bridge + Cliente prontos! Abrindo http://localhost:5173 ...',
            );
            if (isWin) {
              spawn('cmd.exe', ['/c', 'start', '', 'http://localhost:5173'], {
                detached: true,
                stdio: 'ignore',
              }).unref();
            }
            return;
          }
        }
      } catch {}
    }
  })();
}

function shutdown() {
  shuttingDown = true;
  for (const p of procs) {
    try {
      if (isWin && p.pid) {
        execSync(`taskkill /F /T /PID ${p.pid}`, { stdio: 'ignore' });
      } else {
        p.kill();
      }
    } catch {}
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
