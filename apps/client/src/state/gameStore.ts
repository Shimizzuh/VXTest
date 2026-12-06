import { create } from 'zustand';
import {
  CharacterSummary,
  CursorType,
  Group,
  HotbarEntry,
  NetPlayerPayload,
  PartyMemberPayload,
  QuestState,
  VxaTime,
} from '@vxaos/protocol';
import { AudioManager } from '../audio/audioManager';
import { GameData } from '../data/gameData';
import type {
  AnyGameItem,
  AnyTooltipItem,
  RpgArmor,
  RpgEvent,
  RpgEventPage,
  RpgMap,
  RpgSkill,
  RpgTone,
  RpgWeapon,
} from '../data/types';

export type SceneName = 'boot' | 'login' | 'character' | 'map';

export type WindowKey =
  | 'equip'
  | 'skill'
  | 'status'
  | 'quest'
  | 'questInfo'
  | 'questDialogue'
  | 'friend'
  | 'guild'
  | 'createGuild'
  | 'shop'
  | 'bank'
  | 'trade'
  | 'teleport'
  | 'teleportInfo'
  | 'menu'
  | 'config'
  | 'panel'
  | 'emoji';

export interface DamagePopupItem {
  id: number;
  kind: 'hpDamage' | 'mpDamage' | 'hpHeal' | 'mpHeal' | 'exp' | 'critical' | 'miss' | 'levelUp';
  value: number;
  createdAt: number;
  offsetX: number;
}

export interface LocalPlayerState {
  playerId: number;
  name: string;
  characterName: string;
  characterIndex: number;
  faceName: string;
  faceIndex: number;
  classId: number;
  sex: number;
  group: number;
  equips: number[]; // 9 slots: [weaponId, ...armorIds]
  paramBase: number[]; // 8 stats
  buffs: number[]; // 8 buff levels (-1, 0, +1)
  states: number[];
  hp: number;
  mp: number;
  exp: number;
  points: number;
  guildName: string;
  gold: number;
  items: Record<number, number>;
  weapons: Record<number, number>;
  armors: Record<number, number>;
  skills: number[];
  hotbar: HotbarEntry[];
  friends: string[];
  onlineFriendsSize: number;
  blocked: string[];
  quests: Record<number, { questId: number; state: number }>;
  switches: boolean[]; // 1..200 (1..100 player, 101..200 global)
  variables: number[]; // 1..100
  selfSwitches: Record<string, boolean>; // `${mapId}:${eventId}:${ch}`
  mapId: number;
  x: number;
  y: number;
  realX: number;
  realY: number;
  direction: number;
  moveSpeed: number;
  attackAnimUntil: number;
  attackAnimIndex: number | null;
  balloonId: number;
  balloonStartedAt: number;
  animationId: number;
  animationStartedAt: number;
  speechText: string;
  speechUntil: number;
  damagePopups: DamagePopupItem[];
}

export interface WorldNetPlayer extends NetPlayerPayload {
  realX: number;
  realY: number;
  mp: number;
  mmpBase: number;
  attackAnimUntil: number;
  attackAnimIndex: number | null;
  balloonId: number;
  balloonStartedAt: number;
  animationId: number;
  animationStartedAt: number;
  speechText: string;
  speechUntil: number;
  damagePopups: DamagePopupItem[];
}

export interface WorldMapEvent {
  id: number;
  raw: RpgEvent;
  x: number;
  y: number;
  realX: number;
  realY: number;
  direction: number;
  hp: number;
  mhp: number;
  erased: boolean;
  enemyId: number;
  isBoss: boolean;
  activePageIndex: number;
  attackAnimUntil: number;
  attackAnimIndex: number | null;
  balloonId: number;
  balloonStartedAt: number;
  animationId: number;
  animationStartedAt: number;
  damagePopups: DamagePopupItem[];
}

export interface WorldDrop {
  itemId: number;
  kind: number;
  name: string;
  iconIndex: number;
  isKeyItem: boolean;
  amount: number;
  x: number;
  y: number;
}

export interface WorldProjectile {
  id: number;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  finishX: number;
  finishY: number;
  targetX: number;
  targetY: number;
  projectileName: string;
  stepAnime: boolean;
  angleRad: number;
}

export interface ScreenPicture {
  id: number;
  name: string;
  origin: number;
  x: number;
  y: number;
  zoomX: number;
  zoomY: number;
  opacity: number;
  blendType: number;
  tone?: RpgTone;
}

export interface ScreenEffectsState {
  tone: RpgTone;
  flashColor: string | null;
  flashUntil: number;
  shakePower: number;
  shakeSpeed: number;
  shakeUntil: number;
  weatherType: 'none' | 'rain' | 'storm' | 'snow';
  weatherPower: number;
  fadeBlack: boolean;
  pictures: Record<number, ScreenPicture>;
  timerEndsAt: number | null;
}

export interface EventMessageState {
  texts: string[];
  faceName: string;
  faceIndex: number;
  background: number; // 0=window, 1=dim, 2=transparent
  position: number;   // 0=top, 1=middle, 2=bottom
  choices: string[];
  cancelType: number;
  numInputVarId: number;
  numInputDigits: number;
  itemChoiceVarId: number;
  scrollMode: boolean;
  scrollSpeed: number;
}

export interface ClientSettings {
  musicVolume: number;
  soundVolume: number;
  fullscreen: boolean;
  vsync: boolean;
  resolutionId: number;
  touchControls: 'auto' | 'on' | 'off';
  cameraZoom: number;
  wsUrl: string;
}

const SETTINGS_STORAGE_KEY = 'vxaos_modern_settings_v1';
const SAVED_USER_KEY = 'vxaos_remembered_user_v1';

function loadInitialSettings(): ClientSettings {
  const defaultWsUrl =
    typeof window !== 'undefined'
      ? `ws://${window.location.hostname || '127.0.0.1'}:5001`
      : 'ws://127.0.0.1:5001';
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        musicVolume: parsed.musicVolume ?? 80,
        soundVolume: parsed.soundVolume ?? 80,
        fullscreen: Boolean(parsed.fullscreen),
        vsync: parsed.vsync ?? true,
        resolutionId: parsed.resolutionId ?? 2,
        touchControls: parsed.touchControls ?? 'auto',
        cameraZoom: parsed.cameraZoom ?? 1,
        wsUrl: parsed.wsUrl || defaultWsUrl,
      };
    }
  } catch {}
  return {
    musicVolume: 80,
    soundVolume: 80,
    fullscreen: false,
    vsync: true,
    resolutionId: 2,
    touchControls: 'auto',
    cameraZoom: 1,
    wsUrl: defaultWsUrl,
  };
}

let nextUid = 1;
export function allocUid(): number {
  return nextUid++;
}

export interface GameStoreState {
  scene: SceneName;
  bootError: string | null;

  // Network & Account
  connected: boolean;
  serverOnline: boolean;
  latencyMs: number | null;
  group: number;
  vipTime: VxaTime | null;
  actors: Record<number, CharacterSummary>;
  rememberedUser: string;
  settings: ClientSettings;

  // Loading Transition
  loadingProgress: number | null;
  loadingTitle: string;

  // World & Player
  player: LocalPlayerState | null;
  currentMap: RpgMap | null;
  netPlayers: Record<number, WorldNetPlayer>;
  mapEvents: Record<number, WorldMapEvent>;
  drops: WorldDrop[];
  projectiles: WorldProjectile[];
  target: { type: number; id: number } | null;
  cursorType: number;
  waitPlayerMove: boolean;
  isTyping: boolean;
  screen: ScreenEffectsState;

  // Social / Economy / Windows
  openWindows: WindowKey[];
  motd: string;
  chatLines: Array<{ id: number; text: string; colorId: number }>;
  lootPopups: Array<{ id: number; name: string; iconIndex: number; amount: number; isKeyItem: boolean }>;
  partyMembers: Record<number, PartyMemberPayload>;
  guildData: {
    leader: string;
    notice: string;
    flag: number[];
    onlineSize: number;
    members: string[];
  };
  bankData: {
    gold: number;
    items: Record<number, number>;
    weapons: Record<number, number>;
    armors: Record<number, number>;
    activeTab: number;
  };
  shopData: {
    eventId: number;
    goods: Array<[number, number, number, number, boolean?]>;
    purchaseOnly: boolean;
  } | null;
  tradeData: {
    active: boolean;
    myGold: number;
    hisGold: number;
    myItems: Array<{ kind: number; id: number; amount: number }>;
    hisItems: Array<{ kind: number; id: number; amount: number }>;
  };
  teleportId: number;
  selectedTeleportIndex: number;
  selectedQuestId: number | null;
  questDialogue: { questId: number; text: string } | null;

  // Modals, Dialogues, Drag & Tooltip
  alertModal: string | null;
  adminBanner: { text: string; until: number } | null;
  errorBanner: { text: string; until: number } | null;
  choiceModal: { text: string; choiceType: number; extraIndex?: number; extraName?: string } | null;
  amountModal: { amountType: number; item?: AnyGameItem | null; shopIndex?: number } | null;
  passwordModal: { slotId: number; charName: string } | null;
  eventMessage: EventMessageState | null;
  dragState: {
    dragType: number;
    item: AnyGameItem | RpgSkill;
    shopIndex?: number;
    x: number;
    y: number;
  } | null;
  tooltip: {
    item: AnyTooltipItem;
    x: number;
    y: number;
    context?: 'shopBuy' | 'inventory' | 'equip' | 'general';
    shopPrice?: number;
  } | null;

  // Virtual Mobile Input State
  virtualDir: number;

  // Actions
  setScene: (scene: SceneName) => void;
  updateSettings: (partial: Partial<ClientSettings>) => void;
  saveRememberedUser: (user: string) => void;
  showAlert: (msg: string | null) => void;
  showErrorBanner: (msg: string) => void;
  showAdminBanner: (msg: string) => void;
  pushChatLine: (text: string, colorId: number) => void;
  clearChat: () => void;
  pushLootPopup: (name: string, iconIndex: number, amount: number, isKeyItem?: boolean) => void;

  openWindow: (win: WindowKey) => void;
  closeWindow: (win: WindowKey) => void;
  toggleWindow: (win: WindowKey) => void;
  focusWindow: (win: WindowKey) => void;
  closeAllMapWindows: () => void;

  setIsTyping: (v: boolean) => void;
  setCursorType: (c: number) => void;
  setVirtualDir: (d: number) => void;
  setDragState: (drag: GameStoreState['dragState']) => void;
  setTooltip: (tt: GameStoreState['tooltip']) => void;
  setChoiceModal: (c: GameStoreState['choiceModal']) => void;
  setAmountModal: (a: GameStoreState['amountModal']) => void;
  setPasswordModal: (p: GameStoreState['passwordModal']) => void;
  refreshMapEventsConditions: () => void;
}

export function computePlayerTotalParam(player: LocalPlayerState, paramId: number): number {
  let val = player.paramBase[paramId] ?? 1;
  for (let slot = 0; slot < player.equips.length; slot++) {
    const eqId = player.equips[slot];
    if (!eqId) continue;
    const eq: RpgWeapon | RpgArmor | null =
      slot === 0 ? GameData.weapons[eqId] ?? null : GameData.armors[eqId] ?? null;
    if (eq) val += eq.params[paramId] ?? 0;
  }
  const buff = player.buffs[paramId] ?? 0;
  const rate = 1 + buff * 0.25;
  return Math.max(paramId < 2 ? 1 : 0, Math.floor(val * rate));
}

export function isVipActive(vipTime: VxaTime | null): boolean {
  if (!vipTime) return false;
  return vipTime.timestampMs > Date.now();
}

export function resolveActiveEventPage(
  ev: RpgEvent,
  mapId: number,
  player: LocalPlayerState | null,
): number {
  for (let i = ev.pages.length - 1; i >= 0; i--) {
    const page: RpgEventPage = ev.pages[i];
    const c = page.condition;
    if (c.switch1_valid && !player?.switches[c.switch1_id]) continue;
    if (c.switch2_valid && !player?.switches[c.switch2_id]) continue;
    if (c.variable_valid && (player?.variables[c.variable_id] ?? 0) < c.variable_value) continue;
    if (c.self_switch_valid) {
      const key = `${mapId}:${ev.id}:${c.self_switch_ch}`;
      if (!player?.selfSwitches[key]) continue;
    }
    if (c.item_valid && (player?.items[c.item_id] ?? 0) <= 0) continue;
    return i;
  }
  return -1;
}

export function buildWorldMapEvents(
  map: RpgMap,
  mapId: number,
  player: LocalPlayerState | null,
  prevEvents?: Record<number, WorldMapEvent>,
): Record<number, WorldMapEvent> {
  const result: Record<number, WorldMapEvent> = {};
  for (const [idStr, rawEv] of Object.entries(map.events)) {
    const id = Number(idStr);
    const prev = prevEvents?.[id];
    const pageIdx = resolveActiveEventPage(rawEv, mapId, player);
    const page = pageIdx >= 0 ? rawEv.pages[pageIdx] : null;
    const meta = pageIdx >= 0 ? rawEv.vxaos?.pagesMeta?.[pageIdx] : undefined;
    const enemyId = meta?.isEnemy ? meta.enemyId : 0;
    const enemyDb = enemyId > 0 ? GameData.enemies[enemyId] : null;
    const mhp = enemyDb ? enemyDb.params[0] : 100;

    result[id] = {
      id,
      raw: rawEv,
      x: prev?.x ?? rawEv.x,
      y: prev?.y ?? rawEv.y,
      realX: prev?.realX ?? rawEv.x,
      realY: prev?.realY ?? rawEv.y,
      direction: prev ? prev.direction : (page?.graphic.direction ?? 2),
      hp: prev ? prev.hp : mhp,
      mhp,
      erased: prev ? prev.erased : false,
      enemyId,
      isBoss: Boolean(enemyDb?.vxaos?.boss),
      activePageIndex: pageIdx,
      attackAnimUntil: prev?.attackAnimUntil ?? 0,
      attackAnimIndex: prev?.attackAnimIndex ?? null,
      balloonId: prev?.balloonId ?? 0,
      balloonStartedAt: prev?.balloonStartedAt ?? 0,
      animationId: prev?.animationId ?? 0,
      animationStartedAt: prev?.animationStartedAt ?? 0,
      damagePopups: prev?.damagePopups ?? [],
    };
  }
  return result;
}

const initialSettings = loadInitialSettings();
AudioManager.setMusicVolume(initialSettings.musicVolume);
AudioManager.setSoundVolume(initialSettings.soundVolume);

export const useGameStore = create<GameStoreState>((set, get) => ({
  scene: 'boot',
  bootError: null,

  connected: false,
  serverOnline: false,
  latencyMs: null,
  group: Group.STANDARD,
  vipTime: null,
  actors: {},
  rememberedUser: (() => {
    try {
      return localStorage.getItem(SAVED_USER_KEY) ?? 'admin';
    } catch {
      return 'admin';
    }
  })(),
  settings: initialSettings,

  loadingProgress: null,
  loadingTitle: 'Title1',

  player: null,
  currentMap: null,
  netPlayers: {},
  mapEvents: {},
  drops: [],
  projectiles: [],
  target: null,
  cursorType: CursorType.NONE,
  waitPlayerMove: false,
  isTyping: false,
  screen: {
    tone: { red: 0, green: 0, blue: 0, gray: 0 },
    flashColor: null,
    flashUntil: 0,
    shakePower: 0,
    shakeSpeed: 0,
    shakeUntil: 0,
    weatherType: 'none',
    weatherPower: 0,
    fadeBlack: false,
    pictures: {},
    timerEndsAt: null,
  },

  openWindows: [],
  motd: '',
  chatLines: [],
  lootPopups: [],
  partyMembers: {},
  guildData: {
    leader: '',
    notice: '',
    flag: new Array(64).fill(255),
    onlineSize: 0,
    members: [],
  },
  bankData: {
    gold: 0,
    items: {},
    weapons: {},
    armors: {},
    activeTab: 0,
  },
  shopData: null,
  tradeData: {
    active: false,
    myGold: 0,
    hisGold: 0,
    myItems: [],
    hisItems: [],
  },
  teleportId: 0,
  selectedTeleportIndex: 0,
  selectedQuestId: null,
  questDialogue: null,

  alertModal: null,
  adminBanner: null,
  errorBanner: null,
  choiceModal: null,
  amountModal: null,
  passwordModal: null,
  eventMessage: null,
  dragState: null,
  tooltip: null,
  virtualDir: 0,

  setScene: (scene) => set({ scene }),

  updateSettings: (partial) => {
    const next = { ...get().settings, ...partial };
    AudioManager.setMusicVolume(next.musicVolume);
    AudioManager.setSoundVolume(next.soundVolume);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (partial.fullscreen !== undefined && typeof document !== 'undefined') {
      if (partial.fullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (!partial.fullscreen && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
    set({ settings: next });
  },

  saveRememberedUser: (user) => {
    try {
      localStorage.setItem(SAVED_USER_KEY, user);
    } catch {}
    set({ rememberedUser: user });
  },

  showAlert: (msg) => set({ alertModal: msg }),

  showErrorBanner: (msg) => {
    AudioManager.playSystem('buzzer');
    set({ errorBanner: { text: msg, until: Date.now() + 3200 } });
  },

  showAdminBanner: (msg) => {
    set({ adminBanner: { text: msg, until: Date.now() + 6800 } });
  },

  pushChatLine: (text, colorId) => {
    set((s) => {
      const max = Math.max(40, (GameData.configs?.MAX_CHAT_LINES ?? 10) * 5);
      const next = [...s.chatLines, { id: allocUid(), text, colorId }];
      return { chatLines: next.length > max ? next.slice(next.length - max) : next };
    });
  },

  clearChat: () => set({ chatLines: [] }),

  pushLootPopup: (name, iconIndex, amount, isKeyItem = false) => {
    const id = allocUid();
    set((s) => ({
      lootPopups: [...s.lootPopups.slice(-4), { id, name, iconIndex, amount, isKeyItem }],
    }));
    setTimeout(() => {
      set((s) => ({ lootPopups: s.lootPopups.filter((p) => p.id !== id) }));
    }, 3200);
  },

  openWindow: (win) => {
    set((s) => ({
      openWindows: [...s.openWindows.filter((w) => w !== win), win],
    }));
  },

  closeWindow: (win) => {
    set((s) => ({
      openWindows: s.openWindows.filter((w) => w !== win),
      tooltip: null,
    }));
  },

  toggleWindow: (win) => {
    const s = get();
    if (s.openWindows.includes(win)) {
      s.closeWindow(win);
      AudioManager.playSystem('cancel');
    } else {
      s.openWindow(win);
      AudioManager.playSystem('ok');
    }
  },

  focusWindow: (win) => {
    set((s) => {
      if (!s.openWindows.includes(win)) return s;
      if (s.openWindows[s.openWindows.length - 1] === win) return s;
      return { openWindows: [...s.openWindows.filter((w) => w !== win), win] };
    });
  },

  closeAllMapWindows: () => {
    set({
      openWindows: [],
      amountModal: null,
      tooltip: null,
      questDialogue: null,
    });
  },

  setIsTyping: (v) => set({ isTyping: v }),
  setCursorType: (c) => {
    if (get().cursorType !== c) set({ cursorType: c });
  },
  setVirtualDir: (d) => set({ virtualDir: d }),
  setDragState: (drag) => set({ dragState: drag }),
  setTooltip: (tt) => set({ tooltip: tt }),
  setChoiceModal: (c) => set({ choiceModal: c }),
  setAmountModal: (a) => set({ amountModal: a }),
  setPasswordModal: (p) => set({ passwordModal: p }),

  refreshMapEventsConditions: () => {
    const { currentMap, player, mapEvents } = get();
    if (!currentMap || !player) return;
    set({
      mapEvents: buildWorldMapEvents(currentMap, player.mapId, player, mapEvents),
    });
  },
}));

export function hasUnstartedQuestOnEvent(ev: WorldMapEvent, player: LocalPlayerState | null): boolean {
  if (!player || ev.activePageIndex < 0) return false;
  const meta = ev.raw.vxaos?.pagesMeta?.[ev.activePageIndex];
  if (!meta?.questIds?.length) return false;
  return meta.questIds.some((qOneBased) => {
    const qIdx = qOneBased - 1;
    const q = player.quests[qIdx];
    return !q || (q.state === QuestState.FINISHED && GameData.quests[qIdx]?.repeat);
  });
}
