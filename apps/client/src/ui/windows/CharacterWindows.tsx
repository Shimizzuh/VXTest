import React from 'react';
import { Award, Crown, Flame, Plus, Shield, Sparkles, Wand2 } from 'lucide-react';
import { ClientPackets, HotbarType, MouseDragType, Sex } from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { GameData } from '../../data/gameData';
import type { RpgSkill } from '../../data/types';
import { NetworkClient } from '../../network/networkClient';
import { computePlayerTotalParam, isVipActive, useGameStore } from '../../state/gameStore';
import {
  CharacterPreviewCanvas,
  FacePortrait,
  GameIcon,
  RpgWindow,
} from '../common/RpgPrimitives';

// ============================================================================
// 1. Window_Skill (H)
// ============================================================================
export const SkillsWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setTooltip = useGameStore((s) => s.setTooltip);
  const setDragState = useGameStore((s) => s.setDragState);

  if (!player) return null;

  const learnedSkills: RpgSkill[] = player.skills
    .map((id) => GameData.skills[id])
    .filter((sk): sk is RpgSkill => Boolean(sk));

  const assignToHotbar = (sk: RpgSkill) => {
    const freeIdx = player.hotbar.findIndex((h) => h.type === HotbarType.NONE || h.itemId <= 0);
    const targetIdx = freeIdx >= 0 ? freeIdx : 0;
    AudioManager.playSystem('equip');
    NetworkClient.sendRaw(ClientPackets.playerHotbar(targetIdx, HotbarType.SKILL, sk.id));
  };

  return (
    <RpgWindow
      windowKey="skill"
      title={GameData.system.terms.commands[2] || 'Habilidades'}
      subtitle={`${learnedSkills.length}`}
      width={360}
      initialX={90}
      initialY={105}
      zIndex={zIndex}
      onClose={() => closeWindow('skill')}
    >
      <div className="space-y-2.5 text-xs">
        <div className="text-[11px] text-slate-400 flex items-center justify-between px-1">
          <span>Arraste para os atalhos (1–9) ou clique em Usar</span>
          <span className="font-tabular text-sky-300 font-semibold">MP: {player.mp}</span>
        </div>

        {learnedSkills.length === 0 ? (
          <div className="rpg-card p-6 text-center text-slate-400 space-y-1.5">
            <Wand2 className="w-7 h-7 text-amber-400/60 mx-auto" />
            <div className="font-semibold text-slate-300">Nenhuma habilidade aprendida</div>
            <p className="text-[11px] text-slate-500">
              Suba de nível ou use pergaminhos de classe para desbloquear técnicas.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[320px] overflow-y-auto rpg-scroll pr-0.5">
            {learnedSkills.map((sk) => {
              const enoughMp = player.mp >= sk.mp_cost;
              return (
                <div
                  key={sk.id}
                  onDoubleClick={() => NetworkClient.useSkillDirect(sk.id)}
                  onPointerDown={(e) => {
                    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
                    const startX = e.clientX;
                    const startY = e.clientY;
                    const moveCheck = (mv: PointerEvent) => {
                      if (Math.hypot(mv.clientX - startX, mv.clientY - startY) > 6) {
                        setTooltip(null);
                        setDragState({
                          dragType: MouseDragType.SKILL,
                          item: sk,
                          x: mv.clientX,
                          y: mv.clientY,
                        });
                        window.removeEventListener('pointermove', moveCheck);
                      }
                    };
                    const upCheck = () => {
                      window.removeEventListener('pointermove', moveCheck);
                      window.removeEventListener('pointerup', upCheck);
                    };
                    window.addEventListener('pointermove', moveCheck);
                    window.addEventListener('pointerup', upCheck);
                  }}
                  onPointerEnter={(e) =>
                    setTooltip({ item: sk, x: e.clientX, y: e.clientY })
                  }
                  onPointerLeave={() => setTooltip(null)}
                  className="rpg-card p-2 flex items-center justify-between gap-2 hover:border-amber-400/45 transition-colors cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="rpg-slot p-1.5">
                      <GameIcon iconIndex={sk.icon_index} size={24} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-amber-100 truncate">{sk.name}</div>
                      <div className="flex items-center gap-2 text-[10px] font-tabular">
                        <span className={enoughMp ? 'text-sky-300 font-semibold' : 'text-rose-400 font-bold'}>
                          MP {sk.mp_cost}
                        </span>
                        {sk.vxaos.range > 0 && (
                          <span className="text-slate-400">Alcance {sk.vxaos.range}</span>
                        )}
                        {sk.vxaos.aoe > 0 && (
                          <span className="text-orange-300">AOE {sk.vxaos.aoe}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => assignToHotbar(sk)}
                      title="Enviar para Barra de Atalhos"
                      className="rpg-btn px-2 py-1 text-[11px]"
                    >
                      <Sparkles className="w-3 h-3 text-amber-300" />
                    </button>
                    <button
                      type="button"
                      disabled={!enoughMp}
                      onClick={() => NetworkClient.useSkillDirect(sk.id)}
                      className="rpg-btn rpg-btn-gold px-2.5 py-1 text-[11px]"
                    >
                      <Flame className="w-3 h-3" />
                      <span>Usar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </RpgWindow>
  );
};

// ============================================================================
// 2. Window_Status (C)
// ============================================================================
export const StatusWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const vipTime = useGameStore((s) => s.vipTime);
  const closeWindow = useGameStore((s) => s.closeWindow);

  if (!player) return null;

  const level = GameData.levelFromExp(player.classId, player.exp);
  const nextLvExp = GameData.expForLevel(player.classId, level + 1);
  const isMaxLv = level >= GameData.configs.MAX_LEVEL;
  const clsName = GameData.classes[player.classId]?.name ?? 'Aventureiro';
  const vip = isVipActive(vipTime);
  const mhp = computePlayerTotalParam(player, 0);
  const mmp = computePlayerTotalParam(player, 1);

  return (
    <RpgWindow
      windowKey="status"
      title={GameData.system.terms.commands[4] || 'Status do Personagem'}
      subtitle={`Nv. ${level}`}
      width={380}
      initialX={130}
      initialY={85}
      zIndex={zIndex}
      onClose={() => closeWindow('status')}
    >
      <div className="space-y-3 text-xs">
        {/* Hero Identity Card */}
        <div className="rpg-card p-3 flex items-center gap-3">
          <div className="rounded-lg overflow-hidden border border-amber-400/50 bg-slate-950 shrink-0">
            <FacePortrait faceName={player.faceName} faceIndex={player.faceIndex} size={68} />
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-sm font-extrabold text-amber-100 truncate">
                {player.name}
              </span>
              {vip && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] text-amber-300 font-bold">
                  <Crown className="w-3 h-3" />
                  VIP
                </span>
              )}
            </div>

            <div className="text-slate-300 flex items-center justify-between">
              <span>
                {clsName} • {player.sex === Sex.MALE ? GameData.vocab.Male : GameData.vocab.Female}
              </span>
              <span className="font-tabular font-bold text-amber-300">
                {GameData.vocab.Level || 'Nível'} {level}
              </span>
            </div>

            <div className="text-[11px] text-slate-400 flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Shield className="w-3 h-3 text-sky-400" />
                Guilda:
              </span>
              <span className="text-sky-300 font-semibold">
                {player.guildName || 'Sem Guilda'}
              </span>
            </div>
          </div>

          <div className="hidden sm:flex items-center justify-center px-1">
            <CharacterPreviewCanvas
              characterName={player.characterName}
              characterIndex={player.characterIndex}
              sex={player.sex}
              equips={player.equips}
              scale={1.5}
            />
          </div>
        </div>

        {/* Vitals & Experience Summary */}
        <div className="rpg-card p-2.5 grid grid-cols-3 gap-2 font-tabular text-center">
          <div className="rounded bg-slate-950/75 p-1.5 border border-rose-500/25">
            <div className="text-[10px] text-rose-300/80">HP</div>
            <div className="font-bold text-rose-200">
              {player.hp}/{mhp}
            </div>
          </div>
          <div className="rounded bg-slate-950/75 p-1.5 border border-sky-500/25">
            <div className="text-[10px] text-sky-300/80">MP</div>
            <div className="font-bold text-sky-200">
              {player.mp}/{mmp}
            </div>
          </div>
          <div className="rounded bg-slate-950/75 p-1.5 border border-amber-500/25">
            <div className="text-[10px] text-amber-300/80">EXP Total</div>
            <div className="font-bold text-amber-200">
              {isMaxLv ? 'MÁX' : `${player.exp}/${nextLvExp}`}
            </div>
          </div>
        </div>

        {/* 8 Attributes + Point Distribution */}
        <div className="rpg-card p-3 space-y-2">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-amber-200">
              <Award className="w-4 h-4 text-amber-400" />
              Atributos de Combate
            </span>
            <span
              className={`px-2 py-0.5 rounded font-tabular font-bold text-[11px] ${
                player.points > 0
                  ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                  : 'bg-slate-900 text-slate-400'
              }`}
            >
              {GameData.vocab.Points}: {player.points}
            </span>
          </div>

          <div className="space-y-1.5">
            {Array.from({ length: 8 }).map((_, pid) => {
              const total = computePlayerTotalParam(player, pid);
              const base = player.paramBase[pid] ?? 0;
              const bonus = total - base;
              const canAdd =
                player.points > 0 && base < (GameData.configs.MAX_PARAMS || 999);

              return (
                <div
                  key={pid}
                  className="flex items-center justify-between py-1 px-2 rounded bg-slate-950/55 border border-slate-800/70"
                >
                  <span className="text-slate-200 font-medium">
                    {GameData.paramName(pid)}
                    {pid < 2 && (
                      <span className="ml-1 text-[10px] text-slate-500">(+10/pt)</span>
                    )}
                  </span>

                  <div className="flex items-center gap-2 font-tabular">
                    <div className="text-right">
                      <span className="font-bold text-amber-200">{total}</span>
                      {bonus !== 0 && (
                        <span
                          className={`ml-1 text-[10px] ${
                            bonus > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          ({bonus > 0 ? `+${bonus}` : bonus})
                        </span>
                      )}
                    </div>

                    {player.points > 0 && (
                      <button
                        type="button"
                        disabled={!canAdd}
                        onClick={() => {
                          AudioManager.playSystem('ok');
                          NetworkClient.sendRaw(ClientPackets.addParam(pid));
                        }}
                        title={`Investir 1 ponto em ${GameData.paramName(pid)}`}
                        className="rpg-btn rpg-btn-emerald px-1.5 py-0.5 text-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </RpgWindow>
  );
};
