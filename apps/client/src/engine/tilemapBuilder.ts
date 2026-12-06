import { GameData } from '../data/gameData';
import type { RpgMap, RpgTileset } from '../data/types';
import {
  FLOOR_AUTOTILE_TABLE,
  isTileA1,
  isTileA2,
  isTileA3,
  isTileA4,
  isTileA5,
  TILE_ID_A1,
  TILE_ID_A2,
  TILE_ID_A3,
  TILE_ID_A4,
  TILE_ID_A5,
  WALL_AUTOTILE_TABLE,
  WATERFALL_AUTOTILE_TABLE,
} from './autotileTables';

export interface BuiltMapLayers {
  widthPx: number;
  heightPx: number;
  lowerFrames: HTMLCanvasElement[]; // 3 frames for A1 water animation + static lower layers
  upperCanvas: HTMLCanvasElement;   // Star-priority (*) tiles drawn ABOVE characters
  isPassable: (x: number, y: number, d: number) => boolean;
  isBush: (x: number, y: number) => boolean;
  isCounter: (x: number, y: number) => boolean;
}

const imageCache = new Map<string, HTMLImageElement | null>();

async function loadSheet(name: string): Promise<HTMLImageElement | null> {
  if (!name) return null;
  const url = GameData.resolveGraphic('Tilesets', name);
  if (!url) return null;
  if (imageCache.has(url)) return imageCache.get(url)!;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => {
      imageCache.set(url, null);
      resolve(null);
    };
    img.src = url;
  });
}

function drawSingleTile(
  ctx: CanvasRenderingContext2D,
  sheets: Array<HTMLImageElement | null>,
  tileId: number,
  dx: number,
  dy: number,
  animFrame: number,
): void {
  if (tileId <= 0) return;

  if (isTileA1(tileId)) {
    const img = sheets[0];
    if (!img) return;
    const kind = Math.floor((tileId - TILE_ID_A1) / 48);
    const shape = (tileId - TILE_ID_A1) % 48;

    let tx = 0;
    let ty = 0;
    let isWaterfall = false;

    switch (kind) {
      case 0:
        tx = animFrame;
        ty = 0;
        break;
      case 1:
        tx = animFrame;
        ty = 1;
        break;
      case 2:
        tx = 3;
        ty = 0;
        break;
      case 3:
        tx = 3;
        ty = 1;
        break;
      default: {
        const k = kind - 4;
        tx = 4 * (Math.floor(k / 2) % 2);
        ty = Math.floor(k / 4) * 2 + (Math.floor(k / 2) >= 2 ? 0 : 0);
        // Exact VX Ace A1 mapping for kinds 4..15:
        // 4,5 -> right row 0; 6,7 -> right row 1; 8,9 -> left row 2; 10,11 -> left row 3; 12,13 -> right row 2; 14,15 -> right row 3
        const rightHalf = kind === 4 || kind === 5 || kind === 6 || kind === 7 || kind >= 12;
        const baseCol = rightHalf ? 4 : 0;
        if (kind === 4 || kind === 5) ty = 0;
        else if (kind === 6 || kind === 7) ty = 1;
        else if (kind === 8 || kind === 9 || kind === 12 || kind === 13) ty = 2;
        else ty = 3;

        if (kind % 2 === 1) {
          isWaterfall = true;
          tx = baseCol + 3;
        } else {
          tx = baseCol + animFrame;
        }
        break;
      }
    }

    if (isWaterfall) {
      const table = WATERFALL_AUTOTILE_TABLE[shape % 4] ?? WATERFALL_AUTOTILE_TABLE[0];
      const bx = tx * 64;
      const by = ty * 96 + animFrame * 32;
      for (let i = 0; i < 4; i++) {
        const [qx, qy] = table[i];
        ctx.drawImage(
          img,
          bx + qx * 16,
          by + qy * 16,
          16,
          16,
          dx + (i % 2) * 16,
          dy + Math.floor(i / 2) * 16,
          16,
          16,
        );
      }
    } else {
      const table = FLOOR_AUTOTILE_TABLE[shape] ?? FLOOR_AUTOTILE_TABLE[0];
      const bx = tx * 64;
      const by = ty * 96;
      for (let i = 0; i < 4; i++) {
        const [qx, qy] = table[i];
        ctx.drawImage(
          img,
          bx + qx * 16,
          by + qy * 16,
          16,
          16,
          dx + (i % 2) * 16,
          dy + Math.floor(i / 2) * 16,
          16,
          16,
        );
      }
    }
    return;
  }

  if (isTileA2(tileId)) {
    const img = sheets[1];
    if (!img) return;
    const kind = Math.floor((tileId - TILE_ID_A2) / 48);
    const shape = (tileId - TILE_ID_A2) % 48;
    const bx = (kind % 8) * 64;
    const by = Math.floor(kind / 8) * 96;
    const table = FLOOR_AUTOTILE_TABLE[shape] ?? FLOOR_AUTOTILE_TABLE[0];
    for (let i = 0; i < 4; i++) {
      const [qx, qy] = table[i];
      ctx.drawImage(
        img,
        bx + qx * 16,
        by + qy * 16,
        16,
        16,
        dx + (i % 2) * 16,
        dy + Math.floor(i / 2) * 16,
        16,
        16,
      );
    }
    return;
  }

  if (isTileA3(tileId)) {
    const img = sheets[2];
    if (!img) return;
    const kind = Math.floor((tileId - TILE_ID_A3) / 48);
    const shape = (tileId - TILE_ID_A3) % 16;
    const bx = (kind % 8) * 64;
    const by = Math.floor(kind / 8) * 64;
    const table = WALL_AUTOTILE_TABLE[shape] ?? WALL_AUTOTILE_TABLE[0];
    for (let i = 0; i < 4; i++) {
      const [qx, qy] = table[i];
      ctx.drawImage(
        img,
        bx + qx * 16,
        by + qy * 16,
        16,
        16,
        dx + (i % 2) * 16,
        dy + Math.floor(i / 2) * 16,
        16,
        16,
      );
    }
    return;
  }

  if (isTileA4(tileId)) {
    const img = sheets[3];
    if (!img) return;
    const kind = Math.floor((tileId - TILE_ID_A4) / 48);
    const shape = (tileId - TILE_ID_A4) % 48;
    const tx = kind % 8;
    const ty = Math.floor(kind / 8);
    const bx = tx * 64;
    const by = Math.floor(ty / 2) * 160 + (ty % 2 === 1 ? 96 : 0);
    const table =
      ty % 2 === 1
        ? WALL_AUTOTILE_TABLE[shape % 16] ?? WALL_AUTOTILE_TABLE[0]
        : FLOOR_AUTOTILE_TABLE[shape] ?? FLOOR_AUTOTILE_TABLE[0];
    for (let i = 0; i < 4; i++) {
      const [qx, qy] = table[i];
      ctx.drawImage(
        img,
        bx + qx * 16,
        by + qy * 16,
        16,
        16,
        dx + (i % 2) * 16,
        dy + Math.floor(i / 2) * 16,
        16,
        16,
      );
    }
    return;
  }

  if (isTileA5(tileId)) {
    const img = sheets[4];
    if (!img) return;
    const subId = tileId - TILE_ID_A5;
    const sx = (subId % 8) * 32;
    const sy = Math.floor(subId / 8) * 32;
    ctx.drawImage(img, sx, sy, 32, 32, dx, dy, 32, 32);
    return;
  }

  // B, C, D, E normal tiles (0..1023)
  const setNumber = 5 + Math.floor(tileId / 256);
  const img = sheets[setNumber];
  if (!img) return;
  const subId = tileId % 256;
  const sx = (Math.floor(subId / 128) * 8 + (subId % 8)) * 32;
  const sy = (Math.floor((subId % 128) / 8)) * 32;
  ctx.drawImage(img, sx, sy, 32, 32, dx, dy, 32, 32);
}

export async function buildMapLayers(map: RpgMap): Promise<BuiltMapLayers> {
  const tileset: RpgTileset | null = GameData.tilesets[map.tileset_id] ?? GameData.tilesets[1];
  const sheets = await Promise.all(
    (tileset?.tileset_names ?? []).map((name) => loadSheet(name)),
  );

  const widthPx = map.width * 32;
  const heightPx = map.height * 32;

  const getFlag = (tileId: number): number => {
    if (!tileset) return 0;
    const raw = tileset.flags.data[tileId] ?? 0;
    return raw & 0xffff;
  };

  const getTile = (x: number, y: number, z: number): number =>
    GameData.readTable(map.data, x, y, z);

  // Build static base lower canvas (non-A1 lower tiles + shadows) + upper star canvas
  const staticLower = document.createElement('canvas');
  staticLower.width = widthPx;
  staticLower.height = heightPx;
  const staticLowerCtx = staticLower.getContext('2d')!;
  staticLowerCtx.imageSmoothingEnabled = false;

  const upperCanvas = document.createElement('canvas');
  upperCanvas.width = widthPx;
  upperCanvas.height = heightPx;
  const upperCtx = upperCanvas.getContext('2d')!;
  upperCtx.imageSmoothingEnabled = false;

  // Track cells containing A1 tiles so the 3 animated frames composite accurately
  const hasA1Cells: Array<{ x: number; y: number }> = [];

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const dx = x * 32;
      const dy = y * 32;
      const t0 = getTile(x, y, 0);
      const t1 = getTile(x, y, 1);
      const t2 = getTile(x, y, 2);
      const shadowBits = getTile(x, y, 3) & 0x0f;

      if (isTileA1(t0) || isTileA1(t1)) {
        hasA1Cells.push({ x, y });
      }

      for (const tid of [t0, t1, t2]) {
        if (tid <= 0) continue;
        const flag = getFlag(tid);
        const isHigher = (flag & 0x10) !== 0;
        if (isHigher) {
          drawSingleTile(upperCtx, sheets, tid, dx, dy, 0);
        } else {
          drawSingleTile(staticLowerCtx, sheets, tid, dx, dy, 0);
        }
      }

      if (shadowBits !== 0) {
        staticLowerCtx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        for (let i = 0; i < 4; i++) {
          if (shadowBits & (1 << i)) {
            staticLowerCtx.fillRect(dx + (i % 2) * 16, dy + Math.floor(i / 2) * 16, 16, 16);
          }
        }
      }
    }
  }

  // Produce 3 animation frames `[0, 1, 2]` (ping-pong `[0, 1, 2, 1]` during gameplay)
  const lowerFrames: HTMLCanvasElement[] = [staticLower];
  if (hasA1Cells.length > 0) {
    for (const animFrame of [1, 2]) {
      const c = document.createElement('canvas');
      c.width = widthPx;
      c.height = heightPx;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(staticLower, 0, 0);

      for (const { x, y } of hasA1Cells) {
        const dx = x * 32;
        const dy = y * 32;
        ctx.clearRect(dx, dy, 32, 32);
        const t0 = getTile(x, y, 0);
        const t1 = getTile(x, y, 1);
        const t2 = getTile(x, y, 2);
        const shadowBits = getTile(x, y, 3) & 0x0f;

        for (const tid of [t0, t1, t2]) {
          if (tid <= 0) continue;
          const flag = getFlag(tid);
          if ((flag & 0x10) === 0) {
            drawSingleTile(ctx, sheets, tid, dx, dy, animFrame);
          }
        }
        if (shadowBits !== 0) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          for (let i = 0; i < 4; i++) {
            if (shadowBits & (1 << i)) {
              ctx.fillRect(dx + (i % 2) * 16, dy + Math.floor(i / 2) * 16, 16, 16);
            }
          }
        }
      }
      lowerFrames.push(c);
    }
  }

  // Exact RPG Maker VX Ace layered passability check (topmost non-star layer decides)
  const isPassable = (x: number, y: number, d: number): boolean => {
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
    const bit = (1 << (d / 2 - 1)) & 0x0f;
    const layered = [getTile(x, y, 2), getTile(x, y, 1), getTile(x, y, 0)];
    for (const tid of layered) {
      if (tid === 0) continue;
      const flag = getFlag(tid);
      if ((flag & 0x10) !== 0) continue; // [*] star tile does not affect passage
      if ((flag & bit) === 0) return true;
      if ((flag & bit) === bit) return false;
    }
    return false;
  };

  const isBush = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
    for (const tid of [getTile(x, y, 2), getTile(x, y, 1), getTile(x, y, 0)]) {
      if (tid === 0) continue;
      const flag = getFlag(tid);
      if ((flag & 0x10) !== 0) continue;
      return (flag & 0x40) !== 0;
    }
    return false;
  };

  const isCounter = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
    for (const tid of [getTile(x, y, 2), getTile(x, y, 1), getTile(x, y, 0)]) {
      if (tid === 0) continue;
      const flag = getFlag(tid);
      if ((flag & 0x80) !== 0) return true;
    }
    return false;
  };

  return {
    widthPx,
    heightPx,
    lowerFrames,
    upperCanvas,
    isPassable,
    isBush,
    isCounter,
  };
}
