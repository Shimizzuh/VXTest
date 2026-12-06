/**
 * Exact VXA-OS v2.1.6 Enumerations (1:1 match with Client/Scripts/[VS] Enums.rb & Enums.json).
 */

export const Sex = {
  MALE: 0,
  FEMALE: 1,
} as const;

export const Packet = {
  NONE: 0,
  LOGIN: 1,
  FAIL_LOGIN: 2,
  CREATE_ACCOUNT: 3,
  CREATE_ACTOR: 4,
  FAIL_CREATE_ACTOR: 5,
  ACTOR: 6,
  REMOVE_ACTOR: 7,
  USE_ACTOR: 8,
  MOTD: 9,
  PLAYER_DATA: 10,
  REMOVE_PLAYER: 11,
  PLAYER_MOVE: 12,
  MAP_MSG: 13,
  CHAT_MSG: 14,
  ALERT_MSG: 15,
  PLAYER_ATTACK: 16,
  ATTACK_PLAYER: 17,
  ATTACK_ENEMY: 18,
  USE_ITEM: 19,
  USE_SKILL: 20,
  ANIMATION: 21,
  BALLOON: 22,
  USE_HOTBAR: 23,
  ENEMY_REVIVE: 24,
  EVENT_DATA: 25,
  EVENT_MOVE: 26,
  ADD_DROP: 27,
  REMOVE_DROP: 28,
  ADD_PROJECTILE: 29,
  PLAYER_VITALS: 30,
  PLAYER_EXP: 31,
  PLAYER_STATE: 32,
  PLAYER_BUFF: 33,
  PLAYER_ITEM: 34,
  PLAYER_GOLD: 35,
  PLAYER_PARAM: 36,
  PLAYER_EQUIP: 37,
  PLAYER_SKILL: 38,
  PLAYER_CLASS: 39,
  PLAYER_SEX: 40,
  PLAYER_GRAPHIC: 41,
  PLAYER_POINTS: 42,
  PLAYER_HOTBAR: 43,
  TARGET: 44,
  TRANSFER: 45,
  OPEN_FRIENDS: 46,
  ADD_FRIEND: 47,
  REMOVE_FRIEND: 48,
  OPEN_CREATE_GUILD: 49,
  CREATE_GUILD: 50,
  OPEN_GUILD: 51,
  GUILD_NAME: 52,
  GUILD_LEADER: 53,
  GUILD_NOTICE: 54,
  REMOVE_GUILD_MEMBER: 55,
  GUILD_REQUEST: 56,
  LEAVE_GUILD: 57,
  JOIN_PARTY: 58,
  LEAVE_PARTY: 59,
  DISSOLVE_PARTY: 60,
  CHOICE: 61,
  OPEN_BANK: 62,
  BANK_ITEM: 63,
  BANK_GOLD: 64,
  CLOSE_WINDOW: 65,
  OPEN_SHOP: 66,
  BUY_ITEM: 67,
  SELL_ITEM: 68,
  OPEN_TELEPORT: 69,
  CHOICE_TELEPORT: 70,
  EVENT_COMMAND: 71,
  NEXT_COMMAND: 72,
  REQUEST: 73,
  ACCEPT_REQUEST: 74,
  DECLINE_REQUEST: 75,
  TRADE_ITEM: 76,
  TRADE_GOLD: 77,
  ADD_QUEST: 78,
  FINISH_QUEST: 79,
  VIP_DAYS: 80,
  LOGOUT: 81,
  ADMIN_COMMAND: 82,
  SWITCH: 83,
  VARIABLE: 84,
  SELF_SWITCH: 85,
  NET_SWITCHES: 86,
} as const;

export const Group = {
  STANDARD: 0,
  MONITOR: 1,
  ADMIN: 2,
} as const;

export const Dir = {
  DOWN_LEFT: 1,
  DOWN: 2,
  DOWN_RIGHT: 3,
  LEFT: 4,
  RIGHT: 6,
  UP_LEFT: 7,
  UP: 8,
  UP_RIGHT: 9,
} as const;

export const Chat = {
  MAP: 0,
  GLOBAL: 1,
  PARTY: 2,
  GUILD: 3,
  PRIVATE: 4,
} as const;

export const LoginError = {
  SERVER_FULL: 0,
  IP_BANNED: 1,
  OLD_VERSION: 2,
  ACC_BANNED: 3,
  INVALD_USER: 4,
  MULTI_ACCOUNT: 5,
  INVALID_PASS: 6,
  IP_BLOCKED: 7,
  INACTIVITY: 8,
} as const;

export const RegisterResult = {
  ACC_EXIST: 0,
  SUCCESSFUL: 1,
} as const;

export const AlertType = {
  INVALID_NAME: 0,
  TELEPORTED: 1,
  PULLED: 2,
  ATTACK_ADMIN: 3,
  BUSY: 4,
  IN_PARTY: 5,
  IN_GUILD: 6,
  GUILD_EXIST: 7,
  NOT_GUILD_LEADER: 8,
  FULL_GUILD: 9,
  NOT_PICK_UP_DROP: 10,
  REQUEST_DECLINED: 11,
  TRADE_DECLINED: 12,
  TRADE_FINISHED: 13,
  FULL_INV: 14,
  FULL_TRADE: 15,
  FULL_BANK: 16,
  MUTED: 17,
} as const;

export const HotbarType = {
  NONE: 0,
  ITEM: 1,
  SKILL: 2,
} as const;

export const AdminCommand = {
  KICK: 0,
  TELEPORT: 1,
  GO: 2,
  PULL: 3,
  ITEM: 4,
  WEAPON: 5,
  ARMOR: 6,
  GOLD: 7,
  BAN_IP: 8,
  BAN_ACC: 9,
  UNBAN: 10,
  SWITCH: 11,
  MOTD: 12,
  MUTE: 13,
  MSG: 14,
} as const;

export const ProjectileType = {
  WEAPON: 0,
  SKILL: 1,
} as const;

export const TargetType = {
  NONE: 0,
  PLAYER: 1,
  ENEMY: 2,
} as const;

export const MouseDragType = {
  NONE: 0,
  ITEM: 1,
  SKILL: 2,
  EQUIP: 3,
  SHOP: 4,
  TRADE: 5,
  BANK: 6,
} as const;

export const CursorType = {
  NONE: 0,
  EVENT: 1,
  ENEMY: 2,
  PLAYER: 3,
  DROP: 4,
} as const;

export const AmountType = {
  BUY_ITEM: 0,
  SELL_ITEM: 1,
  DROP_ITEM: 2,
  ADD_TRADE_ITEM: 3,
  ADD_TRADE_GOLD: 4,
  REMOVE_TRADE_ITEM: 5,
  REMOVE_TRADE_GOLD: 6,
  DEPOSIT_ITEM: 7,
  DEPOSIT_GOLD: 8,
  WITHDRAW_ITEM: 9,
  WITHDRAW_GOLD: 10,
} as const;

export const ChoiceType = {
  REMOVE_FRIEND: 0,
  REQUEST: 1,
  FINISH_TRADE: 2,
  LEAVE_PARTY: 3,
  LEAVE_GUILD: 4,
  REMOVE_GUILD_MEMBER: 5,
  CHANGE_GUILD_LEADER: 6,
} as const;

export const RequestType = {
  NONE: 0,
  TRADE: 1,
  FINISH_TRADE: 2,
  PARTY: 3,
  FRIEND: 4,
  GUILD: 5,
} as const;

export const QuestState = {
  IN_PROGRESS: 0,
  FINISHED: 1,
} as const;

export const ItemKind = {
  ITEM: 1,
  WEAPON: 2,
  ARMOR: 3,
} as const;
