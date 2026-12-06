import React, { useEffect, useRef, useState } from 'react';
import {
  Application,
  CanvasSource,
  Container,
  Graphics,
  Sprite,
  Text,
  TextStyle,
  Texture,
} from 'pixi.js';
import { AdminCommand, ClientPackets, CursorType, Group, TargetType } from '@vxaos/protocol';
import { AudioManager } from '../audio/audioManager';
import { GameData } from '../data/gameData';
import type { RpgAnimation, RpgArmor, RpgWeapon } from '../data/types';
import { NetworkClient } from '../network/networkClient';
import {
  DamagePopupItem,
  hasUnstartedQuestOnEvent,
  useGameStore,
  WorldDrop,
} from '../state/gameStore';
import { PixiTextures } from './pixiAssetCache';
import { buildMapLayers, BuiltMapLayers } from './tilemapBuilder';

interface EntityVisual {
  root: Container;
  shadow: Sprite;
  body: Sprite;
  paperdolls: Sprite[];
  hpBg: Graphics;
  hpFill: Graphics;
  nameText: Text;
  guildText: Text;
  questIcon: Sprite;
  tipBg: Graphics;
  tipText: Text;
  speechBg: Graphics;
  speechText: Text;
  balloon: Sprite;
}

interface ActiveAnimInstance {
  key: string;
  anim: RpgAnimation;
  startedAt: number;
  lastTriggeredFrame: number;
  container: Container;
}

function directionRow(dir: number): number {
  if (dir === 4 || dir === 1 || dir === 7) return 1;
  if (dir === 6 || dir === 3 || dir === 9) return 2;
  if (dir === 8) return 3;
  return 0;
}

function paperdollOrderForDir(dir: number): number[] {
  const c = GameData.configs;
  if (dir === 4) return c.PAPERDOLL_LEFT_DIR;
  if (dir === 6) return c.PAPERDOLL_RIGHT_DIR;
  if (dir === 8) return c.PAPERDOLL_UP_DIR;
  return c.PAPERDOLL_DOWN_DIR;
}

export const GameWorldCanvas: React.FC = () => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const builtMapRef = useRef<BuiltMapLayers | null>(null);
  const [hoveredDrop, setHoveredDrop] = useState<{ drop: WorldDrop; x: number; y: number } | null>(
    null,
  );

  // Track pressed keys for smooth continuous movement & attack
  const keysDownRef = useRef<Set<string>>(new Set());
  const cameraRef = useRef<{ x: number; y: number; zoom: number }>({ x: 0, y: 0, zoom: 1 });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      AudioManager.unlock();
      const st = useGameStore.getState();

      // Escape closes windows / cancels target
      if (e.key === 'Escape') {
        if (st.openWindows.length > 0 || st.amountModal || st.choiceModal) {
          if (
            st.openWindows.some((w) =>
              ['shop', 'bank', 'trade', 'teleport', 'createGuild'].includes(w),
            )
          ) {
            NetworkClient.sendRaw(ClientPackets.closeWindow());
          }
          if (st.questDialogue) {
            NetworkClient.sendRaw(ClientPackets.choice(1));
          }
          st.closeAllMapWindows();
        } else if (st.target) {
          NetworkClient.sendRaw(ClientPackets.target(-1, TargetType.NONE));
        }
        return;
      }

      if (st.isTyping || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      keysDownRef.current.add(e.code);

      // Single-press hotkeys
      if (!e.repeat) {
        const upper = e.code;
        if (upper === 'KeyI') st.toggleWindow('equip');
        else if (upper === 'KeyH') st.toggleWindow('skill');
        else if (upper === 'KeyC') st.toggleWindow('status');
        else if (upper === 'KeyQ') st.toggleWindow('quest');
        else if (upper === 'KeyF') {
          if (st.openWindows.includes('friend')) st.closeWindow('friend');
          else NetworkClient.sendRaw(ClientPackets.openFriends());
        } else if (upper === 'KeyG') {
          if (st.openWindows.includes('guild')) st.closeWindow('guild');
          else if (!st.player?.guildName) st.showErrorBanner(GameData.vocab.NotGuild);
          else NetworkClient.sendRaw(ClientPackets.openGuild());
        } else if (upper === 'KeyM') st.toggleWindow('menu');
        else if (upper === 'Insert' && st.player && st.player.group !== Group.STANDARD) {
          st.toggleWindow('panel');
        } else if (upper === 'Tab') {
          e.preventDefault();
          NetworkClient.selectNearestEnemy(builtMapRef.current?.isPassable);
        } else if (upper === 'Space') {
          e.preventDefault();
          NetworkClient.pickupDropAtFeet();
        } else if (/^Digit[1-9]$/.test(upper)) {
          const slot = Number(upper.replace('Digit', '')) - 1;
          NetworkClient.useHotbarSlot(slot);
        } else if (/^F([3-9]|1[0-2])$/.test(upper)) {
          e.preventDefault();
          const fNum = Number(upper.slice(1));
          NetworkClient.sendRaw(ClientPackets.balloon(fNum - 2));
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysDownRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let destroyed = false;
    const app = new Application();

    let worldRoot: Container;
    let parallaxSprite: Sprite;
    let lowerMapSprite: Sprite;
    let dropsContainer: Container;
    let targetRingSprite: Sprite;
    let entitiesContainer: Container;
    let upperMapSprite: Sprite;
    let projectilesContainer: Container;
    let animsContainer: Container;
    let popupsContainer: Container;
    let weatherGraphics: Graphics;

    const entityVisuals = new Map<string, EntityVisual>();
    const dropSprites = new Map<number, Sprite>();
    const projectileSprites = new Map<number, Sprite>();
    const activeAnims = new Map<string, ActiveAnimInstance>();
    const popupTexts = new Map<number, Text>();

    let lowerTextures: Texture[] = [];
    let upperTexture: Texture | null = null;
    let loadedMapId = -1;
    let mapBuildToken = 0;

    // Preload common system sprites
    PixiTextures.loadUrl(GameData.resolveGraphic('System', 'IconSet'));
    PixiTextures.loadUrl(GameData.resolveGraphic('System', 'Shadow'));
    PixiTextures.loadUrl(GameData.resolveGraphic('System', 'Target'));
    PixiTextures.loadUrl(GameData.resolveGraphic('System', 'Balloon'));

    const createEntityVisual = (): EntityVisual => {
      const root = new Container();
      root.sortableChildren = true;

      const shadow = new Sprite(Texture.EMPTY);
      shadow.anchor.set(0.5, 0.75);
      shadow.zIndex = 0;
      root.addChild(shadow);

      const body = new Sprite(Texture.EMPTY);
      body.anchor.set(0.5, 1);
      body.zIndex = 10;
      root.addChild(body);

      const paperdolls: Sprite[] = [];
      for (let i = 0; i < 9; i++) {
        const pd = new Sprite(Texture.EMPTY);
        pd.anchor.set(0.5, 1);
        pd.zIndex = 11 + i;
        pd.visible = false;
        root.addChild(pd);
        paperdolls.push(pd);
      }

      const hpBg = new Graphics();
      hpBg.zIndex = 30;
      hpBg.visible = false;
      root.addChild(hpBg);

      const hpFill = new Graphics();
      hpFill.zIndex = 31;
      hpFill.visible = false;
      root.addChild(hpFill);

      const nameText = new Text({
        text: '',
        style: new TextStyle({
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: 12,
          fontWeight: '700',
          fill: '#ffffff',
          stroke: { color: '#05070e', width: 3 },
        }),
      });
      nameText.anchor.set(0.5, 1);
      nameText.zIndex = 40;
      root.addChild(nameText);

      const guildText = new Text({
        text: '',
        style: new TextStyle({
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: 11,
          fontWeight: '700',
          fill: GameData.textColor(GameData.configs.GUILD_COLOR),
          stroke: { color: '#05070e', width: 3 },
        }),
      });
      guildText.anchor.set(0.5, 1);
      guildText.zIndex = 41;
      guildText.visible = false;
      root.addChild(guildText);

      const questIcon = new Sprite(Texture.EMPTY);
      questIcon.anchor.set(0.5, 1);
      questIcon.zIndex = 45;
      questIcon.visible = false;
      root.addChild(questIcon);

      const tipBg = new Graphics();
      tipBg.zIndex = 46;
      tipBg.visible = false;
      root.addChild(tipBg);

      const tipText = new Text({
        text: 'Ctrl • Interagir',
        style: new TextStyle({
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: 10,
          fontWeight: '600',
          fill: '#fef08a',
        }),
      });
      tipText.anchor.set(0.5, 1);
      tipText.zIndex = 47;
      tipText.visible = false;
      root.addChild(tipText);

      const speechBg = new Graphics();
      speechBg.zIndex = 55;
      speechBg.visible = false;
      root.addChild(speechBg);

      const speechText = new Text({
        text: '',
        style: new TextStyle({
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: 12,
          fontWeight: '600',
          fill: '#f8fafc',
          wordWrap: true,
          wordWrapWidth: 190,
          align: 'center',
        }),
      });
      speechText.anchor.set(0.5, 1);
      speechText.zIndex = 56;
      speechText.visible = false;
      root.addChild(speechText);

      const balloon = new Sprite(Texture.EMPTY);
      balloon.anchor.set(0.5, 1);
      balloon.zIndex = 60;
      balloon.visible = false;
      root.addChild(balloon);

      entitiesContainer.addChild(root);
      return {
        root,
        shadow,
        body,
        paperdolls,
        hpBg,
        hpFill,
        nameText,
        guildText,
        questIcon,
        tipBg,
        tipText,
        speechBg,
        speechText,
        balloon,
      };
    };

    const updateCharacterVisual = (
      key: string,
      opts: {
        realX: number;
        realY: number;
        direction: number;
        characterName: string;
        characterIndex: number;
        tileId?: number;
        equips?: number[];
        sex?: number;
        name: string;
        nameColor: string;
        guildName?: string;
        hp?: number;
        mhp?: number;
        showHpBar: boolean;
        showQuestIcon: boolean;
        showInteractTip: boolean;
        attackAnimUntil: number;
        attackAnimIndex: number | null;
        balloonId: number;
        balloonStartedAt: number;
        speechText: string;
        speechUntil: number;
        priorityType: number;
        stepAnime: boolean;
        isMoving: boolean;
      },
      nowPerf: number,
      nowEpoch: number,
    ) => {
      let vis = entityVisuals.get(key);
      if (!vis) {
        vis = createEntityVisual();
        entityVisuals.set(key, vis);
      }

      const px = opts.realX * 32 + 16;
      const py = opts.realY * 32 + 32;
      const isObjectChar = opts.characterName.startsWith('!');
      const shiftY = isObjectChar || (opts.tileId && opts.tileId > 0) ? 0 : 4;

      vis.root.x = Math.round(px);
      vis.root.y = Math.round(py - shiftY);
      const priorityZ = opts.priorityType === 0 ? -100 : opts.priorityType === 2 ? 2000 : 0;
      vis.root.zIndex = opts.realY * 32 + priorityZ;

      // Shadow
      const shadowTex = PixiTextures.slice(GameData.resolveGraphic('System', 'Shadow'), 0, 0, 32, 16);
      if (!isObjectChar && opts.characterName && shadowTex) {
        vis.shadow.texture = shadowTex;
        vis.shadow.visible = true;
      } else {
        vis.shadow.visible = false;
      }

      // Character frame calculation
      let spriteHeight = 32;
      const isAttacking = opts.attackAnimUntil > nowPerf && opts.attackAnimIndex !== null;
      const charIdx = isAttacking && opts.attackAnimIndex !== null ? opts.attackAnimIndex : opts.characterIndex;

      let pattern = 1;
      if (isAttacking) {
        const remain = opts.attackAnimUntil - nowPerf;
        pattern = Math.floor((500 - remain) / 120) % 3;
      } else if (opts.isMoving || opts.stepAnime) {
        const stepSeq = [0, 1, 2, 1];
        pattern = stepSeq[Math.floor(nowPerf / 150) % 4];
      }

      if (opts.characterName) {
        const charUrl = GameData.resolveGraphic('Characters', opts.characterName);
        const src = PixiTextures.getSourceSync(charUrl);
        if (src) {
          const isBig = opts.characterName.includes('$');
          const cw = isBig ? Math.floor(src.width / 3) : Math.floor(src.width / 12);
          const ch = isBig ? Math.floor(src.height / 4) : Math.floor(src.height / 8);
          spriteHeight = ch;
          const colBase = isBig ? 0 : (charIdx % 4) * 3;
          const rowBase = isBig ? 0 : Math.floor(charIdx / 4) * 4;
          const sx = (colBase + pattern) * cw;
          const sy = (rowBase + directionRow(opts.direction)) * ch;
          vis.body.texture = PixiTextures.slice(charUrl, sx, sy, cw, ch) ?? Texture.EMPTY;
          vis.body.visible = true;

          // Bush semi-transparency
          const tileX = Math.round(opts.realX);
          const tileY = Math.round(opts.realY);
          vis.body.alpha =
            !isObjectChar && builtMapRef.current?.isBush(tileX, tileY) ? 0.82 : 1;
        } else {
          vis.body.visible = false;
        }
      } else {
        vis.body.visible = false;
      }

      // 9-Slot Paperdolls
      if (opts.equips && opts.sex !== undefined && opts.characterName) {
        const order = paperdollOrderForDir(opts.direction);
        order.forEach((slotId, orderIdx) => {
          const pdSprite = vis!.paperdolls[orderIdx];
          const eqId = opts.equips![slotId] ?? 0;
          const eqObj: RpgWeapon | RpgArmor | null =
            eqId > 0
              ? slotId === 0
                ? GameData.weapons[eqId] ?? null
                : GameData.armors[eqId] ?? null
              : null;
          const pdName = eqObj?.vxaos?.paperdollName;
          if (!pdName) {
            pdSprite.visible = false;
            return;
          }
          const pdUrl = GameData.resolvePaperdoll(pdName, opts.sex!);
          const pdSrc = PixiTextures.getSourceSync(pdUrl);
          if (!pdSrc) {
            pdSprite.visible = false;
            return;
          }
          const isSinglePd = pdName.includes('$');
          const cw = isSinglePd ? Math.floor(pdSrc.width / 3) : Math.floor(pdSrc.width / 12);
          const ch = isSinglePd ? Math.floor(pdSrc.height / 4) : Math.floor(pdSrc.height / 8);
          const pdIdx = isAttacking ? charIdx : (eqObj?.vxaos?.paperdollIndex ?? 0);
          const colBase = isSinglePd ? 0 : (pdIdx % 4) * 3;
          const rowBase = isSinglePd ? 0 : Math.floor(pdIdx / 4) * 4;
          const sx = (colBase + pattern) * cw;
          const sy = (rowBase + directionRow(opts.direction)) * ch;
          pdSprite.texture = PixiTextures.slice(pdUrl, sx, sy, cw, ch) ?? Texture.EMPTY;
          pdSprite.zIndex = 11 + orderIdx;
          pdSprite.visible = true;
        });
      } else {
        for (const pd of vis.paperdolls) pd.visible = false;
      }

      // Nameplate & Guild Tag
      if (opts.name) {
        if (vis.nameText.text !== opts.name) vis.nameText.text = opts.name;
        vis.nameText.style.fill = opts.nameColor;
        vis.nameText.y = -spriteHeight - 4;
        vis.nameText.visible = true;
      } else {
        vis.nameText.visible = false;
      }

      if (opts.guildName) {
        const gLabel = `<${opts.guildName}>`;
        if (vis.guildText.text !== gLabel) vis.guildText.text = gLabel;
        vis.guildText.y = -spriteHeight - 19;
        vis.guildText.visible = true;
      } else {
        vis.guildText.visible = false;
      }

      // Quest ! Icon
      if (opts.showQuestIcon) {
        const qTex = PixiTextures.getIconTexture(GameData.configs.QUEST_NOT_STARTED_ICON);
        if (qTex) {
          vis.questIcon.texture = qTex;
          vis.questIcon.y = -spriteHeight - 22 + Math.sin(nowPerf / 180) * 2.5;
          vis.questIcon.visible = true;
        }
      } else {
        vis.questIcon.visible = false;
      }

      // Contextual NPC Interact Tip
      if (opts.showInteractTip) {
        vis.tipText.y = -spriteHeight - 22;
        vis.tipText.visible = true;
        vis.tipBg.clear();
        const tw = vis.tipText.width + 12;
        vis.tipBg.roundRect(-tw / 2, -spriteHeight - 36, tw, 16, 4);
        vis.tipBg.fill({ color: 0x070a14, alpha: 0.85 });
        vis.tipBg.stroke({ color: 0xfbbf24, width: 1, alpha: 0.6 });
        vis.tipBg.visible = true;
      } else {
        vis.tipBg.visible = false;
        vis.tipText.visible = false;
      }

      // World HP Bar (damaged enemies & players)
      if (opts.showHpBar && opts.hp !== undefined && opts.mhp && opts.mhp > 0) {
        const ratio = Math.max(0, Math.min(1, opts.hp / opts.mhp));
        const barColor = ratio <= 0.33 ? 0xef4444 : ratio <= 0.66 ? 0xf59e0b : 0x22c55e;
        vis.hpBg.clear();
        vis.hpBg.roundRect(-17, 4, 34, 5, 2);
        vis.hpBg.fill({ color: 0x050811, alpha: 0.9 });
        vis.hpBg.visible = true;

        vis.hpFill.clear();
        if (ratio > 0) {
          vis.hpFill.roundRect(-16, 5, Math.max(2, Math.round(32 * ratio)), 3, 1.5);
          vis.hpFill.fill({ color: barColor });
        }
        vis.hpFill.visible = true;
      } else {
        vis.hpBg.visible = false;
        vis.hpFill.visible = false;
      }

      // Map Chat Speech Bubble
      if (opts.speechText && opts.speechUntil > nowEpoch) {
        if (vis.speechText.text !== opts.speechText) vis.speechText.text = opts.speechText;
        vis.speechText.y = -spriteHeight - (opts.guildName ? 36 : 22);
        vis.speechText.visible = true;
        const bw = vis.speechText.width + 16;
        const bh = vis.speechText.height + 10;
        vis.speechBg.clear();
        vis.speechBg.roundRect(-bw / 2, vis.speechText.y - bh + 4, bw, bh, 6);
        vis.speechBg.fill({ color: 0x090d1a, alpha: 0.88 });
        vis.speechBg.stroke({ color: 0x94a3b8, width: 1, alpha: 0.45 });
        vis.speechBg.visible = true;
      } else {
        vis.speechBg.visible = false;
        vis.speechText.visible = false;
      }

      // Emotion Balloon
      if (opts.balloonId > 0 && nowPerf - opts.balloonStartedAt < 960) {
        const elapsed = nowPerf - opts.balloonStartedAt;
        const frame = Math.min(7, Math.floor(elapsed / 110));
        const bUrl = GameData.resolveGraphic('System', 'Balloon');
        const bTex = PixiTextures.slice(bUrl, frame * 32, (opts.balloonId - 1) * 32, 32, 32);
        if (bTex) {
          vis.balloon.texture = bTex;
          vis.balloon.y = -spriteHeight - 10;
          vis.balloon.visible = true;
        }
      } else {
        vis.balloon.visible = false;
      }
    };

    const renderDamagePopups = (
      entityKey: string,
      realX: number,
      realY: number,
      popups: DamagePopupItem[],
      nowPerf: number,
    ) => {
      for (const pop of popups) {
        const age = nowPerf - pop.createdAt;
        if (age > 950) {
          const old = popupTexts.get(pop.id);
          if (old) {
            old.destroy();
            popupTexts.delete(pop.id);
          }
          continue;
        }
        let txt = popupTexts.get(pop.id);
        if (!txt) {
          let label = String(pop.value);
          let fill = '#ffffff';
          let size = 15;
          if (pop.kind === 'hpDamage') {
            label = `-${pop.value}`;
            fill = '#f87171';
          } else if (pop.kind === 'mpDamage') {
            label = `-${pop.value} MP`;
            fill = '#60a5fa';
          } else if (pop.kind === 'hpHeal') {
            label = `+${pop.value}`;
            fill = '#4ade80';
          } else if (pop.kind === 'mpHeal') {
            label = `+${pop.value} MP`;
            fill = '#38bdf8';
          } else if (pop.kind === 'exp') {
            label = `+${pop.value} EXP`;
            fill = '#fde047';
            size = 13;
          } else if (pop.kind === 'critical') {
            label = 'CRÍTICO!';
            fill = '#fbbf24';
            size = 16;
          } else if (pop.kind === 'miss') {
            label = 'ERROU';
            fill = '#cbd5e1';
            size = 13;
          } else if (pop.kind === 'levelUp') {
            label = 'LEVEL UP!';
            fill = '#fde047';
            size = 18;
          }
          txt = new Text({
            text: label,
            style: new TextStyle({
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: size,
              fontWeight: '800',
              fill,
              stroke: { color: '#05070f', width: 3.5 },
            }),
          });
          txt.anchor.set(0.5, 1);
          popupsContainer.addChild(txt);
          popupTexts.set(pop.id, txt);
        }
        const t = age / 950;
        const bounceY = Math.sin(t * Math.PI) * 24 + t * 14;
        txt.x = realX * 32 + 16 + pop.offsetX * t;
        txt.y = realY * 32 - 8 - bounceY - (pop.kind === 'critical' ? 16 : 0);
        txt.alpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
        void entityKey;
      }
    };

    const syncBattleAnimation = (
      animKey: string,
      animationId: number,
      startedAt: number,
      cx: number,
      cy: number,
      nowPerf: number,
    ) => {
      if (animationId <= 0 || startedAt <= 0) return;
      const animData = GameData.animations[animationId];
      if (!animData) return;

      const frameIdx = Math.floor((nowPerf - startedAt) / 66); // ~15fps VX Ace animation rate
      if (frameIdx >= animData.frame_max) {
        const inst = activeAnims.get(animKey);
        if (inst) {
          inst.container.destroy({ children: true });
          activeAnims.delete(animKey);
        }
        return;
      }

      let inst = activeAnims.get(animKey);
      if (!inst || inst.startedAt !== startedAt || inst.anim.id !== animationId) {
        if (inst) inst.container.destroy({ children: true });
        const container = new Container();
        animsContainer.addChild(container);
        inst = { key: animKey, anim: animData, startedAt, lastTriggeredFrame: -1, container };
        activeAnims.set(animKey, inst);

        if (animData.animation1_name) {
          PixiTextures.loadUrl(GameData.resolveGraphic('Animations', animData.animation1_name));
        }
        if (animData.animation2_name) {
          PixiTextures.loadUrl(GameData.resolveGraphic('Animations', animData.animation2_name));
        }
      }

      // Execute SE & flash timings once per frame
      if (frameIdx > inst.lastTriggeredFrame) {
        for (const timing of animData.timings) {
          if (timing.frame > inst.lastTriggeredFrame && timing.frame <= frameIdx) {
            if (timing.se?.name) AudioManager.playSe(timing.se);
            if (timing.flash_scope === 2 && timing.flash_color) {
              const fc = timing.flash_color;
              useGameStore.setState((s) => ({
                screen: {
                  ...s.screen,
                  flashColor: `rgba(${Math.round(fc.red)}, ${Math.round(fc.green)}, ${Math.round(fc.blue)}, ${(fc.alpha ?? 150) / 255})`,
                  flashUntil: Date.now() + (timing.flash_duration * 1000) / 60,
                },
              }));
            }
          }
        }
        inst.lastTriggeredFrame = frameIdx;
      }

      inst.container.removeChildren();
      inst.container.x = cx;
      inst.container.y = animData.position === 0 ? cy - 40 : animData.position === 2 ? cy : cy - 20;

      const frameObj = animData.frames[frameIdx];
      if (!frameObj) return;
      const cellTable = frameObj.cell_data;

      for (let c = 0; c < frameObj.cell_max; c++) {
        const pattern = GameData.readTable(cellTable, c, 0);
        if (pattern < 0) continue;
        const sheetName = pattern < 100 ? animData.animation1_name : animData.animation2_name;
        const sheetUrl = GameData.resolveGraphic('Animations', sheetName);
        const subPat = pattern < 100 ? pattern : pattern - 100;
        const sx = (subPat % 5) * 192;
        const sy = Math.floor(subPat / 5) * 192;
        const tex = PixiTextures.slice(sheetUrl, sx, sy, 192, 192);
        if (!tex || tex === Texture.EMPTY) continue;

        const cellX = GameData.readTable(cellTable, c, 1);
        const cellY = GameData.readTable(cellTable, c, 2);
        const zoom = GameData.readTable(cellTable, c, 3) / 100;
        const angleDeg = GameData.readTable(cellTable, c, 4);
        const mirror = GameData.readTable(cellTable, c, 5) === 1;
        const opacity = GameData.readTable(cellTable, c, 6) / 255;

        const sp = new Sprite(tex);
        sp.anchor.set(0.5, 0.5);
        sp.x = cellX * 0.65;
        sp.y = cellY * 0.65;
        sp.scale.set((mirror ? -1 : 1) * zoom * 0.65, zoom * 0.65);
        sp.rotation = (angleDeg * Math.PI) / 180;
        sp.alpha = Math.max(0, Math.min(1, opacity));
        inst.container.addChild(sp);
      }
    };

    const resolveInputDirection = (): number => {
      const vDir = useGameStore.getState().virtualDir;
      if (vDir > 0) return vDir;

      const k = keysDownRef.current;
      const up = k.has('KeyW') || k.has('ArrowUp');
      const down = k.has('KeyS') || k.has('ArrowDown');
      const left = k.has('KeyA') || k.has('ArrowLeft');
      const right = k.has('KeyD') || k.has('ArrowRight');

      if (down && left) return 1;
      if (down && right) return 3;
      if (up && left) return 7;
      if (up && right) return 9;
      if (down) return 2;
      if (left) return 4;
      if (right) return 6;
      if (up) return 8;
      return 0;
    };

    app
      .init({
        resizeTo: host,
        backgroundAlpha: 1,
        backgroundColor: 0x07090f,
        antialias: false,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      })
      .then(() => {
        if (destroyed) {
          app.destroy(true);
          return;
        }
        host.appendChild(app.canvas);

        worldRoot = new Container();
        app.stage.addChild(worldRoot);

        parallaxSprite = new Sprite(Texture.EMPTY);
        parallaxSprite.visible = false;
        worldRoot.addChild(parallaxSprite);

        lowerMapSprite = new Sprite(Texture.EMPTY);
        worldRoot.addChild(lowerMapSprite);

        dropsContainer = new Container();
        worldRoot.addChild(dropsContainer);

        targetRingSprite = new Sprite(Texture.EMPTY);
        targetRingSprite.anchor.set(0.5, 0.6);
        targetRingSprite.visible = false;
        worldRoot.addChild(targetRingSprite);

        entitiesContainer = new Container();
        entitiesContainer.sortableChildren = true;
        worldRoot.addChild(entitiesContainer);

        upperMapSprite = new Sprite(Texture.EMPTY);
        worldRoot.addChild(upperMapSprite);

        projectilesContainer = new Container();
        worldRoot.addChild(projectilesContainer);

        animsContainer = new Container();
        worldRoot.addChild(animsContainer);

        popupsContainer = new Container();
        worldRoot.addChild(popupsContainer);

        weatherGraphics = new Graphics();
        app.stage.addChild(weatherGraphics);

        let lastMoveSentAt = 0;

        app.ticker.add((ticker) => {
          const dt = ticker.deltaTime / 60;
          const nowPerf = performance.now();
          const nowEpoch = Date.now();
          const st = useGameStore.getState();
          const p = st.player;
          const map = st.currentMap;
          if (!p || !map) return;

          // 1. Rebuild baked tilemap textures when map changes
          if (loadedMapId !== p.mapId) {
            loadedMapId = p.mapId;
            const token = ++mapBuildToken;
            buildMapLayers(map).then((built) => {
              if (destroyed || token !== mapBuildToken) return;
              builtMapRef.current = built;
              for (const t of lowerTextures) t.destroy(true);
              if (upperTexture) upperTexture.destroy(true);

              lowerTextures = built.lowerFrames.map(
                (canvas) =>
                  new Texture({
                    source: new CanvasSource({ resource: canvas, scaleMode: 'nearest' }),
                  }),
              );
              upperTexture = new Texture({
                source: new CanvasSource({ resource: built.upperCanvas, scaleMode: 'nearest' }),
              });
              lowerMapSprite.texture = lowerTextures[0] ?? Texture.EMPTY;
              upperMapSprite.texture = upperTexture;

              if (map.parallax_name) {
                const pUrl = GameData.resolveGraphic('Parallaxes', map.parallax_name);
                PixiTextures.loadUrl(pUrl).then((src) => {
                  if (src && !destroyed) {
                    parallaxSprite.texture = new Texture({ source: src });
                    parallaxSprite.visible = true;
                  }
                });
              } else {
                parallaxSprite.visible = false;
              }
            });
          }

          // Animate A1 water cycle [0, 1, 2, 1]
          if (lowerTextures.length >= 3) {
            const seq = [0, 1, 2, 1];
            const idx = seq[Math.floor(nowPerf / 420) % 4];
            lowerMapSprite.texture = lowerTextures[idx];
          }

          // 2. Continuous Movement & Attack Input
          if (!st.isTyping && !st.eventMessage && !st.questDialogue) {
            const dir = resolveInputDirection();
            const isCloseToTile =
              Math.abs(p.realX - p.x) < 0.18 && Math.abs(p.realY - p.y) < 0.18;
            if (dir > 0 && !st.waitPlayerMove && isCloseToTile && nowPerf - lastMoveSentAt > 95) {
              // If diagonal not passable, fall back to cardinal component smoothly
              let chosenDir = dir;
              const bm = builtMapRef.current;
              if (bm && dir % 2 === 1) {
                const horz = dir === 1 || dir === 7 ? 4 : 6;
                const vert = dir < 5 ? 2 : 8;
                const nx = p.x + (horz === 6 ? 1 : -1);
                const ny = p.y + (vert === 2 ? 1 : -1);
                const diagOk =
                  (bm.isPassable(p.x, p.y, horz) && bm.isPassable(nx, p.y, vert)) ||
                  (bm.isPassable(p.x, p.y, vert) && bm.isPassable(p.x, ny, horz));
                if (!diagOk) {
                  if (bm.isPassable(p.x, p.y, horz)) chosenDir = horz;
                  else if (bm.isPassable(p.x, p.y, vert)) chosenDir = vert;
                }
              }
              lastMoveSentAt = nowPerf;
              NetworkClient.sendMove(chosenDir);
            }

            if (keysDownRef.current.has('ControlLeft') || keysDownRef.current.has('ControlRight')) {
              NetworkClient.tryAttackOrInteract(builtMapRef.current?.isPassable);
            }
          }

          // 3. Smoothly interpolate tile -> pixel positions (4 tiles/sec standard VX Ace speed 4)
          const stepSpeed = 4.6 * dt;
          const approach = (cur: number, dest: number): number => {
            if (Math.abs(dest - cur) > 3.5) return dest; // Instant snap on teleport
            if (Math.abs(dest - cur) <= stepSpeed) return dest;
            return cur + Math.sign(dest - cur) * stepSpeed;
          };

          p.realX = approach(p.realX, p.x);
          p.realY = approach(p.realY, p.y);

          // 4. Camera centering + clamping + screen shake
          const zoom = st.settings.cameraZoom || 1;
          const viewW = app.screen.width / zoom;
          const viewH = app.screen.height / zoom;
          const mapW = map.width * 32;
          const mapH = map.height * 32;

          let camX = p.realX * 32 + 16 - viewW / 2;
          let camY = p.realY * 32 + 16 - viewH / 2;
          if (mapW > viewW) camX = Math.max(0, Math.min(mapW - viewW, camX));
          else camX = (mapW - viewW) / 2;
          if (mapH > viewH) camY = Math.max(0, Math.min(mapH - viewH, camY));
          else camY = (mapH - viewH) / 2;

          if (st.screen.shakeUntil > nowEpoch) {
            camX += (Math.random() - 0.5) * st.screen.shakePower * 2.2;
            camY += (Math.random() - 0.5) * st.screen.shakePower * 1.4;
          }

          cameraRef.current = { x: camX, y: camY, zoom };
          worldRoot.scale.set(zoom, zoom);
          worldRoot.x = Math.round(-camX * zoom);
          worldRoot.y = Math.round(-camY * zoom);

          // 5. Render Ground Drops
          const seenDrops = new Set<number>();
          st.drops.forEach((drop, idx) => {
            seenDrops.add(idx);
            let sp = dropSprites.get(idx);
            if (!sp) {
              sp = new Sprite(Texture.EMPTY);
              sp.anchor.set(0.5, 0.5);
              dropsContainer.addChild(sp);
              dropSprites.set(idx, sp);
            }
            const tex = PixiTextures.getIconTexture(drop.iconIndex);
            if (tex) sp.texture = tex;
            sp.x = drop.x * 32 + 16;
            sp.y = drop.y * 32 + 16 + Math.sin(nowPerf / 220 + idx) * 2;
          });
          for (const [idx, sp] of dropSprites.entries()) {
            if (!seenDrops.has(idx)) {
              sp.destroy();
              dropSprites.delete(idx);
            }
          }

          // 6. Render Local Player, NetPlayers & Map Events
          const activeEntityKeys = new Set<string>();

          // Check if player is facing an interactive '$' NPC
          const frontX = p.x + (p.direction === 6 ? 1 : p.direction === 4 ? -1 : 0);
          const frontY = p.y + (p.direction === 2 ? 1 : p.direction === 8 ? -1 : 0);

          const myKey = 'self';
          activeEntityKeys.add(myKey);
          const mhp = (p.paramBase[0] ?? 100) +
            p.equips.reduce((acc, eqId, sIdx) => {
              if (!eqId) return acc;
              const obj = sIdx === 0 ? GameData.weapons[eqId] : GameData.armors[eqId];
              return acc + (obj?.params[0] ?? 0);
            }, 0);
          const playerRoleColor =
            p.group === Group.ADMIN
              ? GameData.textColor(GameData.configs.ADMIN_COLOR)
              : p.group === Group.MONITOR
                ? GameData.textColor(GameData.configs.MONITOR_COLOR)
                : GameData.textColor(GameData.configs.DEFAULT_COLOR);

          updateCharacterVisual(
            myKey,
            {
              realX: p.realX,
              realY: p.realY,
              direction: p.direction,
              characterName: p.characterName,
              characterIndex: p.characterIndex,
              equips: p.equips,
              sex: p.sex,
              name: p.name,
              nameColor: playerRoleColor,
              guildName: p.guildName,
              hp: p.hp,
              mhp,
              showHpBar: p.hp < mhp,
              showQuestIcon: false,
              showInteractTip: false,
              attackAnimUntil: p.attackAnimUntil,
              attackAnimIndex: p.attackAnimIndex,
              balloonId: p.balloonId,
              balloonStartedAt: p.balloonStartedAt,
              speechText: p.speechText,
              speechUntil: p.speechUntil,
              priorityType: 1,
              stepAnime: false,
              isMoving: Math.abs(p.realX - p.x) > 0.01 || Math.abs(p.realY - p.y) > 0.01,
            },
            nowPerf,
            nowEpoch,
          );
          renderDamagePopups(myKey, p.realX, p.realY, p.damagePopups, nowPerf);
          syncBattleAnimation(
            myKey,
            p.animationId,
            p.animationStartedAt,
            p.realX * 32 + 16,
            p.realY * 32 + 28,
            nowPerf,
          );

          // Remote NetPlayers
          for (const np of Object.values(st.netPlayers)) {
            np.realX = approach(np.realX, np.x);
            np.realY = approach(np.realY, np.y);
            const key = `np_${np.playerId}`;
            activeEntityKeys.add(key);
            const npColor =
              np.group === Group.ADMIN
                ? GameData.textColor(GameData.configs.ADMIN_COLOR)
                : np.group === Group.MONITOR
                  ? GameData.textColor(GameData.configs.MONITOR_COLOR)
                  : GameData.textColor(GameData.configs.DEFAULT_COLOR);
            updateCharacterVisual(
              key,
              {
                realX: np.realX,
                realY: np.realY,
                direction: np.direction,
                characterName: np.characterName,
                characterIndex: np.characterIndex,
                equips: np.equips,
                sex: np.sex,
                name: np.name,
                nameColor: npColor,
                guildName: np.guildName,
                hp: np.hp,
                mhp: np.mhpBase,
                showHpBar: np.hp < np.mhpBase,
                showQuestIcon: false,
                showInteractTip: false,
                attackAnimUntil: np.attackAnimUntil,
                attackAnimIndex: np.attackAnimIndex,
                balloonId: np.balloonId,
                balloonStartedAt: np.balloonStartedAt,
                speechText: np.speechText,
                speechUntil: np.speechUntil,
                priorityType: 1,
                stepAnime: false,
                isMoving: Math.abs(np.realX - np.x) > 0.01 || Math.abs(np.realY - np.y) > 0.01,
              },
              nowPerf,
              nowEpoch,
            );
            renderDamagePopups(key, np.realX, np.realY, np.damagePopups, nowPerf);
            syncBattleAnimation(
              key,
              np.animationId,
              np.animationStartedAt,
              np.realX * 32 + 16,
              np.realY * 32 + 28,
              nowPerf,
            );
          }

          // Map Events (NPCs, Enemies, Bosses, Objects)
          for (const ev of Object.values(st.mapEvents)) {
            if (ev.erased || ev.activePageIndex < 0) continue;
            const page = ev.raw.pages[ev.activePageIndex];
            if (!page) continue;

            ev.realX = approach(ev.realX, ev.x);
            ev.realY = approach(ev.realY, ev.y);

            const charName = page.graphic.character_name;
            if (!charName && page.graphic.tile_id <= 0) continue;

            const key = `ev_${ev.id}`;
            activeEntityKeys.add(key);

            const enemyDb = ev.enemyId > 0 ? GameData.enemies[ev.enemyId] : null;
            const displayLabel = enemyDb
              ? enemyDb.name
              : ev.raw.vxaos?.displayName ?? '';
            const labelColor = ev.isBoss
              ? GameData.textColor(GameData.configs.BOSS_COLOR)
              : enemyDb
                ? GameData.textColor(GameData.configs.ENEMY_COLOR)
                : GameData.textColor(GameData.configs.DEFAULT_COLOR);

            const isFacingThisNpc =
              !enemyDb &&
              Boolean(ev.raw.vxaos?.displayName) &&
              ev.x === frontX &&
              ev.y === frontY &&
              page.list.length > 1;

            updateCharacterVisual(
              key,
              {
                realX: ev.realX,
                realY: ev.realY,
                direction: page.direction_fix ? page.graphic.direction : ev.direction,
                characterName: charName,
                characterIndex: page.graphic.character_index,
                tileId: page.graphic.tile_id,
                name: displayLabel,
                nameColor: labelColor,
                hp: ev.hp,
                mhp: ev.mhp,
                showHpBar: Boolean(enemyDb && !ev.isBoss && ev.hp < ev.mhp),
                showQuestIcon: hasUnstartedQuestOnEvent(ev, p),
                showInteractTip: isFacingThisNpc,
                attackAnimUntil: ev.attackAnimUntil,
                attackAnimIndex: ev.attackAnimIndex,
                balloonId: ev.balloonId,
                balloonStartedAt: ev.balloonStartedAt,
                speechText: '',
                speechUntil: 0,
                priorityType: page.priority_type,
                stepAnime: page.step_anime,
                isMoving: Math.abs(ev.realX - ev.x) > 0.01 || Math.abs(ev.realY - ev.y) > 0.01,
              },
              nowPerf,
              nowEpoch,
            );
            renderDamagePopups(key, ev.realX, ev.realY, ev.damagePopups, nowPerf);
            syncBattleAnimation(
              key,
              ev.animationId,
              ev.animationStartedAt,
              ev.realX * 32 + 16,
              ev.realY * 32 + 28,
              nowPerf,
            );
          }

          // Prune despawned entities
          for (const [k, vis] of entityVisuals.entries()) {
            if (!activeEntityKeys.has(k)) {
              vis.root.destroy({ children: true });
              entityVisuals.delete(k);
            }
          }

          // 7. Target Selection Ring
          if (st.target) {
            const tgt =
              st.target.type === TargetType.PLAYER
                ? st.netPlayers[st.target.id]
                : st.mapEvents[st.target.id];
            if (tgt && !('erased' in tgt && tgt.erased)) {
              const tUrl = GameData.resolveGraphic('System', 'Target');
              const tSrc = PixiTextures.getSourceSync(tUrl);
              if (tSrc) {
                targetRingSprite.texture = new Texture({ source: tSrc });
                targetRingSprite.x = tgt.realX * 32 + 16;
                targetRingSprite.y = tgt.realY * 32 + 28;
                const pulse = 0.92 + Math.sin(nowPerf / 150) * 0.08;
                targetRingSprite.scale.set(pulse, pulse);
                targetRingSprite.visible = true;
              }
            } else {
              targetRingSprite.visible = false;
            }
          } else {
            targetRingSprite.visible = false;
          }

          // 8. Projectiles
          if (st.projectiles.length > 0) {
            const remainingProjectiles = [];
            for (const proj of st.projectiles) {
              const dx = proj.finishX - proj.curX;
              const dy = proj.finishY - proj.curY;
              const dist = Math.hypot(dx, dy);
              const projSpeed = 14 * dt;
              if (dist <= projSpeed) {
                const sp = projectileSprites.get(proj.id);
                if (sp) {
                  sp.destroy();
                  projectileSprites.delete(proj.id);
                }
                continue;
              }
              proj.curX += (dx / dist) * projSpeed;
              proj.curY += (dy / dist) * projSpeed;
              remainingProjectiles.push(proj);

              let sp = projectileSprites.get(proj.id);
              if (!sp) {
                sp = new Sprite(Texture.EMPTY);
                sp.anchor.set(0.5, 0.5);
                projectilesContainer.addChild(sp);
                projectileSprites.set(proj.id, sp);
              }
              const pUrl = GameData.resolveGraphic('Projectiles', proj.projectileName);
              const pSrc = PixiTextures.getSourceSync(pUrl);
              if (pSrc) {
                sp.texture = new Texture({ source: pSrc });
              }
              sp.x = proj.curX * 32 + 16;
              sp.y = proj.curY * 32 + 16;
              sp.rotation = proj.angleRad + Math.PI / 2;
            }
            if (remainingProjectiles.length !== st.projectiles.length) {
              useGameStore.setState({ projectiles: remainingProjectiles });
            }
          }

          // 9. Weather Renderer (Rain / Storm / Snow)
          weatherGraphics.clear();
          if (st.screen.weatherType !== 'none' && st.screen.weatherPower > 0) {
            const count = st.screen.weatherPower * 12;
            const w = app.screen.width;
            const h = app.screen.height;
            for (let i = 0; i < count; i++) {
              const seed = i * 9301 + 49297;
              const speed = st.screen.weatherType === 'snow' ? 0.12 : 0.65;
              const wx = ((seed + nowPerf * speed * 0.35) % (w + 100)) - 50;
              const wy = ((seed * 3 + nowPerf * speed) % (h + 100)) - 50;
              if (st.screen.weatherType === 'snow') {
                weatherGraphics.circle(wx, wy, 2.2);
                weatherGraphics.fill({ color: 0xf8fafc, alpha: 0.75 });
              } else {
                weatherGraphics.moveTo(wx, wy);
                weatherGraphics.lineTo(wx - 6, wy + 18);
                weatherGraphics.stroke({
                  color: 0xbae6fd,
                  width: st.screen.weatherType === 'storm' ? 2 : 1.2,
                  alpha: 0.55,
                });
              }
            }
          }
        });
      });

    return () => {
      destroyed = true;
      try {
        app.destroy(true, { children: true });
      } catch {}
    };
  }, []);

  // Screen coordinate -> Map tile coordinate conversion
  const screenToTile = (clientX: number, clientY: number): { tileX: number; tileY: number } => {
    const rect = hostRef.current?.getBoundingClientRect();
    const { x: camX, y: camY, zoom } = cameraRef.current;
    const lx = ((clientX - (rect?.left ?? 0)) / zoom) + camX;
    const ly = ((clientY - (rect?.top ?? 0)) / zoom) + camY;
    return {
      tileX: Math.floor(lx / 32),
      tileY: Math.floor(ly / 32),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = useGameStore.getState();
    if (!st.player) return;
    const { tileX, tileY } = screenToTile(e.clientX, e.clientY);

    // Check hover priority: Enemy -> Player -> Event -> Drop -> None
    const enemy = Object.values(st.mapEvents).find(
      (ev) => !ev.erased && ev.enemyId > 0 && ev.x === tileX && ev.y === tileY,
    );
    if (enemy) {
      st.setCursorType(CursorType.ENEMY);
      setHoveredDrop(null);
      return;
    }

    const otherPlayer = Object.values(st.netPlayers).find(
      (np) => np.x === tileX && np.y === tileY,
    );
    if (otherPlayer) {
      st.setCursorType(CursorType.PLAYER);
      setHoveredDrop(null);
      return;
    }

    const npcEvent = Object.values(st.mapEvents).find((ev) => {
      if (ev.erased || ev.enemyId > 0 || ev.activePageIndex < 0) return false;
      const pg = ev.raw.pages[ev.activePageIndex];
      return Boolean(pg?.graphic.character_name) && ev.x === tileX && ev.y === tileY;
    });
    if (npcEvent) {
      st.setCursorType(CursorType.EVENT);
      setHoveredDrop(null);
      return;
    }

    const drop = st.drops.find((d) => d.x === tileX && d.y === tileY);
    if (drop) {
      st.setCursorType(CursorType.DROP);
      setHoveredDrop({ drop, x: e.clientX, y: e.clientY });
      return;
    }

    st.setCursorType(CursorType.NONE);
    if (hoveredDrop) setHoveredDrop(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    AudioManager.unlock();
    const st = useGameStore.getState();
    const p = st.player;
    if (!p) return;

    const { tileX, tileY } = screenToTile(e.clientX, e.clientY);

    // Shift + Left Click Admin Teleport (Exact VXA-OS Scene_Map line 156!)
    if (e.button === 0 && e.shiftKey && p.group === Group.ADMIN) {
      NetworkClient.sendRaw(
        ClientPackets.adminCommand(AdminCommand.TELEPORT, p.name, p.mapId, tileX, tileY),
      );
      return;
    }

    // Target Enemy on click/tap
    const enemy = Object.values(st.mapEvents).find(
      (ev) => !ev.erased && ev.enemyId > 0 && ev.x === tileX && ev.y === tileY,
    );
    if (enemy) {
      AudioManager.playSystem('cursor');
      NetworkClient.sendRaw(ClientPackets.target(enemy.id, TargetType.ENEMY));
      return;
    }

    // Target Remote Player on click/tap
    const otherPlayer = Object.values(st.netPlayers).find(
      (np) => np.x === tileX && np.y === tileY,
    );
    if (otherPlayer) {
      AudioManager.playSystem('cursor');
      NetworkClient.sendRaw(ClientPackets.target(otherPlayer.playerId, TargetType.PLAYER));
      return;
    }

    // Touch / Click convenience: clicking drop at feet picks it up; tapping adjacent NPC interacts
    const dropIdx = st.drops.findIndex(
      (d) => d.x === tileX && d.y === tileY && d.x === p.x && d.y === p.y,
    );
    if (dropIdx >= 0) {
      NetworkClient.sendRaw(ClientPackets.removeDrop(dropIdx));
      return;
    }

    const frontX = p.x + (p.direction === 6 ? 1 : p.direction === 4 ? -1 : 0);
    const frontY = p.y + (p.direction === 2 ? 1 : p.direction === 8 ? -1 : 0);
    if (tileX === frontX && tileY === frontY) {
      const npc = Object.values(st.mapEvents).find(
        (ev) => !ev.erased && ev.enemyId === 0 && ev.x === tileX && ev.y === tileY,
      );
      if (npc) {
        NetworkClient.tryAttackOrInteract(builtMapRef.current?.isPassable);
      }
    }
  };

  const screen = useGameStore((s) => s.screen);
  const toneFilter =
    screen.tone.gray > 0 || screen.tone.red !== 0 || screen.tone.green !== 0 || screen.tone.blue !== 0
      ? `grayscale(${Math.min(100, Math.round((screen.tone.gray / 255) * 100))}%)`
      : undefined;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={hostRef}
        className="w-full h-full"
        style={{ filter: toneFilter }}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Screen Tone Color Overlay */}
      {(screen.tone.red !== 0 || screen.tone.green !== 0 || screen.tone.blue !== 0) && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-Soft-Light"
          style={{
            backgroundColor: `rgba(${Math.max(0, screen.tone.red)}, ${Math.max(0, screen.tone.green)}, ${Math.max(0, screen.tone.blue)}, 0.25)`,
          }}
        />
      )}

      {/* Event Pictures Layer */}
      {Object.values(screen.pictures).map((pic) => {
        const url = GameData.resolveGraphic('Pictures', pic.name);
        if (!url) return null;
        return (
          <img
            key={pic.id}
            src={url}
            alt=""
            className="pointer-events-none absolute pixelated"
            style={{
              left: pic.x,
              top: pic.y,
              transform: `${pic.origin === 1 ? 'translate(-50%, -50%) ' : ''}scale(${pic.zoomX / 100}, ${pic.zoomY / 100})`,
              opacity: pic.opacity / 255,
            }}
          />
        );
      })}

      {/* Screen Flash & Fadeout */}
      {screen.flashColor && screen.flashUntil > Date.now() && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-150"
          style={{ backgroundColor: screen.flashColor }}
        />
      )}
      {screen.fadeBlack && (
        <div className="pointer-events-none absolute inset-0 bg-black transition-opacity duration-300" />
      )}

      {/* Ground Drop Hover Label */}
      {hoveredDrop && (
        <div
          className="pointer-events-none fixed z-40 rpg-window px-2.5 py-1 text-xs font-semibold shadow-lg"
          style={{ left: hoveredDrop.x + 14, top: hoveredDrop.y - 10 }}
        >
          <span className={hoveredDrop.drop.isKeyItem ? 'text-amber-300' : 'text-slate-100'}>
            {hoveredDrop.drop.name}
          </span>
          {hoveredDrop.drop.amount > 1 && (
            <span className="ml-1.5 text-amber-400 font-tabular">x{hoveredDrop.drop.amount}</span>
          )}
        </div>
      )}
    </div>
  );
};
