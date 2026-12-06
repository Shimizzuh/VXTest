import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  LogOut,
  Minus,
  Play,
  Plus,
  Settings,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { Group, Sex } from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { GameData } from '../../data/gameData';
import { NetworkClient } from '../../network/networkClient';
import { isVipActive, useGameStore } from '../../state/gameStore';
import { CharacterPreviewCanvas, RpgWindow } from '../common/RpgPrimitives';
import { ConfigWindow } from '../windows/ConfigWindow';

export const CharacterScene: React.FC = () => {
  const actors = useGameStore((s) => s.actors);
  const vipTime = useGameStore((s) => s.vipTime);
  const group = useGameStore((s) => s.group);
  const loadingProgress = useGameStore((s) => s.loadingProgress);
  const loadingTitle = useGameStore((s) => s.loadingTitle);
  const alertModal = useGameStore((s) => s.alertModal);
  const showAlert = useGameStore((s) => s.showAlert);
  const passwordModal = useGameStore((s) => s.passwordModal);
  const setPasswordModal = useGameStore((s) => s.setPasswordModal);
  const setScene = useGameStore((s) => s.setScene);

  const [creatingSlot, setCreatingSlot] = useState<number | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [deletePass, setDeletePass] = useState('');

  // Create Character Studio State
  const [charName, setCharName] = useState('');
  const [classId, setClassId] = useState(1);
  const [sex, setSex] = useState<number>(Sex.MALE);
  const [spriteIndex, setSpriteIndex] = useState(0);
  const [points, setPoints] = useState(() => GameData.configs.START_POINTS);
  const [allocParams, setAllocParams] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0]);

  const vip = isVipActive(vipTime);
  const vipDaysLeft = vip && vipTime
    ? Math.max(1, Math.ceil((vipTime.timestampMs - Date.now()) / 86400000))
    : 0;

  const maxClasses = vip
    ? GameData.configs.MAX_VIP_CLASSES
    : GameData.configs.MAX_DEFAULT_CLASSES;

  const availableClasses = [];
  for (let cid = 1; cid <= maxClasses; cid++) {
    if (GameData.classes[cid]) availableClasses.push(GameData.classes[cid]!);
  }

  const selectedClass = GameData.classes[classId] ?? GameData.classes[1]!;
  const spriteList =
    sex === Sex.MALE
      ? selectedClass?.vxaos?.maleSprites ?? []
      : selectedClass?.vxaos?.femaleSprites ?? [];
  const currentSprite = spriteList[spriteIndex] ?? { name: 'Charset01', index: 0 };

  const openCreateModal = (slotId: number) => {
    AudioManager.playSystem('ok');
    setCreatingSlot(slotId);
    setCharName('');
    setClassId(1);
    setSex(Sex.MALE);
    setSpriteIndex(0);
    setPoints(GameData.configs.START_POINTS);
    setAllocParams([0, 0, 0, 0, 0, 0, 0, 0]);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingSlot === null) return;
    const trimmed = charName.trim();
    if (trimmed.length < GameData.configs.MIN_CHARACTERS) return;
    if (/[^A-Za-z0-9 ]/.test(trimmed)) {
      showAlert(GameData.vocab.ForbiddenCharacter);
      return;
    }
    const lower = trimmed.toLowerCase();
    if (
      group === Group.STANDARD &&
      GameData.configs.FORBIDDEN_NAMES.some((w) => lower.includes(w.toLowerCase()))
    ) {
      showAlert(GameData.vocab.InvalidName);
      return;
    }
    NetworkClient.createActor(creatingSlot, trimmed, spriteIndex, classId, sex, allocParams);
    setCreatingSlot(null);
  };

  const bgUrl =
    GameData.resolveGraphic('Titles1', loadingProgress !== null ? loadingTitle : 'Title2') ??
    GameData.resolveGraphic('Titles1', 'Title1');

  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-hidden safe-pad">
      {bgUrl && (
        <div
          className="absolute inset-0 bg-cover bg-center opacity-40"
          style={{ backgroundImage: `url("${bgUrl}")` }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-[#070a14]/85 via-[#090e1d]/75 to-[#05070e]/95" />

      {/* Top Bar: VIP Time Window (Window_VIPTime) + Config + Logout */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3 pt-2">
        <div className="rpg-window px-3.5 py-2 flex items-center gap-3 text-xs">
          <Crown className={`w-4 h-4 ${vip ? 'text-amber-400' : 'text-slate-500'}`} />
          <span className={vip ? 'text-amber-200 font-semibold' : 'text-slate-300'}>
            {vip
              ? GameData.vocab.VIP.replace('%s', String(vipDaysLeft))
              : GameData.vocab.NotVIP}
          </span>
          <a
            href={`https://${GameData.configs.SHOP_WEBSITE.replace(/^https?:\/\//, '')}`}
            target="_blank"
            rel="noreferrer"
            className="rpg-btn rpg-btn-gold text-[11px] px-2.5 py-1"
          >
            <span>{GameData.vocab.ShopBuy} VIP</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              AudioManager.playSystem('ok');
              setShowConfig((v) => !v);
            }}
            className="rpg-btn text-xs px-3 py-1.5"
          >
            <Settings className="w-4 h-4 text-amber-300" />
            <span>{GameData.vocab.Configs}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              AudioManager.playSystem('cancel');
              NetworkClient.disconnect();
              setScene('login');
            }}
            className="rpg-btn rpg-btn-crimson text-xs px-3 py-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* Center: 3 Character Selection Cards (Window_UseChar) */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-3 py-2">
        <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-200 mb-4 tracking-wide">
          {GameData.vocab.UseChar}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-4xl">
          {Array.from({ length: GameData.configs.MAX_ACTORS }).map((_, slotId) => {
            const actor = actors[slotId];
            return (
              <div
                key={slotId}
                className="rpg-window p-4 flex flex-col items-center justify-between min-h-[250px] sm:min-h-[290px] transition-transform hover:-translate-y-0.5"
              >
                <div className="w-full flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-1.5">
                  <span>SLOT #{slotId + 1}</span>
                  {actor && (
                    <span className="text-amber-300 font-semibold">
                      {actor.sex === Sex.MALE ? GameData.vocab.Male : GameData.vocab.Female}
                    </span>
                  )}
                </div>

                {actor ? (
                  <>
                    <div className="my-2 flex flex-col items-center">
                      <div className="rpg-card px-5 py-2 mb-2 border-amber-500/25">
                        <CharacterPreviewCanvas
                          characterName={actor.characterName}
                          characterIndex={actor.characterIndex}
                          sex={actor.sex}
                          equips={actor.equips}
                          scale={2}
                        />
                      </div>
                      <div className="font-display text-base font-bold text-amber-100">
                        {actor.name}
                      </div>
                    </div>

                    <div className="w-full flex gap-2 pt-2">
                      <button
                        type="button"
                        disabled={loadingProgress !== null}
                        onClick={() => {
                          AudioManager.playSystem('ok');
                          NetworkClient.enterWorldWithActor(slotId);
                        }}
                        className="rpg-btn rpg-btn-gold flex-1 py-2 text-xs font-display"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{GameData.vocab.Play}</span>
                      </button>
                      <button
                        type="button"
                        disabled={loadingProgress !== null}
                        onClick={() => {
                          AudioManager.playSystem('cursor');
                          setDeletePass('');
                          setPasswordModal({ slotId, charName: actor.name });
                        }}
                        title={GameData.vocab.Delete}
                        className="rpg-btn rpg-btn-crimson px-2.5 py-2 text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="my-auto flex flex-col items-center text-slate-500 py-6">
                      <div className="w-16 h-16 rounded-full border border-dashed border-slate-700 flex items-center justify-center mb-2">
                        <UserPlus className="w-7 h-7 text-slate-600" />
                      </div>
                      <span className="text-xs">{GameData.vocab.Empty}</span>
                    </div>
                    <button
                      type="button"
                      disabled={loadingProgress !== null}
                      onClick={() => openCreateModal(slotId)}
                      className="rpg-btn w-full py-2 text-xs font-display"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-300" />
                      <span>{GameData.vocab.Create}</span>
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Loading Progress Bar */}
      {loadingProgress !== null && (
        <div className="relative z-20 w-full max-w-2xl mx-auto px-4 pb-6">
          <div className="rpg-window p-3 space-y-1.5">
            <div className="flex justify-between text-xs text-amber-200 font-semibold">
              <span>Carregando mundo...</span>
              <span className="font-tabular">{loadingProgress}%</span>
            </div>
            <div className="h-3 rounded-full bg-slate-950 overflow-hidden border border-amber-500/30">
              <div
                className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-200 transition-all duration-100"
                style={{ width: `${loadingProgress}%` }}
              />
            </div>
          </div>
        </div>
      )}

      <div className="h-2" />

      {/* Create Character Studio Modal (Window_CreateChar) */}
      {creatingSlot !== null && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3">
          <RpgWindow
            title={GameData.vocab.NewChar}
            subtitle={`Slot #${creatingSlot + 1}`}
            width={520}
            onClose={() => setCreatingSlot(null)}
            initialX={Math.max(20, window.innerWidth / 2 - 260)}
            initialY={Math.max(20, window.innerHeight / 2 - 230)}
          >
            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Left: Name, Sex & Sprite Preview */}
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-amber-200 font-semibold mb-1">
                      {GameData.vocab.Name}:
                    </label>
                    <input
                      type="text"
                      maxLength={GameData.configs.MAX_CHARACTERS}
                      value={charName}
                      onChange={(e) => setCharName(e.target.value)}
                      placeholder="Nome do herói"
                      className="rpg-input w-full"
                      autoFocus
                    />
                  </div>

                  <div className="rpg-card p-3 flex flex-col items-center">
                    <CharacterPreviewCanvas
                      characterName={currentSprite.name}
                      characterIndex={currentSprite.index}
                      sex={sex}
                      equips={GameData.actors[classId]?.equips ?? []}
                      scale={2}
                    />

                    <div className="w-full flex items-center justify-between mt-2">
                      <span className="text-slate-400">{GameData.vocab.Sex}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            AudioManager.playSystem('cursor');
                            setSex(Sex.MALE);
                            setSpriteIndex(0);
                          }}
                          className={`rpg-btn px-2 py-1 text-[11px] ${
                            sex === Sex.MALE ? 'rpg-btn-gold' : ''
                          }`}
                        >
                          {GameData.vocab.Male}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            AudioManager.playSystem('cursor');
                            setSex(Sex.FEMALE);
                            setSpriteIndex(0);
                          }}
                          className={`rpg-btn px-2 py-1 text-[11px] ${
                            sex === Sex.FEMALE ? 'rpg-btn-gold' : ''
                          }`}
                        >
                          {GameData.vocab.Female}
                        </button>
                      </div>
                    </div>

                    {spriteList.length > 1 && (
                      <div className="w-full flex items-center justify-between mt-2 pt-2 border-t border-slate-800">
                        <span className="text-slate-400">{GameData.vocab.Graphic}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              AudioManager.playSystem('cursor');
                              setSpriteIndex((i) => (i > 0 ? i - 1 : spriteList.length - 1));
                            }}
                            className="rpg-btn p-1"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-tabular text-amber-200">
                            {spriteIndex + 1}/{spriteList.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              AudioManager.playSystem('cursor');
                              setSpriteIndex((i) => (i < spriteList.length - 1 ? i + 1 : 0));
                            }}
                            className="rpg-btn p-1"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Class Selector + Description */}
                <div className="space-y-2.5 flex flex-col">
                  <div>
                    <label className="block text-amber-200 font-semibold mb-1">
                      {GameData.vocab.Class}
                    </label>
                    <select
                      value={classId}
                      onChange={(e) => {
                        AudioManager.playSystem('cursor');
                        setClassId(Number(e.target.value));
                        setSpriteIndex(0);
                      }}
                      className="rpg-input w-full"
                    >
                      {availableClasses.map((cls) => (
                        <option key={cls.id} value={cls.id} className="bg-slate-900">
                          {cls.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="rpg-card p-3 flex-1 text-slate-300 leading-relaxed text-[11px]">
                    <div className="font-semibold text-amber-300 mb-1">Sobre a Classe</div>
                    {GameData.actors[classId]?.description ||
                      selectedClass?.description ||
                      'Combatente versátil pronto para explorar o mundo de VXA-OS.'}
                  </div>
                </div>
              </div>

              {/* Attribute Points Distributor (START_POINTS = 10) */}
              <div className="rpg-card p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-amber-200">
                    {GameData.vocab.Points} Distribuíveis
                  </span>
                  <span className="font-tabular font-bold text-amber-300">
                    {points} / {GameData.configs.START_POINTS}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                    style={{
                      width: `${(points / Math.max(1, GameData.configs.START_POINTS)) * 100}%`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-1">
                  {Array.from({ length: 8 }).map((_, pid) => {
                    const base = GameData.classBaseParam(classId, pid, 1);
                    const bonus = pid < 2 ? allocParams[pid] * 10 : allocParams[pid];
                    return (
                      <div key={pid} className="flex items-center justify-between">
                        <span className="text-slate-300 truncate">{GameData.paramName(pid)}:</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={allocParams[pid] <= 0}
                            onClick={() => {
                              AudioManager.playSystem('cursor');
                              const next = [...allocParams];
                              next[pid]--;
                              setAllocParams(next);
                              setPoints((p) => p + 1);
                            }}
                            className="rpg-btn px-1.5 py-0.5 text-xs"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-10 text-right font-tabular font-bold text-amber-200">
                            {base + bonus}
                          </span>
                          <button
                            type="button"
                            disabled={points <= 0}
                            onClick={() => {
                              AudioManager.playSystem('cursor');
                              const next = [...allocParams];
                              next[pid]++;
                              setAllocParams(next);
                              setPoints((p) => p - 1);
                            }}
                            className="rpg-btn px-1.5 py-0.5 text-xs"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreatingSlot(null)}
                  className="rpg-btn px-4 py-2"
                >
                  {GameData.vocab.Cancel}
                </button>
                <button
                  type="submit"
                  disabled={charName.trim().length < GameData.configs.MIN_CHARACTERS}
                  className="rpg-btn rpg-btn-gold px-6 py-2 font-display"
                >
                  {GameData.vocab.Create}
                </button>
              </div>
            </form>
          </RpgWindow>
        </div>
      )}

      {/* Password Confirmation Modal to Delete Character (Window_Password) */}
      {passwordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="rpg-window max-w-sm w-full p-5 space-y-3.5">
            <h3 className="font-display text-base font-bold text-rose-300">
              Excluir {passwordModal.charName}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">{GameData.vocab.EnterPass}</p>
            <input
              type="password"
              value={deletePass}
              onChange={(e) => setDeletePass(e.target.value)}
              placeholder="Sua senha da conta"
              className="rpg-input w-full"
              autoFocus
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPasswordModal(null)}
                className="rpg-btn text-xs px-4 py-2"
              >
                {GameData.vocab.Cancel}
              </button>
              <button
                type="button"
                disabled={deletePass.length < GameData.configs.MIN_CHARACTERS}
                onClick={() => {
                  NetworkClient.removeActor(passwordModal.slotId, deletePass);
                }}
                className="rpg-btn rpg-btn-crimson text-xs px-4 py-2"
              >
                {GameData.vocab.Delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfig && <ConfigWindow onClose={() => setShowConfig(false)} />}

      {alertModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4">
          <div className="rpg-window max-w-sm w-full p-5 text-center space-y-4">
            <h3 className="font-display text-base font-bold text-amber-300">
              {GameData.vocab.Alert}
            </h3>
            <p className="text-sm text-slate-200">{alertModal}</p>
            <button
              type="button"
              onClick={() => showAlert(null)}
              className="rpg-btn rpg-btn-gold px-8 py-2 text-sm"
            >
              {GameData.vocab.Ok}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
