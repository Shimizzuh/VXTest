export interface RpgTable {
  __type: 'Table';
  dim: number;
  xsize: number;
  ysize: number;
  zsize: number;
  data: number[];
}

export interface RpgColor {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

export interface RpgTone {
  red: number;
  green: number;
  blue: number;
  gray: number;
}

export interface RpgAudioFile {
  name: string;
  volume: number;
  pitch: number;
  pos?: number;
}

export interface RpgFeature {
  code: number;
  data_id: number;
  value: number;
}

export interface RpgEffect {
  code: number;
  data_id: number;
  value1: number;
  value2: number;
}

export interface RpgDamage {
  type: number;
  element_id: number;
  formula: string;
  variance: number;
  critical: boolean;
}

export interface RpgBaseItem {
  id: number;
  name: string;
  icon_index: number;
  description: string;
  features: RpgFeature[];
  note: string;
}

export interface RpgActor extends RpgBaseItem {
  nickname: string;
  class_id: number;
  initial_level: number;
  max_level: number;
  character_name: string;
  character_index: number;
  face_name: string;
  face_index: number;
  equips: number[];
}

export interface ClassGraphicEntry {
  name: string;
  index: number;
}

export interface RpgClass extends RpgBaseItem {
  exp_params: [number, number, number, number];
  params: RpgTable;
  learnings: Array<{ level: number; skill_id: number; note: string }>;
  vxaos?: {
    maleSprites: ClassGraphicEntry[];
    femaleSprites: ClassGraphicEntry[];
    maleFaces: ClassGraphicEntry[];
    femaleFaces: ClassGraphicEntry[];
  };
}

export interface UsableVxaosMeta {
  range: number;
  aoe: number;
  level: number;
  soulbound: boolean;
  aniIndex: number | null;
}

export interface RpgSkill extends RpgBaseItem {
  stype_id: number;
  mp_cost: number;
  tp_cost: number;
  scope: number;
  occasion: number;
  speed: number;
  success_rate: number;
  repeats: number;
  tp_gain: number;
  hit_type: number;
  animation_id: number;
  damage: RpgDamage;
  effects: RpgEffect[];
  required_wtype_id1: number;
  required_wtype_id2: number;
  vxaos: UsableVxaosMeta;
  kindTag?: 'skill';
}

export interface RpgItem extends RpgBaseItem {
  itype_id: number;
  price: number;
  consumable: boolean;
  scope: number;
  occasion: number;
  speed: number;
  success_rate: number;
  repeats: number;
  tp_gain: number;
  hit_type: number;
  animation_id: number;
  damage: RpgDamage;
  effects: RpgEffect[];
  vxaos: UsableVxaosMeta;
  kindTag?: 'item';
}

export interface EquipVxaosMeta {
  etypeId: number;
  level: number;
  paperdollName: string | null;
  paperdollIndex: number;
  vip: boolean;
  soulbound: boolean;
  sex: number;
  aniIndex: number | null;
  twoHanded: boolean;
}

export interface RpgWeapon extends RpgBaseItem {
  etype_id: number;
  wtype_id: number;
  price: number;
  params: number[];
  animation_id: number;
  vxaos: EquipVxaosMeta;
  kindTag?: 'weapon';
}

export interface RpgArmor extends RpgBaseItem {
  etype_id: number;
  atype_id: number;
  price: number;
  params: number[];
  vxaos: EquipVxaosMeta;
  kindTag?: 'armor';
}

export type AnyGameItem = RpgItem | RpgWeapon | RpgArmor;
export type AnyTooltipItem = RpgItem | RpgWeapon | RpgArmor | RpgSkill | RpgState;

export interface RpgEnemy extends RpgBaseItem {
  battler_name: string;
  battler_hue: number;
  params: number[];
  exp: number;
  gold: number;
  drop_items: Array<{ kind: number; data_id: number; denominator: number }>;
  actions: Array<{ skill_id: number; condition_type: number; rating: number }>;
  vxaos: {
    boss: boolean;
    sight: number;
    reviveTime: number;
    switchId: number;
    variableId: number;
    escape: boolean;
    aniIndex: number | null;
  };
}

export interface RpgState extends RpgBaseItem {
  restriction: number;
  priority: number;
  kindTag?: 'state';
}

export interface RpgAnimation {
  id: number;
  name: string;
  animation1_name: string;
  animation1_hue: number;
  animation2_name: string;
  animation2_hue: number;
  position: number; // 0=top, 1=middle, 2=bottom, 3=screen
  frame_max: number;
  frames: Array<{
    cell_max: number;
    cell_data: RpgTable;
  }>;
  timings: Array<{
    frame: number;
    se: RpgAudioFile;
    flash_scope: number; // 0=none, 1=target, 2=screen, 3=hide target
    flash_color: RpgColor;
    flash_duration: number;
  }>;
}

export interface RpgTileset {
  id: number;
  mode: number;
  name: string;
  tileset_names: string[]; // 9 slots: A1, A2, A3, A4, A5, B, C, D, E
  flags: RpgTable;
  note: string;
}

export interface RpgEventCommand {
  code: number;
  indent: number;
  parameters: any[];
}

export interface RpgMoveCommand {
  code: number;
  parameters: any[];
}

export interface RpgMoveRoute {
  repeat: boolean;
  skippable: boolean;
  wait: boolean;
  list: RpgMoveCommand[];
}

export interface RpgEventPage {
  condition: {
    switch1_valid: boolean;
    switch2_valid: boolean;
    variable_valid: boolean;
    self_switch_valid: boolean;
    item_valid: boolean;
    actor_valid: boolean;
    switch1_id: number;
    switch2_id: number;
    variable_id: number;
    variable_value: number;
    self_switch_ch: string;
    item_id: number;
    actor_id: number;
  };
  graphic: {
    tile_id: number;
    character_name: string;
    character_index: number;
    direction: number;
    pattern: number;
  };
  move_type: number;
  move_speed: number;
  move_frequency: number;
  move_route: RpgMoveRoute;
  walk_anime: boolean;
  step_anime: boolean;
  direction_fix: boolean;
  through: boolean;
  priority_type: number; // 0=below, 1=same as characters, 2=above
  trigger: number;       // 0=action, 1=player touch, 2=event touch, 3=autorun, 4=parallel
  list: RpgEventCommand[];
}

export interface RpgEvent {
  id: number;
  name: string;
  x: number;
  y: number;
  pages: RpgEventPage[];
  vxaos: {
    displayName: string | null;
    notGlobal: boolean;
    pagesMeta: Array<{
      isEnemy: boolean;
      enemyId: number;
      frequency: number;
      region: number;
      questIds: number[];
    }>;
  };
}

export interface RpgMap {
  display_name: string;
  tileset_id: number;
  width: number;
  height: number;
  scroll_type: number;
  autoplay_bgm: boolean;
  bgm: RpgAudioFile;
  autoplay_bgs: boolean;
  bgs: RpgAudioFile;
  parallax_name: string;
  parallax_loop_x: boolean;
  parallax_loop_y: boolean;
  parallax_sx: number;
  parallax_sy: number;
  parallax_show: boolean;
  data: RpgTable;
  events: Record<string, RpgEvent>;
  note: string;
  vxaos: {
    pvp: boolean;
  };
}

export interface RpgCommonEvent {
  id: number;
  name: string;
  trigger: number;
  switch_id: number;
  list: RpgEventCommand[];
}

export interface RpgSystem {
  game_title: string;
  currency_unit: string;
  title1_name: string;
  title2_name: string;
  start_map_id: number;
  start_x: number;
  start_y: number;
  title_bgm: RpgAudioFile;
  battle_bgm: RpgAudioFile;
  battle_end_me: RpgAudioFile;
  gameover_me: RpgAudioFile;
  sounds: RpgAudioFile[];
  window_tone: RpgTone;
  terms: {
    basic: string[];
    params: string[];
    etypes: string[];
    commands: string[];
  };
  weapon_types: string[];
  armor_types: string[];
  elements: string[];
  skill_types: string[];
}

export interface RpgMapInfo {
  name: string;
  parent_id: number;
  order: number;
}

export interface VxaQuestConfig {
  name: string;
  desc: string;
  switch_id: number;
  variable_id: number;
  variable_amount: number;
  item_id: number;
  item_kind: number;
  item_amount: number;
  enemy_id: number;
  enemy_amount: number;
  rew_exp: number;
  rew_gold: number;
  rew_item_id: number;
  rew_item_kind: number;
  rew_item_amount: number;
  repeat?: boolean;
}

export interface VxaConfigs {
  HOST: string;
  PORT: number;
  GAME_VERSION: number;
  SHOP_WEBSITE: string;
  RESOLUTIONS: Array<{ width: number; height: number }>;
  LOADING_TIME: number;
  LOADING_TITLES: string[];
  MIN_CHARACTERS: number;
  MAX_CHARACTERS: number;
  MIN_LEVEL_PVP: number;
  MAX_ACTORS: number;
  MAX_HOTBAR: number;
  MAX_DEFAULT_CLASSES: number;
  MAX_VIP_CLASSES: number;
  MAX_ITEMS: number;
  MAX_GOLD: number;
  MAX_PARAMS: number;
  MAX_LEVEL: number;
  MAX_PLAYER_SWITCHES: number;
  MAX_PLAYER_VARIABLES: number;
  MAX_FRIENDS: number;
  MAX_GUILD_MEMBERS: number;
  MAX_PLAYER_ITEMS: number;
  MAX_TRADE_ITEMS: number;
  MAX_BANK_ITEMS: number;
  MAX_CHAT_LINES: number;
  MAX_PARTY_MEMBERS: number;
  MAX_EQUIPS: number;
  PAPERDOLL_DOWN_DIR: number[];
  PAPERDOLL_LEFT_DIR: number[];
  PAPERDOLL_RIGHT_DIR: number[];
  PAPERDOLL_UP_DIR: number[];
  NORMAL_COLOR: number;
  GLOBAL_COLOR: number;
  SUCCESS_COLOR: number;
  ERROR_COLOR: number;
  ALERT_COLOR: number;
  ADM_MSG_COLOR: number;
  DEFAULT_COLOR: number;
  MONITOR_COLOR: number;
  ADMIN_COLOR: number;
  ENEMY_COLOR: number;
  BOSS_COLOR: number;
  GUILD_COLOR: number;
  ITEM_ICON: number;
  SKILL_ICON: number;
  STATUS_ICON: number;
  QUEST_ICON: number;
  FRIEND_ICON: number;
  GUILD_ICON: number;
  MENU_ICON: number;
  PRIVATE_ICON: number;
  BLOCK_ICON: number;
  UNLOCK_ICON: number;
  TRADE_ICON: number;
  PARTY_ICON: number;
  CONFIG_ICON: number;
  GOLD_ICON: number;
  EXP_ICON: number;
  ADD_GOLD_ICON: number;
  REMOVE_GOLD_ICON: number;
  MAP_PVP_ICON: number;
  MAP_NONPVP_ICON: number;
  PLAYER_ON_ICON: number;
  PLAYER_OFF_ICON: number;
  QUEST_NOT_STARTED_ICON: number;
  QUEST_FINISHED_ICON: number;
  QUEST_IN_PROGRESS_ICON: number;
  LEAVE_PARTY_ICON: number;
  EMOJI_ICON: number;
  ICON_BUFF_START: number;
  ICON_DEBUFF_START: number;
  START_POINTS: number;
  TELEPORTS: Array<Array<{ map_id: number; x: number; y: number; gold: number }>>;
  RANGE_WEAPONS: Record<
    string,
    { projectile_name: string; range: number; item_id: number; step_anime?: boolean; mp_cost?: number }
  >;
  RANGE_SKILLS: Record<string, { projectile_name: string; step_anime?: boolean }>;
  FORBIDDEN_NAMES: string[];
  ATTACK_TIME: number;
  COOLDOWN_SKILL_TIME: number;
  GLOBAL_ANTISPAM_TIME: number;
  ATTACK_ANIMATION_TIME: number;
  LEVEL_UP_ANIMATION_ID: number;
  MAX_MAP_DROPS: number;
}

export interface AssetManifest {
  graphics: Record<string, string[]>;
  audio: Record<string, string[]>;
}
