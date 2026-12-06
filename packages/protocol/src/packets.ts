/**
 * Complete Client <-> Server Packet Builders & Parsers for all 87 VXA-OS Opcodes.
 */

import { BufferReader, BufferWriter, VxaTime } from './buffer.js';
import { Packet } from './enums.js';
import { md5 } from './md5.js';

export const DEFAULT_GAME_VERSION = 12983;
export const DEFAULT_MAX_EQUIPS = 9;
export const DEFAULT_MAX_HOTBAR = 9;
export const DEFAULT_MAX_PLAYER_SWITCHES = 100;
export const DEFAULT_MAX_PLAYER_VARIABLES = 100;

export interface CharacterSummary {
  slotId: number;
  name: string;
  characterName: string;
  characterIndex: number;
  faceName: string;
  faceIndex: number;
  sex: number;
  /** [weaponId, ...8 armorIds] */
  equips: number[];
}

export interface InventoryEntry {
  id: number;
  amount: number;
}

export interface HotbarEntry {
  type: number;
  itemId: number;
}

export interface QuestProgressEntry {
  questId: number;
  state: number;
}

export interface SelfSwitchEntry {
  mapId: number;
  eventId: number;
  ch: string;
  value: boolean;
}

export interface UseActorPayload {
  playerId: number;
  name: string;
  characterName: string;
  characterIndex: number;
  faceName: string;
  faceIndex: number;
  classId: number;
  sex: number;
  equips: number[];
  paramBase: number[];
  hp: number;
  mp: number;
  exp: number;
  points: number;
  guildName: string;
  gold: number;
  items: InventoryEntry[];
  weapons: InventoryEntry[];
  armors: InventoryEntry[];
  skills: number[];
  friends: string[];
  quests: QuestProgressEntry[];
  hotbar: HotbarEntry[];
  switches: boolean[];
  variables: number[];
  selfSwitches: SelfSwitchEntry[];
  mapId: number;
  x: number;
  y: number;
  direction: number;
}

export interface NetPlayerPayload {
  playerId: number;
  group: number;
  name: string;
  characterName: string;
  characterIndex: number;
  sex: number;
  equips: number[];
  mhpBase: number;
  hp: number;
  exp: number;
  guildName: string;
  x: number;
  y: number;
  direction: number;
}

export interface PartyMemberPayload {
  playerId: number;
  name: string;
  characterName: string;
  characterIndex: number;
  sex: number;
  equips: number[];
  mhpBase: number;
  hp: number;
  exp: number;
}

// ============================================================================
// CLIENT -> SERVER PACKET ENCODERS (Exact match with [VS] Send_Data.rb)
// ============================================================================

export const ClientPackets = {
  login(user: string, pass: string, version = DEFAULT_GAME_VERSION): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.LOGIN)
      .writeString(user)
      .writeString(md5(pass))
      .writeShort(version)
      .toBytes();
  },

  createAccount(user: string, pass: string, email: string, version = DEFAULT_GAME_VERSION): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.CREATE_ACCOUNT)
      .writeString(user)
      .writeString(md5(pass))
      .writeString(email)
      .writeShort(version)
      .toBytes();
  },

  createActor(
    actorSlotId: number,
    name: string,
    characterIndex: number,
    classId: number,
    sex: number,
    params: number[],
  ): Uint8Array {
    const w = new BufferWriter()
      .writeByte(Packet.CREATE_ACTOR)
      .writeByte(actorSlotId)
      .writeString(name)
      .writeByte(characterIndex)
      .writeShort(classId)
      .writeByte(sex);
    for (let i = 0; i < 8; i++) w.writeByte(params[i] ?? 0);
    return w.toBytes();
  },

  removeActor(actorSlotId: number, pass: string): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.REMOVE_ACTOR)
      .writeByte(actorSlotId)
      .writeString(md5(pass))
      .toBytes();
  },

  useActor(actorSlotId: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.USE_ACTOR).writeByte(actorSlotId).toBytes();
  },

  playerMove(direction: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.PLAYER_MOVE).writeByte(direction).toBytes();
  },

  chatMessage(message: string, talkType: number, playerName = ''): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.CHAT_MSG)
      .writeString(message)
      .writeByte(talkType)
      .writeString(playerName)
      .toBytes();
  },

  playerAttack(): Uint8Array {
    return new BufferWriter().writeByte(Packet.PLAYER_ATTACK).toBytes();
  },

  useItem(itemId: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.USE_ITEM).writeShort(itemId).toBytes();
  },

  useSkill(skillId: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.USE_SKILL).writeShort(skillId).toBytes();
  },

  balloon(balloonId: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.BALLOON).writeByte(balloonId).toBytes();
  },

  useHotbar(slotId: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.USE_HOTBAR).writeByte(slotId).toBytes();
  },

  addDrop(itemId: number, kind: number, amount: number): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.ADD_DROP)
      .writeShort(itemId)
      .writeByte(kind)
      .writeShort(amount)
      .toBytes();
  },

  removeDrop(dropIndex: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.REMOVE_DROP).writeByte(dropIndex).toBytes();
  },

  addParam(paramId: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.PLAYER_PARAM).writeByte(paramId).toBytes();
  },

  playerEquip(itemId: number, slotId: number): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.PLAYER_EQUIP)
      .writeByte(slotId)
      .writeShort(itemId)
      .toBytes();
  },

  playerHotbar(slotId: number, type: number, itemId: number): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.PLAYER_HOTBAR)
      .writeByte(slotId)
      .writeByte(type)
      .writeShort(itemId)
      .toBytes();
  },

  target(targetId: number, type: number): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.TARGET)
      .writeByte(type)
      .writeShort(targetId)
      .toBytes();
  },

  openFriends(): Uint8Array {
    return new BufferWriter().writeByte(Packet.OPEN_FRIENDS).toBytes();
  },

  removeFriend(index: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.REMOVE_FRIEND).writeByte(index).toBytes();
  },

  createGuild(name: string, flag64: number[]): Uint8Array {
    const w = new BufferWriter().writeByte(Packet.CREATE_GUILD).writeString(name);
    for (let i = 0; i < 64; i++) w.writeByte(flag64[i] ?? 255);
    return w.toBytes();
  },

  openGuild(): Uint8Array {
    return new BufferWriter().writeByte(Packet.OPEN_GUILD).toBytes();
  },

  guildLeader(name: string): Uint8Array {
    return new BufferWriter().writeByte(Packet.GUILD_LEADER).writeString(name).toBytes();
  },

  guildNotice(notice: string): Uint8Array {
    return new BufferWriter().writeByte(Packet.GUILD_NOTICE).writeString(notice).toBytes();
  },

  removeGuildMember(name: string): Uint8Array {
    return new BufferWriter().writeByte(Packet.REMOVE_GUILD_MEMBER).writeString(name).toBytes();
  },

  guildRequest(name: string): Uint8Array {
    return new BufferWriter().writeByte(Packet.GUILD_REQUEST).writeString(name).toBytes();
  },

  leaveGuild(): Uint8Array {
    return new BufferWriter().writeByte(Packet.LEAVE_GUILD).toBytes();
  },

  leaveParty(): Uint8Array {
    return new BufferWriter().writeByte(Packet.LEAVE_PARTY).toBytes();
  },

  choice(index: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.CHOICE).writeInt(index).toBytes();
  },

  bankItem(itemId: number, kind: number, amount: number): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.BANK_ITEM)
      .writeShort(itemId)
      .writeByte(kind)
      .writeShort(amount)
      .toBytes();
  },

  bankGold(amount: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.BANK_GOLD).writeInt(amount).toBytes();
  },

  closeWindow(): Uint8Array {
    return new BufferWriter().writeByte(Packet.CLOSE_WINDOW).toBytes();
  },

  buyItem(shopSlotIndex: number, amount: number): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.BUY_ITEM)
      .writeByte(shopSlotIndex)
      .writeShort(amount)
      .toBytes();
  },

  sellItem(itemId: number, kind: number, amount: number): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.SELL_ITEM)
      .writeShort(itemId)
      .writeByte(kind)
      .writeShort(amount)
      .toBytes();
  },

  choiceTeleport(index: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.CHOICE_TELEPORT).writeByte(index).toBytes();
  },

  nextEventCommand(): Uint8Array {
    return new BufferWriter().writeByte(Packet.NEXT_COMMAND).toBytes();
  },

  request(type: number, playerId = -1): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.REQUEST)
      .writeByte(type)
      .writeShort(playerId)
      .toBytes();
  },

  acceptRequest(): Uint8Array {
    return new BufferWriter().writeByte(Packet.ACCEPT_REQUEST).toBytes();
  },

  declineRequest(): Uint8Array {
    return new BufferWriter().writeByte(Packet.DECLINE_REQUEST).toBytes();
  },

  tradeItem(itemId: number, kind: number, amount: number): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.TRADE_ITEM)
      .writeShort(itemId)
      .writeByte(kind)
      .writeShort(amount)
      .toBytes();
  },

  tradeGold(amount: number): Uint8Array {
    return new BufferWriter().writeByte(Packet.TRADE_GOLD).writeInt(amount).toBytes();
  },

  logout(): Uint8Array {
    return new BufferWriter().writeByte(Packet.LOGOUT).toBytes();
  },

  adminCommand(command: number, str: string, int1 = 0, int2 = 0, int3 = 0): Uint8Array {
    return new BufferWriter()
      .writeByte(Packet.ADMIN_COMMAND)
      .writeByte(command)
      .writeString(str)
      .writeInt(int1)
      .writeInt(int2)
      .writeShort(int3)
      .toBytes();
  },
};

// ============================================================================
// SERVER -> CLIENT PACKET DECODERS (Exact match with [VS] Handle_Data.rb)
// ============================================================================

export type ServerPacketEvent =
  | { type: 'LOGIN'; group: number; vipTime: VxaTime; actors: CharacterSummary[] }
  | { type: 'FAIL_LOGIN'; reason: number }
  | { type: 'CREATE_ACCOUNT'; result: number }
  | { type: 'ACTOR'; actor: CharacterSummary }
  | { type: 'FAIL_CREATE_ACTOR' }
  | { type: 'REMOVE_ACTOR'; slotId: number }
  | { type: 'USE_ACTOR'; data: UseActorPayload }
  | { type: 'MOTD'; motd: string }
  | { type: 'PLAYER_DATA'; player: NetPlayerPayload }
  | { type: 'REMOVE_PLAYER'; playerId: number }
  | { type: 'PLAYER_MOVE'; playerId: number; x: number; y: number; direction: number }
  | { type: 'MAP_MSG'; playerId: number; colorId: number; message: string }
  | { type: 'CHAT_MSG'; colorId: number; message: string }
  | { type: 'ALERT_MSG'; alertType: number }
  | {
      type: 'ATTACK_PLAYER';
      attackerId: number;
      attackerType: number;
      aniIndex: number;
      playerId: number;
      hpDamage: number;
      mpDamage: number;
      critical: boolean;
      animationId: number;
      notShowMissed: boolean;
    }
  | {
      type: 'ATTACK_ENEMY';
      attackerId: number;
      attackerType: number;
      aniIndex: number;
      eventId: number;
      hpDamage: number;
      mpDamage: number;
      critical: boolean;
      animationId: number;
    }
  | {
      type: 'ANIMATION';
      attackerId: number;
      attackerType: number;
      aniIndex: number;
      characterId: number;
      characterType: number;
      animationId: number;
    }
  | { type: 'BALLOON'; characterId: number; characterType: number; balloonId: number }
  | { type: 'ENEMY_REVIVE'; eventId: number }
  | { type: 'EVENT_DATA'; eventId: number; x: number; y: number; direction: number; hp: number }
  | { type: 'EVENT_MOVE'; eventId: number; x: number; y: number; direction: number }
  | { type: 'ADD_DROP'; itemId: number; kind: number; amount: number; x: number; y: number }
  | { type: 'REMOVE_DROP'; dropIndex: number }
  | {
      type: 'ADD_PROJECTILE';
      startX: number;
      startY: number;
      finishX: number;
      finishY: number;
      targetX: number;
      targetY: number;
      projectileType: number;
      projectileId: number;
    }
  | { type: 'PLAYER_VITALS'; playerId: number; hp: number; mp: number }
  | { type: 'PLAYER_EXP'; playerId: number; exp: number }
  | { type: 'PLAYER_STATE'; stateId: number; addState: boolean }
  | { type: 'PLAYER_BUFF'; paramId: number; buffLevel: number }
  | {
      type: 'PLAYER_ITEM';
      itemId: number;
      kind: number;
      amount: number;
      dropSound: boolean;
      popup: boolean;
    }
  | { type: 'PLAYER_GOLD'; amount: number; shopSound: boolean; popup: boolean }
  | { type: 'PLAYER_PARAM'; playerId: number; paramId: number; value: number }
  | { type: 'PLAYER_EQUIP'; playerId: number; slotId: number; itemId: number }
  | { type: 'PLAYER_SKILL'; skillId: number; learn: boolean }
  | { type: 'PLAYER_CLASS'; classId: number }
  | { type: 'PLAYER_SEX'; playerId: number; sex: number }
  | {
      type: 'PLAYER_GRAPHIC';
      playerId: number;
      characterName: string;
      characterIndex: number;
      faceName: string;
      faceIndex: number;
    }
  | { type: 'PLAYER_POINTS'; points: number }
  | { type: 'PLAYER_HOTBAR'; slotId: number; hotbarType: number; itemId: number }
  | { type: 'TARGET'; targetType: number; targetId: number }
  | { type: 'TRANSFER'; mapId: number; x: number; y: number; direction: number }
  | { type: 'OPEN_FRIENDS'; onlineFriends: string[] }
  | { type: 'ADD_FRIEND'; name: string }
  | { type: 'REMOVE_FRIEND'; index: number }
  | { type: 'OPEN_CREATE_GUILD' }
  | {
      type: 'OPEN_GUILD';
      leader: string;
      notice: string;
      flag: number[];
      onlineSize: number;
      members: string[];
    }
  | { type: 'GUILD_LEADER'; leader: string }
  | { type: 'GUILD_NOTICE'; notice: string }
  | { type: 'GUILD_NAME'; guildName: string; playerId: number }
  | { type: 'REMOVE_GUILD_MEMBER'; playerName: string }
  | { type: 'JOIN_PARTY'; member: PartyMemberPayload }
  | { type: 'LEAVE_PARTY'; playerId: number }
  | { type: 'DISSOLVE_PARTY' }
  | {
      type: 'OPEN_BANK';
      gold: number;
      items: InventoryEntry[];
      weapons: InventoryEntry[];
      armors: InventoryEntry[];
    }
  | { type: 'BANK_ITEM'; itemId: number; kind: number; amount: number }
  | { type: 'BANK_GOLD'; amount: number }
  | { type: 'CLOSE_WINDOW' }
  | { type: 'OPEN_SHOP'; eventId: number; index: number }
  | { type: 'OPEN_TELEPORT'; teleportId: number }
  | { type: 'EVENT_COMMAND'; eventId: number; initialIndex: number; finalIndex: number }
  | { type: 'REQUEST'; requestType: number; playerName: string; guildName: string }
  | { type: 'ACCEPT_REQUEST'; requestType: number }
  | { type: 'TRADE_ITEM'; playerId: number; itemId: number; kind: number; amount: number }
  | { type: 'TRADE_GOLD'; playerId: number; amount: number }
  | { type: 'ADD_QUEST'; questId: number }
  | { type: 'FINISH_QUEST'; questId: number }
  | { type: 'VIP_DAYS'; vipTime: VxaTime }
  | { type: 'LOGOUT'; actor: CharacterSummary }
  | { type: 'ADMIN_COMMAND'; command: number; message: string }
  | { type: 'SWITCH'; switchId: number; value: boolean }
  | { type: 'VARIABLE'; variableId: number; value: number }
  | { type: 'SELF_SWITCH'; mapId: number; eventId: number; ch: string; value: boolean }
  | { type: 'NET_SWITCHES'; globalSwitches: boolean[] }
  | { type: 'UNKNOWN'; opcode: number };

function readActorSummary(r: BufferReader, maxEquips: number): CharacterSummary {
  const slotId = r.readByte();
  const name = r.readString();
  const characterName = r.readString();
  const characterIndex = r.readByte();
  const faceName = r.readString();
  const faceIndex = r.readByte();
  const sex = r.readByte();
  const equips: number[] = [];
  for (let i = 0; i < maxEquips; i++) equips.push(r.readShort());
  return {
    slotId,
    name,
    characterName,
    characterIndex,
    faceName,
    faceIndex,
    sex,
    equips,
  };
}

export function decodeServerPacket(
  payload: Uint8Array,
  opts?: {
    maxEquips?: number;
    maxHotbar?: number;
    maxPlayerSwitches?: number;
    maxPlayerVariables?: number;
  },
): ServerPacketEvent {
  const maxEquips = opts?.maxEquips ?? DEFAULT_MAX_EQUIPS;
  const maxHotbar = opts?.maxHotbar ?? DEFAULT_MAX_HOTBAR;
  const maxPlayerSwitches = opts?.maxPlayerSwitches ?? DEFAULT_MAX_PLAYER_SWITCHES;
  const maxPlayerVariables = opts?.maxPlayerVariables ?? DEFAULT_MAX_PLAYER_VARIABLES;

  const r = new BufferReader(payload);
  const header = r.readByte();

  switch (header) {
    case Packet.LOGIN: {
      const group = r.readByte();
      const vipTime = r.readTime();
      const size = r.readByte();
      const actors: CharacterSummary[] = [];
      for (let i = 0; i < size; i++) actors.push(readActorSummary(r, maxEquips));
      return { type: 'LOGIN', group, vipTime, actors };
    }
    case Packet.FAIL_LOGIN:
      return { type: 'FAIL_LOGIN', reason: r.readByte() };
    case Packet.CREATE_ACCOUNT:
      return { type: 'CREATE_ACCOUNT', result: r.readByte() };
    case Packet.ACTOR:
      return { type: 'ACTOR', actor: readActorSummary(r, maxEquips) };
    case Packet.FAIL_CREATE_ACTOR:
      return { type: 'FAIL_CREATE_ACTOR' };
    case Packet.REMOVE_ACTOR:
      return { type: 'REMOVE_ACTOR', slotId: r.readByte() };
    case Packet.USE_ACTOR: {
      const playerId = r.readShort();
      const name = r.readString();
      const characterName = r.readString();
      const characterIndex = r.readByte();
      const faceName = r.readString();
      const faceIndex = r.readByte();
      const classId = r.readShort();
      const sex = r.readByte();
      const equips: number[] = [];
      for (let i = 0; i < maxEquips; i++) equips.push(r.readShort());
      const paramBase: number[] = [];
      for (let i = 0; i < 8; i++) paramBase.push(r.readInt());
      const hp = r.readInt();
      const mp = r.readInt();
      const exp = r.readInt();
      const points = r.readShort();
      const guildName = r.readString();
      const gold = r.readInt();

      const itemsSize = r.readByte();
      const items: InventoryEntry[] = [];
      for (let i = 0; i < itemsSize; i++) items.push({ id: r.readShort(), amount: r.readShort() });

      const weaponsSize = r.readByte();
      const weapons: InventoryEntry[] = [];
      for (let i = 0; i < weaponsSize; i++) weapons.push({ id: r.readShort(), amount: r.readShort() });

      const armorsSize = r.readByte();
      const armors: InventoryEntry[] = [];
      for (let i = 0; i < armorsSize; i++) armors.push({ id: r.readShort(), amount: r.readShort() });

      const skillsSize = r.readByte();
      const skills: number[] = [];
      for (let i = 0; i < skillsSize; i++) skills.push(r.readShort());

      const friendsSize = r.readByte();
      const friends: string[] = [];
      for (let i = 0; i < friendsSize; i++) friends.push(r.readString());

      const questsSize = r.readByte();
      const quests: QuestProgressEntry[] = [];
      for (let i = 0; i < questsSize; i++) quests.push({ questId: r.readByte(), state: r.readByte() });

      const hotbar: HotbarEntry[] = [];
      for (let i = 0; i < maxHotbar; i++) hotbar.push({ type: r.readByte(), itemId: r.readShort() });

      const switches: boolean[] = [];
      for (let i = 0; i < maxPlayerSwitches; i++) switches.push(r.readBoolean());

      const variables: number[] = [];
      for (let i = 0; i < maxPlayerVariables; i++) variables.push(r.readShort());

      const selfSwitchSize = r.readShort();
      const selfSwitches: SelfSwitchEntry[] = [];
      for (let i = 0; i < selfSwitchSize; i++) {
        selfSwitches.push({
          mapId: r.readShort(),
          eventId: r.readShort(),
          ch: r.readString(),
          value: r.readBoolean(),
        });
      }

      const mapId = r.readShort();
      const x = r.readShort();
      const y = r.readShort();
      const direction = r.readByte();

      return {
        type: 'USE_ACTOR',
        data: {
          playerId,
          name,
          characterName,
          characterIndex,
          faceName,
          faceIndex,
          classId,
          sex,
          equips,
          paramBase,
          hp,
          mp,
          exp,
          points,
          guildName,
          gold,
          items,
          weapons,
          armors,
          skills,
          friends,
          quests,
          hotbar,
          switches,
          variables,
          selfSwitches,
          mapId,
          x,
          y,
          direction,
        },
      };
    }
    case Packet.MOTD:
      return { type: 'MOTD', motd: r.readString() };
    case Packet.PLAYER_DATA: {
      const playerId = r.readShort();
      const group = r.readByte();
      const name = r.readString();
      const characterName = r.readString();
      const characterIndex = r.readByte();
      const sex = r.readByte();
      const equips: number[] = [];
      for (let i = 0; i < maxEquips; i++) equips.push(r.readShort());
      const mhpBase = r.readInt();
      const hp = r.readInt();
      const exp = r.readInt();
      const guildName = r.readString();
      const x = r.readShort();
      const y = r.readShort();
      const direction = r.readByte();
      return {
        type: 'PLAYER_DATA',
        player: {
          playerId,
          group,
          name,
          characterName,
          characterIndex,
          sex,
          equips,
          mhpBase,
          hp,
          exp,
          guildName,
          x,
          y,
          direction,
        },
      };
    }
    case Packet.REMOVE_PLAYER:
      return { type: 'REMOVE_PLAYER', playerId: r.readShort() };
    case Packet.PLAYER_MOVE:
      return {
        type: 'PLAYER_MOVE',
        playerId: r.readShort(),
        x: r.readShort(),
        y: r.readShort(),
        direction: r.readByte(),
      };
    case Packet.MAP_MSG:
      return {
        type: 'MAP_MSG',
        playerId: r.readShort(),
        colorId: r.readByte(),
        message: r.readString(),
      };
    case Packet.CHAT_MSG:
      return {
        type: 'CHAT_MSG',
        colorId: r.readByte(),
        message: r.readString(),
      };
    case Packet.ALERT_MSG:
      return { type: 'ALERT_MSG', alertType: r.readByte() };
    case Packet.ATTACK_PLAYER:
      return {
        type: 'ATTACK_PLAYER',
        attackerId: r.readShort(),
        attackerType: r.readByte(),
        aniIndex: r.readByte(),
        playerId: r.readShort(),
        hpDamage: r.readInt(),
        mpDamage: r.readInt(),
        critical: r.readBoolean(),
        animationId: r.readShort(),
        notShowMissed: r.readBoolean(),
      };
    case Packet.ATTACK_ENEMY:
      return {
        type: 'ATTACK_ENEMY',
        attackerId: r.readShort(),
        attackerType: r.readByte(),
        aniIndex: r.readByte(),
        eventId: r.readShort(),
        hpDamage: r.readInt(),
        mpDamage: r.readInt(),
        critical: r.readBoolean(),
        animationId: r.readShort(),
      };
    case Packet.ANIMATION:
      return {
        type: 'ANIMATION',
        attackerId: r.readShort(),
        attackerType: r.readByte(),
        aniIndex: r.readByte(),
        characterId: r.readShort(),
        characterType: r.readByte(),
        animationId: r.readShort(),
      };
    case Packet.BALLOON:
      return {
        type: 'BALLOON',
        characterId: r.readShort(),
        characterType: r.readByte(),
        balloonId: r.readByte(),
      };
    case Packet.ENEMY_REVIVE:
      return { type: 'ENEMY_REVIVE', eventId: r.readShort() };
    case Packet.EVENT_DATA:
      return {
        type: 'EVENT_DATA',
        eventId: r.readShort(),
        x: r.readShort(),
        y: r.readShort(),
        direction: r.readByte(),
        hp: r.readInt(),
      };
    case Packet.EVENT_MOVE:
      return {
        type: 'EVENT_MOVE',
        eventId: r.readShort(),
        x: r.readShort(),
        y: r.readShort(),
        direction: r.readByte(),
      };
    case Packet.ADD_DROP:
      return {
        type: 'ADD_DROP',
        itemId: r.readShort(),
        kind: r.readByte(),
        amount: r.readShort(),
        x: r.readShort(),
        y: r.readShort(),
      };
    case Packet.REMOVE_DROP:
      return { type: 'REMOVE_DROP', dropIndex: r.readByte() };
    case Packet.ADD_PROJECTILE:
      return {
        type: 'ADD_PROJECTILE',
        startX: r.readShort(),
        startY: r.readShort(),
        finishX: r.readShort(),
        finishY: r.readShort(),
        targetX: r.readShort(),
        targetY: r.readShort(),
        projectileType: r.readByte(),
        projectileId: r.readByte(),
      };
    case Packet.PLAYER_VITALS:
      return {
        type: 'PLAYER_VITALS',
        playerId: r.readShort(),
        hp: r.readInt(),
        mp: r.readInt(),
      };
    case Packet.PLAYER_EXP:
      return {
        type: 'PLAYER_EXP',
        playerId: r.readShort(),
        exp: r.readInt(),
      };
    case Packet.PLAYER_STATE:
      return {
        type: 'PLAYER_STATE',
        stateId: r.readShort(),
        addState: r.readBoolean(),
      };
    case Packet.PLAYER_BUFF:
      return {
        type: 'PLAYER_BUFF',
        paramId: r.readByte(),
        buffLevel: r.readShort(),
      };
    case Packet.PLAYER_ITEM:
      return {
        type: 'PLAYER_ITEM',
        itemId: r.readShort(),
        kind: r.readByte(),
        amount: r.readShort(),
        dropSound: r.readBoolean(),
        popup: r.readBoolean(),
      };
    case Packet.PLAYER_GOLD:
      return {
        type: 'PLAYER_GOLD',
        amount: r.readInt(),
        shopSound: r.readBoolean(),
        popup: r.readBoolean(),
      };
    case Packet.PLAYER_PARAM:
      return {
        type: 'PLAYER_PARAM',
        playerId: r.readShort(),
        paramId: r.readByte(),
        value: r.readShort(),
      };
    case Packet.PLAYER_EQUIP:
      return {
        type: 'PLAYER_EQUIP',
        playerId: r.readShort(),
        slotId: r.readByte(),
        itemId: r.readShort(),
      };
    case Packet.PLAYER_SKILL:
      return {
        type: 'PLAYER_SKILL',
        skillId: r.readShort(),
        learn: r.readBoolean(),
      };
    case Packet.PLAYER_CLASS:
      return { type: 'PLAYER_CLASS', classId: r.readShort() };
    case Packet.PLAYER_SEX:
      return {
        type: 'PLAYER_SEX',
        playerId: r.readShort(),
        sex: r.readByte(),
      };
    case Packet.PLAYER_GRAPHIC:
      return {
        type: 'PLAYER_GRAPHIC',
        playerId: r.readShort(),
        characterName: r.readString(),
        characterIndex: r.readByte(),
        faceName: r.readString(),
        faceIndex: r.readByte(),
      };
    case Packet.PLAYER_POINTS:
      return { type: 'PLAYER_POINTS', points: r.readShort() };
    case Packet.PLAYER_HOTBAR:
      return {
        type: 'PLAYER_HOTBAR',
        slotId: r.readByte(),
        hotbarType: r.readByte(),
        itemId: r.readShort(),
      };
    case Packet.TARGET:
      return {
        type: 'TARGET',
        targetType: r.readByte(),
        targetId: r.readShort(),
      };
    case Packet.TRANSFER:
      return {
        type: 'TRANSFER',
        mapId: r.readShort(),
        x: r.readShort(),
        y: r.readShort(),
        direction: r.readByte(),
      };
    case Packet.OPEN_FRIENDS: {
      const size = r.readByte();
      const onlineFriends: string[] = [];
      for (let i = 0; i < size; i++) onlineFriends.push(r.readString());
      return { type: 'OPEN_FRIENDS', onlineFriends };
    }
    case Packet.ADD_FRIEND:
      return { type: 'ADD_FRIEND', name: r.readString() };
    case Packet.REMOVE_FRIEND:
      return { type: 'REMOVE_FRIEND', index: r.readByte() };
    case Packet.OPEN_CREATE_GUILD:
      return { type: 'OPEN_CREATE_GUILD' };
    case Packet.OPEN_GUILD: {
      const leader = r.readString();
      const notice = r.readString();
      const flag: number[] = [];
      for (let i = 0; i < 64; i++) flag.push(r.readByte());
      const membersSize = r.readByte();
      const onlineSize = r.readByte();
      const members: string[] = [];
      for (let i = 0; i < membersSize; i++) members.push(r.readString());
      return { type: 'OPEN_GUILD', leader, notice, flag, onlineSize, members };
    }
    case Packet.GUILD_LEADER:
      return { type: 'GUILD_LEADER', leader: r.readString() };
    case Packet.GUILD_NOTICE:
      return { type: 'GUILD_NOTICE', notice: r.readString() };
    case Packet.GUILD_NAME:
      return {
        type: 'GUILD_NAME',
        guildName: r.readString(),
        playerId: r.readShort(),
      };
    case Packet.REMOVE_GUILD_MEMBER:
      return { type: 'REMOVE_GUILD_MEMBER', playerName: r.readString() };
    case Packet.JOIN_PARTY: {
      const playerId = r.readShort();
      const name = r.readString();
      const characterName = r.readString();
      const characterIndex = r.readByte();
      const sex = r.readByte();
      const equips: number[] = [];
      for (let i = 0; i < maxEquips; i++) equips.push(r.readShort());
      const mhpBase = r.readInt();
      const hp = r.readInt();
      const exp = r.readInt();
      return {
        type: 'JOIN_PARTY',
        member: {
          playerId,
          name,
          characterName,
          characterIndex,
          sex,
          equips,
          mhpBase,
          hp,
          exp,
        },
      };
    }
    case Packet.LEAVE_PARTY:
      return { type: 'LEAVE_PARTY', playerId: r.readShort() };
    case Packet.DISSOLVE_PARTY:
      return { type: 'DISSOLVE_PARTY' };
    case Packet.OPEN_BANK: {
      const gold = r.readInt();
      const itemsSize = r.readByte();
      const items: InventoryEntry[] = [];
      for (let i = 0; i < itemsSize; i++) items.push({ id: r.readShort(), amount: r.readShort() });
      const weaponsSize = r.readByte();
      const weapons: InventoryEntry[] = [];
      for (let i = 0; i < weaponsSize; i++) weapons.push({ id: r.readShort(), amount: r.readShort() });
      const armorsSize = r.readByte();
      const armors: InventoryEntry[] = [];
      for (let i = 0; i < armorsSize; i++) armors.push({ id: r.readShort(), amount: r.readShort() });
      return { type: 'OPEN_BANK', gold, items, weapons, armors };
    }
    case Packet.BANK_ITEM:
      return {
        type: 'BANK_ITEM',
        itemId: r.readShort(),
        kind: r.readByte(),
        amount: r.readShort(),
      };
    case Packet.BANK_GOLD:
      return { type: 'BANK_GOLD', amount: r.readInt() };
    case Packet.CLOSE_WINDOW:
      return { type: 'CLOSE_WINDOW' };
    case Packet.OPEN_SHOP:
      return {
        type: 'OPEN_SHOP',
        eventId: r.readShort(),
        index: r.readShort(),
      };
    case Packet.OPEN_TELEPORT:
      return { type: 'OPEN_TELEPORT', teleportId: r.readByte() };
    case Packet.EVENT_COMMAND:
      return {
        type: 'EVENT_COMMAND',
        eventId: r.readShort(),
        initialIndex: r.readShort(),
        finalIndex: r.readShort(),
      };
    case Packet.REQUEST:
      return {
        type: 'REQUEST',
        requestType: r.readByte(),
        playerName: r.readString(),
        guildName: r.readString(),
      };
    case Packet.ACCEPT_REQUEST:
      return { type: 'ACCEPT_REQUEST', requestType: r.readByte() };
    case Packet.TRADE_ITEM:
      return {
        type: 'TRADE_ITEM',
        playerId: r.readShort(),
        itemId: r.readShort(),
        kind: r.readByte(),
        amount: r.readShort(),
      };
    case Packet.TRADE_GOLD:
      return {
        type: 'TRADE_GOLD',
        playerId: r.readShort(),
        amount: r.readInt(),
      };
    case Packet.ADD_QUEST:
      return { type: 'ADD_QUEST', questId: r.readByte() };
    case Packet.FINISH_QUEST:
      return { type: 'FINISH_QUEST', questId: r.readByte() };
    case Packet.VIP_DAYS:
      return { type: 'VIP_DAYS', vipTime: r.readTime() };
    case Packet.LOGOUT:
      return { type: 'LOGOUT', actor: readActorSummary(r, maxEquips) };
    case Packet.ADMIN_COMMAND:
      return {
        type: 'ADMIN_COMMAND',
        command: r.readByte(),
        message: r.readString(),
      };
    case Packet.SWITCH:
      return {
        type: 'SWITCH',
        switchId: r.readShort(),
        value: r.readBoolean(),
      };
    case Packet.VARIABLE:
      return {
        type: 'VARIABLE',
        variableId: r.readShort(),
        value: r.readShort(),
      };
    case Packet.SELF_SWITCH:
      return {
        type: 'SELF_SWITCH',
        mapId: r.readShort(),
        eventId: r.readShort(),
        ch: r.readString(),
        value: r.readBoolean(),
      };
    case Packet.NET_SWITCHES: {
      const globalSwitches: boolean[] = [];
      for (let i = 0; i < 100; i++) globalSwitches.push(r.readBoolean());
      return { type: 'NET_SWITCHES', globalSwitches };
    }
    default:
      return { type: 'UNKNOWN', opcode: header };
  }
}
