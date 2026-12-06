import { ImageSource, Rectangle, Texture } from 'pixi.js';
import { GameData } from '../data/gameData';

class PixiTextureRegistry {
  private sourceCache = new Map<string, ImageSource>();
  private loadingPromises = new Map<string, Promise<ImageSource | null>>();
  private subTextureCache = new Map<string, Texture>();

  async loadUrl(url: string | null): Promise<ImageSource | null> {
    if (!url) return null;
    if (this.sourceCache.has(url)) return this.sourceCache.get(url)!;
    if (this.loadingPromises.has(url)) return this.loadingPromises.get(url)!;

    const promise = new Promise<ImageSource | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const source = new ImageSource({
          resource: img,
          scaleMode: 'nearest',
        });
        this.sourceCache.set(url, source);
        this.loadingPromises.delete(url);
        resolve(source);
      };
      img.onerror = () => {
        this.loadingPromises.delete(url);
        resolve(null);
      };
      img.src = url;
    });

    this.loadingPromises.set(url, promise);
    return promise;
  }

  getSourceSync(url: string | null): ImageSource | null {
    if (!url) return null;
    const hit = this.sourceCache.get(url);
    if (hit) return hit;
    this.loadUrl(url);
    return null;
  }

  slice(url: string | null, x: number, y: number, w: number, h: number): Texture | null {
    if (!url) return null;
    const src = this.getSourceSync(url);
    if (!src) return null;
    const cw = Math.max(1, Math.min(w, src.width - x));
    const ch = Math.max(1, Math.min(h, src.height - y));
    if (cw <= 0 || ch <= 0 || x < 0 || y < 0 || x >= src.width || y >= src.height) {
      return Texture.EMPTY;
    }
    const key = `${url}|${x},${y},${cw},${ch}`;
    let tex = this.subTextureCache.get(key);
    if (!tex) {
      tex = new Texture({
        source: src,
        frame: new Rectangle(x, y, cw, ch),
      });
      this.subTextureCache.set(key, tex);
    }
    return tex;
  }

  getIconTexture(iconIndex: number): Texture | null {
    const url = GameData.resolveGraphic('System', 'IconSet');
    const sx = (iconIndex % 16) * 24;
    const sy = Math.floor(iconIndex / 16) * 24;
    return this.slice(url, sx, sy, 24, 24);
  }
}

export const PixiTextures = new PixiTextureRegistry();
