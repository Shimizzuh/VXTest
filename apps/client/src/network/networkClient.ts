import {
  AlertType,
  AdminCommand,
  ClientPackets,
  CursorType,
  decodeServerPacket,
  ItemKind,
  LoginError,
  PacketAssembler,
  ProjectileType,
  QuestState,
  RegisterResult,
  RequestType,
  ChoiceType,
  ServerPacketEvent,
  TargetType,
} from '@vxaos/protocol';
import { AudioManager } from '../audio/audioManager';
import { GameData } from '../data/gameData';
import type { RpgArmor, RpgEventCommand, RpgWeapon } from '../data/types';
import {
  allocUid,
  buildWorldMapEvents,
  computePlayerTotalParam,
  DamagePopupItem,
  isVipActive,
  LocalPlayerState,
  useGameStore,
  WorldNetPlayer,
} from '../state/gameStore';

class VxaNetworkClient {
  private ws: WebSocket | null = null;
  private assembler = new PacketAssembler();
  private healthInterval: number | null = null;
  private lastAttackTime = 0;
  private lastSkillTime = 0;
  private lastGlobalChatTime = 0;
  public skillCooldownUntil = 0;

  startHealthPolling(): void {
    this.pollHealth();
    if (this.healthInterval !== null) window.clearInterval(this.healthInterval);
    this.healthInterval = window.setInterval(() => this.pollHealth(), 6000);
  }

  async pollHealth(): Promise<void> {
    const wsUrl = useGameStore.getState().settings.wsUrl;
    const httpUrl = wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:') + '/health';
    try {
      const res = await fetch(httpUrl, { cache: 'no-store' });
      const data = await res.json();
      useGameStore.setState({
        serverOnline: Boolean(data.online),
        latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : null,
      });
    } catch {
      useGameStore.setState({ serverOnline: false, latencyMs: null });
    }
  }

  async ensureConnected(): Promise<boolean> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return true;
    this.disconnect(true);

    const wsUrl = useGameStore.getState().settings.wsUrl;
    this.assembler.reset();

    return new Promise((resolve) => {
      let settled = false;
      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          ws.close();
          resolve(false);
        }
      }, 3500);

      ws.onopen = () => {
        window.clearTimeout(timer);
        useGameStore.setState({ connected: true, serverOnline: true });
        if (!settled) {
          settled = true;
          resolve(true);
        }
      };

      ws.onmessage = (ev) => {
        if (!(ev.data instanceof ArrayBuffer)) return;
        const u8 = new Uint8Array(ev.data);
        const packets = this.assembler.push(u8);
        for (const pkt of packets) {
          const decoded = decodeServerPacket(pkt, {
            maxEquips: GameData.configs.MAX_EQUIPS,
            maxHotbar: GameData.configs.MAX_HOTBAR,
            maxPlayerSwitches: GameData.configs.MAX_PLAYER_SWITCHES,
            maxPlayerVariables: GameData.configs.MAX_PLAYER_VARIABLES,
          });
          this.handlePacket(decoded);
        }
      };

      ws.onclose = () => {
        const prevScene = useGameStore.getState().scene;
        useGameStore.setState({ connected: false });
        this.ws = null;
        if (prevScene !== 'login' && prevScene !== 'boot') {
          const currentAlert = useGameStore.getState().alertModal;
          useGameStore.setState({
            scene: 'login',
            player: null,
            loadingProgress: null,
            alertModal: currentAlert || GameData.vocab.ConnectionFailed || 'A conexão falhou!',
          });
          AudioManager.playBgm(GameData.system.title_bgm);
        }
        if (!settled) {
          settled = true;
          resolve(false);
        }
      };

      ws.onerror = () => {
        window.clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(false);
        }
      };
    });
  }

  disconnect(silent = false): void {
    if (this.ws) {
      const s = this.ws;
      this.ws = null;
      s.onclose = null;
      s.onerror = null;
      s.onmessage = null;
      try {
        s.close();
      } catch {}
    }
    if (!silent) {
      useGameStore.setState({ connected: false });
    }
  }

  sendRaw(bytes: Uint8Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(bytes);
    }
  }

  // ==========================================================================
  // High-level Client Actions
  // ==========================================================================

  async login(user: string, pass: string, remember: boolean): Promise<void> {
    const ok = await this.ensureConnected();
    if (!ok) {
      useGameStore.getState().showAlert(GameData.vocab.ServerOffline || 'O servidor está off-line!');
      return;
    }
    if (remember) useGameStore.getState().saveRememberedUser(user);
    this.sendRaw(ClientPackets.login(user, pass, GameData.configs.GAME_VERSION));
  }

  async registerAccount(user: string, pass: string, email: string): Promise<void> {
    const ok = await this.ensureConnected();
    if (!ok) {
      useGameStore.getState().showAlert(GameData.vocab.ServerOffline || 'O servidor está off-line!');
      return;
    }
    this.sendRaw(ClientPackets.createAccount(user, pass, email, GameData.configs.GAME_VERSION));
  }

  createActor(
    slotId: number,
    name: string,
    spriteIndex: number,
    classId: number,
    sex: number,
    params: number[],
  ): void {
    this.sendRaw(ClientPackets.createActor(slotId, name, spriteIndex, classId, sex, params));
  }

  removeActor(slotId: number, password: string): void {
    this.sendRaw(ClientPackets.removeActor(slotId, password));
  }

  enterWorldWithActor(slotId: number): void {
    const titles = GameData.configs.LOADING_TITLES ?? ['Title1'];
    const picked = titles[Math.floor(Math.random() * titles.length)] || 'Title1';
    const loadSecs = GameData.configs.LOADING_TIME ?? 1;
    if (loadSecs <= 0) {
      this.sendRaw(ClientPackets.useActor(slotId));
      return;
    }
    useGameStore.setState({ loadingProgress: 0, loadingTitle: picked });
    let pct = 0;
    const stepMs = Math.max(12, Math.round((loadSecs * 350) / 25));
    const timer = window.setInterval(() => {
      pct += 5;
      if (pct >= 100) {
        window.clearInterval(timer);
        useGameStore.setState({ loadingProgress: 100 });
        this.sendRaw(ClientPackets.useActor(slotId));
      } else {
        useGameStore.setState({ loadingProgress: pct });
      }
    }, stepMs);
  }

  sendMove(direction: number): void {
    const st = useGameStore.getState();
    if (!st.player || st.waitPlayerMove || st.eventMessage || st.questDialogue) return;
    useGameStore.setState({ waitPlayerMove: true });
    this.sendRaw(ClientPackets.playerMove(direction));
  }

  tryAttackOrInteract(isPassableCheck?: (x: number, y: number, d: number) => boolean): void {
    const now = performance.now();
    if (now - this.lastAttackTime < GameData.configs.ATTACK_TIME * 1000) return;
    const st = useGameStore.getState();
    const p = st.player;
    if (!p || st.eventMessage || st.questDialogue || st.isTyping) return;

    // Check ranged weapon rules if not facing an immediate event
    const weaponId = p.equips[0] ?? 0;
    const rangeCfg = weaponId > 0 ? GameData.configs.RANGE_WEAPONS[String(weaponId)] : undefined;
    const frontX = p.x + (p.direction === 6 ? 1 : p.direction === 4 ? -1 : 0);
    const frontY = p.y + (p.direction === 2 ? 1 : p.direction === 8 ? -1 : 0);
    const hasFrontEvent = Object.values(st.mapEvents).some(
      (ev) => !ev.erased && ev.activePageIndex >= 0 && ev.x === frontX && ev.y === frontY,
    );

    if (rangeCfg && !hasFrontEvent) {
      if (rangeCfg.item_id > 0 && (p.items[rangeCfg.item_id] ?? 0) <= 0) {
        st.showErrorBanner(GameData.vocab.NotAmmo || 'Você não tem munição.');
        return;
      }
      if (rangeCfg.mp_cost && p.mp < rangeCfg.mp_cost) {
        st.showErrorBanner(GameData.vocab.InsufficientMP || 'Você não tem MP suficiente.');
        return;
      }
      if (!this.validateTargetForRange(rangeCfg.range, 0, isPassableCheck)) {
        return;
      }
    }

    this.lastAttackTime = now;
    this.sendRaw(ClientPackets.playerAttack());
  }

  validateTargetForRange(
    range: number,
    aoe = 0,
    isPassableCheck?: (x: number, y: number, d: number) => boolean,
  ): boolean {
    if (aoe > 0) return true;
    const st = useGameStore.getState();
    const p = st.player;
    if (!p) return false;
    if (!st.target || st.target.type === TargetType.NONE) {
      st.showErrorBanner(GameData.vocab.NotTarget || 'Você não tem alvo.');
      return false;
    }
    const targetObj =
      st.target.type === TargetType.PLAYER
        ? st.netPlayers[st.target.id]
        : st.mapEvents[st.target.id];
    if (!targetObj) {
      st.showErrorBanner(GameData.vocab.NotTarget || 'Você não tem alvo.');
      return false;
    }
    const distOk =
      Math.abs(targetObj.x - p.x) <= range && Math.abs(targetObj.y - p.y) <= range;
    if (!distOk) {
      st.showErrorBanner(GameData.vocab.TargetNotInRange || 'Alvo fora de alcance!');
      return false;
    }
    if (isPassableCheck && this.isLineOfSightBlocked(p.x, p.y, targetObj.x, targetObj.y, isPassableCheck)) {
      st.showErrorBanner(GameData.vocab.NotSeeTarget || 'Você não está vendo o alvo.');
      return false;
    }
    if (st.target.type === TargetType.PLAYER) {
      const np = targetObj as WorldNetPlayer;
      if (np.group === 2) {
        st.showErrorBanner(GameData.vocab.AttackAdmin || 'Você não pode atacar um administrador.');
        return false;
      }
      if (!st.currentMap?.vxaos.pvp) {
        st.showErrorBanner(GameData.vocab.NonPvP || 'Você não pode atacar aqui.');
        return false;
      }
      const myLv = GameData.levelFromExp(p.classId, p.exp);
      const hisLv = GameData.levelFromExp(1, np.exp);
      if (myLv < GameData.configs.MIN_LEVEL_PVP || hisLv < GameData.configs.MIN_LEVEL_PVP) {
        st.showErrorBanner(GameData.vocab.ProtectionLevel || 'Nível insuficiente para duelar.');
        return false;
      }
    }
    return true;
  }

  isLineOfSightBlocked(
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    isPassableCheck: (x: number, y: number, d: number) => boolean,
  ): boolean {
    if (sx === tx && sy === ty) return false;
    const radians = Math.atan2(tx - sx, ty - sy);
    const speedX = Math.sin(radians);
    const speedY = Math.cos(radians);
    const rangeX = Math.abs(tx - sx);
    const rangeY = Math.abs(ty - sy);
    const dx = sx - tx;
    const dy = sy - ty;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 4 : 6) : dy > 0 ? 8 : 2;
    let x = sx;
    let y = sy;
    for (let step = 0; step < 60; step++) {
      x += speedX;
      y += speedY;
      const x2 = Math.trunc(x);
      const y2 = Math.trunc(y);
      if (Math.abs(sx - x2) > rangeX || Math.abs(sy - y2) > rangeY) break;
      if (!isPassableCheck(x2, y2, dir)) return true;
    }
    return false;
  }

  useHotbarSlot(slotId: number): void {
    const now = performance.now();
    if (now - this.lastSkillTime < GameData.configs.COOLDOWN_SKILL_TIME * 1000) return;
    const st = useGameStore.getState();
    const p = st.player;
    if (!p || st.isTyping) return;
    const entry = p.hotbar[slotId];
    if (!entry || entry.type === 0 || entry.itemId <= 0) return;

    if (entry.type === 1) {
      const item = GameData.items[entry.itemId];
      if (!item) return;
      if ((p.items[item.id] ?? 0) <= 0) {
        st.showErrorBanner(`${GameData.vocab.NotHave} ${item.name}.`);
        return;
      }
      const lv = GameData.levelFromExp(p.classId, p.exp);
      if (item.vxaos.level > 0 && lv < item.vxaos.level) {
        st.showErrorBanner(GameData.vocab.InsufficientLevel);
        return;
      }
      const forFriend = [7, 8, 9, 10, 11].includes(item.scope);
      if (!forFriend && item.scope > 0 && !this.validateTargetForRange(item.vxaos.range || 1, item.vxaos.aoe)) {
        return;
      }
    } else if (entry.type === 2) {
      const skill = GameData.skills[entry.itemId];
      if (!skill) return;
      if (p.mp < skill.mp_cost) {
        st.showErrorBanner(GameData.vocab.InsufficientMP);
        return;
      }
      const lv = GameData.levelFromExp(p.classId, p.exp);
      if (skill.vxaos.level > 0 && lv < skill.vxaos.level) {
        st.showErrorBanner(GameData.vocab.InsufficientLevel);
        return;
      }
      const forFriend = [7, 8, 9, 10, 11].includes(skill.scope);
      if (!forFriend && skill.scope > 0 && !this.validateTargetForRange(skill.vxaos.range || 1, skill.vxaos.aoe)) {
        return;
      }
    }

    this.lastSkillTime = now;
    this.skillCooldownUntil = Date.now() + GameData.configs.COOLDOWN_SKILL_TIME * 1000;
    this.sendRaw(ClientPackets.useHotbar(slotId));
  }

  useItemDirect(itemId: number): void {
    const now = performance.now();
    if (now - this.lastSkillTime < GameData.configs.COOLDOWN_SKILL_TIME * 1000) return;
    const st = useGameStore.getState();
    const p = st.player;
    const item = GameData.items[itemId];
    if (!p || !item) return;
    const lv = GameData.levelFromExp(p.classId, p.exp);
    if (item.vxaos.level > 0 && lv < item.vxaos.level) {
      st.showErrorBanner(GameData.vocab.InsufficientLevel);
      return;
    }
    const forFriend = [7, 8, 9, 10, 11].includes(item.scope);
    if (!forFriend && item.scope > 0 && !this.validateTargetForRange(item.vxaos.range || 1, item.vxaos.aoe)) {
      return;
    }
    this.lastSkillTime = now;
    this.sendRaw(ClientPackets.useItem(itemId));
  }

  useSkillDirect(skillId: number): void {
    const now = performance.now();
    if (now - this.lastSkillTime < GameData.configs.COOLDOWN_SKILL_TIME * 1000) return;
    const st = useGameStore.getState();
    const p = st.player;
    const skill = GameData.skills[skillId];
    if (!p || !skill) return;
    if (p.mp < skill.mp_cost) {
      st.showErrorBanner(GameData.vocab.InsufficientMP);
      return;
    }
    const lv = GameData.levelFromExp(p.classId, p.exp);
    if (skill.vxaos.level > 0 && lv < skill.vxaos.level) {
      st.showErrorBanner(GameData.vocab.InsufficientLevel);
      return;
    }
    const forFriend = [7, 8, 9, 10, 11].includes(skill.scope);
    if (!forFriend && skill.scope > 0 && !this.validateTargetForRange(skill.vxaos.range || 1, skill.vxaos.aoe)) {
      return;
    }
    this.lastSkillTime = now;
    this.sendRaw(ClientPackets.useSkill(skillId));
  }

  pickupDropAtFeet(): void {
    const st = useGameStore.getState();
    const p = st.player;
    if (!p || st.isTyping) return;
    const idx = st.drops.findIndex((d) => d.x === p.x && d.y === p.y);
    if (idx >= 0) {
      this.sendRaw(ClientPackets.removeDrop(idx));
    }
  }

  selectNearestEnemy(isPassableCheck?: (x: number, y: number, d: number) => boolean): void {
    const st = useGameStore.getState();
    const p = st.player;
    if (!p || st.isTyping) return;

    let bestInSightId = 0;
    let bestInSightDist = 999;
    let bestAnyId = 0;
    let bestAnyDist = 999;

    for (const ev of Object.values(st.mapEvents)) {
      if (ev.erased || ev.enemyId <= 0 || ev.hp <= 0) continue;
      const dx = Math.abs(ev.x - p.x);
      const dy = Math.abs(ev.y - p.y);
      if (dx > 10 || dy > 10) continue;
      const manhattan = dx + dy;
      const blocked = isPassableCheck
        ? this.isLineOfSightBlocked(p.x, p.y, ev.x, ev.y, isPassableCheck)
        : false;
      if (!blocked && manhattan < bestInSightDist) {
        bestInSightDist = manhattan;
        bestInSightId = ev.id;
      } else if (manhattan < bestAnyDist) {
        bestAnyDist = manhattan;
        bestAnyId = ev.id;
      }
    }

    const chosen = bestInSightId || bestAnyId;
    if (chosen > 0) {
      AudioManager.playSystem('cursor');
      this.sendRaw(ClientPackets.target(chosen, TargetType.ENEMY));
    }
  }

  sendChatMessage(text: string, channel: number, privateTarget = ''): void {
    const st = useGameStore.getState();
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed === '/clear') {
      st.clearChat();
      return;
    }
    if (channel === 1 && trimmed !== '/who') {
      const now = performance.now();
      if (now - this.lastGlobalChatTime < GameData.configs.GLOBAL_ANTISPAM_TIME * 1000) {
        st.pushChatLine(GameData.vocab.GlobalSpawning, GameData.configs.ERROR_COLOR);
        AudioManager.playSystem('buzzer');
        return;
      }
      this.lastGlobalChatTime = now;
    }
    if (channel === 2 && Object.keys(st.partyMembers).length === 0) {
      st.pushChatLine(GameData.vocab.NotParty, GameData.configs.ERROR_COLOR);
      AudioManager.playSystem('buzzer');
      return;
    }
    if (channel === 3 && !st.player?.guildName) {
      st.pushChatLine(GameData.vocab.NotGuild, GameData.configs.ERROR_COLOR);
      AudioManager.playSystem('buzzer');
      return;
    }
    if (channel === 4 && privateTarget.trim().length < GameData.configs.MIN_CHARACTERS) {
      st.pushChatLine('Informe o nome válido do destinatário.', GameData.configs.ERROR_COLOR);
      AudioManager.playSystem('buzzer');
      return;
    }
    this.sendRaw(ClientPackets.chatMessage(trimmed, channel, privateTarget.trim()));
  }

  equipItem(item: RpgWeapon | RpgArmor): void {
    const st = useGameStore.getState();
    const p = st.player;
    if (!p) return;
    const lv = GameData.levelFromExp(p.classId, p.exp);
    if (!GameData.isEquippableByClass(p.classId, item)) {
      st.showErrorBanner(`${GameData.vocab.NotEquipable} ${GameData.classes[p.classId]?.name ?? ''}`);
      return;
    }
    if (item.vxaos.level > 0 && lv < item.vxaos.level) {
      st.showErrorBanner(GameData.vocab.InsufficientLevel);
      return;
    }
    if (item.vxaos.vip && !isVipActive(st.vipTime)) {
      st.showErrorBanner(GameData.vocab.EquipVIP);
      return;
    }
    if (item.kindTag === 'armor' && item.vxaos.sex < 2 && item.vxaos.sex !== p.sex) {
      st.showErrorBanner(GameData.vocab.DifferentSex);
      return;
    }
    this.sendRaw(ClientPackets.playerEquip(item.id, item.etype_id));
  }

  unequipSlot(slotId: number): void {
    this.sendRaw(ClientPackets.playerEquip(0, slotId));
  }

  // ==========================================================================
  // Server -> Client Packet Dispatch (All 87 Opcodes)
  // ==========================================================================

  private handlePacket(pkt: ServerPacketEvent): void {
    const st = useGameStore.getState();

    switch (pkt.type) {
      case 'LOGIN': {
        const actorsMap: Record<number, typeof pkt.actors[number]> = {};
        for (const a of pkt.actors) actorsMap[a.slotId] = a;
        AudioManager.playSystem('ok');
        useGameStore.setState({
          group: pkt.group,
          vipTime: pkt.vipTime,
          actors: actorsMap,
          scene: 'character',
          alertModal: null,
        });
        break;
      }

      case 'FAIL_LOGIN': {
        const v = GameData.vocab;
        const mapReason: Record<number, string> = {
          [LoginError.SERVER_FULL]: v.ServerFull,
          [LoginError.IP_BANNED]: v.IPBanned,
          [LoginError.OLD_VERSION]: v.OldVersion,
          [LoginError.ACC_BANNED]: v.AccBanned,
          [LoginError.INVALD_USER]: v.InvalidUser,
          [LoginError.MULTI_ACCOUNT]: v.MultiAccount,
          [LoginError.INVALID_PASS]: v.InvalidPass,
          [LoginError.IP_BLOCKED]: v.IPBlocked,
          [LoginError.INACTIVITY]: v.Inactivity,
        };
        AudioManager.playSystem('buzzer');
        st.showAlert(mapReason[pkt.reason] ?? v.ConnectionFailed);
        break;
      }

      case 'CREATE_ACCOUNT': {
        if (pkt.result === RegisterResult.ACC_EXIST) {
          AudioManager.playSystem('buzzer');
          st.showAlert(GameData.vocab.AccExist);
        } else {
          AudioManager.playSystem('ok');
          st.showAlert(GameData.vocab.Successful);
        }
        break;
      }

      case 'ACTOR': {
        AudioManager.playSystem('ok');
        useGameStore.setState((s) => ({
          actors: { ...s.actors, [pkt.actor.slotId]: pkt.actor },
        }));
        break;
      }

      case 'FAIL_CREATE_ACTOR': {
        AudioManager.playSystem('buzzer');
        st.showAlert(GameData.vocab.CharExist);
        break;
      }

      case 'REMOVE_ACTOR': {
        AudioManager.playSystem('ok');
        useGameStore.setState((s) => {
          const next = { ...s.actors };
          delete next[pkt.slotId];
          return { actors: next, passwordModal: null };
        });
        break;
      }

      case 'USE_ACTOR': {
        const d = pkt.data;
        const items: Record<number, number> = {};
        for (const it of d.items) items[it.id] = it.amount;
        const weapons: Record<number, number> = {};
        for (const w of d.weapons) weapons[w.id] = w.amount;
        const armors: Record<number, number> = {};
        for (const a of d.armors) armors[a.id] = a.amount;
        const quests: Record<number, { questId: number; state: number }> = {};
        for (const q of d.quests) quests[q.questId] = q;

        const switches = new Array<boolean>(205).fill(false);
        d.switches.forEach((val, idx) => {
          switches[idx + 1] = val;
        });

        const variables = new Array<number>(105).fill(0);
        d.variables.forEach((val, idx) => {
          variables[idx + 1] = val;
        });

        const selfSwitches: Record<string, boolean> = {};
        for (const ss of d.selfSwitches) {
          selfSwitches[`${ss.mapId}:${ss.eventId}:${ss.ch}`] = ss.value;
        }

        const player: LocalPlayerState = {
          playerId: d.playerId,
          name: d.name,
          characterName: d.characterName,
          characterIndex: d.characterIndex,
          faceName: d.faceName,
          faceIndex: d.faceIndex,
          classId: d.classId,
          sex: d.sex,
          group: st.group,
          equips: d.equips,
          paramBase: d.paramBase,
          buffs: new Array(8).fill(0),
          states: [],
          hp: d.hp,
          mp: d.mp,
          exp: d.exp,
          points: d.points,
          guildName: d.guildName,
          gold: d.gold,
          items,
          weapons,
          armors,
          skills: d.skills,
          hotbar: d.hotbar,
          friends: d.friends,
          onlineFriendsSize: 0,
          blocked: [],
          quests,
          switches,
          variables,
          selfSwitches,
          mapId: d.mapId,
          x: d.x,
          y: d.y,
          realX: d.x,
          realY: d.y,
          direction: d.direction,
          moveSpeed: 4,
          attackAnimUntil: 0,
          attackAnimIndex: null,
          balloonId: 0,
          balloonStartedAt: 0,
          animationId: 0,
          animationStartedAt: 0,
          speechText: '',
          speechUntil: 0,
          damagePopups: [],
        };

        GameData.loadMap(d.mapId).then((loadedMap) => {
          const curSt = useGameStore.getState();
          // Preserve any EVENT_DATA / PLAYER_DATA that arrived right after USE_ACTOR
          const mergedEvents = buildWorldMapEvents(loadedMap, d.mapId, curSt.player ?? player, curSt.mapEvents);
          useGameStore.setState({
            currentMap: loadedMap,
            mapEvents: mergedEvents,
          });
          if (loadedMap.autoplay_bgm) AudioManager.playBgm(loadedMap.bgm);
          else AudioManager.stopBgm();
          if (loadedMap.autoplay_bgs) AudioManager.playBgs(loadedMap.bgs);
          else AudioManager.stopBgs();
        });

        useGameStore.setState({
          player,
          scene: 'map',
          loadingProgress: null,
          waitPlayerMove: false,
          isTyping: false,
          cursorType: CursorType.NONE,
          openWindows: [],
          netPlayers: {},
          drops: [],
          projectiles: [],
          target: null,
          partyMembers: {},
        });
        break;
      }

      case 'MOTD': {
        useGameStore.setState({ motd: pkt.motd });
        if (pkt.motd) st.pushChatLine(pkt.motd, GameData.configs.GLOBAL_COLOR);
        break;
      }

      case 'PLAYER_DATA': {
        const np = pkt.player;
        useGameStore.setState((s) => ({
          netPlayers: {
            ...s.netPlayers,
            [np.playerId]: {
              ...np,
              realX: np.x,
              realY: np.y,
              mp: 100,
              mmpBase: 100,
              attackAnimUntil: 0,
              attackAnimIndex: null,
              balloonId: 0,
              balloonStartedAt: 0,
              animationId: 0,
              animationStartedAt: 0,
              speechText: '',
              speechUntil: 0,
              damagePopups: [],
            },
          },
        }));
        break;
      }

      case 'REMOVE_PLAYER': {
        useGameStore.setState((s) => {
          const next = { ...s.netPlayers };
          delete next[pkt.playerId];
          const clearTgt =
            s.target?.type === TargetType.PLAYER && s.target.id === pkt.playerId ? null : s.target;
          return { netPlayers: next, target: clearTgt };
        });
        break;
      }

      case 'PLAYER_MOVE': {
        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) =>
            s.player
              ? {
                  waitPlayerMove: false,
                  player: { ...s.player, x: pkt.x, y: pkt.y, direction: pkt.direction },
                }
              : s,
          );
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            if (!np) return s;
            return {
              netPlayers: {
                ...s.netPlayers,
                [pkt.playerId]: { ...np, x: pkt.x, y: pkt.y, direction: pkt.direction },
              },
            };
          });
        }
        break;
      }

      case 'MAP_MSG': {
        const colonIdx = pkt.message.indexOf(': ');
        const sender = colonIdx >= 0 ? pkt.message.slice(0, colonIdx) : '';
        const body = colonIdx >= 0 ? pkt.message.slice(colonIdx + 2) : pkt.message;
        if (st.player?.blocked.includes(sender)) break;
        st.pushChatLine(pkt.message, pkt.colorId);
        const until = Date.now() + 3500;
        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) =>
            s.player ? { player: { ...s.player, speechText: body, speechUntil: until } } : s,
          );
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            if (!np) return s;
            return {
              netPlayers: {
                ...s.netPlayers,
                [pkt.playerId]: { ...np, speechText: body, speechUntil: until },
              },
            };
          });
        }
        break;
      }

      case 'CHAT_MSG': {
        const colonIdx = pkt.message.indexOf(': ');
        const sender = colonIdx > 0 ? pkt.message.slice(0, colonIdx) : '';
        if (sender && st.player?.blocked.includes(sender)) break;
        st.pushChatLine(pkt.message, pkt.colorId);
        break;
      }

      case 'ALERT_MSG': {
        const v = GameData.vocab;
        const c = GameData.configs;
        switch (pkt.alertType) {
          case AlertType.INVALID_NAME:
            st.pushChatLine(v.InvalidName, c.ERROR_COLOR);
            break;
          case AlertType.TELEPORTED:
            st.pushChatLine(v.Teleported, c.SUCCESS_COLOR);
            break;
          case AlertType.PULLED:
            st.pushChatLine(v.Pulled, c.SUCCESS_COLOR);
            break;
          case AlertType.REQUEST_DECLINED:
            st.pushChatLine(v.RequestDeclined, c.ERROR_COLOR);
            break;
          case AlertType.TRADE_DECLINED:
            st.pushChatLine(v.TradeDeclined, c.ERROR_COLOR);
            break;
          case AlertType.TRADE_FINISHED:
            AudioManager.playSystem('shop');
            st.pushChatLine(v.TradeFinished, c.SUCCESS_COLOR);
            break;
          case AlertType.MUTED:
            st.pushChatLine(v.Muted, c.ERROR_COLOR);
            break;
          case AlertType.ATTACK_ADMIN:
            st.showErrorBanner(v.AttackAdmin);
            break;
          case AlertType.BUSY:
            st.showErrorBanner(v.Busy);
            break;
          case AlertType.IN_PARTY:
            st.showErrorBanner(v.InParty);
            break;
          case AlertType.IN_GUILD:
            st.showErrorBanner(v.YouInGuild);
            break;
          case AlertType.GUILD_EXIST:
            st.showErrorBanner(v.GuildExist);
            break;
          case AlertType.NOT_GUILD_LEADER:
            st.showErrorBanner(v.NotGuildLeader);
            break;
          case AlertType.FULL_GUILD:
            st.showErrorBanner(v.FullGuild);
            break;
          case AlertType.NOT_PICK_UP_DROP:
            st.showErrorBanner(v.NotPickUpDrop);
            break;
          case AlertType.FULL_INV:
            st.showErrorBanner(v.FullInventory);
            break;
          case AlertType.FULL_TRADE:
            st.showErrorBanner(v.FullTrade);
            break;
          case AlertType.FULL_BANK:
            st.showErrorBanner(v.FullBank);
            break;
        }
        break;
      }

      case 'ATTACK_PLAYER': {
        this.triggerAttackAnim(pkt.attackerType, pkt.attackerId, pkt.aniIndex);
        const popups = this.makeDamagePopups(
          pkt.hpDamage,
          pkt.mpDamage,
          pkt.critical,
          pkt.notShowMissed,
        );
        AudioManager.playSystem(pkt.hpDamage < 0 ? 'damage' : pkt.hpDamage > 0 ? 'heal' : 'attack');

        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) => {
            if (!s.player) return s;
            const mhp = computePlayerTotalParam(s.player, 0);
            const mmp = computePlayerTotalParam(s.player, 1);
            const nextHp = Math.max(0, Math.min(mhp, s.player.hp + pkt.hpDamage));
            const nextMp = Math.max(0, Math.min(mmp, s.player.mp + pkt.mpDamage));
            const died = nextHp <= 0;
            return {
              player: {
                ...s.player,
                hp: nextHp,
                mp: nextMp,
                states: died ? [] : s.player.states,
                buffs: died ? new Array(8).fill(0) : s.player.buffs,
                animationId: pkt.animationId > 0 ? pkt.animationId : s.player.animationId,
                animationStartedAt: pkt.animationId > 0 ? performance.now() : s.player.animationStartedAt,
                damagePopups: [...s.player.damagePopups.slice(-6), ...popups],
              },
              eventMessage: died ? null : s.eventMessage,
              screen: pkt.critical
                ? { ...s.screen, shakePower: 5, shakeSpeed: 5, shakeUntil: Date.now() + 350 }
                : s.screen,
            };
          });
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            if (!np) return s;
            return {
              netPlayers: {
                ...s.netPlayers,
                [pkt.playerId]: {
                  ...np,
                  hp: Math.max(0, np.hp + pkt.hpDamage),
                  mp: Math.max(0, np.mp + pkt.mpDamage),
                  animationId: pkt.animationId > 0 ? pkt.animationId : np.animationId,
                  animationStartedAt: pkt.animationId > 0 ? performance.now() : np.animationStartedAt,
                  damagePopups: [...np.damagePopups.slice(-6), ...popups],
                },
              },
            };
          });
        }
        break;
      }

      case 'ATTACK_ENEMY': {
        this.triggerAttackAnim(pkt.attackerType, pkt.attackerId, pkt.aniIndex);
        const popups = this.makeDamagePopups(pkt.hpDamage, pkt.mpDamage, pkt.critical, false);
        AudioManager.playSystem(pkt.hpDamage < 0 ? 'attack' : 'damage');

        useGameStore.setState((s) => {
          const ev = s.mapEvents[pkt.eventId];
          if (!ev) return s;
          const nextHp = Math.max(0, Math.min(ev.mhp, ev.hp + pkt.hpDamage));
          const dead = nextHp <= 0;
          const clearTgt =
            dead && s.target?.type === TargetType.ENEMY && s.target.id === pkt.eventId
              ? null
              : s.target;
          return {
            target: clearTgt,
            mapEvents: {
              ...s.mapEvents,
              [pkt.eventId]: {
                ...ev,
                hp: nextHp,
                erased: dead,
                animationId: pkt.animationId > 0 ? pkt.animationId : ev.animationId,
                animationStartedAt: pkt.animationId > 0 ? performance.now() : ev.animationStartedAt,
                damagePopups: [...ev.damagePopups.slice(-6), ...popups],
              },
            },
          };
        });
        break;
      }

      case 'ANIMATION': {
        this.triggerAttackAnim(pkt.attackerType, pkt.attackerId, pkt.aniIndex);
        const now = performance.now();
        if (pkt.characterType === TargetType.ENEMY) {
          useGameStore.setState((s) => {
            const ev = s.mapEvents[pkt.characterId];
            if (!ev) return s;
            return {
              mapEvents: {
                ...s.mapEvents,
                [pkt.characterId]: {
                  ...ev,
                  animationId: pkt.animationId,
                  animationStartedAt: now,
                },
              },
            };
          });
        } else if (st.player && pkt.characterId === st.player.playerId) {
          useGameStore.setState((s) =>
            s.player
              ? {
                  player: {
                    ...s.player,
                    animationId: pkt.animationId,
                    animationStartedAt: now,
                  },
                }
              : s,
          );
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.characterId];
            if (!np) return s;
            return {
              netPlayers: {
                ...s.netPlayers,
                [pkt.characterId]: {
                  ...np,
                  animationId: pkt.animationId,
                  animationStartedAt: now,
                },
              },
            };
          });
        }
        break;
      }

      case 'BALLOON': {
        const now = performance.now();
        if (pkt.characterType === TargetType.ENEMY) {
          useGameStore.setState((s) => {
            const ev = s.mapEvents[pkt.characterId];
            if (!ev) return s;
            return {
              mapEvents: {
                ...s.mapEvents,
                [pkt.characterId]: { ...ev, balloonId: pkt.balloonId, balloonStartedAt: now },
              },
            };
          });
        } else if (st.player && pkt.characterId === st.player.playerId) {
          useGameStore.setState((s) =>
            s.player
              ? { player: { ...s.player, balloonId: pkt.balloonId, balloonStartedAt: now } }
              : s,
          );
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.characterId];
            if (!np) return s;
            return {
              netPlayers: {
                ...s.netPlayers,
                [pkt.characterId]: { ...np, balloonId: pkt.balloonId, balloonStartedAt: now },
              },
            };
          });
        }
        break;
      }

      case 'ENEMY_REVIVE': {
        useGameStore.setState((s) => {
          const ev = s.mapEvents[pkt.eventId];
          if (!ev) return s;
          return {
            mapEvents: {
              ...s.mapEvents,
              [pkt.eventId]: { ...ev, erased: false, hp: ev.mhp, animationId: 0 },
            },
          };
        });
        break;
      }

      case 'EVENT_DATA': {
        useGameStore.setState((s) => {
          const prev = s.mapEvents[pkt.eventId];
          if (!prev) {
            // Map JSON still loading; store stub coordinates that buildWorldMapEvents will merge
            return {
              mapEvents: {
                ...s.mapEvents,
                [pkt.eventId]: {
                  id: pkt.eventId,
                  raw: { id: pkt.eventId, name: '', x: pkt.x, y: pkt.y, pages: [], vxaos: { displayName: null, notGlobal: false, pagesMeta: [] } },
                  x: pkt.x,
                  y: pkt.y,
                  realX: pkt.x,
                  realY: pkt.y,
                  direction: pkt.direction,
                  hp: pkt.hp,
                  mhp: Math.max(1, pkt.hp),
                  erased: pkt.hp <= 0 && false,
                  enemyId: 0,
                  isBoss: false,
                  activePageIndex: 0,
                  attackAnimUntil: 0,
                  attackAnimIndex: null,
                  balloonId: 0,
                  balloonStartedAt: 0,
                  animationId: 0,
                  animationStartedAt: 0,
                  damagePopups: [],
                },
              },
            };
          }
          const isDeadEnemy = prev.enemyId > 0 && pkt.hp <= 0;
          return {
            mapEvents: {
              ...s.mapEvents,
              [pkt.eventId]: {
                ...prev,
                x: pkt.x,
                y: pkt.y,
                realX: pkt.x,
                realY: pkt.y,
                direction: pkt.direction,
                hp: prev.enemyId > 0 ? pkt.hp : prev.hp,
                erased: isDeadEnemy,
              },
            },
          };
        });
        break;
      }

      case 'EVENT_MOVE': {
        useGameStore.setState((s) => {
          const ev = s.mapEvents[pkt.eventId];
          if (!ev) return s;
          return {
            mapEvents: {
              ...s.mapEvents,
              [pkt.eventId]: { ...ev, x: pkt.x, y: pkt.y, direction: pkt.direction },
            },
          };
        });
        break;
      }

      case 'ADD_DROP': {
        const obj = GameData.getItemObject(pkt.kind, pkt.itemId);
        if (!obj) break;
        useGameStore.setState((s) => ({
          drops: [
            ...s.drops,
            {
              itemId: pkt.itemId,
              kind: pkt.kind,
              name: obj.name,
              iconIndex: obj.icon_index,
              isKeyItem: GameData.isKeyItem(obj),
              amount: pkt.amount,
              x: pkt.x,
              y: pkt.y,
            },
          ],
        }));
        break;
      }

      case 'REMOVE_DROP': {
        useGameStore.setState((s) => ({
          drops: s.drops.filter((_, idx) => idx !== pkt.dropIndex),
        }));
        break;
      }

      case 'ADD_PROJECTILE': {
        const cfg =
          pkt.projectileType === ProjectileType.WEAPON
            ? GameData.configs.RANGE_WEAPONS[String(pkt.projectileId)]
            : GameData.configs.RANGE_SKILLS[String(pkt.projectileId)];
        if (!cfg) break;
        const angleRad = Math.atan2(pkt.finishY - pkt.startY, pkt.finishX - pkt.startX);
        useGameStore.setState((s) => ({
          projectiles: [
            ...s.projectiles,
            {
              id: allocUid(),
              startX: pkt.startX,
              startY: pkt.startY,
              curX: pkt.startX,
              curY: pkt.startY,
              finishX: pkt.finishX,
              finishY: pkt.finishY,
              targetX: pkt.targetX,
              targetY: pkt.targetY,
              projectileName: cfg.projectile_name,
              stepAnime: Boolean(cfg.step_anime),
              angleRad,
            },
          ],
        }));
        break;
      }

      case 'PLAYER_VITALS': {
        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) => {
            if (!s.player) return s;
            const difHp = pkt.hp - s.player.hp;
            const difMp = pkt.mp - s.player.mp;
            const popups: DamagePopupItem[] = [];
            if (difHp > 0) {
              popups.push({ id: allocUid(), kind: 'hpHeal', value: difHp, createdAt: performance.now(), offsetX: 0 });
            } else if (difHp < 0) {
              popups.push({ id: allocUid(), kind: 'hpDamage', value: Math.abs(difHp), createdAt: performance.now(), offsetX: 0 });
            } else if (difMp > 0) {
              popups.push({ id: allocUid(), kind: 'mpHeal', value: difMp, createdAt: performance.now(), offsetX: 0 });
            }
            return {
              player: {
                ...s.player,
                hp: pkt.hp,
                mp: pkt.mp,
                damagePopups: [...s.player.damagePopups.slice(-6), ...popups],
              },
            };
          });
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            const pm = s.partyMembers[pkt.playerId];
            return {
              netPlayers: np
                ? { ...s.netPlayers, [pkt.playerId]: { ...np, hp: pkt.hp, mp: pkt.mp } }
                : s.netPlayers,
              partyMembers: pm
                ? { ...s.partyMembers, [pkt.playerId]: { ...pm, hp: pkt.hp } }
                : s.partyMembers,
            };
          });
        }
        break;
      }

      case 'PLAYER_EXP': {
        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) => {
            if (!s.player) return s;
            const prevLv = GameData.levelFromExp(s.player.classId, s.player.exp);
            const nextExp = Math.max(0, s.player.exp + pkt.exp);
            const nextLv = GameData.levelFromExp(s.player.classId, nextExp);
            const popups: DamagePopupItem[] = [];
            if (nextLv > prevLv) {
              AudioManager.playSystem('levelup');
              popups.push({ id: allocUid(), kind: 'levelUp', value: nextLv, createdAt: performance.now(), offsetX: 0 });
            } else if (pkt.exp > 0) {
              popups.push({ id: allocUid(), kind: 'exp', value: pkt.exp, createdAt: performance.now(), offsetX: 0 });
            }
            const lvAnim = nextLv > prevLv ? GameData.configs.LEVEL_UP_ANIMATION_ID : 0;
            return {
              player: {
                ...s.player,
                exp: nextExp,
                animationId: lvAnim > 0 ? lvAnim : s.player.animationId,
                animationStartedAt: lvAnim > 0 ? performance.now() : s.player.animationStartedAt,
                damagePopups: [...s.player.damagePopups.slice(-6), ...popups],
              },
            };
          });
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            const pm = s.partyMembers[pkt.playerId];
            const nextExp = (np?.exp ?? pm?.exp ?? 0) + pkt.exp;
            return {
              netPlayers: np
                ? { ...s.netPlayers, [pkt.playerId]: { ...np, exp: nextExp } }
                : s.netPlayers,
              partyMembers: pm
                ? { ...s.partyMembers, [pkt.playerId]: { ...pm, exp: nextExp } }
                : s.partyMembers,
            };
          });
        }
        break;
      }

      case 'PLAYER_STATE': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const states = pkt.addState
            ? Array.from(new Set([...s.player.states, pkt.stateId]))
            : s.player.states.filter((id) => id !== pkt.stateId);
          return { player: { ...s.player, states } };
        });
        break;
      }

      case 'PLAYER_BUFF': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const buffs = [...s.player.buffs];
          buffs[pkt.paramId] = pkt.buffLevel;
          return { player: { ...s.player, buffs } };
        });
        break;
      }

      case 'PLAYER_ITEM': {
        const obj = GameData.getItemObject(pkt.kind, pkt.itemId);
        if (!obj) break;
        if (pkt.dropSound) AudioManager.playSystem('drop');
        if (pkt.popup) st.pushLootPopup(obj.name, obj.icon_index, pkt.amount, GameData.isKeyItem(obj));
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const key =
            pkt.kind === ItemKind.WEAPON
              ? 'weapons'
              : pkt.kind === ItemKind.ARMOR
                ? 'armors'
                : 'items';
          const bag = { ...s.player[key] };
          const nextQty = Math.max(0, Math.min(GameData.configs.MAX_ITEMS, (bag[pkt.itemId] ?? 0) + pkt.amount));
          if (nextQty <= 0) delete bag[pkt.itemId];
          else bag[pkt.itemId] = nextQty;
          return { player: { ...s.player, [key]: bag } };
        });
        useGameStore.getState().refreshMapEventsConditions();
        break;
      }

      case 'PLAYER_GOLD': {
        if (pkt.shopSound) AudioManager.playSystem('shop');
        if (pkt.popup) st.pushLootPopup(GameData.currencyUnit(), GameData.configs.GOLD_ICON, pkt.amount);
        useGameStore.setState((s) => {
          if (!s.player) return s;
          return {
            player: {
              ...s.player,
              gold: Math.max(0, Math.min(GameData.configs.MAX_GOLD, s.player.gold + pkt.amount)),
            },
          };
        });
        break;
      }

      case 'PLAYER_PARAM': {
        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) => {
            if (!s.player) return s;
            const paramBase = [...s.player.paramBase];
            paramBase[pkt.paramId] = (paramBase[pkt.paramId] ?? 0) + pkt.value;
            return { player: { ...s.player, paramBase } };
          });
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            if (!np || pkt.paramId !== 0) return s;
            return {
              netPlayers: {
                ...s.netPlayers,
                [pkt.playerId]: { ...np, mhpBase: np.mhpBase + pkt.value },
              },
            };
          });
        }
        break;
      }

      case 'PLAYER_EQUIP': {
        if (st.player && pkt.playerId === st.player.playerId) {
          AudioManager.playSystem('equip');
          useGameStore.setState((s) => {
            if (!s.player) return s;
            const equips = [...s.player.equips];
            equips[pkt.slotId] = pkt.itemId;
            return { player: { ...s.player, equips } };
          });
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            const pm = s.partyMembers[pkt.playerId];
            const nextNp = np
              ? {
                  ...np,
                  equips: np.equips.map((e, idx) => (idx === pkt.slotId ? pkt.itemId : e)),
                }
              : undefined;
            const nextPm = pm
              ? {
                  ...pm,
                  equips: pm.equips.map((e, idx) => (idx === pkt.slotId ? pkt.itemId : e)),
                }
              : undefined;
            return {
              netPlayers: nextNp ? { ...s.netPlayers, [pkt.playerId]: nextNp } : s.netPlayers,
              partyMembers: nextPm ? { ...s.partyMembers, [pkt.playerId]: nextPm } : s.partyMembers,
            };
          });
        }
        break;
      }

      case 'PLAYER_SKILL': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const skills = pkt.learn
            ? Array.from(new Set([...s.player.skills, pkt.skillId]))
            : s.player.skills.filter((id) => id !== pkt.skillId);
          return { player: { ...s.player, skills } };
        });
        break;
      }

      case 'PLAYER_CLASS': {
        useGameStore.setState((s) =>
          s.player ? { player: { ...s.player, classId: pkt.classId } } : s,
        );
        break;
      }

      case 'PLAYER_SEX': {
        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) => (s.player ? { player: { ...s.player, sex: pkt.sex } } : s));
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            return np
              ? { netPlayers: { ...s.netPlayers, [pkt.playerId]: { ...np, sex: pkt.sex } } }
              : s;
          });
        }
        break;
      }

      case 'PLAYER_GRAPHIC': {
        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) =>
            s.player
              ? {
                  player: {
                    ...s.player,
                    characterName: pkt.characterName,
                    characterIndex: pkt.characterIndex,
                    faceName: pkt.faceName,
                    faceIndex: pkt.faceIndex,
                  },
                }
              : s,
          );
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            return np
              ? {
                  netPlayers: {
                    ...s.netPlayers,
                    [pkt.playerId]: {
                      ...np,
                      characterName: pkt.characterName,
                      characterIndex: pkt.characterIndex,
                    },
                  },
                }
              : s;
          });
        }
        break;
      }

      case 'PLAYER_POINTS': {
        useGameStore.setState((s) =>
          s.player ? { player: { ...s.player, points: pkt.points } } : s,
        );
        break;
      }

      case 'PLAYER_HOTBAR': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const hotbar = [...s.player.hotbar];
          hotbar[pkt.slotId] = { type: pkt.hotbarType, itemId: pkt.itemId };
          return { player: { ...s.player, hotbar } };
        });
        break;
      }

      case 'TARGET': {
        if (pkt.targetType === TargetType.NONE || pkt.targetId < 0) {
          useGameStore.setState({ target: null });
        } else {
          useGameStore.setState({ target: { type: pkt.targetType, id: pkt.targetId } });
        }
        break;
      }

      case 'TRANSFER': {
        const sameMap = st.player?.mapId === pkt.mapId;
        useGameStore.setState((s) =>
          s.player
            ? {
                player: {
                  ...s.player,
                  mapId: pkt.mapId,
                  x: pkt.x,
                  y: pkt.y,
                  realX: pkt.x,
                  realY: pkt.y,
                  direction: pkt.direction,
                },
                target: sameMap ? s.target : null,
                drops: sameMap ? s.drops : [],
                projectiles: sameMap ? s.projectiles : [],
                netPlayers: sameMap ? s.netPlayers : {},
                mapEvents: sameMap ? s.mapEvents : {},
                choiceModal: sameMap ? s.choiceModal : null,
              }
            : s,
        );
        if (!sameMap) {
          GameData.loadMap(pkt.mapId).then((loadedMap) => {
            const curSt = useGameStore.getState();
            useGameStore.setState({
              currentMap: loadedMap,
              mapEvents: buildWorldMapEvents(loadedMap, pkt.mapId, curSt.player, curSt.mapEvents),
            });
            if (loadedMap.autoplay_bgm) AudioManager.playBgm(loadedMap.bgm);
            else AudioManager.stopBgm();
            if (loadedMap.autoplay_bgs) AudioManager.playBgs(loadedMap.bgs);
            else AudioManager.stopBgs();
          });
        }
        break;
      }

      case 'OPEN_FRIENDS': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const offline = s.player.friends.filter((f) => !pkt.onlineFriends.includes(f));
          return {
            player: {
              ...s.player,
              friends: [...pkt.onlineFriends, ...offline],
              onlineFriendsSize: pkt.onlineFriends.length,
            },
          };
        });
        useGameStore.getState().openWindow('friend');
        break;
      }

      case 'ADD_FRIEND': {
        st.pushChatLine(`${pkt.name} ${GameData.vocab.FriendAdded}`, GameData.configs.SUCCESS_COLOR);
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const next = [...s.player.friends];
          next.splice(s.player.onlineFriendsSize, 0, pkt.name);
          return {
            player: {
              ...s.player,
              friends: next,
              onlineFriendsSize: s.player.onlineFriendsSize + 1,
            },
          };
        });
        break;
      }

      case 'REMOVE_FRIEND': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const next = s.player.friends.filter((_, idx) => idx !== pkt.index);
          const nextOnline =
            pkt.index < s.player.onlineFriendsSize
              ? Math.max(0, s.player.onlineFriendsSize - 1)
              : s.player.onlineFriendsSize;
          return {
            player: { ...s.player, friends: next, onlineFriendsSize: nextOnline },
          };
        });
        break;
      }

      case 'OPEN_CREATE_GUILD': {
        st.openWindow('createGuild');
        break;
      }

      case 'OPEN_GUILD': {
        useGameStore.setState({
          guildData: {
            leader: pkt.leader,
            notice: pkt.notice,
            flag: pkt.flag,
            onlineSize: pkt.onlineSize,
            members: pkt.members,
          },
        });
        st.openWindow('guild');
        break;
      }

      case 'GUILD_LEADER': {
        useGameStore.setState((s) => ({
          guildData: { ...s.guildData, leader: pkt.leader },
        }));
        break;
      }

      case 'GUILD_NOTICE': {
        useGameStore.setState((s) => ({
          guildData: { ...s.guildData, notice: pkt.notice },
        }));
        break;
      }

      case 'GUILD_NAME': {
        if (st.player && pkt.playerId === st.player.playerId) {
          useGameStore.setState((s) =>
            s.player ? { player: { ...s.player, guildName: pkt.guildName } } : s,
          );
          if (!pkt.guildName) st.closeWindow('guild');
        } else {
          useGameStore.setState((s) => {
            const np = s.netPlayers[pkt.playerId];
            return np
              ? { netPlayers: { ...s.netPlayers, [pkt.playerId]: { ...np, guildName: pkt.guildName } } }
              : s;
          });
        }
        break;
      }

      case 'REMOVE_GUILD_MEMBER': {
        useGameStore.setState((s) => ({
          guildData: {
            ...s.guildData,
            members: s.guildData.members.filter((m) => m !== pkt.playerName),
          },
        }));
        break;
      }

      case 'JOIN_PARTY': {
        st.pushChatLine(
          `${pkt.member.name} ${GameData.vocab.PartyMemberJoined}`,
          GameData.configs.SUCCESS_COLOR,
        );
        useGameStore.setState((s) => ({
          partyMembers: { ...s.partyMembers, [pkt.member.playerId]: pkt.member },
        }));
        break;
      }

      case 'LEAVE_PARTY': {
        const leaving = st.partyMembers[pkt.playerId];
        if (leaving) {
          st.pushChatLine(
            `${leaving.name} ${GameData.vocab.PartyMemberLeave}`,
            GameData.configs.ERROR_COLOR,
          );
        }
        useGameStore.setState((s) => {
          const next = { ...s.partyMembers };
          delete next[pkt.playerId];
          return { partyMembers: next };
        });
        break;
      }

      case 'DISSOLVE_PARTY': {
        st.pushChatLine(GameData.vocab.DissolvedParty, GameData.configs.ERROR_COLOR);
        useGameStore.setState({ partyMembers: {} });
        break;
      }

      case 'OPEN_BANK': {
        const items: Record<number, number> = {};
        for (const it of pkt.items) items[it.id] = it.amount;
        const weapons: Record<number, number> = {};
        for (const w of pkt.weapons) weapons[w.id] = w.amount;
        const armors: Record<number, number> = {};
        for (const a of pkt.armors) armors[a.id] = a.amount;
        useGameStore.setState({
          bankData: { gold: pkt.gold, items, weapons, armors, activeTab: 0 },
        });
        st.openWindow('bank');
        st.openWindow('equip');
        break;
      }

      case 'BANK_ITEM': {
        useGameStore.setState((s) => {
          const key =
            pkt.kind === ItemKind.WEAPON
              ? 'weapons'
              : pkt.kind === ItemKind.ARMOR
                ? 'armors'
                : 'items';
          const bag = { ...s.bankData[key] };
          const nextQty = Math.max(0, (bag[pkt.itemId] ?? 0) + pkt.amount);
          if (nextQty <= 0) delete bag[pkt.itemId];
          else bag[pkt.itemId] = nextQty;
          return {
            bankData: { ...s.bankData, [key]: bag, activeTab: Math.max(0, pkt.kind - 1) },
          };
        });
        break;
      }

      case 'BANK_GOLD': {
        useGameStore.setState((s) => ({
          bankData: { ...s.bankData, gold: Math.max(0, s.bankData.gold + pkt.amount) },
        }));
        break;
      }

      case 'CLOSE_WINDOW': {
        useGameStore.setState((s) => ({
          openWindows: s.openWindows.filter(
            (w) =>
              !['bank', 'shop', 'trade', 'teleport', 'teleportInfo', 'createGuild'].includes(w),
          ),
          shopData: null,
          tradeData: { active: false, myGold: 0, hisGold: 0, myItems: [], hisItems: [] },
          amountModal: null,
        }));
        break;
      }

      case 'OPEN_SHOP': {
        const ev = st.currentMap?.events[String(pkt.eventId)];
        const page = ev ? ev.pages[st.mapEvents[pkt.eventId]?.activePageIndex ?? 0] : null;
        if (!page) break;
        const list = page.list;
        let idx = pkt.index;
        const goods: Array<[number, number, number, number, boolean?]> = [];
        if (list[idx]) goods.push(list[idx].parameters as [number, number, number, number, boolean?]);
        while (list[idx + 1]?.code === 605) {
          idx++;
          goods.push(list[idx].parameters as [number, number, number, number, boolean?]);
        }
        useGameStore.setState({
          shopData: {
            eventId: pkt.eventId,
            goods,
            purchaseOnly: Boolean(goods[0]?.[4]),
          },
        });
        st.openWindow('shop');
        st.openWindow('equip');
        break;
      }

      case 'OPEN_TELEPORT': {
        useGameStore.setState({ teleportId: pkt.teleportId, selectedTeleportIndex: 0 });
        st.openWindow('teleport');
        break;
      }

      case 'EVENT_COMMAND': {
        this.executeEventCommandSlice(pkt.eventId, pkt.initialIndex, pkt.finalIndex);
        break;
      }

      case 'REQUEST': {
        const v = GameData.vocab;
        AudioManager.playSystem('cursor');
        if (pkt.requestType === RequestType.TRADE) {
          st.setChoiceModal({
            text: `${pkt.playerName} ${v.TradeRequest}`,
            choiceType: ChoiceType.REQUEST,
          });
        } else if (pkt.requestType === RequestType.FINISH_TRADE) {
          st.setChoiceModal({
            text: `${pkt.playerName} ${v.TradeComplete}`,
            choiceType: ChoiceType.FINISH_TRADE,
          });
        } else if (pkt.requestType === RequestType.PARTY) {
          st.setChoiceModal({
            text: `${pkt.playerName} ${v.PartyRequest}`,
            choiceType: ChoiceType.REQUEST,
          });
        } else if (pkt.requestType === RequestType.FRIEND) {
          st.setChoiceModal({
            text: `${pkt.playerName} ${v.FriendRequest}`,
            choiceType: ChoiceType.REQUEST,
          });
        } else if (pkt.requestType === RequestType.GUILD) {
          st.setChoiceModal({
            text: `${pkt.playerName} ${v.GuildRequest.replace('%s', pkt.guildName)}`,
            choiceType: ChoiceType.REQUEST,
          });
        }
        break;
      }

      case 'ACCEPT_REQUEST': {
        if (pkt.requestType === RequestType.TRADE) {
          useGameStore.setState({
            tradeData: { active: true, myGold: 0, hisGold: 0, myItems: [], hisItems: [] },
          });
          st.openWindow('trade');
          st.openWindow('equip');
        } else if (pkt.requestType === RequestType.FINISH_TRADE) {
          useGameStore.setState({
            tradeData: { active: false, myGold: 0, hisGold: 0, myItems: [], hisItems: [] },
          });
          st.closeWindow('trade');
        }
        break;
      }

      case 'TRADE_ITEM': {
        const isMine = st.player?.playerId === pkt.playerId;
        useGameStore.setState((s) => {
          const key = isMine ? 'myItems' : 'hisItems';
          const list = [...s.tradeData[key]];
          const existing = list.find((e) => e.kind === pkt.kind && e.id === pkt.itemId);
          if (existing) {
            existing.amount += pkt.amount;
          } else if (pkt.amount > 0) {
            list.push({ kind: pkt.kind, id: pkt.itemId, amount: pkt.amount });
          }
          const cleaned = list.filter((e) => e.amount > 0);
          return {
            tradeData: { ...s.tradeData, [key]: cleaned },
            choiceModal:
              s.choiceModal?.choiceType === ChoiceType.FINISH_TRADE ? null : s.choiceModal,
          };
        });
        break;
      }

      case 'TRADE_GOLD': {
        const isMine = st.player?.playerId === pkt.playerId;
        useGameStore.setState((s) => ({
          tradeData: {
            ...s.tradeData,
            myGold: isMine ? Math.max(0, s.tradeData.myGold + pkt.amount) : s.tradeData.myGold,
            hisGold: !isMine ? Math.max(0, s.tradeData.hisGold + pkt.amount) : s.tradeData.hisGold,
          },
          choiceModal:
            s.choiceModal?.choiceType === ChoiceType.FINISH_TRADE ? null : s.choiceModal,
        }));
        break;
      }

      case 'ADD_QUEST': {
        const qCfg = GameData.quests[pkt.questId];
        if (qCfg) {
          st.pushChatLine(
            `${GameData.vocab.StartQuest} ${qCfg.name}`,
            GameData.configs.SUCCESS_COLOR,
          );
        }
        useGameStore.setState((s) => {
          if (!s.player) return s;
          return {
            player: {
              ...s.player,
              quests: {
                ...s.player.quests,
                [pkt.questId]: { questId: pkt.questId, state: QuestState.IN_PROGRESS },
              },
            },
          };
        });
        break;
      }

      case 'FINISH_QUEST': {
        const qCfg = GameData.quests[pkt.questId];
        if (qCfg) {
          AudioManager.playSystem('levelup');
          st.pushChatLine(
            `${GameData.vocab.FinishQuest} ${qCfg.name}`,
            GameData.configs.SUCCESS_COLOR,
          );
        }
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const nextQuests = { ...s.player.quests };
          if (qCfg?.repeat) {
            delete nextQuests[pkt.questId];
          } else {
            nextQuests[pkt.questId] = { questId: pkt.questId, state: QuestState.FINISHED };
          }
          return { player: { ...s.player, quests: nextQuests } };
        });
        break;
      }

      case 'VIP_DAYS': {
        useGameStore.setState({ vipTime: pkt.vipTime });
        break;
      }

      case 'LOGOUT': {
        AudioManager.stopBgs();
        AudioManager.playBgm(GameData.system.title_bgm);
        useGameStore.setState((s) => ({
          actors: { ...s.actors, [pkt.actor.slotId]: pkt.actor },
          scene: 'character',
          player: null,
          openWindows: [],
          eventMessage: null,
        }));
        break;
      }

      case 'ADMIN_COMMAND': {
        const v = GameData.vocab;
        if (pkt.command === AdminCommand.BAN_IP) useGameStore.setState({ alertModal: v.IPBanned });
        else if (pkt.command === AdminCommand.BAN_ACC) useGameStore.setState({ alertModal: v.AccBanned });
        else if (pkt.command === AdminCommand.KICK) useGameStore.setState({ alertModal: v.Kicked });
        else if (pkt.command === AdminCommand.MSG) st.showAdminBanner(pkt.message);
        break;
      }

      case 'SWITCH': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const switches = [...s.player.switches];
          switches[pkt.switchId] = pkt.value;
          return { player: { ...s.player, switches } };
        });
        useGameStore.getState().refreshMapEventsConditions();
        break;
      }

      case 'VARIABLE': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const variables = [...s.player.variables];
          variables[pkt.variableId] = pkt.value;
          return { player: { ...s.player, variables } };
        });
        useGameStore.getState().refreshMapEventsConditions();
        break;
      }

      case 'SELF_SWITCH': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          return {
            player: {
              ...s.player,
              selfSwitches: {
                ...s.player.selfSwitches,
                [`${pkt.mapId}:${pkt.eventId}:${pkt.ch}`]: pkt.value,
              },
            },
          };
        });
        useGameStore.getState().refreshMapEventsConditions();
        break;
      }

      case 'NET_SWITCHES': {
        useGameStore.setState((s) => {
          if (!s.player) return s;
          const switches = [...s.player.switches];
          const base = GameData.configs.MAX_PLAYER_SWITCHES;
          pkt.globalSwitches.forEach((val, idx) => {
            switches[base + idx + 1] = val;
          });
          return { player: { ...s.player, switches } };
        });
        useGameStore.getState().refreshMapEventsConditions();
        break;
      }
    }
  }

  // ==========================================================================
  // Client Event Command Interpreter (EVENT_COMMAND slice from Server)
  // ==========================================================================

  private executeEventCommandSlice(
    eventId: number,
    initialIndex: number,
    finalIndex: number,
  ): void {
    const st = useGameStore.getState();
    let list: RpgEventCommand[] | undefined;
    if (eventId > 0) {
      const ev = st.currentMap?.events[String(eventId)];
      const pageIdx = st.mapEvents[eventId]?.activePageIndex ?? 0;
      list = ev?.pages[pageIdx]?.list;
    } else if (eventId < 0) {
      list = GameData.commonEvents[Math.abs(eventId)]?.list;
    }
    if (!list) return;

    const slice = list.slice(initialIndex, finalIndex + 1);
    let i = 0;
    while (i < slice.length) {
      const cmd = slice[i];
      const p = cmd.parameters;

      switch (cmd.code) {
        case 101: {
          const faceName = String(p[0] ?? '');
          const faceIndex = Number(p[1] ?? 0);
          const background = Number(p[2] ?? 0);
          const position = Number(p[3] ?? 2);
          const texts: string[] = [];
          while (slice[i + 1]?.code === 401) {
            i++;
            texts.push(String(slice[i].parameters[0] ?? ''));
          }
          let choices: string[] = [];
          let cancelType = 0;
          let numInputVarId = 0;
          let numInputDigits = 0;
          let itemChoiceVarId = 0;

          if (slice[i + 1]?.code === 102) {
            i++;
            choices = (slice[i].parameters[0] as string[]) ?? [];
            cancelType = Number(slice[i].parameters[1] ?? 0);
          } else if (slice[i + 1]?.code === 103) {
            i++;
            numInputVarId = Number(slice[i].parameters[0] ?? 1);
            numInputDigits = Number(slice[i].parameters[1] ?? 4);
          } else if (slice[i + 1]?.code === 104) {
            i++;
            itemChoiceVarId = Number(slice[i].parameters[0] ?? 1);
          }

          // Check VXA-OS Quest Dialogue prefix "QT<id>:"
          const firstLine = texts[0] ?? '';
          const qtMatch = firstLine.match(/^QT(\d+):(.*)$/);
          if (qtMatch) {
            const qId = Number(qtMatch[1]) - 1;
            const body = [qtMatch[2], ...texts.slice(1)].join(' ').trim();
            useGameStore.setState({ questDialogue: { questId: qId, text: body } });
            useGameStore.getState().openWindow('questDialogue');
          } else {
            useGameStore.setState({
              eventMessage: {
                texts,
                faceName,
                faceIndex,
                background,
                position,
                choices,
                cancelType,
                numInputVarId,
                numInputDigits,
                itemChoiceVarId,
                scrollMode: false,
                scrollSpeed: 2,
              },
            });
          }
          break;
        }
        case 102: {
          useGameStore.setState({
            eventMessage: {
              texts: [],
              faceName: '',
              faceIndex: 0,
              background: 0,
              position: 2,
              choices: (p[0] as string[]) ?? [],
              cancelType: Number(p[1] ?? 0),
              numInputVarId: 0,
              numInputDigits: 0,
              itemChoiceVarId: 0,
              scrollMode: false,
              scrollSpeed: 2,
            },
          });
          break;
        }
        case 103: {
          useGameStore.setState({
            eventMessage: {
              texts: [],
              faceName: '',
              faceIndex: 0,
              background: 0,
              position: 2,
              choices: [],
              cancelType: 0,
              numInputVarId: Number(p[0] ?? 1),
              numInputDigits: Number(p[1] ?? 4),
              itemChoiceVarId: 0,
              scrollMode: false,
              scrollSpeed: 2,
            },
          });
          break;
        }
        case 104: {
          useGameStore.setState({
            eventMessage: {
              texts: [],
              faceName: '',
              faceIndex: 0,
              background: 0,
              position: 2,
              choices: [],
              cancelType: 0,
              numInputVarId: 0,
              numInputDigits: 0,
              itemChoiceVarId: Number(p[0] ?? 1),
              scrollMode: false,
              scrollSpeed: 2,
            },
          });
          break;
        }
        case 105: {
          const texts: string[] = [];
          const scrollSpeed = Number(p[0] ?? 2);
          while (slice[i + 1]?.code === 405) {
            i++;
            texts.push(String(slice[i].parameters[0] ?? ''));
          }
          useGameStore.setState({
            eventMessage: {
              texts,
              faceName: '',
              faceIndex: 0,
              background: 1,
              position: 1,
              choices: [],
              cancelType: 0,
              numInputVarId: 0,
              numInputDigits: 0,
              itemChoiceVarId: 0,
              scrollMode: true,
              scrollSpeed,
            },
          });
          break;
        }
        case 124: {
          // Game Timer start / stop
          const action = Number(p[0] ?? 0);
          const seconds = Number(p[1] ?? 0);
          useGameStore.setState((s) => ({
            screen: {
              ...s.screen,
              timerEndsAt: action === 0 ? Date.now() + seconds * 1000 : null,
            },
          }));
          break;
        }
        case 221:
          useGameStore.setState((s) => ({ screen: { ...s.screen, fadeBlack: true } }));
          break;
        case 222:
          useGameStore.setState((s) => ({ screen: { ...s.screen, fadeBlack: false } }));
          break;
        case 223:
          useGameStore.setState((s) => ({
            screen: { ...s.screen, tone: p[0] ?? { red: 0, green: 0, blue: 0, gray: 0 } },
          }));
          break;
        case 224: {
          const col = p[0] ?? { red: 255, green: 255, blue: 255, alpha: 180 };
          const durFrames = Number(p[1] ?? 15);
          useGameStore.setState((s) => ({
            screen: {
              ...s.screen,
              flashColor: `rgba(${Math.round(col.red)}, ${Math.round(col.green)}, ${Math.round(col.blue)}, ${(col.alpha ?? 180) / 255})`,
              flashUntil: Date.now() + (durFrames * 1000) / 60,
            },
          }));
          break;
        }
        case 225: {
          useGameStore.setState((s) => ({
            screen: {
              ...s.screen,
              shakePower: Number(p[0] ?? 5),
              shakeSpeed: Number(p[1] ?? 5),
              shakeUntil: Date.now() + (Number(p[2] ?? 20) * 1000) / 60,
            },
          }));
          break;
        }
        case 231:
        case 232: {
          const picId = Number(p[0] ?? 1);
          const name = cmd.code === 231 ? String(p[1] ?? '') : st.screen.pictures[picId]?.name ?? '';
          useGameStore.setState((s) => ({
            screen: {
              ...s.screen,
              pictures: {
                ...s.screen.pictures,
                [picId]: {
                  id: picId,
                  name,
                  origin: Number(p[2] ?? 0),
                  x: Number(p[4] ?? 0),
                  y: Number(p[5] ?? 0),
                  zoomX: Number(p[6] ?? 100),
                  zoomY: Number(p[7] ?? 100),
                  opacity: Number(p[8] ?? 255),
                  blendType: Number(p[9] ?? 0),
                },
              },
            },
          }));
          break;
        }
        case 235: {
          const picId = Number(p[0] ?? 1);
          useGameStore.setState((s) => {
            const nextPics = { ...s.screen.pictures };
            delete nextPics[picId];
            return { screen: { ...s.screen, pictures: nextPics } };
          });
          break;
        }
        case 236: {
          const wType = (p[0] as 'none' | 'rain' | 'storm' | 'snow') ?? 'none';
          const wPower = Number(p[1] ?? 5);
          useGameStore.setState((s) => ({
            screen: { ...s.screen, weatherType: wType, weatherPower: wPower },
          }));
          break;
        }
        case 241:
          AudioManager.playBgm(p[0]);
          break;
        case 242:
          AudioManager.stopBgm();
          break;
        case 245:
          AudioManager.playBgs(p[0]);
          break;
        case 246:
          AudioManager.stopBgs();
          break;
        case 249:
          AudioManager.playMe(p[0]);
          break;
        case 250:
          AudioManager.playSe(p[0]);
          break;
      }
      i++;
    }
  }

  private triggerAttackAnim(attackerType: number, attackerId: number, aniIndex: number): void {
    const st = useGameStore.getState();
    const until = performance.now() + ((GameData.configs.ATTACK_ANIMATION_TIME ?? 30) * 1000) / 60;
    const resolvedIdx = aniIndex < 8 ? aniIndex : null;

    if (attackerType === 1) {
      useGameStore.setState((s) => {
        const ev = s.mapEvents[attackerId];
        if (!ev) return s;
        return {
          mapEvents: {
            ...s.mapEvents,
            [attackerId]: { ...ev, attackAnimUntil: until, attackAnimIndex: resolvedIdx },
          },
        };
      });
    } else if (st.player && attackerId === st.player.playerId) {
      useGameStore.setState((s) =>
        s.player
          ? { player: { ...s.player, attackAnimUntil: until, attackAnimIndex: resolvedIdx } }
          : s,
      );
    } else {
      useGameStore.setState((s) => {
        const np = s.netPlayers[attackerId];
        if (!np) return s;
        return {
          netPlayers: {
            ...s.netPlayers,
            [attackerId]: { ...np, attackAnimUntil: until, attackAnimIndex: resolvedIdx },
          },
        };
      });
    }
  }

  private makeDamagePopups(
    hpDamage: number,
    mpDamage: number,
    critical: boolean,
    notShowMissed: boolean,
  ): DamagePopupItem[] {
    const now = performance.now();
    const out: DamagePopupItem[] = [];
    const ox = Math.random() > 0.5 ? 14 : -14;
    if (critical) {
      out.push({ id: allocUid(), kind: 'critical', value: 0, createdAt: now, offsetX: 0 });
    }
    if (hpDamage === 0 && mpDamage === 0 && !notShowMissed) {
      out.push({ id: allocUid(), kind: 'miss', value: 0, createdAt: now, offsetX: 0 });
    } else if (hpDamage > 0) {
      out.push({ id: allocUid(), kind: 'hpHeal', value: hpDamage, createdAt: now, offsetX: 0 });
    } else if (hpDamage < 0) {
      out.push({ id: allocUid(), kind: 'hpDamage', value: Math.abs(hpDamage), createdAt: now, offsetX: ox });
    } else if (mpDamage > 0) {
      out.push({ id: allocUid(), kind: 'mpHeal', value: mpDamage, createdAt: now, offsetX: 0 });
    } else if (mpDamage < 0) {
      out.push({ id: allocUid(), kind: 'mpDamage', value: Math.abs(mpDamage), createdAt: now, offsetX: ox });
    }
    return out;
  }
}

export const NetworkClient = new VxaNetworkClient();
