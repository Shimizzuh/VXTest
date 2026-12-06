import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const localRuby = path.join(rootDir, '.tools', 'ruby', 'bin', process.platform === 'win32' ? 'ruby.exe' : 'ruby');
const rubyBin = fs.existsSync(localRuby) ? localRuby : 'ruby';

const serverDir = path.join(rootDir, 'Server');
const child = spawn(rubyBin, ['Scripts/main.rb'], {
  cwd: serverDir,
  stdio: 'inherit',
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
