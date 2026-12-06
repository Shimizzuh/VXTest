import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  LogOut,
  MapPin,
  Shield,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import {
  ChoiceType,
  ClientPackets,
  Group,
  HotbarType,
  MouseDragType,
  RequestType,
  TargetType,
} from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { GameData } from '../../data/gameData';
import type { AnyGameItem, RpgSkill } from '../../data/types';
import { NetworkClient } from '../../network/networkClient';
import { computePlayerTotalParam, useGameStore } from '../../state/gameStore';
import {
  CharacterPreviewCanvas,
  FacePortrait,
  GameIcon,
} from '../common/RpgPrimitives';

// Shared event bus for opening private chat with a player name from any window/HUD
export function triggerPrivateChat(playerName: string): void {
  window.dispatchEvent(new CustomEvent('vxa-private-chat', { detail: playerName }));
}

export const MapHUD: React.FC = () => {
  const player = useGameStore((s) => s.player);
  const currentMap = useGameStore((s) => s.currentMap);
  const target = useGameStore((s) => s.target);
  const netPlayers = useGameStore((s) => s.netPlayers);
  const mapEvents = useGameStore((s) => s.mapEvents);
  const partyMembers = useGameStore((s) => s.partyMembers);
  const lootPopups = useGameStore((s) => s.lootPopups);
  const adminBanner = useGameStore((s) => s.adminBanner);
  const errorBanner = useGameStore((s) => s.errorBanner);
  const screen = useGameStore((s) => s.screen);
  const openWindows = useGameStore((s) => s.openWindows);
  const toggleWindow = useGameStore((s) => s.toggleWindow);
  const setTooltip = useGameStore((s) => s.setTooltip);
  const setChoiceModal = useGameStore((s) => s.setChoiceModal);

  const [minimapCollapsed, setMinimapCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight < 460 : false,
  );
  const [, setNowTick] = useState(0);

   useEffect(() => {
    const id = window.setInterval(() => setNowTick((t) => t + 1), 200);
    return () => window.clearInterval(id);
  }, []);

  if (!player) return null;

  const isCooldownActive = NetworkClient.skillCooldownUntil > Date.now();
  const nearTopLeftCorner = player.x < 7 && player.y < 5;

  const mhp = computePlayerTotalParam(player, 0);
  const mmp = computePlayerTotalParam(player, 1);
  const level = GameData.levelFromExp(player.classId, player.exp);
  const curLvExp = GameData.expForLevel(player.classId, level);
  const nextLvExp = GameData.expForLevel(player.classId, level + 1);
  const isMaxLv = level >= GameData.configs.MAX_LEVEL;
  const expInLv = Math.max(0, player.exp - curLvExp);
  const expNeeded = Math.max(1, nextLvExp - curLvExp);
  const expPct = isMaxLv ? 100 : Math.min(100, Math.round((expInLv / expNeeded) * 100));

  const hpPct = Math.max(0, Math.min(100, Math.round((player.hp / Math.max(1, mhp)) * 100)));
  const mpPct = Math.max(0, Math.min(100, Math.round((player.mp / Math.max(1, mmp)) * 100)));

  // Active Boss on Map
  const activeBoss = Object.values(mapEvents).find(
    (ev) => !ev.erased && ev.isBoss && ev.hp > 0,
  );

  // Selected Non-Boss Target
  const selectedPlayer =
    target?.type === TargetType.PLAYER ? netPlayers[target.id] : undefined;
  const selectedEnemy =
    target?.type === TargetType.ENEMY && !mapEvents[target.id]?.isBoss
      ? mapEvents[target.id]
      : undefined;

  const minimapUrl = GameData.resolveGraphic('Minimaps', String(player.mapId));
  const mapDisplayName =
    currentMap?.display_name || GameData.mapInfos[String(player.mapId)]?.name || `Mapa ${player.mapId}`;
  const isPvpMap = Boolean(currentMap?.vxaos.pvp);

  const timerSecLeft =
    screen.timerEndsAt && screen.timerEndsAt > Date.now()
      ? Math.ceil((screen.timerEndsAt - Date.now()) / 1000)
      : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-pad">
      {/* =====================================================================
          TOP ROW: Player HUD (Left) | Target & Boss HUD (Center) | Minimap (Right)
         ===================================================================== */}
      <div className="flex items-start justify-between gap-2">
        {/* LEFT COLUMN: Sprite_HUD + States + Sprite_Party */}
        <div
          className={`flex flex-col gap-2 max-w-[270px] transition-opacity duration-200 ${
            nearTopLeftCorner ? 'opacity-55 hover:opacity-100' : 'opacity-100'
          }`}
        >
          <div className="pointer-events-auto rpg-window p-2 flex items-center gap-2.5">
            <div className="relative">
              <div className="rounded-lg overflow-hidden border border-amber-400/50 bg-slate-950">
                <FacePortrait
                  faceName={player.faceName}
                  faceIndex={player.faceIndex}
                  size={58}
                />
              </div>
              <span className="absolute -bottom-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-gradient-to-b from-amber-400 to-amber-700 text-slate-950 font-tabular font-extrabold text-[11px] shadow">
                {level}
              </span>
            </div>

            <div className="flex-1 min-w-[148px] space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-display font-bold text-amber-100 truncate">
                  {player.name}
                </span>
                {player.points > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleWindow('status')}
                    className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-[10px] text-emerald-300 font-bold animate-pulse"
                  >
                    +{player.points} pts
                  </button>
                )}
              </div>

              {/* HP Bar */}
              <div className="relative h-4 rounded bg-slate-950 border border-rose-500/35 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-700 via-rose-500 to-red-400 transition-all duration-200"
                  style={{ width: `${hpPct}%` }}
                />
                <div className="absolute inset-0 px-1.5 flex items-center justify-between text-[10px] font-tabular font-bold text-white drop-shadow">
                  <span>HP</span>
                  <span>
                    {player.hp}/{mhp}
                  </span>
                </div>
              </div>

              {/* MP Bar */}
              <div className="relative h-4 rounded bg-slate-950 border border-sky-500/35 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-700 via-sky-500 to-cyan-400 transition-all duration-200"
                  style={{ width: `${mpPct}%` }}
                />
                <div className="absolute inset-0 px-1.5 flex items-center justify-between text-[10px] font-tabular font-bold text-white drop-shadow">
                  <span>MP</span>
                  <span>
                    {player.mp}/{mmp}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Active States & Buffs/Debuffs (Sprite_States) */}
          {(player.states.length > 0 || player.buffs.some((b) => b !== 0)) && (
            <div className="pointer-events-auto flex flex-wrap gap-1 px-1">
              {player.states.map((sid) => {
                const stObj = GameData.states[sid];
                if (!stObj || stObj.icon_index <= 0) return null;
                return (
                  <div
                    key={`st_${sid}`}
                    onPointerEnter={(e) =>
                      setTooltip({ item: stObj, x: e.clientX, y: e.clientY })
                    }
                    onPointerLeave={() => setTooltip(null)}
                    className="rpg-slot p-1 border-purple-400/50"
                  >
                    <GameIcon iconIndex={stObj.icon_index} size={20} />
                  </div>
                );
              })}
              {player.buffs.map((lvl, pid) => {
                if (lvl === 0) return null;
                const iconIdx =
                  lvl > 0
                    ? GameData.configs.ICON_BUFF_START + pid
                    : GameData.configs.ICON_DEBUFF_START + pid;
                return (
                  <div
                    key={`bf_${pid}`}
                    title={`${lvl > 0 ? 'Buff' : 'Debuff'} ${GameData.paramName(pid)}`}
                    className={`rpg-slot p-1 ${
                      lvl > 0 ? 'border-emerald-400/50' : 'border-rose-400/50'
                    }`}
                  >
                    <GameIcon iconIndex={iconIdx} size={20} />
                  </div>
                );
              })}
            </div>
          )}

          {/* Party Members HUD (Sprite_Party) */}
          {Object.keys(partyMembers).length > 0 && (
            <div className="pointer-events-auto rpg-window p-2 space-y-1.5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-1 text-[11px]">
                <span className="font-display font-bold text-amber-200">
                  {GameData.vocab.Party} ({Object.keys(partyMembers).length + 1}/
                  {GameData.configs.MAX_PARTY_MEMBERS})
                </span>
                <button
                  type="button"
                  title="Sair do Grupo"
                  onClick={() =>
                    setChoiceModal({
                      text: GameData.vocab.Ask,
                      choiceType: ChoiceType.LEAVE_PARTY,
                    })
                  }
                  className="text-rose-400 hover:text-rose-300 p-0.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
              {Object.values(partyMembers).map((pm) => {
                const pmLv = GameData.levelFromExp(1, pm.exp);
                const pmHpPct = Math.max(
                  0,
                  Math.min(100, Math.round((pm.hp / Math.max(1, pm.mhpBase)) * 100)),
                );
                return (
                  <div key={pm.playerId} className="flex items-center gap-2 text-xs">
                    <CharacterPreviewCanvas
                      characterName={pm.characterName}
                      characterIndex={pm.characterIndex}
                      sex={pm.sex}
                      equips={pm.equips}
                      animate={false}
                      scale={1}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold text-slate-200 truncate">{pm.name}</span>
                        <span className="text-amber-300 font-tabular">Nv.{pmLv}</span>
                      </div>
                      <div className="h-2 rounded bg-slate-950 overflow-hidden border border-slate-800">
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${pmHpPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* CENTER COLUMN: Target HUD + Boss HP Bar + Admin/Error Banners + Timer */}
        <div className="flex flex-col items-center gap-2 flex-1 max-w-md">
            {/* Selected Target HUD (Sprite_TargetHUD) */}
          {(selectedPlayer || selectedEnemy) && (
            <div className="pointer-events-auto rpg-window px-3 py-2 w-full max-w-[265px] space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span
                  style={{
                    color: selectedPlayer
                      ? GameData.textColor(
                          selectedPlayer.group === Group.ADMIN
                            ? GameData.configs.ADMIN_COLOR
                            : selectedPlayer.group === Group.MONITOR
                              ? GameData.configs.MONITOR_COLOR
                              : GameData.configs.DEFAULT_COLOR,
                        )
                      : GameData.textColor(GameData.configs.ENEMY_COLOR),
                  }}
                  className="font-bold truncate"
                >
                  {selectedPlayer
                    ? selectedPlayer.name
                    : GameData.enemies[selectedEnemy!.enemyId]?.name ?? 'Inimigo'}
                </span>
                <div className="flex items-center gap-2">
                  {selectedPlayer && (
                    <span className="text-[11px] text-slate-300 font-tabular">
                      Nv.{GameData.levelFromExp(1, selectedPlayer.exp)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => NetworkClient.sendRaw(ClientPackets.target(-1, TargetType.NONE))}
                    className="text-slate-400 hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {(() => {
                const curHp = selectedPlayer ? selectedPlayer.hp : selectedEnemy!.hp;
                const maxHp = selectedPlayer ? selectedPlayer.mhpBase : selectedEnemy!.mhp;
                const pct = Math.max(0, Math.min(100, Math.round((curHp / Math.max(1, maxHp)) * 100)));
                return (
                  <div className="relative h-4 rounded bg-slate-950 border border-rose-500/40 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-red-700 to-rose-400 transition-all duration-150"
                      style={{ width: `${pct}%` }}
                    />
                    <div className="absolute inset-0 px-1.5 flex items-center justify-between text-[10px] font-tabular font-bold text-white">
                      <span>HP</span>
                      <span>
                        {curHp}/{maxHp}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* 7 Player Interaction Icons when targeting a remote player */}
              {selectedPlayer && (
                <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                  <button
                    type="button"
                    title="Chat Privado"
                    onClick={() => triggerPrivateChat(selectedPlayer.name)}
                    className="rpg-slot p-1"
                  >
                    <GameIcon iconIndex={GameData.configs.PRIVATE_ICON} size={18} />
                  </button>
                  <button
                    type="button"
                    title={GameData.vocab.Block}
                    onClick={() => {
                      if (!player.blocked.includes(selectedPlayer.name)) {
                        useGameStore.setState((s) =>
                          s.player
                            ? { player: { ...s.player, blocked: [...s.player.blocked, selectedPlayer.name] } }
                            : s,
                        );
                        useGameStore
                          .getState()
                          .pushChatLine(
                            `${selectedPlayer.name} ${GameData.vocab.Blocked}`,
                            GameData.configs.ERROR_COLOR,
                          );
                      }
                    }}
                    className="rpg-slot p-1"
                  >
                    <GameIcon iconIndex={GameData.configs.BLOCK_ICON} size={18} />
                  </button>
                  <button
                    type="button"
                    title={GameData.vocab.Unlock}
                    onClick={() => {
                      useGameStore.setState((s) =>
                        s.player
                          ? {
                              player: {
                                ...s.player,
                                blocked: s.player.blocked.filter((n) => n !== selectedPlayer.name),
                              },
                            }
                          : s,
                      );
                    }}
                    className="rpg-slot p-1"
                  >
                    <GameIcon iconIndex={GameData.configs.UNLOCK_ICON} size={18} />
                  </button>
                  <button
                    type="button"
                    title="Adicionar Amigo"
                    onClick={() => {
                      if (player.friends.includes(selectedPlayer.name)) {
                        useGameStore.getState().showErrorBanner(GameData.vocab.FriendExist);
                      } else if (
                        Math.abs(selectedPlayer.x - player.x) > 10 ||
                        Math.abs(selectedPlayer.y - player.y) > 10
                      ) {
                        useGameStore.getState().showErrorBanner(GameData.vocab.PlayerNotInRange);
                      } else {
                        NetworkClient.sendRaw(
                          ClientPackets.request(RequestType.FRIEND, selectedPlayer.playerId),
                        );
                      }
                    }}
                    className="rpg-slot p-1"
                  >
                    <GameIcon iconIndex={GameData.configs.FRIEND_ICON} size={18} />
                  </button>
                  <button
                    type="button"
                    title={GameData.vocab.Trade}
                    onClick={() => {
                      if (
                        Math.abs(selectedPlayer.x - player.x) > 10 ||
                        Math.abs(selectedPlayer.y - player.y) > 10
                      ) {
                        useGameStore.getState().showErrorBanner(GameData.vocab.PlayerNotInRange);
                      } else {
                        NetworkClient.sendRaw(
                          ClientPackets.request(RequestType.TRADE, selectedPlayer.playerId),
                        );
                      }
                    }}
                    className="rpg-slot p-1"
                  >
                    <GameIcon iconIndex={GameData.configs.TRADE_ICON} size={18} />
                  </button>
                  <button
                    type="button"
                    title="Convidar Grupo"
                    onClick={() => {
                      if (
                        Math.abs(selectedPlayer.x - player.x) > 10 ||
                        Math.abs(selectedPlayer.y - player.y) > 10
                      ) {
                        useGameStore.getState().showErrorBanner(GameData.vocab.PlayerNotInRange);
                      } else {
                        NetworkClient.sendRaw(
                          ClientPackets.request(RequestType.PARTY, selectedPlayer.playerId),
                        );
                      }
                    }}
                    className="rpg-slot p-1"
                  >
                    <GameIcon iconIndex={GameData.configs.PARTY_ICON} size={18} />
                  </button>
                  <button
                    type="button"
                    title="Convidar Guilda"
                    onClick={() => {
                      if (!player.guildName) {
                        useGameStore.getState().showErrorBanner(GameData.vocab.NotGuild);
                      } else if (selectedPlayer.guildName) {
                        useGameStore
                          .getState()
                          .showErrorBanner(
                            `${selectedPlayer.name} ${GameData.vocab.PlayerInGuild} ${selectedPlayer.guildName}.`,
                          );
                      } else {
                        NetworkClient.sendRaw(
                          ClientPackets.request(RequestType.GUILD, selectedPlayer.playerId),
                        );
                      }
                    }}
                    className="rpg-slot p-1"
                  >
                    <GameIcon iconIndex={GameData.configs.GUILD_ICON} size={18} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Boss HP Bar */}
          {activeBoss && (
            <div className="pointer-events-auto rpg-window px-4 py-2 w-full border-rose-500/60">
              <div className="flex justify-between text-xs mb-1">
                <span className="font-display font-bold text-rose-400">
                  ☠ {GameData.enemies[activeBoss.enemyId]?.name ?? 'Boss'}
                </span>
                <span className="font-tabular font-bold text-rose-200">
                  {activeBoss.hp} / {activeBoss.mhp}
                </span>
              </div>
              <div className="h-3.5 rounded-full bg-slate-950 border border-rose-500/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-800 via-red-500 to-amber-400 transition-all duration-150"
                  style={{
                    width: `${Math.max(0, Math.min(100, (activeBoss.hp / Math.max(1, activeBoss.mhp)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Global Admin Alert Broadcast Banner */}
          {adminBanner && adminBanner.until > Date.now() && (
            <div className="rpg-window px-4 py-2 border-amber-400 bg-amber-950/85 text-amber-200 text-sm font-bold text-center shadow-xl">
              📢 {adminBanner.text}
            </div>
          )}

          {/* Error Feedback Banner */}
          {errorBanner && errorBanner.until > Date.now() && (
            <div className="rpg-window px-3.5 py-1.5 border-rose-500/70 bg-rose-950/90 text-rose-200 text-xs font-semibold shadow-lg">
              {errorBanner.text}
            </div>
          )}

          {/* Game Timer */}
          {timerSecLeft !== null && (
            <div className="rpg-window px-3 py-1 font-tabular text-sm font-bold text-amber-300">
              ⏱ {Math.floor(timerSecLeft / 60)}:{String(timerSecLeft % 60).padStart(2, '0')}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Minimap (Sprite_Minimap) + Loot Popups */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto rpg-window overflow-hidden w-[166px] sm:w-[186px]">
            <div className="rpg-window-header px-2.5 py-1.5 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                {isPvpMap ? (
                  <span title="Zona PvP" className="text-rose-400 shrink-0">
                    <ShieldAlert className="w-3.5 h-3.5" />
                  </span>
                ) : (
                  <span title="Zona Segura (Non-PvP)" className="text-emerald-400 shrink-0">
                    <Shield className="w-3.5 h-3.5" />
                  </span>
                )}
                <span className="font-semibold text-amber-100 truncate">{mapDisplayName}</span>
              </div>
              <button
                type="button"
                onClick={() => setMinimapCollapsed((v) => !v)}
                className="text-slate-300 hover:text-white"
              >
                {minimapCollapsed ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {!minimapCollapsed && (
              <div className="p-2 space-y-1.5">
                <div className="relative w-full aspect-[5/3] rounded overflow-hidden bg-slate-950 border border-slate-800">
                  {minimapUrl ? (
                    <img
                      src={minimapUrl}
                      alt={mapDisplayName}
                      className="w-full h-full object-fill pixelated"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500">
                      Mapa #{player.mapId}
                    </div>
                  )}
                  {currentMap && (
                    <span
                      className="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 border border-slate-950 shadow-[0_0_6px_#fde047]"
                      style={{
                        left: `${((player.x + 0.5) / currentMap.width) * 100}%`,
                        top: `${((player.y + 0.5) / currentMap.height) * 100}%`,
                      }}
                    />
                  )}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 font-tabular">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-amber-400" />
                    {player.x}, {player.y}
                  </span>
                  <span className={isPvpMap ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                    {isPvpMap ? 'PvP' : 'Safe'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Loot Acquisition Popups (Sprite_Popup) */}
          <div className="flex flex-col items-end gap-1">
            {lootPopups.map((pop) => (
              <div
                key={pop.id}
                className="rpg-window px-2.5 py-1.5 flex items-center gap-2 text-xs border-emerald-400/50"
              >
                <GameIcon iconIndex={pop.iconIndex} size={20} />
                <span className={pop.isKeyItem ? 'text-amber-300 font-semibold' : 'text-slate-100'}>
                  {pop.name}
                </span>
                <span className="font-tabular font-bold text-emerald-400">
                  {pop.amount >= 0 ? `+${pop.amount}` : pop.amount}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* =====================================================================
          BOTTOM ROW: Center Hotbar + EXP Bar | Bottom-Right Quick Menu Dock
         ===================================================================== */}
      <div className="flex flex-col sm:flex-row items-center sm:items-end justify-between gap-2 pt-2">
        {/* Spacer for ChatWindow on bottom-left (rendered separately so typing state stays local) */}
        <div className="hidden lg:block w-[340px]" />

        {/* CENTER: 9-Slot Hotbar (Sprite_Hotbar) + Experience Bar */}
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          <div className="rpg-window px-2 py-1.5 flex items-center gap-1.5">
            {player.hotbar.map((slot, idx) => {
              const obj: AnyGameItem | RpgSkill | null =
                slot.type === HotbarType.ITEM
                  ? GameData.items[slot.itemId] ?? null
                  : slot.type === HotbarType.SKILL
                    ? GameData.skills[slot.itemId] ?? null
                    : null;
              const qty =
                slot.type === HotbarType.ITEM && obj
                  ? player.items[obj.id] ?? 0
                  : null;

              return (
                <HotbarSlotButton
                  key={idx}
                  slotIndex={idx}
                  obj={obj}
                  qty={qty}
                  cooldown={Boolean(obj) && isCooldownActive}
                  onUse={() => NetworkClient.useHotbarSlot(idx)}
                  onClear={() =>
                    NetworkClient.sendRaw(ClientPackets.playerHotbar(idx, HotbarType.NONE, 0))
                  }
                />
              );
            })}
          </div>

          {/* EXP Progress Bar */}
          <div className="rpg-window px-2.5 py-1 w-full max-w-[366px]">
            <div className="relative h-3.5 rounded-full bg-slate-950 border border-amber-500/35 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-600 via-amber-500 to-yellow-300 transition-all duration-300"
                style={{ width: `${expPct}%` }}
              />
              <div className="absolute inset-0 px-2 flex items-center justify-between text-[9px] font-tabular font-bold text-white drop-shadow">
                <span>EXP</span>
                <span>
                  {isMaxLv
                    ? GameData.vocab.MaxLevel
                    : `${expInLv.toLocaleString('pt-BR')} / ${expNeeded.toLocaleString('pt-BR')} (${expPct}%)`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM-RIGHT: Quick Menu Dock (Window_Icon) */}
        <div className="pointer-events-auto rpg-window px-2 py-1.5 flex items-center gap-1">
          <QuickDockIcon
            iconIndex={GameData.configs.ITEM_ICON}
            label="Itens (I)"
            active={openWindows.includes('equip')}
            onClick={() => toggleWindow('equip')}
          />
          <QuickDockIcon
            iconIndex={GameData.configs.SKILL_ICON}
            label="Skills (H)"
            active={openWindows.includes('skill')}
            onClick={() => toggleWindow('skill')}
          />
          <QuickDockIcon
            iconIndex={GameData.configs.STATUS_ICON}
            label="Status (C)"
            active={openWindows.includes('status')}
            onClick={() => toggleWindow('status')}
          />
          <QuickDockIcon
            iconIndex={GameData.configs.QUEST_ICON}
            label="Missões (Q)"
            active={openWindows.includes('quest')}
            onClick={() => toggleWindow('quest')}
          />
          <QuickDockIcon
            iconIndex={GameData.configs.FRIEND_ICON}
            label="Amigos (F)"
            active={openWindows.includes('friend')}
            onClick={() => {
              if (openWindows.includes('friend')) useGameStore.getState().closeWindow('friend');
              else NetworkClient.sendRaw(ClientPackets.openFriends());
            }}
          />
          <QuickDockIcon
            iconIndex={GameData.configs.GUILD_ICON}
            label="Guilda (G)"
            active={openWindows.includes('guild')}
            onClick={() => {
              if (openWindows.includes('guild')) useGameStore.getState().closeWindow('guild');
              else if (!player.guildName)
                useGameStore.getState().showErrorBanner(GameData.vocab.NotGuild);
              else NetworkClient.sendRaw(ClientPackets.openGuild());
            }}
          />
          <QuickDockIcon
            iconIndex={GameData.configs.MENU_ICON}
            label="Menu (M)"
            active={openWindows.includes('menu')}
            onClick={() => toggleWindow('menu')}
          />
          {player.group !== Group.STANDARD && (
            <button
              type="button"
              title="Painel Admin (Insert)"
              onClick={() => toggleWindow('panel')}
              className={`rpg-slot p-1.5 ${
                openWindows.includes('panel') ? 'border-amber-400 bg-amber-500/20' : ''
              }`}
            >
              <Wrench className="w-5 h-5 text-amber-300" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const QuickDockIcon: React.FC<{
  iconIndex: number;
  label: string;
  active: boolean;
  onClick: () => void;
}> = ({ iconIndex, label, active, onClick }) => (
  <button
    type="button"
    title={label}
    onClick={onClick}
    className={`rpg-slot p-1.5 ${
      active ? 'border-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.35)]' : ''
    }`}
  >
    <GameIcon iconIndex={iconIndex} size={22} />
  </button>
);

const HotbarSlotButton: React.FC<{
  slotIndex: number;
  obj: AnyGameItem | RpgSkill | null;
  qty: number | null;
  cooldown?: boolean;
  onUse: () => void;
  onClear: () => void;
}> = ({ slotIndex, obj, qty, cooldown = false, onUse, onClear }) => {
  const ref = React.useRef<HTMLButtonElement | null>(null);
  const setTooltip = useGameStore((s) => s.setTooltip);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onDrop = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as {
        dragType: number;
        item: AnyGameItem | RpgSkill;
      };
      if (!detail) return;
      if (detail.dragType === MouseDragType.ITEM && detail.item.kindTag === 'item') {
        AudioManager.playSystem('equip');
        NetworkClient.sendRaw(
          ClientPackets.playerHotbar(slotIndex, HotbarType.ITEM, detail.item.id),
        );
      } else if (detail.dragType === MouseDragType.SKILL && detail.item.kindTag === 'skill') {
        AudioManager.playSystem('equip');
        NetworkClient.sendRaw(
          ClientPackets.playerHotbar(slotIndex, HotbarType.SKILL, detail.item.id),
        );
      }
    };
    el.addEventListener('vxa-item-drop', onDrop);
    return () => el.removeEventListener('vxa-item-drop', onDrop);
  }, [slotIndex]);

  return (
    <button
      ref={ref}
      type="button"
      data-drop-zone={`hotbar-${slotIndex}`}
      onClick={onUse}
      onContextMenu={(e) => {
        e.preventDefault();
        if (obj) onClear();
      }}
      onPointerEnter={(e) => {
        if (obj) setTooltip({ item: obj, x: e.clientX, y: e.clientY });
      }}
      onPointerLeave={() => setTooltip(null)}
      className="relative rpg-slot w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center"
    >
      <span className="absolute top-0.5 left-1 text-[9px] font-tabular text-amber-300/80 font-bold">
        {slotIndex + 1}
      </span>
      {obj && <GameIcon iconIndex={obj.icon_index} size={24} />}
      {cooldown && (
        <span className="absolute inset-0 rounded-[5px] bg-slate-950/65 border border-sky-400/50 animate-pulse pointer-events-none" />
      )}
      {qty !== null && (
        <span className="absolute bottom-0 right-1 text-[10px] font-tabular font-bold text-white drop-shadow">
          {qty}
        </span>
      )}
    </button>
  );
};
