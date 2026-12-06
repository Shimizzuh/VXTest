import React, { useEffect, useState } from 'react';
import {
  Ban,
  Crosshair,
  Gift,
  Megaphone,
  Navigation,
  ShieldAlert,
  ToggleLeft,
  UserCheck,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { AdminCommand, ClientPackets, Group } from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { GameData } from '../../data/gameData';
import type { RpgMap } from '../../data/types';
import { NetworkClient } from '../../network/networkClient';
import { useGameStore } from '../../state/gameStore';
import { RpgWindow } from '../common/RpgPrimitives';

export const AdminPanelWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const currentMap = useGameStore((s) => s.currentMap);
  const motd = useGameStore((s) => s.motd);
  const closeWindow = useGameStore((s) => s.closeWindow);

  const [targetName, setTargetName] = useState(() => player?.name ?? 'admin');
  const [banDays, setBanDays] = useState(7);
  const [motdText, setMotdText] = useState(motd);
  const [switchId, setSwitchId] = useState(101);
  const [alertMsg, setAlertMsg] = useState('');

  // Map Teleport Picker
  const [selectedMapId, setSelectedMapId] = useState<number>(() => player?.mapId ?? 1);
  const [previewMap, setPreviewMap] = useState<RpgMap | null>(currentMap);
  const [destX, setDestX] = useState<number>(() => player?.x ?? 15);
  const [destY, setDestY] = useState<number>(() => player?.y ?? 10);

  // Give Item / Weapon / Armor / Gold
  const [itemType, setItemType] = useState<0 | 1 | 2 | 3>(0); // 0=Item, 1=Weapon, 2=Armor, 3=Gold
  const [itemSearch, setItemSearch] = useState<string>('');
  const [giveId, setGiveId] = useState<number>(1);
  const [giveAmount, setGiveAmount] = useState<number>(1);

  useEffect(() => {
    let cancelled = false;
    GameData.loadMap(selectedMapId)
      .then((m) => {
        if (!cancelled) {
          setPreviewMap(m);
          setDestX((x) => Math.min(m.width - 1, Math.max(0, x)));
          setDestY((y) => Math.min(m.height - 1, Math.max(0, y)));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedMapId]);

  if (!player || player.group === Group.STANDARD) return null;

  const isAdmin = player.group === Group.ADMIN;
  const hasName = targetName.trim().length >= 2;
  const minimapUrl = GameData.resolveGraphic('Minimaps', String(selectedMapId));

  const mapEntries = Object.entries(GameData.mapInfos).sort(
    (a, b) => Number(a[0]) - Number(b[0]),
  );

  const rawCatalog =
    itemType === 0
      ? GameData.items.filter(Boolean)
      : itemType === 1
        ? GameData.weapons.filter(Boolean)
        : itemType === 2
          ? GameData.armors.filter(Boolean)
          : [];

  const catalogForType = itemSearch.trim()
    ? rawCatalog.filter((entry) => {
        const q = itemSearch.trim().toLowerCase();
        return (
          entry!.name.toLowerCase().includes(q) ||
          String(entry!.id) === q.replace(/^#/, '')
        );
      })
    : rawCatalog;

  const sendCmd = (cmd: number, str: string, int1 = 0, int2 = 0, int3 = 0) => {
    AudioManager.playSystem('ok');
    NetworkClient.sendRaw(ClientPackets.adminCommand(cmd, str, int1, int2, int3));
  };

  return (
    <RpgWindow
      windowKey="panel"
      title={GameData.vocab.AdmPanel || 'Painel de Administração'}
      subtitle={isAdmin ? 'ADMIN' : 'MONITOR'}
      width={560}
      initialX={Math.max(16, window.innerWidth / 2 - 280)}
      initialY={Math.max(24, window.innerHeight / 2 - 250)}
      zIndex={zIndex}
      onClose={() => closeWindow('panel')}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {/* ===================================================================
            LEFT COLUMN: Moderation, Punishments, MOTD, Global Switch, Broadcast
           =================================================================== */}
        <div className="space-y-2.5">
          {/* Target Player + Quick Moderation */}
          <div className="rpg-card p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 font-display font-bold text-amber-200">
                <Wrench className="w-3.5 h-3.5 text-amber-400" />
                Alvo (Jogador ou &quot;all&quot;)
              </span>
              <button
                type="button"
                onClick={() => setTargetName(player.name)}
                className="text-[10px] text-amber-300 hover:underline"
              >
                Usar meu nome
              </button>
            </div>

            <input
              type="text"
              maxLength={GameData.configs.MAX_CHARACTERS}
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
              placeholder={GameData.vocab.SecondaryPanelText || 'Nome do jogador ou all'}
              className="rpg-input w-full"
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!isAdmin || !hasName}
                onClick={() => sendCmd(AdminCommand.KICK, targetName.trim())}
                className="rpg-btn py-1.5 text-[11px]"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
                <span>{GameData.vocab.Kick || 'Expulsar'}</span>
              </button>
              <button
                type="button"
                disabled={!hasName}
                onClick={() => sendCmd(AdminCommand.MUTE, targetName.trim())}
                className="rpg-btn py-1.5 text-[11px]"
              >
                <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                <span>{GameData.vocab.Mute || 'Silenciar 30m'}</span>
              </button>
              <button
                type="button"
                disabled={!hasName}
                onClick={() => sendCmd(AdminCommand.PULL, targetName.trim())}
                className="rpg-btn py-1.5 text-[11px]"
              >
                <UserCheck className="w-3.5 h-3.5 text-emerald-300" />
                <span>{GameData.vocab.Pull || 'Puxar'}</span>
              </button>
              <button
                type="button"
                disabled={!hasName}
                onClick={() => sendCmd(AdminCommand.GO, targetName.trim())}
                className="rpg-btn py-1.5 text-[11px]"
              >
                <Navigation className="w-3.5 h-3.5 text-sky-300" />
                <span>{GameData.vocab.GoTo || 'Ir até'}</span>
              </button>
            </div>
          </div>

          {/* Banishment Section */}
          <div className="rpg-card p-2.5 space-y-2">
            <div className="font-display font-bold text-rose-300 flex items-center gap-1.5">
              <Ban className="w-3.5 h-3.5" />
              {GameData.vocab.Banishment || 'Punições & Banimento'}
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-400">Dias:</label>
              <input
                type="number"
                min={1}
                max={9999}
                value={banDays}
                onChange={(e) => setBanDays(Math.max(1, Number(e.target.value) || 1))}
                className="rpg-input w-20 font-tabular py-1 text-xs"
              />
              <button
                type="button"
                disabled={!isAdmin || !hasName}
                onClick={() => sendCmd(AdminCommand.UNBAN, targetName.trim())}
                className="rpg-btn rpg-btn-emerald flex-1 py-1 text-[11px]"
              >
                {GameData.vocab.Unban || 'Desbanir'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!isAdmin || !hasName || banDays <= 0}
                onClick={() => sendCmd(AdminCommand.BAN_ACC, targetName.trim(), banDays)}
                className="rpg-btn rpg-btn-crimson py-1 text-[11px]"
              >
                {GameData.vocab.BanAcc || 'Banir Conta'}
              </button>
              <button
                type="button"
                disabled={!isAdmin || !hasName || banDays <= 0}
                onClick={() => sendCmd(AdminCommand.BAN_IP, targetName.trim(), banDays)}
                className="rpg-btn rpg-btn-crimson py-1 text-[11px]"
              >
                {GameData.vocab.BanIP || 'Banir IP'}
              </button>
            </div>
          </div>

          {/* MOTD & Global Switch (Admin Only) */}
          <div className="rpg-card p-2.5 space-y-2">
            <div className="font-semibold text-amber-200">{GameData.vocab.Motd || 'Mensagem do Dia (MOTD)'}</div>
            <div className="flex gap-1.5">
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={120}
                value={motdText}
                onChange={(e) => setMotdText(e.target.value)}
                placeholder="Boas-vindas do servidor..."
                className="rpg-input flex-1 text-xs py-1"
              />
              <button
                type="button"
                disabled={!isAdmin || !motdText.trim()}
                onClick={() => sendCmd(AdminCommand.MOTD, motdText.trim())}
                className="rpg-btn rpg-btn-gold px-2.5 py-1 text-[11px]"
              >
                {GameData.vocab.Change || 'Alterar'}
              </button>
            </div>

            <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-slate-300">
                <ToggleLeft className="w-3.5 h-3.5 text-amber-400" />
                Switch:
              </span>
              <input
                type="number"
                disabled={!isAdmin}
                min={1}
                max={200}
                value={switchId}
                onChange={(e) => setSwitchId(Math.max(1, Number(e.target.value) || 1))}
                className="rpg-input w-16 font-tabular py-0.5 text-xs"
              />
              <button
                type="button"
                disabled={!isAdmin || switchId <= 0}
                onClick={() => sendCmd(AdminCommand.SWITCH, String(switchId), 1)}
                className="rpg-btn rpg-btn-emerald px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0"
              >
                {GameData.vocab.On || 'ON'}
              </button>
              <button
                type="button"
                disabled={!isAdmin || switchId <= 0}
                onClick={() => sendCmd(AdminCommand.SWITCH, String(switchId), 0)}
                className="rpg-btn rpg-btn-crimson px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0"
              >
                {GameData.vocab.Off || 'OFF'}
              </button>
            </div>
          </div>

          {/* Global Alert Message Broadcast */}
          <div className="rpg-card p-2.5 space-y-1.5">
            <div className="font-semibold text-amber-200 inline-flex items-center gap-1">
              <Megaphone className="w-3.5 h-3.5 text-amber-400" />
              {GameData.vocab.AlertMessage || 'Alerta Global na Tela'}
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={120}
                value={alertMsg}
                onChange={(e) => setAlertMsg(e.target.value)}
                placeholder="Mensagem para todos online..."
                className="rpg-input flex-1 text-xs py-1"
              />
              <button
                type="button"
                disabled={!isAdmin || !alertMsg.trim()}
                onClick={() => {
                  sendCmd(AdminCommand.MSG, alertMsg.trim());
                  setAlertMsg('');
                }}
                className="rpg-btn rpg-btn-gold px-3 py-1 text-[11px]"
              >
                {GameData.vocab.Send || 'Enviar'}
              </button>
            </div>
          </div>
        </div>

        {/* ===================================================================
            RIGHT COLUMN: Interactive Minimap Teleporter & Item Spawner
           =================================================================== */}
        <div className="space-y-2.5">
          {/* Interactive Clickable Minimap Teleporter */}
          <div className="rpg-card p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold text-amber-200">
                Teleporte Interativo
              </span>
              <select
                disabled={!isAdmin}
                value={selectedMapId}
                onChange={(e) => setSelectedMapId(Number(e.target.value))}
                className="rpg-input py-0.5 px-2 text-xs max-w-[155px]"
              >
                {mapEntries.map(([mId, info]) => (
                  <option key={mId} value={Number(mId)} className="bg-slate-900">
                    #{mId} - {info.name}
                  </option>
                ))}
              </select>
            </div>

            <div
              onClick={(e) => {
                if (!isAdmin || !previewMap) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                setDestX(Math.min(previewMap.width - 1, Math.floor(rx * previewMap.width)));
                setDestY(Math.min(previewMap.height - 1, Math.floor(ry * previewMap.height)));
              }}
              className="relative w-full aspect-[5/3] rounded overflow-hidden bg-slate-950 border border-amber-500/35 cursor-crosshair select-none"
            >
              {minimapUrl ? (
                <img
                  src={minimapUrl}
                  alt={`Mapa ${selectedMapId}`}
                  className="w-full h-full object-fill pixelated"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500">
                  Clique para escolher X, Y
                </div>
              )}

              {previewMap && (
                <span
                  style={{
                    left: `${((destX + 0.5) / previewMap.width) * 100}%`,
                    top: `${((destY + 0.5) / previewMap.height) * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-amber-300 drop-shadow-[0_0_6px_#000]"
                >
                  <Crosshair className="w-4 h-4" />
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 font-tabular">
              <span className="text-[11px] text-slate-400">
                Destino: ({destX}, {destY})
              </span>
              <button
                type="button"
                disabled={!isAdmin || !hasName}
                onClick={() =>
                  sendCmd(
                    AdminCommand.TELEPORT,
                    targetName.trim(),
                    selectedMapId,
                    destX,
                    destY,
                  )
                }
                className="rpg-btn rpg-btn-gold px-3 py-1 text-[11px]"
              >
                {GameData.vocab.Teleport || 'Teleportar Alvo'}
              </button>
            </div>
          </div>

          {/* Item / Weapon / Armor / Gold Generator */}
          <div className="rpg-card p-2.5 space-y-2">
            <div className="font-display font-bold text-emerald-300 flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5" />
              Gerador de Itens & Ouro
            </div>

            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: 0, label: 'Item' },
                  { id: 1, label: 'Arma' },
                  { id: 2, label: 'Armad.' },
                  { id: 3, label: GameData.currencyUnit() },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => {
                    setItemType(t.id);
                    setGiveId(1);
                  }}
                  className={`rpg-btn py-1 text-[11px] px-1 ${
                    itemType === t.id ? 'rpg-btn-gold' : ''
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {itemType < 3 && (
              <div className="space-y-1.5">
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={itemSearch}
                  onChange={(e) => {
                    const nextQ = e.target.value;
                    setItemSearch(nextQ);
                    const firstHit = rawCatalog.find(
                      (en) =>
                        en!.name.toLowerCase().includes(nextQ.trim().toLowerCase()) ||
                        String(en!.id) === nextQ.trim().replace(/^#/, ''),
                    );
                    if (firstHit) setGiveId(firstHit.id);
                  }}
                  placeholder="Filtrar por nome ou #ID..."
                  className="rpg-input w-full py-1 text-xs"
                />
                <select
                  disabled={!isAdmin}
                  value={giveId}
                  onChange={(e) => setGiveId(Number(e.target.value))}
                  className="rpg-input w-full py-1 text-xs"
                >
                  {catalogForType.map((entry) => (
                    <option key={entry!.id} value={entry!.id} className="bg-slate-900">
                      #{entry!.id} - {entry!.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2">
              <label className="text-slate-400">{GameData.vocab.Amount || 'Quant.'}:</label>
              <input
                type="number"
                disabled={!isAdmin}
                min={1}
                max={999999}
                value={giveAmount}
                onChange={(e) => setGiveAmount(Math.max(1, Number(e.target.value) || 1))}
                className="rpg-input flex-1 font-tabular py-1 text-xs"
              />
              <button
                type="button"
                disabled={!isAdmin || !hasName || giveAmount <= 0}
                onClick={() =>
                  sendCmd(
                    AdminCommand.ITEM + itemType,
                    targetName.trim(),
                    itemType === 3 ? 0 : giveId,
                    giveAmount,
                  )
                }
                className="rpg-btn rpg-btn-emerald px-3 py-1.5 text-[11px]"
              >
                {GameData.vocab.GiveItem || 'Entregar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </RpgWindow>
  );
};
