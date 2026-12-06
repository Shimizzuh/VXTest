import { ItemKind } from '@vxaos/protocol';
import type {
  AnyGameItem,
  AssetManifest,
  RpgActor,
  RpgAnimation,
  RpgArmor,
  RpgClass,
  RpgCommonEvent,
  RpgEnemy,
  RpgItem,
  RpgMap,
  RpgMapInfo,
  RpgSkill,
  RpgState,
  RpgSystem,
  RpgTable,
  RpgTileset,
  RpgWeapon,
  VxaConfigs,
  VxaQuestConfig,
} from './types';

/**
 * Standard RPG Maker VX Ace 32-color Windowskin palette (indices 0..31).
 */
export const WINDOW_COLORS: string[] = [
  '#ffffff', '#20a0d6', '#ff784c', '#66cc40', '#99ccff', '#ccc0ff', '#ffffa0', '#808080',
  '#c0c0c0', '#2080cc', '#ff3810', '#00a010', '#3e9ade', '#a098ff', '#ffcc20', '#000000',
  '#84aaff', '#ffff40', '#ff2020', '#202040', '#e08040', '#f0c040', '#4080c0', '#40c0f0',
  '#80ff80', '#c08080', '#8080ff', '#ff80ff', '#00a040', '#00e060', '#a060e0', '#c080ff',
];

/**
 * Default 16-color Guild Flag palette (overwritten dynamically from System/GuildColors.png on load).
 */
export const GUILD_FLAG_COLORS: string[] = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981', '#06b6d4',
  '#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#ec4899', '#f8fafc', '#1e293b',
];

export const CHAT_EMOJIS = [':P', '8)', ':v', '-)', ':o', ':(', ':@', '-('] as const;

export const EQUIP_SLOT_NAMES_PT: string[] = [
  'Arma',
  'Escudo',
  'Capacete',
  'Armadura',
  'Acessório',
  'Amuleto',
  'Capa',
  'Luva',
  'Bota',
];

class GameDataStore {
  loaded = false;
  actors: Array<RpgActor | null> = [];
  classes: Array<RpgClass | null> = [];
  skills: Array<RpgSkill | null> = [];
  items: Array<RpgItem | null> = [];
  weapons: Array<RpgWeapon | null> = [];
  armors: Array<RpgArmor | null> = [];
  enemies: Array<RpgEnemy | null> = [];
  states: Array<RpgState | null> = [];
  animations: Array<RpgAnimation | null> = [];
  tilesets: Array<RpgTileset | null> = [];
  commonEvents: Array<RpgCommonEvent | null> = [];
  system!: RpgSystem;
  mapInfos: Record<string, RpgMapInfo> = {};
  configs!: VxaConfigs;
  quests: VxaQuestConfig[] = [];
  vocab: Record<string, string> = {};
  manifest: AssetManifest = { graphics: {}, audio: {} };

  private graphicLookup = new Map<string, string>();
  private audioLookup = new Map<string, string>();
  private mapCache = new Map<number, RpgMap>();

  async loadAll(): Promise<void> {
    if (this.loaded) return;

    const fetchJson = async <T>(file: string): Promise<T> => {
      const res = await fetch(`/data/${file}`);
      if (!res.ok) throw new Error(`Failed to load /data/${file}: ${res.status}`);
      return res.json();
    };

    const [
      actors,
      classes,
      skills,
      items,
      weapons,
      armors,
      enemies,
      states,
      animations,
      tilesets,
      commonEvents,
      system,
      mapInfos,
      configs,
      quests,
      vocab,
      manifestRes,
    ] = await Promise.all([
      fetchJson<Array<RpgActor | null>>('Actors.json'),
      fetchJson<Array<RpgClass | null>>('Classes.json'),
      fetchJson<Array<RpgSkill | null>>('Skills.json'),
      fetchJson<Array<RpgItem | null>>('Items.json'),
      fetchJson<Array<RpgWeapon | null>>('Weapons.json'),
      fetchJson<Array<RpgArmor | null>>('Armors.json'),
      fetchJson<Array<RpgEnemy | null>>('Enemies.json'),
      fetchJson<Array<RpgState | null>>('States.json'),
      fetchJson<Array<RpgAnimation | null>>('Animations.json'),
      fetchJson<Array<RpgTileset | null>>('Tilesets.json'),
      fetchJson<Array<RpgCommonEvent | null>>('CommonEvents.json'),
      fetchJson<RpgSystem>('System.json'),
      fetchJson<Record<string, RpgMapInfo>>('MapInfos.json'),
      fetchJson<VxaConfigs>('Configs.json'),
      fetchJson<VxaQuestConfig[]>('Quests.json'),
      fetchJson<Record<string, string>>('Vocab.json'),
      fetch('/assets/manifest.json').then((r) => r.json() as Promise<AssetManifest>),
    ]);

    this.actors = actors;
    this.classes = classes;
    this.skills = skills.map((s) => (s ? { ...s, kindTag: 'skill' } : null));
    this.items = items.map((it) => (it ? { ...it, kindTag: 'item' } : null));
    this.weapons = weapons.map((w) => (w ? { ...w, etype_id: 0, kindTag: 'weapon' } : null));
    this.armors = armors.map((a) =>
      a ? { ...a, etype_id: a.vxaos?.etypeId ?? a.etype_id, kindTag: 'armor' } : null,
    );
    this.enemies = enemies;
    this.states = states.map((st) => (st ? { ...st, kindTag: 'state' } : null));
    this.animations = animations;
    this.tilesets = tilesets;
    this.commonEvents = commonEvents;
    this.system = system;
    this.mapInfos = mapInfos;
    this.configs = configs;
    this.quests = quests;
    this.vocab = vocab;
    this.manifest = manifestRes;

    // Build case-insensitive asset lookup tables (without extension)
    for (const files of Object.values(this.manifest.graphics)) {
      for (const rel of files) {
        const noExt = rel.replace(/\.[^/.]+$/, '').toLowerCase();
        this.graphicLookup.set(noExt, `/assets/graphics/${rel}`);
      }
    }
    for (const files of Object.values(this.manifest.audio)) {
      for (const rel of files) {
        const noExt = rel.replace(/\.[^/.]+$/, '').toLowerCase();
        if (!this.audioLookup.has(noExt)) {
          this.audioLookup.set(noExt, `/assets/audio/${rel}`);
        }
      }
    }

    // Extract exact 16-color Guild Flag palette from System/GuildColors.png + Window.png 32-color palette
    await Promise.allSettled([this.extractGuildPalette(), this.extractWindowPalette()]);

    this.loaded = true;
  }

  private async extractGuildPalette(): Promise<void> {
    const url = this.resolveGraphic('System', 'GuildColors');
    if (!url) return;
    const img = await this.loadImageElement(url);
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    for (let i = 0; i < 16; i++) {
      const px = (i % 8) * 8 + 2;
      const py = Math.floor(i / 8) * 8 + 2;
      const d = ctx.getImageData(px, py, 1, 1).data;
      if (d[3] > 0) {
        GUILD_FLAG_COLORS[i] = `rgb(${d[0]}, ${d[1]}, ${d[2]})`;
      }
    }
  }

  private async extractWindowPalette(): Promise<void> {
    const url = this.resolveGraphic('System', 'Window');
    if (!url) return;
    const img = await this.loadImageElement(url);
    if (img.width < 128 || img.height < 128) return;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    for (let n = 0; n < 32; n++) {
      const px = 64 + (n % 8) * 8 + 3;
      const py = 96 + Math.floor(n / 8) * 8 + 3;
      const d = ctx.getImageData(px, py, 1, 1).data;
      if (d[3] > 0) {
        WINDOW_COLORS[n] = `rgb(${d[0]}, ${d[1]}, ${d[2]})`;
      }
    }
  }

  private loadImageElement(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  resolveGraphic(folder: string, name: string): string | null {
    if (!name) return null;
    const clean = name.replace(/\.[^/.]+$/, '');
    const key = `${folder}/${clean}`.toLowerCase();
    return this.graphicLookup.get(key) ?? null;
  }

  resolvePaperdoll(name: string, sex: number): string | null {
    if (!name) return null;
    const sub = sex === 0 ? 'Male' : 'Female';
    return this.resolveGraphic(`Paperdolls/${sub}`, name);
  }

  resolveAudio(folder: 'BGM' | 'BGS' | 'ME' | 'SE', name: string): string | null {
    if (!name) return null;
    const clean = name.replace(/\.[^/.]+$/, '');
    const key = `${folder}/${clean}`.toLowerCase();
    return this.audioLookup.get(key) ?? null;
  }

  async loadMap(mapId: number): Promise<RpgMap> {
    const cached = this.mapCache.get(mapId);
    if (cached) return cached;
    const file = `Map${String(mapId).padStart(3, '0')}.json`;
    const res = await fetch(`/data/${file}`);
    if (!res.ok) throw new Error(`Failed to load map ${file}`);
    const map = (await res.json()) as RpgMap;
    this.mapCache.set(mapId, map);
    return map;
  }

  readTable(table: RpgTable, x: number, y = 0, z = 0): number {
    if (x < 0 || y < 0 || z < 0 || x >= table.xsize || y >= table.ysize || z >= table.zsize) {
      return 0;
    }
    return table.data[x + y * table.xsize + z * table.xsize * table.ysize] ?? 0;
  }

  /**
   * Exact RPG Maker VX Ace experience curve (matches Server/Data/rpg.rb#exp_for_level).
   */
  expForLevel(classId: number, level: number): number {
    const cls = this.classes[classId] ?? this.classes[1];
    if (!cls || level <= 1) return 0;
    const lv = level;
    const [basis, extra, accA, accB] = cls.exp_params;
    const val =
      (basis * Math.pow(lv - 1, 0.9 + accA / 250) * lv * (lv + 1)) /
        (6 + Math.pow(lv, 2) / 50 / accB) +
      (lv - 1) * extra;
    return Math.round(val);
  }

  levelFromExp(classId: number, exp: number): number {
    const maxLv = this.configs?.MAX_LEVEL ?? 99;
    let lv = 1;
    while (lv < maxLv && exp >= this.expForLevel(classId, lv + 1)) {
      lv++;
    }
    return lv;
  }

  classBaseParam(classId: number, paramId: number, level: number): number {
    const cls = this.classes[classId] ?? this.classes[1];
    if (!cls) return 10;
    return this.readTable(cls.params, paramId, level);
  }

  getItemObject(kind: number, id: number): AnyGameItem | null {
    if (id <= 0) return null;
    if (kind === ItemKind.ITEM) return this.items[id] ?? null;
    if (kind === ItemKind.WEAPON) return this.weapons[id] ?? null;
    if (kind === ItemKind.ARMOR) return this.armors[id] ?? null;
    return null;
  }

  getKindOfItem(item: AnyGameItem): number {
    if (item.kindTag === 'weapon') return ItemKind.WEAPON;
    if (item.kindTag === 'armor') return ItemKind.ARMOR;
    return ItemKind.ITEM;
  }

  isKeyItem(item: AnyGameItem): boolean {
    return item.kindTag === 'item' && item.itype_id === 2;
  }

  isSoulbound(item: AnyGameItem): boolean {
    return Boolean(item.vxaos?.soulbound);
  }

  isEquippableByClass(classId: number, item: RpgWeapon | RpgArmor): boolean {
    const cls = this.classes[classId];
    const actorTemplate = this.actors[classId] ?? this.actors[1];
    const allFeatures = [...(cls?.features ?? []), ...(actorTemplate?.features ?? [])];
    if (item.kindTag === 'weapon') {
      return allFeatures.some((f) => f.code === 51 && f.data_id === (item as RpgWeapon).wtype_id);
    }
    return allFeatures.some((f) => f.code === 52 && f.data_id === (item as RpgArmor).atype_id);
  }

  evalSkillBaseDamage(
    skill: RpgSkill,
    stats: { mhp: number; mmp: number; atk: number; def: number; mat: number; mdf: number; agi: number; luk: number; hp: number; mp: number; level: number },
    variables: number[],
  ): number {
    const formula = skill.damage?.formula?.trim();
    if (!formula || formula === '0' || skill.damage.type === 0) return 0;
    try {
      const a = stats;
      const b = { mhp: 100, mmp: 20, atk: 10, def: 10, mat: 10, mdf: 10, agi: 10, luk: 10, hp: 100, mp: 20, level: 1 };
      const v = variables;
      const fn = new Function('a', 'b', 'v', `return Number(${formula}) || 0;`);
      const val = Math.round(Math.abs(fn(a, b, v)));
      return Number.isFinite(val) ? val : 0;
    } catch {
      return 0;
    }
  }

  textColor(index: number): string {
    return WINDOW_COLORS[index] ?? '#ffffff';
  }

  paramName(paramId: number): string {
    return this.system?.terms?.params?.[paramId] ?? ['HP', 'MP', 'ATK', 'DEF', 'INT', 'RES', 'AGI', 'SOR'][paramId] ?? '';
  }

  currencyUnit(): string {
    return this.system?.currency_unit || 'Ouro';
  }
}

export const GameData = new GameDataStore();
