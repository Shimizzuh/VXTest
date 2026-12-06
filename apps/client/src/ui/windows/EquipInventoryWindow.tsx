import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, Coins, Shield, Sparkles, Trash2, Zap } from 'lucide-react';
import {
  AmountType,
  ClientPackets,
  HotbarType,
  ItemKind,
  MouseDragType,
} from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { EQUIP_SLOT_NAMES_PT, GameData } from '../../data/gameData';
import type { AnyGameItem, RpgArmor, RpgWeapon } from '../../data/types';
import { NetworkClient } from '../../network/networkClient';
import { computePlayerTotalParam, useGameStore } from '../../state/gameStore';
import { CharacterPreviewCanvas, GameIcon, RpgWindow } from '../common/RpgPrimitives';

// Classic VXA-OS 3x3 cross/paperdoll equipment layout:
// [5: Amuleto]   [2: Capacete]   [6: Capa]
// [0: Arma]      [3: Armadura]   [1: Escudo]
// [7: Luva]      [8: Bota]       [4: Acessório]
const EQUIP_GRID_SLOTS = [5, 2, 6, 0, 3, 1, 7, 8, 4] as const;

export interface BagEntry {
  key: string;
  kind: number;
  item: AnyGameItem;
  amount: number;
}

export const EquipInventoryWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const openWindows = useGameStore((s) => s.openWindows);
  const shopData = useGameStore((s) => s.shopData);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setTooltip = useGameStore((s) => s.setTooltip);
  const setDragState = useGameStore((s) => s.setDragState);
  const setAmountModal = useGameStore((s) => s.setAmountModal);
  const showErrorBanner = useGameStore((s) => s.showErrorBanner);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<'all' | 'item' | 'equip'>('all');

  const equipDropRef = useRef<HTMLDivElement | null>(null);
  const invDropRef = useRef<HTMLDivElement | null>(null);

  const bagEntries = useMemo<BagEntry[]>(() => {
    if (!player) return [];
    const list: BagEntry[] = [];
    for (const [idStr, qty] of Object.entries(player.items)) {
      if (qty <= 0) continue;
      const it = GameData.items[Number(idStr)];
      if (it) list.push({ key: `1:${it.id}`, kind: ItemKind.ITEM, item: it, amount: qty });
    }
    for (const [idStr, qty] of Object.entries(player.weapons)) {
      if (qty <= 0) continue;
      const w = GameData.weapons[Number(idStr)];
      if (w) list.push({ key: `2:${w.id}`, kind: ItemKind.WEAPON, item: w, amount: qty });
    }
    for (const [idStr, qty] of Object.entries(player.armors)) {
      if (qty <= 0) continue;
      const a = GameData.armors[Number(idStr)];
      if (a) list.push({ key: `3:${a.id}`, kind: ItemKind.ARMOR, item: a, amount: qty });
    }
    return list;
  }, [player?.items, player?.weapons, player?.armors]);

  const filteredEntries = useMemo(() => {
    if (filterTab === 'item') return bagEntries.filter((e) => e.kind === ItemKind.ITEM);
    if (filterTab === 'equip') return bagEntries.filter((e) => e.kind !== ItemKind.ITEM);
    return bagEntries;
  }, [bagEntries, filterTab]);

  // Drop onto Equip Panel -> Equip weapon/armor from Inventory
  useEffect(() => {
    const el = equipDropRef.current;
    if (!el) return;
    const onDrop = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as {
        dragType: number;
        item: AnyGameItem;
      };
      if (!detail || detail.dragType !== MouseDragType.ITEM) return;
      if (detail.item.kindTag === 'weapon' || detail.item.kindTag === 'armor') {
        AudioManager.playSystem('equip');
        NetworkClient.equipItem(detail.item as RpgWeapon | RpgArmor);
      }
    };
    el.addEventListener('vxa-item-drop', onDrop);
    return () => el.removeEventListener('vxa-item-drop', onDrop);
  }, []);

  // Drop onto Inventory Panel -> Unequip / Buy from Shop / Withdraw from Bank / Remove from Trade
  useEffect(() => {
    const el = invDropRef.current;
    if (!el) return;
    const onDrop = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as {
        dragType: number;
        item: AnyGameItem;
        shopIndex?: number;
      };
      if (!detail) return;
      if (detail.dragType === MouseDragType.EQUIP) {
        const eq = detail.item as RpgWeapon | RpgArmor;
        AudioManager.playSystem('equip');
        NetworkClient.unequipSlot(eq.etype_id);
      } else if (detail.dragType === MouseDragType.SHOP && detail.shopIndex !== undefined) {
        setAmountModal({
          amountType: AmountType.BUY_ITEM,
          item: detail.item,
          shopIndex: detail.shopIndex,
        });
      } else if (detail.dragType === MouseDragType.BANK) {
        setAmountModal({
          amountType: AmountType.WITHDRAW_ITEM,
          item: detail.item,
        });
      } else if (detail.dragType === MouseDragType.TRADE) {
        setAmountModal({
          amountType: AmountType.REMOVE_TRADE_ITEM,
          item: detail.item,
        });
      }
    };
    el.addEventListener('vxa-item-drop', onDrop);
    return () => el.removeEventListener('vxa-item-drop', onDrop);
  }, [setAmountModal]);

  if (!player) return null;

  const isShopOpen = openWindows.includes('shop');
  const isBankOpen = openWindows.includes('bank');
  const isTradeOpen = openWindows.includes('trade');
  const maxSlots = GameData.configs.MAX_PLAYER_ITEMS || 30;

  const selectedEntry = bagEntries.find((e) => e.key === selectedKey) ?? null;

  const triggerPrimaryAction = (entry: BagEntry) => {
    const { item } = entry;
    if (isShopOpen) {
      if (shopData?.purchaseOnly || item.price <= 0) {
        showErrorBanner('Este mercador não compra este item.');
        return;
      }
      if (GameData.isSoulbound(item)) {
        showErrorBanner(GameData.vocab.SoulboundItem);
        return;
      }
      if (entry.amount === 1) {
        AudioManager.playSystem('shop');
        NetworkClient.sendRaw(ClientPackets.sellItem(item.id, entry.kind, 1));
      } else {
        setAmountModal({ amountType: AmountType.SELL_ITEM, item });
      }
      return;
    }

    if (isBankOpen) {
      if (GameData.isSoulbound(item)) {
        showErrorBanner(GameData.vocab.SoulboundItem);
        return;
      }
      setAmountModal({ amountType: AmountType.DEPOSIT_ITEM, item });
      return;
    }

    if (isTradeOpen) {
      if (GameData.isSoulbound(item)) {
        showErrorBanner(GameData.vocab.SoulboundItem);
        return;
      }
      setAmountModal({ amountType: AmountType.ADD_TRADE_ITEM, item });
      return;
    }

    if (item.kindTag === 'weapon' || item.kindTag === 'armor') {
      AudioManager.playSystem('equip');
      NetworkClient.equipItem(item as RpgWeapon | RpgArmor);
    } else {
      NetworkClient.useItemDirect(item.id);
    }
  };

  const triggerDropAction = (entry: BagEntry) => {
    if (GameData.isSoulbound(entry.item)) {
      showErrorBanner(GameData.vocab.SoulboundItem);
      return;
    }
    setAmountModal({ amountType: AmountType.DROP_ITEM, item: entry.item });
  };

  const assignSelectedToHotbar = (entry: BagEntry) => {
    if (entry.kind !== ItemKind.ITEM) return;
    const freeIdx = player.hotbar.findIndex((h) => h.type === HotbarType.NONE || h.itemId <= 0);
    const targetIdx = freeIdx >= 0 ? freeIdx : 0;
    AudioManager.playSystem('equip');
    NetworkClient.sendRaw(ClientPackets.playerHotbar(targetIdx, HotbarType.ITEM, entry.item.id));
  };

  return (
    <RpgWindow
      windowKey="equip"
      title={`${GameData.vocab.Items || 'Inventário'} & Equipamentos`}
      subtitle={`${bagEntries.length}/${maxSlots}`}
      width={396}
      initialX={Math.max(16, window.innerWidth - 610)}
      initialY={68}
      zIndex={zIndex}
      onClose={() => closeWindow('equip')}
    >
      <div className="space-y-3 text-xs">
        {/* ===================================================================
            TOP SECTION: Window_Equip (9 Paperdoll Slots + Live Hero Preview)
           =================================================================== */}
        <div
          ref={equipDropRef}
          data-drop-zone="equip-panel"
          className="rpg-card p-2.5 flex items-center justify-between gap-3"
        >
          {/* Live Character + 9-Slot Paperdoll Preview + Quick Combat Summary */}
          <div className="flex flex-col items-center justify-between px-2 py-1 rounded-lg bg-slate-950/75 border border-amber-500/20 min-w-[112px]">
            <CharacterPreviewCanvas
              characterName={player.characterName}
              characterIndex={player.characterIndex}
              sex={player.sex}
              equips={player.equips}
              scale={2}
            />
            <div className="w-full pt-1.5 mt-1 border-t border-slate-800/80 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] font-tabular">
              <span className="text-slate-400">ATK</span>
              <span className="text-right text-amber-200 font-bold">
                {computePlayerTotalParam(player, 2)}
              </span>
              <span className="text-slate-400">DEF</span>
              <span className="text-right text-sky-200 font-bold">
                {computePlayerTotalParam(player, 3)}
              </span>
            </div>
          </div>

          {/* 3x3 Ornate Equipment Grid */}
          <div className="flex-1">
            <div className="flex items-center justify-between mb-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 font-display font-bold text-amber-200">
                <Shield className="w-3.5 h-3.5 text-amber-400" />
                Equipamento (9 Slots)
              </span>
              <span className="text-[10px] text-slate-400">2x clique desequipa</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 justify-items-center">
              {EQUIP_GRID_SLOTS.map((slotId) => {
                const eqId = player.equips[slotId] ?? 0;
                const eqObj: RpgWeapon | RpgArmor | null =
                  eqId > 0
                    ? slotId === 0
                      ? GameData.weapons[eqId] ?? null
                      : GameData.armors[eqId] ?? null
                    : null;
                const slotLabel = EQUIP_SLOT_NAMES_PT[slotId] ?? `Slot ${slotId}`;

                return (
                  <button
                    key={slotId}
                    type="button"
                    title={eqObj ? `${slotLabel}: ${eqObj.name}` : `${slotLabel} (Vazio)`}
                    onDoubleClick={() => {
                      if (!eqObj) return;
                      if (bagEntries.length >= maxSlots) {
                        showErrorBanner(GameData.vocab.FullDrops || 'Inventário cheio!');
                        return;
                      }
                      AudioManager.playSystem('equip');
                      NetworkClient.unequipSlot(slotId);
                      setTooltip(null);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (!eqObj) return;
                      AudioManager.playSystem('equip');
                      NetworkClient.unequipSlot(slotId);
                      setTooltip(null);
                    }}
                    onPointerDown={(e) => {
                      if (e.button !== 0 || !eqObj) return;
                      const startX = e.clientX;
                      const startY = e.clientY;
                      const moveCheck = (mv: PointerEvent) => {
                        if (Math.hypot(mv.clientX - startX, mv.clientY - startY) > 6) {
                          setDragState({
                            dragType: MouseDragType.EQUIP,
                            item: eqObj,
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
                    onPointerEnter={(e) => {
                      if (eqObj) {
                        setTooltip({
                          item: eqObj,
                          x: e.clientX,
                          y: e.clientY,
                          context: 'equip',
                        });
                      }
                    }}
                    onPointerLeave={() => setTooltip(null)}
                    className={`relative rpg-slot w-full h-11 flex flex-col items-center justify-center px-1 ${
                      eqObj ? 'border-amber-400/60 bg-amber-500/5' : 'opacity-80'
                    }`}
                  >
                    {eqObj ? (
                      <GameIcon iconIndex={eqObj.icon_index} size={24} />
                    ) : (
                      <span className="text-[9px] text-slate-500 font-semibold text-center leading-tight">
                        {slotLabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ===================================================================
            MIDDLE SECTION: Window_Item (Filter Tabs + 30-Slot Grid)
           =================================================================== */}
        <div ref={invDropRef} data-drop-zone="inventory-panel" className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Tudo' },
                  { id: 'item', label: 'Consumíveis' },
                  { id: 'equip', label: 'Equipáveis' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    AudioManager.playSystem('cursor');
                    setFilterTab(t.id);
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                    filterTab === t.id
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-400/45'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {(isShopOpen || isBankOpen || isTradeOpen) && (
              <span className="text-[10px] text-emerald-300 font-semibold">
                {isShopOpen
                  ? '2x clique vende'
                  : isBankOpen
                    ? '2x clique deposita'
                    : '2x clique oferta'}
              </span>
            )}
          </div>

          {/* 6x5 Slot Grid (30 Slots) */}
          <div className="grid grid-cols-6 gap-1.5 p-2 rounded-lg bg-slate-950/70 border border-slate-800/90 max-h-[238px] overflow-y-auto rpg-scroll">
            {Array.from({ length: Math.max(maxSlots, filteredEntries.length) }).map((_, idx) => {
              const entry = filteredEntries[idx];
              if (!entry) {
                return (
                  <div
                    key={`empty_${idx}`}
                    className="rpg-slot h-11 opacity-45 pointer-events-none"
                  />
                );
              }
              const isSelected = selectedKey === entry.key;
              const isKey = GameData.isKeyItem(entry.item);

              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => {
                    AudioManager.playSystem('cursor');
                    setSelectedKey(entry.key);
                  }}
                  onDoubleClick={() => triggerPrimaryAction(entry)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    triggerDropAction(entry);
                  }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    const startX = e.clientX;
                    const startY = e.clientY;
                    const moveCheck = (mv: PointerEvent) => {
                      if (Math.hypot(mv.clientX - startX, mv.clientY - startY) > 6) {
                        setTooltip(null);
                        setDragState({
                          dragType: MouseDragType.ITEM,
                          item: entry.item,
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
                    setTooltip({
                      item: entry.item,
                      x: e.clientX,
                      y: e.clientY,
                      context: 'inventory',
                    })
                  }
                  onPointerLeave={() => setTooltip(null)}
                  className={`relative rpg-slot h-11 flex items-center justify-center ${
                    isSelected
                      ? 'border-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.4)]'
                      : isKey
                        ? 'border-amber-500/45'
                        : ''
                  }`}
                >
                  <GameIcon iconIndex={entry.item.icon_index} size={24} />
                  {entry.amount > 1 && (
                    <span className="absolute bottom-0.5 right-1 text-[10px] font-tabular font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      {entry.amount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Touch-Friendly Action Bar for Selected Item */}
          {selectedEntry && (
            <div className="rpg-card p-2 flex flex-wrap items-center justify-between gap-2 border-amber-500/30">
              <div className="flex items-center gap-2 min-w-0">
                <GameIcon iconIndex={selectedEntry.item.icon_index} size={20} />
                <span className="font-semibold text-amber-100 truncate max-w-[130px]">
                  {selectedEntry.item.name}
                </span>
                <span className="text-[11px] font-tabular text-slate-400">
                  x{selectedEntry.amount}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => triggerPrimaryAction(selectedEntry)}
                  className="rpg-btn rpg-btn-gold px-2.5 py-1 text-[11px]"
                >
                  <Zap className="w-3 h-3" />
                  <span>
                    {isShopOpen
                      ? 'Vender'
                      : isBankOpen
                        ? 'Guardar'
                        : isTradeOpen
                          ? 'Ofertar'
                          : selectedEntry.kind === ItemKind.ITEM
                            ? 'Usar'
                            : 'Equipar'}
                  </span>
                </button>

                {selectedEntry.kind === ItemKind.ITEM && !isShopOpen && !isBankOpen && !isTradeOpen && (
                  <button
                    type="button"
                    onClick={() => assignSelectedToHotbar(selectedEntry)}
                    title="Enviar para Barra de Atalhos"
                    className="rpg-btn px-2 py-1 text-[11px]"
                  >
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    <span>Atalho</span>
                  </button>
                )}

                {!isTradeOpen && (
                  <button
                    type="button"
                    onClick={() => triggerDropAction(selectedEntry)}
                    title="Largar no chão"
                    className="rpg-btn rpg-btn-crimson px-2 py-1 text-[11px]"
                  >
                    <ArrowDownToLine className="w-3 h-3" />
                    <Trash2 className="w-3 h-3 hidden sm:inline" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ===================================================================
            BOTTOM FOOTER: Gold Purse
           =================================================================== */}
        <div className="rpg-card px-3 py-2 flex items-center justify-between border-amber-500/30">
          <span className="inline-flex items-center gap-1.5 text-slate-300 font-semibold">
            <Coins className="w-4 h-4 text-amber-400" />
            {GameData.currencyUnit()}:
          </span>
          <span className="inline-flex items-center gap-1.5 font-tabular font-extrabold text-amber-300 text-sm">
            <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={18} />
            {player.gold.toLocaleString('pt-BR')}
          </span>
        </div>
      </div>
    </RpgWindow>
  );
};
