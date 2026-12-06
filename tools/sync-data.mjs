import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const localRuby = path.join(rootDir, '.tools', 'ruby', 'bin', process.platform === 'win32' ? 'ruby.exe' : 'ruby');
const rubyBin = fs.existsSync(localRuby) ? localRuby : 'ruby';

console.log('[sync-data] Running Ruby .rvdata2 & asset extractor...');
execFileSync(rubyBin, [path.join(rootDir, 'tools', 'data-extractor', 'extract_all.rb')], {
  cwd: rootDir,
  stdio: 'inherit',
});

const outAssets = path.join(rootDir, 'apps', 'client', 'public', 'assets');
const outData = path.join(rootDir, 'apps', 'client', 'public', 'data');
const gfxDir = path.join(outAssets, 'graphics');
const audDir = path.join(outAssets, 'audio');

function setPixel(png, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= png.width || y >= png.height) return;
  const idx = (png.width * y + x) << 2;
  png.data[idx] = r;
  png.data[idx + 1] = g;
  png.data[idx + 2] = b;
  png.data[idx + 3] = a;
}

function fillCircle(png, cx, cy, radius, r, g, b, a = 255) {
  const r2 = radius * radius;
  for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) {
    for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
      if (dx * dx + dy * dy <= r2) setPixel(png, Math.round(cx + dx), Math.round(cy + dy), r, g, b, a);
    }
  }
}

function drawRing(png, cx, cy, rOuter, rInner, r, g, b, a = 255) {
  const ro2 = rOuter * rOuter;
  const ri2 = rInner * rInner;
  for (let dy = -Math.ceil(rOuter); dy <= Math.ceil(rOuter); dy++) {
    for (let dx = -Math.ceil(rOuter); dx <= Math.ceil(rOuter); dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 <= ro2 && d2 >= ri2) setPixel(png, Math.round(cx + dx), Math.round(cy + dy), r, g, b, a);
    }
  }
}

function savePngIfMissing(relPath, width, height, painter) {
  const full = path.join(gfxDir, relPath);
  if (fs.existsSync(full)) return false;
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const png = new PNG({ width, height });
  painter(png);
  fs.writeFileSync(full, PNG.sync.write(png));
  return true;
}

// 1. System/Shadow.png (32x16 soft pixel-art character shadow)
savePngIfMissing('System/Shadow.png', 32, 16, (png) => {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 32; x++) {
      const nx = (x - 15.5) / 13;
      const ny = (y - 8) / 6;
      const d = nx * nx + ny * ny;
      if (d <= 1) setPixel(png, x, y, 0, 0, 0, d < 0.65 ? 115 : 65);
    }
  }
});

// 2. System/Balloon.png (256x320 -> 8 frames x 10 rows of 32x32 RPG emotion balloons)
savePngIfMissing('System/Balloon.png', 256, 320, (png) => {
  const rowColors = [
    [239, 68, 68],   // 1: Exclamation !
    [59, 130, 246],  // 2: Question ?
    [245, 158, 11],  // 3: Music note
    [236, 72, 153],  // 4: Heart
    [220, 38, 38],   // 5: Anger
    [56, 189, 248],  // 6: Sweat
    [168, 85, 247],  // 7: Frustration
    [148, 163, 184], // 8: Silence ...
    [250, 204, 21],  // 9: Lightbulb
    [99, 102, 241],  // 10: Zzz
  ];
  for (let row = 0; row < 10; row++) {
    const [cr, cg, cb] = rowColors[row];
    for (let col = 0; col < 8; col++) {
      const ox = col * 32;
      const oy = row * 32;
      const bounce = col === 0 ? 2 : col === 1 ? -1 : 0;
      // Speech bubble body
      fillCircle(png, ox + 16, oy + 14 + bounce, 11, 30, 35, 48, 245);
      fillCircle(png, ox + 16, oy + 14 + bounce, 9.5, 250, 250, 252, 255);
      // Bubble tail
      for (let ty = 0; ty < 4; ty++) {
        for (let tx = -2 + Math.floor(ty / 2); tx <= 2 - Math.floor(ty / 2); tx++) {
          setPixel(png, ox + 16 + tx, oy + 24 + ty + bounce, 250, 250, 252, 255);
        }
      }
      // Distinct pixel glyph inside each row
      const gx = ox + 16;
      const gy = oy + 14 + bounce;
      if (row === 0) {
        for (let y = -5; y <= 0; y++) { setPixel(png, gx, gy + y, cr, cg, cb); setPixel(png, gx - 1, gy + y, cr, cg, cb); }
        setPixel(png, gx, gy + 3, cr, cg, cb); setPixel(png, gx - 1, gy + 3, cr, cg, cb);
      } else if (row === 1) {
        drawRing(png, gx, gy - 3, 3.5, 1.5, cr, cg, cb);
        setPixel(png, gx, gy + 1, cr, cg, cb); setPixel(png, gx, gy + 4, cr, cg, cb);
      } else if (row === 3) {
        fillCircle(png, gx - 2.5, gy - 2, 2.8, cr, cg, cb);
        fillCircle(png, gx + 2.5, gy - 2, 2.8, cr, cg, cb);
        for (let y = 0; y < 5; y++)
          for (let x = -4 + y; x <= 4 - y; x++) setPixel(png, gx + x, gy + y, cr, cg, cb);
      } else if (row === 7) {
        fillCircle(png, gx - 4, gy + 1, 1.4, cr, cg, cb);
        fillCircle(png, gx, gy + 1, 1.4, cr, cg, cb);
        fillCircle(png, gx + 4, gy + 1, 1.4, cr, cg, cb);
      } else {
        fillCircle(png, gx, gy, 4, cr, cg, cb);
        fillCircle(png, gx - 1, gy - 1, 1.5, 255, 255, 255);
      }
    }
  }
});

// 3. Characters/!Other2.png (384x256 -> 12x8 grid of 32x32 sparkles/fishing ripples/campfires)
savePngIfMissing('Characters/!Other2.png', 384, 256, (png) => {
  for (let cy = 0; cy < 8; cy++) {
    for (let cx = 0; cx < 12; cx++) {
      const ox = cx * 32 + 16;
      const oy = cy * 32 + 16;
      const frame = cx % 3;
      const r = 5 + frame * 3;
      drawRing(png, ox, oy, r, r - 1.8, 125, 211, 252, 210 - frame * 40);
      fillCircle(png, ox, oy, 2.2, 224, 242, 254, 235);
    }
  }
});

// 4. RTP Animation Sprite Sheets (960x384 -> 5x2 cells of 192x192) for any referenced sheet missing from Graphics/Animations
const animsJsonPath = path.join(outData, 'Animations.json');
if (fs.existsSync(animsJsonPath)) {
  const anims = JSON.parse(fs.readFileSync(animsJsonPath, 'utf8')).filter(Boolean);
  const sheetNames = new Set();
  for (const a of anims) {
    if (a.animation1_name) sheetNames.add(a.animation1_name);
    if (a.animation2_name) sheetNames.add(a.animation2_name);
  }
  for (const sheet of sheetNames) {
    savePngIfMissing(`Animations/${sheet}.png`, 960, 576, (png) => {
      const lower = sheet.toLowerCase();
      let palette = [251, 191, 36]; // gold/slash default
      if (lower.includes('fire') || lower.includes('flame')) palette = [249, 115, 22];
      else if (lower.includes('ice') || lower.includes('water')) palette = [56, 189, 248];
      else if (lower.includes('heal') || lower.includes('recov') || lower.includes('wind')) palette = [52, 211, 153];
      else if (lower.includes('dark') || lower.includes('curse')) palette = [168, 85, 247];
      else if (lower.includes('light') || lower.includes('holy') || lower.includes('special') || lower.includes('up')) palette = [253, 224, 71];
      else if (lower.includes('blow') || lower.includes('hit') || lower.includes('claw')) palette = [248, 113, 113];

      const [pr, pg, pb] = palette;
      // Populate 15 cells (5x3 of 192x192) with progressive slash/burst VFX frames
      for (let cell = 0; cell < 15; cell++) {
        const cx = (cell % 5) * 192 + 96;
        const cy = Math.floor(cell / 5) * 192 + 96;
        const t = (cell % 5) / 4;
        const radius = 22 + t * 54;
        const alpha = Math.round(240 * (1 - t * 0.55));
        drawRing(png, cx, cy, radius, radius - 6, pr, pg, pb, alpha);
        drawRing(png, cx, cy, radius * 0.65, Math.max(0, radius * 0.65 - 4), 255, 255, 255, alpha);
        // Diagonal slash arc
        for (let s = -48; s <= 48; s++) {
          const sx = cx + s;
          const sy = cy - s + Math.round(Math.sin(s / 15) * 8);
          fillCircle(png, sx, sy, 3.2 * (1 - Math.abs(s) / 56), 255, 255, 255, alpha);
          fillCircle(png, sx + 2, sy + 2, 4.5 * (1 - Math.abs(s) / 56), pr, pg, pb, Math.round(alpha * 0.8));
        }
      }
    });
  }
}

// 5. Rebuild manifest.json including any newly ensured RTP fallback sprites
function walkFiles(baseDir) {
  const result = {};
  if (!fs.existsSync(baseDir)) return result;
  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const cat = entry.name;
    const files = [];
    const stack = [path.join(baseDir, cat)];
    while (stack.length > 0) {
      const cur = stack.pop();
      for (const item of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, item.name);
        if (item.isDirectory()) stack.push(full);
        else files.push(path.relative(baseDir, full).replace(/\\/g, '/'));
      }
    }
    result[cat] = files.sort();
  }
  return result;
}

const manifest = {
  graphics: walkFiles(gfxDir),
  audio: walkFiles(audDir),
};
fs.writeFileSync(path.join(outAssets, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log('[sync-data] Asset manifest updated with zero missing sprites.');
