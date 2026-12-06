import React, { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Eraser,
  Flag,
  LogOut,
  MessageCircle,
  Paintbrush,
  ScrollText,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { ChoiceType, ClientPackets, ItemKind, QuestState } from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { GameData, GUILD_FLAG_COLORS } from '../../data/gameData';
import { NetworkClient } from '../../network/networkClient';
import { useGameStore } from '../../state/gameStore';
import { GameIcon, GuildEmblemCanvas, RpgWindow } from '../common/RpgPrimitives';
import { triggerPrivateChat } from '../hud/MapHUD';

// ============================================================================
// 1. Window_Quest + Window_QuestInfo (Q)
// ============================================================================
export const QuestsWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const selectedQuestId = useGameStore((s) => s.selectedQuestId);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setTooltip = useGameStore((s) => s.setTooltip);

  const [tab, setTab] = useState<'progress' | 'done'>('progress');

  if (!player) return null;

  const entries = Object.values(player.quests).filter((q) =>
    tab === 'progress' ? q.state === QuestState.IN_PROGRESS : q.state === QuestState.FINISHED,
  );

  const activeId =
    selectedQuestId !== null && GameData.quests[selectedQuestId]
      ? selectedQuestId
      : entries[0]?.questId ?? null;
  const activeCfg = activeId !== null ? GameData.quests[activeId] : null;

  const getOwnedItemCount = (kind: number, id: number): number => {
    if (kind === ItemKind.WEAPON) return player.weapons[id] ?? 0;
    if (kind === ItemKind.ARMOR) return player.armors[id] ?? 0;
    return player.items[id] ?? 0;
  };

  return (
    <RpgWindow
      windowKey="quest"
      title={GameData.vocab.Quests || 'Diário de Missões'}
      width={460}
      initialX={140}
      initialY={95}
      zIndex={zIndex}
      onClose={() => closeWindow('quest')}
    >
      <div className="space-y-3 text-xs">
        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              AudioManager.playSystem('cursor');
              setTab('progress');
            }}
            className={`rpg-btn py-1.5 text-xs ${tab === 'progress' ? 'rpg-btn-gold' : ''}`}
          >
            {GameData.vocab.InProgress || 'Em andamento'}
          </button>
          <button
            type="button"
            onClick={() => {
              AudioManager.playSystem('cursor');
              setTab('done');
            }}
            className={`rpg-btn py-1.5 text-xs ${tab === 'done' ? 'rpg-btn-gold' : ''}`}
          >
            {GameData.vocab.Completed || 'Concluídas'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-h-[230px]">
          {/* Left Quest List */}
          <div className="sm:col-span-5 rpg-card p-2 space-y-1 max-h-[250px] overflow-y-auto rpg-scroll">
            {entries.length === 0 ? (
              <div className="py-10 text-center text-slate-500 text-[11px]">
                <ScrollText className="w-6 h-6 mx-auto mb-1.5 opacity-50" />
                Nenhuma missão nesta aba.
              </div>
            ) : (
              entries.map((qe) => {
                const cfg = GameData.quests[qe.questId];
                if (!cfg) return null;
                const selected = activeId === qe.questId;
                return (
                  <button
                    key={qe.questId}
                    type="button"
                    onClick={() => {
                      AudioManager.playSystem('cursor');
                      useGameStore.setState({ selectedQuestId: qe.questId });
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded flex items-center gap-2 transition-colors ${
                      selected
                        ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold'
                        : 'hover:bg-slate-800/70 text-slate-300'
                    }`}
                  >
                    <GameIcon
                      iconIndex={
                        qe.state === QuestState.FINISHED
                          ? GameData.configs.QUEST_FINISHED_ICON
                          : GameData.configs.QUEST_IN_PROGRESS_ICON
                      }
                      size={18}
                    />
                    <span className="truncate">{cfg.name}</span>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Quest Info (Window_QuestInfo) */}
          <div className="sm:col-span-7 rpg-card p-3 flex flex-col justify-between space-y-2.5">
            {activeCfg ? (
              <>
                <div className="space-y-2">
                  <h4 className="font-display font-bold text-amber-200 text-sm border-b border-slate-800 pb-1">
                    {activeCfg.name}
                  </h4>
                  <p className="text-slate-300 leading-relaxed text-[11px]">
                    {activeCfg.desc}
                  </p>

                  {/* Objectives Progress */}
                  <div className="space-y-1 pt-1 border-t border-slate-800/80 font-tabular text-[11px]">
                    <div className="font-sans font-semibold text-amber-300/90">
                      {GameData.vocab.Objectives || 'Objetivos:'}
                    </div>
                    {activeCfg.item_id > 0 && activeCfg.item_amount > 0 && (() => {
                      const reqItem = GameData.getItemObject(activeCfg.item_kind, activeCfg.item_id);
                      const have = getOwnedItemCount(activeCfg.item_kind, activeCfg.item_id);
                      return (
                        <div className="flex items-center justify-between text-slate-200">
                          <span>{reqItem?.name ?? `Item #${activeCfg.item_id}`}</span>
                          <span className={have >= activeCfg.item_amount ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
                            {Math.min(have, activeCfg.item_amount)}/{activeCfg.item_amount}
                          </span>
                        </div>
                      );
                    })()}
                    {activeCfg.enemy_id > 0 && activeCfg.enemy_amount > 0 && (() => {
                      const enemy = GameData.enemies[activeCfg.enemy_id];
                      const kills = activeCfg.variable_id > 0 ? (player.variables[activeCfg.variable_id] ?? 0) : 0;
                      return (
                        <div className="flex items-center justify-between text-slate-200">
                          <span>Derrotar {enemy?.name ?? `Inimigo #${activeCfg.enemy_id}`}</span>
                          <span className={kills >= activeCfg.enemy_amount ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
                            {Math.min(kills, activeCfg.enemy_amount)}/{activeCfg.enemy_amount}
                          </span>
                        </div>
                      );
                    })()}
                    {activeCfg.variable_id > 0 && activeCfg.variable_amount > 0 && activeCfg.enemy_id <= 0 && (
                      <div className="flex items-center justify-between text-slate-200">
                        <span>Progresso</span>
                        <span className="text-amber-300">
                          {player.variables[activeCfg.variable_id] ?? 0}/{activeCfg.variable_amount}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rewards Section */}
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <div className="font-semibold text-emerald-300 text-[11px]">
                    {GameData.vocab.Rewards || 'Recompensas:'}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-tabular text-[11px]">
                    {activeCfg.rew_exp > 0 && (
                      <span className="rpg-slot px-2 py-1 inline-flex items-center gap-1 text-amber-200">
                        <GameIcon iconIndex={GameData.configs.EXP_ICON} size={16} />
                        +{activeCfg.rew_exp.toLocaleString('pt-BR')} EXP
                      </span>
                    )}
                    {activeCfg.rew_gold > 0 && (
                      <span className="rpg-slot px-2 py-1 inline-flex items-center gap-1 text-yellow-300">
                        <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={16} />
                        +{activeCfg.rew_gold.toLocaleString('pt-BR')} {GameData.currencyUnit()}
                      </span>
                    )}
                    {activeCfg.rew_item_id > 0 && (() => {
                      const rewObj = GameData.getItemObject(
                        activeCfg.rew_item_kind,
                        activeCfg.rew_item_id,
                      );
                      if (!rewObj) return null;
                      return (
                        <span
                          onPointerEnter={(e) =>
                            setTooltip({ item: rewObj, x: e.clientX, y: e.clientY })
                          }
                          onPointerLeave={() => setTooltip(null)}
                          className="rpg-slot px-2 py-1 inline-flex items-center gap-1 text-sky-200 cursor-help"
                        >
                          <GameIcon iconIndex={rewObj.icon_index} size={16} />
                          {rewObj.name} x{activeCfg.rew_item_amount}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </>
            ) : (
              <div className="m-auto text-center text-slate-500 text-[11px]">
                Selecione uma missão para ver os objetivos e recompensas.
              </div>
            )}
          </div>
        </div>
      </div>
    </RpgWindow>
  );
};

// ============================================================================
// 2. Window_QuestDialogue (NPC Quest Offer "QT<id>:")
// ============================================================================
export const QuestDialogueWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const questDialogue = useGameStore((s) => s.questDialogue);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setTooltip = useGameStore((s) => s.setTooltip);

  if (!questDialogue) return null;
  const qCfg = GameData.quests[questDialogue.questId];

  const respond = (choiceIdx: number) => {
    NetworkClient.sendRaw(ClientPackets.choice(choiceIdx));
    useGameStore.setState({ questDialogue: null });
    closeWindow('questDialogue');
  };

  return (
    <RpgWindow
      windowKey="questDialogue"
      title={qCfg?.name || 'Nova Missão'}
      width={400}
      initialX={Math.max(20, window.innerWidth / 2 - 200)}
      initialY={Math.max(40, window.innerHeight / 2 - 170)}
      zIndex={zIndex}
      onClose={() => respond(1)}
    >
      <div className="space-y-3 text-xs">
        <div className="rpg-card p-3 text-slate-200 leading-relaxed">
          {questDialogue.text || qCfg?.desc}
        </div>

        {qCfg && (
          <div className="rpg-card p-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-emerald-300">
              {GameData.vocab.Rewards || 'Recompensas:'}
            </div>
            <div className="flex flex-wrap gap-2 font-tabular text-[11px]">
              {qCfg.rew_exp > 0 && (
                <span className="rpg-slot px-2 py-1 inline-flex items-center gap-1 text-amber-200">
                  <GameIcon iconIndex={GameData.configs.EXP_ICON} size={16} />
                  {qCfg.rew_exp} EXP
                </span>
              )}
              {qCfg.rew_gold > 0 && (
                <span className="rpg-slot px-2 py-1 inline-flex items-center gap-1 text-yellow-300">
                  <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={16} />
                  {qCfg.rew_gold} {GameData.currencyUnit()}
                </span>
              )}
              {qCfg.rew_item_id > 0 && (() => {
                const rewObj = GameData.getItemObject(qCfg.rew_item_kind, qCfg.rew_item_id);
                if (!rewObj) return null;
                return (
                  <span
                    onPointerEnter={(e) =>
                      setTooltip({ item: rewObj, x: e.clientX, y: e.clientY })
                    }
                    onPointerLeave={() => setTooltip(null)}
                    className="rpg-slot px-2 py-1 inline-flex items-center gap-1 text-sky-200"
                  >
                    <GameIcon iconIndex={rewObj.icon_index} size={16} />
                    {rewObj.name} x{qCfg.rew_item_amount}
                  </span>
                );
              })()}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              AudioManager.playSystem('cancel');
              respond(1);
            }}
            className="rpg-btn px-4 py-2"
          >
            {GameData.vocab.Cancel || 'Recusar'}
          </button>
          <button
            type="button"
            onClick={() => {
              AudioManager.playSystem('ok');
              respond(0);
            }}
            className="rpg-btn rpg-btn-emerald px-5 py-2 font-display"
          >
            <Check className="w-4 h-4" />
            <span>{GameData.vocab.Accept || 'Aceitar'}</span>
          </button>
        </div>
      </div>
    </RpgWindow>
  );
};

// ============================================================================
// 3. Window_Friend (F)
// ============================================================================
export const FriendsWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setChoiceModal = useGameStore((s) => s.setChoiceModal);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Delete' && selectedIdx !== null && player?.friends[selectedIdx]) {
        setChoiceModal({
          text: GameData.vocab.Ask || 'Tem certeza?',
          choiceType: ChoiceType.REMOVE_FRIEND,
          extraIndex: selectedIdx,
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedIdx, player?.friends, setChoiceModal]);

  if (!player) return null;

  return (
    <RpgWindow
      windowKey="friend"
      title={GameData.vocab.Friend || 'Lista de Amigos'}
      subtitle={`${player.onlineFriendsSize}/${player.friends.length}`}
      width={310}
      initialX={220}
      initialY={110}
      zIndex={zIndex}
      onClose={() => closeWindow('friend')}
    >
      <div className="space-y-2 text-xs">
        {player.friends.length === 0 ? (
          <div className="rpg-card p-6 text-center text-slate-400 space-y-1.5">
            <Users className="w-7 h-7 mx-auto text-amber-400/50" />
            <div>Sua lista de amigos está vazia.</div>
            <p className="text-[11px] text-slate-500">
              Clique em outro jogador no mapa para enviar um convite de amizade.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[280px] overflow-y-auto rpg-scroll">
            {player.friends.map((fname, idx) => {
              const online = idx < player.onlineFriendsSize;
              const isSel = selectedIdx === idx;
              return (
                <div
                  key={`${fname}_${idx}`}
                  onClick={() => setSelectedIdx(idx)}
                  onDoubleClick={() => {
                    if (online) triggerPrivateChat(fname);
                  }}
                  className={`rpg-card px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer ${
                    isSel ? 'border-amber-400/60 bg-amber-500/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GameIcon
                      iconIndex={
                        online
                          ? GameData.configs.PLAYER_ON_ICON
                          : GameData.configs.PLAYER_OFF_ICON
                      }
                      size={18}
                    />
                    <span className={online ? 'text-emerald-200 font-semibold truncate' : 'text-slate-400 truncate'}>
                      {fname}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {online && (
                      <button
                        type="button"
                        title="Mensagem Privada"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerPrivateChat(fname);
                        }}
                        className="rpg-btn px-2 py-1 text-[11px]"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-sky-300" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Remover Amigo"
                      onClick={(e) => {
                        e.stopPropagation();
                        setChoiceModal({
                          text: `${GameData.vocab.Ask || 'Remover'} (${fname})`,
                          choiceType: ChoiceType.REMOVE_FRIEND,
                          extraIndex: idx,
                        });
                      }}
                      className="rpg-btn rpg-btn-crimson px-2 py-1 text-[11px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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
// 4. Window_CreateGuild (8x8 Interactive Pixel Emblem Studio)
// ============================================================================
export const CreateGuildWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const closeWindow = useGameStore((s) => s.closeWindow);
  const showAlert = useGameStore((s) => s.showAlert);

  const [guildName, setGuildName] = useState('');
  const [selectedColor, setSelectedColor] = useState<number>(2); // Gold default
  const [painting, setPainting] = useState<number | null>(null);
  const [flag, setFlag] = useState<number[]>(() => {
    // Tasteful initial shield silhouette so players immediately see how the 8x8 flag looks
    const init = new Array<number>(64).fill(255);
    const shieldCoords = [
      9, 10, 11, 12, 13, 14,
      17, 18, 19, 20, 21, 22,
      25, 26, 27, 28, 29, 30,
      34, 35, 36, 37,
      43, 44,
    ];
    for (const c of shieldCoords) init[c] = 2;
    init[19] = 14;
    init[20] = 14;
    init[27] = 14;
    init[28] = 14;
    return init;
  });

  useEffect(() => {
    const stopPaint = () => setPainting(null);
    window.addEventListener('pointerup', stopPaint);
    return () => window.removeEventListener('pointerup', stopPaint);
  }, []);

  const paintCell = (idx: number, colorVal: number) => {
    setFlag((prev) => {
      if (prev[idx] === colorVal) return prev;
      const next = [...prev];
      next[idx] = colorVal;
      return next;
    });
  };

  const handleCancel = () => {
    NetworkClient.sendRaw(ClientPackets.closeWindow());
    closeWindow('createGuild');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guildName.trim();
    if (trimmed.length < GameData.configs.MIN_CHARACTERS) return;
    if (/[^A-Za-z0-9 ]/.test(trimmed)) {
      showAlert(GameData.vocab.ForbiddenCharacter);
      return;
    }
    AudioManager.playSystem('ok');
    NetworkClient.sendRaw(ClientPackets.createGuild(trimmed, flag));
    closeWindow('createGuild');
  };

  return (
    <RpgWindow
      windowKey="createGuild"
      title={GameData.vocab.NewGuild || 'Fundar Nova Guilda'}
      width={380}
      initialX={Math.max(20, window.innerWidth / 2 - 190)}
      initialY={Math.max(30, window.innerHeight / 2 - 220)}
      zIndex={zIndex}
      onClose={handleCancel}
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className="block text-amber-200 font-semibold mb-1">
            {GameData.vocab.Name || 'Nome da Guilda'}:
          </label>
          <input
            type="text"
            maxLength={GameData.configs.MAX_CHARACTERS}
            value={guildName}
            onChange={(e) => setGuildName(e.target.value)}
            placeholder="Ex: Ordem Astral"
            className="rpg-input w-full"
            autoFocus
          />
        </div>

        {/* 8x8 Pixel Emblem Editor */}
        <div className="rpg-card p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-amber-200">
              <Flag className="w-3.5 h-3.5 text-amber-400" />
              Brasão da Guilda (8×8 Pixels)
            </span>
            <GuildEmblemCanvas flag={flag} pixelSize={4} />
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            {/* Interactive 8x8 Canvas Grid */}
            <div
              onContextMenu={(e) => e.preventDefault()}
              className="grid grid-cols-8 gap-0.5 p-1.5 rounded bg-slate-950 border border-amber-500/40 touch-none select-none"
            >
              {flag.map((colIdx, idx) => (
                <div
                  key={idx}
                  onPointerDown={(e) => {
                    const brush = e.button === 2 ? 255 : selectedColor;
                    setPainting(brush);
                    paintCell(idx, brush);
                  }}
                  onPointerEnter={() => {
                    if (painting !== null) paintCell(idx, painting);
                  }}
                  style={{
                    backgroundColor:
                      colIdx < 16 ? GUILD_FLAG_COLORS[colIdx] : 'rgba(255,255,255,0.06)',
                  }}
                  className="w-6 h-6 rounded-[2px] border border-slate-800/70 hover:border-amber-300 cursor-crosshair"
                />
              ))}
            </div>

            {/* 16-Color Palette + Eraser + Clear */}
            <div className="flex-1 space-y-2 w-full">
              <div className="grid grid-cols-8 sm:grid-cols-4 gap-1.5">
                {GUILD_FLAG_COLORS.map((hex, cIdx) => (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setSelectedColor(cIdx)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 rounded border transition-transform ${
                      selectedColor === cIdx
                        ? 'border-white scale-110 shadow-[0_0_8px_rgba(255,255,255,0.7)]'
                        : 'border-slate-900 opacity-85 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>

              <div className="flex gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedColor(255)}
                  className={`rpg-btn flex-1 py-1 text-[11px] ${
                    selectedColor === 255 ? 'rpg-btn-gold' : ''
                  }`}
                >
                  {selectedColor === 255 ? (
                    <Eraser className="w-3.5 h-3.5" />
                  ) : (
                    <Paintbrush className="w-3.5 h-3.5" />
                  )}
                  <span>Borracha</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlag(new Array(64).fill(255))}
                  className="rpg-btn px-2.5 py-1 text-[11px]"
                >
                  Limpar
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={handleCancel} className="rpg-btn px-4 py-2">
            {GameData.vocab.Cancel}
          </button>
          <button
            type="submit"
            disabled={guildName.trim().length < GameData.configs.MIN_CHARACTERS}
            className="rpg-btn rpg-btn-gold px-5 py-2 font-display"
          >
            Criar Guilda
          </button>
        </div>
      </form>
    </RpgWindow>
  );
};

// ============================================================================
// 5. Window_Guild (G) - 3 Tabs: Principal / Gerir / Membros
// ============================================================================
export const GuildWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const guildData = useGameStore((s) => s.guildData);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setChoiceModal = useGameStore((s) => s.setChoiceModal);

  const [tab, setTab] = useState<'main' | 'manage' | 'members'>('main');
  const [noticeDraft, setNoticeDraft] = useState(guildData.notice);
  const [memberInput, setMemberInput] = useState('');
  const [selectedMember, setSelectedMember] = useState<string | null>(null);

  useEffect(() => {
    setNoticeDraft(guildData.notice);
  }, [guildData.notice]);

  useEffect(() => {
    if (tab !== 'members' || !selectedMember || !player) return;
    if (player.name !== guildData.leader || selectedMember === player.name) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Delete') {
        setChoiceModal({
          text: `Expulsar ${selectedMember} da guilda?`,
          choiceType: ChoiceType.REMOVE_GUILD_MEMBER,
          extraName: selectedMember,
        });
      } else if (e.code === 'KeyL') {
        setChoiceModal({
          text: `Transferir liderança para ${selectedMember}?`,
          choiceType: ChoiceType.CHANGE_GUILD_LEADER,
          extraName: selectedMember,
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, selectedMember, player, guildData.leader, setChoiceModal]);

  if (!player) return null;

  const isLeader = player.name === guildData.leader;

  return (
    <RpgWindow
      windowKey="guild"
      title={`${GameData.vocab.Guild}: ${player.guildName}`}
      subtitle={`${guildData.onlineSize}/${guildData.members.length}`}
      width={390}
      initialX={190}
      initialY={95}
      zIndex={zIndex}
      onClose={() => closeWindow('guild')}
    >
      <div className="space-y-3 text-xs">
        {/* 3 Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setTab('main')}
            className={`rpg-btn py-1.5 text-xs ${tab === 'main' ? 'rpg-btn-gold' : ''}`}
          >
            {GameData.vocab.Main || 'Principal'}
          </button>
          <button
            type="button"
            onClick={() => setTab('manage')}
            className={`rpg-btn py-1.5 text-xs ${tab === 'manage' ? 'rpg-btn-gold' : ''}`}
          >
            {GameData.vocab.Manage || 'Gerir'}
          </button>
          <button
            type="button"
            onClick={() => setTab('members')}
            className={`rpg-btn py-1.5 text-xs ${tab === 'members' ? 'rpg-btn-gold' : ''}`}
          >
            {GameData.vocab.Members || 'Membros'}
          </button>
        </div>

        {/* TAB 1: MAIN */}
        {tab === 'main' && (
          <div className="space-y-3">
            <div className="rpg-card p-3 flex items-center gap-3">
              <GuildEmblemCanvas flag={guildData.flag} pixelSize={6} />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="font-display text-sm font-extrabold text-amber-200 truncate">
                  {player.guildName}
                </div>
                <div className="text-slate-300 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span>{GameData.vocab.Leader || 'Líder'}:</span>
                  <span className="font-bold text-amber-100">{guildData.leader}</span>
                </div>
                <div className="text-[11px] text-slate-400 font-tabular">
                  Membros: {guildData.members.length}/{GameData.configs.MAX_GUILD_MEMBERS} (
                  {guildData.onlineSize} online)
                </div>
              </div>
            </div>

            {/* Guild Notice */}
            <div className="rpg-card p-3 space-y-2">
              <div className="font-semibold text-amber-200">
                {(GameData.vocab.Notice || 'Aviso da Guilda').replace(/:+$/, '')}:
              </div>
              {isLeader ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    maxLength={64}
                    value={noticeDraft}
                    onChange={(e) => setNoticeDraft(e.target.value)}
                    placeholder="Digite o aviso oficial da guilda..."
                    className="rpg-input flex-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={!noticeDraft.trim()}
                    onClick={() => {
                      AudioManager.playSystem('ok');
                      NetworkClient.sendRaw(ClientPackets.guildNotice(noticeDraft.trim()));
                    }}
                    className="rpg-btn rpg-btn-gold px-3 text-xs"
                  >
                    Salvar
                  </button>
                </div>
              ) : (
                <p className="text-slate-300 italic">
                  {guildData.notice || 'Nenhum aviso definido pelo líder.'}
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  setChoiceModal({
                    text: GameData.vocab.Ask || 'Deseja realmente sair da guilda?',
                    choiceType: ChoiceType.LEAVE_GUILD,
                  })
                }
                className="rpg-btn rpg-btn-crimson px-3.5 py-1.5 text-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isLeader ? 'Dissolver / Sair da Guilda' : 'Sair da Guilda'}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: MANAGE */}
        {tab === 'manage' && (
          <div className="rpg-card p-3 space-y-3">
            {!isLeader && (
              <div className="p-2 rounded bg-amber-500/10 border border-amber-400/30 text-amber-200 text-[11px]">
                Apenas o líder ({guildData.leader}) pode convidar, expulsar ou transferir a liderança.
              </div>
            )}

            <div>
              <label className="block text-amber-200 font-semibold mb-1">
                Nome do Jogador:
              </label>
              <input
                type="text"
                maxLength={GameData.configs.MAX_CHARACTERS}
                disabled={!isLeader}
                value={memberInput}
                onChange={(e) => setMemberInput(e.target.value)}
                placeholder="Digite o nome exato do personagem"
                className="rpg-input w-full"
              />
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={!isLeader || memberInput.trim().length < GameData.configs.MIN_CHARACTERS}
                onClick={() => {
                  AudioManager.playSystem('ok');
                  NetworkClient.sendRaw(ClientPackets.guildRequest(memberInput.trim()));
                  setMemberInput('');
                }}
                className="rpg-btn rpg-btn-emerald py-2 justify-center"
              >
                <UserPlus className="w-4 h-4" />
                <span>Convidar para a Guilda</span>
              </button>

              <button
                type="button"
                disabled={!isLeader || memberInput.trim().length < GameData.configs.MIN_CHARACTERS}
                onClick={() =>
                  setChoiceModal({
                    text: `Transferir liderança para ${memberInput.trim()}?`,
                    choiceType: ChoiceType.CHANGE_GUILD_LEADER,
                    extraName: memberInput.trim(),
                  })
                }
                className="rpg-btn py-2 justify-center"
              >
                <Crown className="w-4 h-4 text-amber-300" />
                <span>Transferir Liderança</span>
              </button>

              <button
                type="button"
                disabled={!isLeader || memberInput.trim().length < GameData.configs.MIN_CHARACTERS}
                onClick={() =>
                  setChoiceModal({
                    text: `Expulsar ${memberInput.trim()} da guilda?`,
                    choiceType: ChoiceType.REMOVE_GUILD_MEMBER,
                    extraName: memberInput.trim(),
                  })
                }
                className="rpg-btn rpg-btn-crimson py-2 justify-center"
              >
                <UserMinus className="w-4 h-4" />
                <span>Expulsar Membro</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: MEMBERS */}
        {tab === 'members' && (
          <div className="space-y-1.5 max-h-[260px] overflow-y-auto rpg-scroll">
            {guildData.members.map((mName, idx) => {
              const online = idx < guildData.onlineSize;
              const memberIsLeader = mName === guildData.leader;
              return (
                <div
                  key={`${mName}_${idx}`}
                  onClick={() => setSelectedMember(mName)}
                  onDoubleClick={() => {
                    if (online && mName !== player.name) triggerPrivateChat(mName);
                  }}
                  className={`rpg-card px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer ${
                    selectedMember === mName ? 'border-amber-400/60 bg-amber-500/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GameIcon
                      iconIndex={
                        online
                          ? GameData.configs.PLAYER_ON_ICON
                          : GameData.configs.PLAYER_OFF_ICON
                      }
                      size={18}
                    />
                    <span className={online ? 'text-emerald-200 font-semibold truncate' : 'text-slate-400 truncate'}>
                      {mName}
                    </span>
                    {memberIsLeader && (
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {online && mName !== player.name && (
                      <button
                        type="button"
                        title="Sussurrar"
                        onClick={() => triggerPrivateChat(mName)}
                        className="rpg-btn px-2 py-1 text-[11px]"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-sky-300" />
                      </button>
                    )}
                    {isLeader && mName !== player.name && (
                      <button
                        type="button"
                        title="Expulsar"
                        onClick={() =>
                          setChoiceModal({
                            text: `Expulsar ${mName} da guilda?`,
                            choiceType: ChoiceType.REMOVE_GUILD_MEMBER,
                            extraName: mName,
                          })
                        }
                        className="rpg-btn rpg-btn-crimson px-2 py-1 text-[11px]"
                      >
                        <Shield className="w-3.5 h-3.5" />
                      </button>
                    )}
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
