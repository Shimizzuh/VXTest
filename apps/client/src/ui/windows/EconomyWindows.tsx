import React, { useEffect, useRef } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Coins,
  Compass,
  Landmark,
  Minus,
  Navigation,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import {
  AmountType,
  ClientPackets,
  ItemKind,
  MouseDragType,
  RequestType,
} from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { GameData } from '../../data/gameData';
import type { AnyGameItem } from '../../data/types';
import { NetworkClient } from '../../network/networkClient';
import { useGameStore } from '../../state/gameStore';
import { GameIcon, RpgWindow } from '../common/RpgPrimitives';

// ============================================================================
// 1. Window_Shop
// ============================================================================
export const ShopWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const shopData = useGameStore((s) => s.shopData);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setTooltip = useGameStore((s) => s.setTooltip);
  const setDragState = useGameStore((s) => s.setDragState);
  const setAmountModal = useGameStore((s) => s.setAmountModal);
  const showErrorBanner = useGameStore((s) => s.showErrorBanner);

  const dropRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = dropRef.current;
    if (!el) return;
    const onDrop = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as {
        dragType: number;
        item: AnyGameItem;
      };
      if (!detail || detail.dragType !== MouseDragType.ITEM) return;
      if (shopData?.purchaseOnly || detail.item.price <= 0) {
        showErrorBanner('Este mercador não compra este item.');
        return;
      }
      if (GameData.isSoulbound(detail.item)) {
        showErrorBanner(GameData.vocab.SoulboundItem);
        return;
      }
      setAmountModal({ amountType: AmountType.SELL_ITEM, item: detail.item });
    };
    el.addEventListener('vxa-item-drop', onDrop);
    return () => el.removeEventListener('vxa-item-drop', onDrop);
  }, [shopData?.purchaseOnly, setAmountModal, showErrorBanner]);

  if (!player || !shopData) return null;

  const handleClose = () => {
    NetworkClient.sendRaw(ClientPackets.closeWindow());
    useGameStore.setState({ shopData: null });
    closeWindow('shop');
  };

  return (
    <RpgWindow
      windowKey="shop"
      title={GameData.vocab.Shop || 'Mercador'}
      subtitle={shopData.purchaseOnly ? 'Somente Compra' : 'Compra & Venda'}
      width={365}
      initialX={50}
      initialY={85}
      zIndex={zIndex}
      onClose={handleClose}
    >
      <div ref={dropRef} data-drop-zone="shop-panel" className="space-y-2.5 text-xs">
        <div className="text-[11px] text-slate-400 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
            <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
            Mercadorias Disponíveis
          </span>
          {!shopData.purchaseOnly && <span>Arraste do inventário p/ vender</span>}
        </div>

        <div className="space-y-1.5 max-h-[300px] overflow-y-auto rpg-scroll pr-0.5">
          {shopData.goods.map((good, idx) => {
            const [kindZeroBased, itemId, priceFlag, customPrice] = good;
            const kind = kindZeroBased + 1;
            const item = GameData.getItemObject(kind, itemId);
            if (!item) return null;
            const unitPrice = priceFlag === 1 ? customPrice : item.price;
            const affordable = player.gold >= unitPrice;

            return (
              <div
                key={`${kind}_${itemId}_${idx}`}
                onDoubleClick={() =>
                  setAmountModal({
                    amountType: AmountType.BUY_ITEM,
                    item,
                    shopIndex: idx,
                  })
                }
                onPointerDown={(e) => {
                  if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
                  const sx = e.clientX;
                  const sy = e.clientY;
                  const onMove = (mv: PointerEvent) => {
                    if (Math.hypot(mv.clientX - sx, mv.clientY - sy) > 6) {
                      setTooltip(null);
                      setDragState({
                        dragType: MouseDragType.SHOP,
                        item,
                        shopIndex: idx,
                        x: mv.clientX,
                        y: mv.clientY,
                      });
                      window.removeEventListener('pointermove', onMove);
                    }
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                onPointerEnter={(e) =>
                  setTooltip({
                    item,
                    x: e.clientX,
                    y: e.clientY,
                    context: 'shopBuy',
                    shopPrice: unitPrice,
                  })
                }
                onPointerLeave={() => setTooltip(null)}
                className="rpg-card p-2 flex items-center justify-between gap-2 hover:border-amber-400/45 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="rpg-slot p-1">
                    <GameIcon iconIndex={item.icon_index} size={24} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-amber-100 truncate">{item.name}</div>
                    <div
                      className={`inline-flex items-center gap-1 font-tabular text-[11px] font-semibold ${
                        affordable ? 'text-amber-300' : 'text-rose-400'
                      }`}
                    >
                      <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={14} />
                      {unitPrice.toLocaleString('pt-BR')} {GameData.currencyUnit()}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!affordable}
                  onClick={() =>
                    setAmountModal({
                      amountType: AmountType.BUY_ITEM,
                      item,
                      shopIndex: idx,
                    })
                  }
                  className="rpg-btn rpg-btn-gold px-2.5 py-1 text-[11px] shrink-0"
                >
                  {GameData.vocab.ShopBuy || 'Comprar'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </RpgWindow>
  );
};

// ============================================================================
// 2. Window_Bank
// ============================================================================
export const BankWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const bankData = useGameStore((s) => s.bankData);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setTooltip = useGameStore((s) => s.setTooltip);
  const setDragState = useGameStore((s) => s.setDragState);
  const setAmountModal = useGameStore((s) => s.setAmountModal);
  const showErrorBanner = useGameStore((s) => s.showErrorBanner);

  const dropRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = dropRef.current;
    if (!el) return;
    const onDrop = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as {
        dragType: number;
        item: AnyGameItem;
      };
      if (!detail || detail.dragType !== MouseDragType.ITEM) return;
      if (GameData.isSoulbound(detail.item)) {
        showErrorBanner(GameData.vocab.SoulboundItem);
        return;
      }
      setAmountModal({ amountType: AmountType.DEPOSIT_ITEM, item: detail.item });
    };
    el.addEventListener('vxa-item-drop', onDrop);
    return () => el.removeEventListener('vxa-item-drop', onDrop);
  }, [setAmountModal, showErrorBanner]);

  if (!player) return null;

  const activeTab = bankData.activeTab;
  const maxBankSlots = GameData.configs.MAX_BANK_ITEMS || 42;

  const entries: Array<{ item: AnyGameItem; amount: number }> = [];
  const sourceMap =
    activeTab === 1
      ? bankData.weapons
      : activeTab === 2
        ? bankData.armors
        : bankData.items;
  const tabKind =
    activeTab === 1 ? ItemKind.WEAPON : activeTab === 2 ? ItemKind.ARMOR : ItemKind.ITEM;

  for (const [idStr, qty] of Object.entries(sourceMap)) {
    if (qty <= 0) continue;
    const obj = GameData.getItemObject(tabKind, Number(idStr));
    if (obj) entries.push({ item: obj, amount: qty });
  }

  const handleClose = () => {
    NetworkClient.sendRaw(ClientPackets.closeWindow());
    closeWindow('bank');
  };

  return (
    <RpgWindow
      windowKey="bank"
      title={GameData.vocab.Bank || 'Cofre Real (Banco)'}
      subtitle={`${entries.length}/${maxBankSlots}`}
      width={380}
      initialX={45}
      initialY={82}
      zIndex={zIndex}
      onClose={handleClose}
    >
      <div ref={dropRef} data-drop-zone="bank-panel" className="space-y-3 text-xs">
        {/* 3 Category Tabs */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { idx: 0, label: GameData.vocab.Items || 'Itens' },
            { idx: 1, label: 'Armas' },
            { idx: 2, label: 'Protetores' },
          ].map((t) => (
            <button
              key={t.idx}
              type="button"
              onClick={() => {
                AudioManager.playSystem('cursor');
                useGameStore.setState((s) => ({
                  bankData: { ...s.bankData, activeTab: t.idx },
                }));
              }}
              className={`rpg-btn py-1.5 text-xs ${activeTab === t.idx ? 'rpg-btn-gold' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 7x6 Vault Grid (42 Slots) */}
        <div className="grid grid-cols-7 gap-1.5 p-2 rounded-lg bg-slate-950/75 border border-slate-800 max-h-[250px] overflow-y-auto rpg-scroll">
          {Array.from({ length: maxBankSlots }).map((_, idx) => {
            const entry = entries[idx];
            if (!entry) {
              return <div key={`b_empty_${idx}`} className="rpg-slot h-11 opacity-40" />;
            }
            return (
              <button
                key={`${entry.item.id}_${idx}`}
                type="button"
                onClick={() =>
                  setAmountModal({
                    amountType: AmountType.WITHDRAW_ITEM,
                    item: entry.item,
                  })
                }
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  const sx = e.clientX;
                  const sy = e.clientY;
                  const onMove = (mv: PointerEvent) => {
                    if (Math.hypot(mv.clientX - sx, mv.clientY - sy) > 6) {
                      setTooltip(null);
                      setDragState({
                        dragType: MouseDragType.BANK,
                        item: entry.item,
                        x: mv.clientX,
                        y: mv.clientY,
                      });
                      window.removeEventListener('pointermove', onMove);
                    }
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                onPointerEnter={(e) =>
                  setTooltip({ item: entry.item, x: e.clientX, y: e.clientY })
                }
                onPointerLeave={() => setTooltip(null)}
                className="relative rpg-slot h-11 flex items-center justify-center"
              >
                <GameIcon iconIndex={entry.item.icon_index} size={24} />
                {entry.amount > 1 && (
                  <span className="absolute bottom-0.5 right-1 text-[10px] font-tabular font-extrabold text-white drop-shadow">
                    {entry.amount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bank Gold Controls */}
        <div className="rpg-card p-2.5 flex items-center justify-between gap-2 border-amber-500/30">
          <div className="space-y-0.5">
            <div className="text-[10px] text-slate-400 inline-flex items-center gap-1">
              <Landmark className="w-3 h-3 text-amber-400" />
              Saldo no Cofre
            </div>
            <div className="font-tabular font-extrabold text-amber-300 text-sm flex items-center gap-1">
              <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={16} />
              {bankData.gold.toLocaleString('pt-BR')}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={player.gold <= 0}
              onClick={() => setAmountModal({ amountType: AmountType.DEPOSIT_GOLD })}
              className="rpg-btn rpg-btn-emerald px-2.5 py-1.5 text-[11px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Depositar</span>
            </button>
            <button
              type="button"
              disabled={bankData.gold <= 0}
              onClick={() => setAmountModal({ amountType: AmountType.WITHDRAW_GOLD })}
              className="rpg-btn px-2.5 py-1.5 text-[11px]"
            >
              <Minus className="w-3.5 h-3.5 text-amber-300" />
              <span>Sacar</span>
            </button>
          </div>
        </div>
      </div>
    </RpgWindow>
  );
};

// ============================================================================
// 3. Window_Trade (Window_HisTrade + Window_MyTrade + Window_Trade)
// ============================================================================
export const TradeWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const tradeData = useGameStore((s) => s.tradeData);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const setTooltip = useGameStore((s) => s.setTooltip);
  const setDragState = useGameStore((s) => s.setDragState);
  const setAmountModal = useGameStore((s) => s.setAmountModal);
  const showErrorBanner = useGameStore((s) => s.showErrorBanner);

  const myDropRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = myDropRef.current;
    if (!el) return;
    const onDrop = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as {
        dragType: number;
        item: AnyGameItem;
      };
      if (!detail || detail.dragType !== MouseDragType.ITEM) return;
      if (GameData.isSoulbound(detail.item)) {
        showErrorBanner(GameData.vocab.SoulboundItem);
        return;
      }
      setAmountModal({ amountType: AmountType.ADD_TRADE_ITEM, item: detail.item });
    };
    el.addEventListener('vxa-item-drop', onDrop);
    return () => el.removeEventListener('vxa-item-drop', onDrop);
  }, [setAmountModal, showErrorBanner]);

  if (!player) return null;

  const maxTradeSlots = GameData.configs.MAX_TRADE_ITEMS || 12;

  const handleClose = () => {
    NetworkClient.sendRaw(ClientPackets.closeWindow());
    useGameStore.setState({
      tradeData: { active: false, myGold: 0, hisGold: 0, myItems: [], hisItems: [] },
    });
    closeWindow('trade');
  };

  return (
    <RpgWindow
      windowKey="trade"
      title={GameData.vocab.Trade || 'Negociação Direta'}
      width={355}
      initialX={50}
      initialY={80}
      zIndex={zIndex}
      onClose={handleClose}
    >
      <div className="space-y-3 text-xs">
        {/* Partner's Offer (Window_HisTrade) */}
        <div className="rpg-card p-2.5 space-y-2 border-sky-500/30">
          <div className="flex items-center justify-between">
            <span className="font-display font-bold text-sky-300">
              {GameData.vocab.HisTrade || 'Oferta do Parceiro'}
            </span>
            <span className="inline-flex items-center gap-1 font-tabular font-bold text-amber-300">
              <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={15} />
              {tradeData.hisGold.toLocaleString('pt-BR')}
            </span>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {Array.from({ length: maxTradeSlots }).map((_, idx) => {
              const entry = tradeData.hisItems[idx];
              const obj = entry ? GameData.getItemObject(entry.kind, entry.id) : null;
              return (
                <div
                  key={`his_${idx}`}
                  onPointerEnter={(e) => {
                    if (obj) setTooltip({ item: obj, x: e.clientX, y: e.clientY });
                  }}
                  onPointerLeave={() => setTooltip(null)}
                  className="relative rpg-slot h-10 flex items-center justify-center"
                >
                  {obj && <GameIcon iconIndex={obj.icon_index} size={22} />}
                  {entry && entry.amount > 1 && (
                    <span className="absolute bottom-0 right-1 text-[10px] font-tabular font-bold text-white">
                      {entry.amount}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-center text-amber-400/70">
          <ArrowLeftRight className="w-4 h-4" />
        </div>

        {/* My Offer (Window_MyTrade) */}
        <div
          ref={myDropRef}
          data-drop-zone="trade-my-panel"
          className="rpg-card p-2.5 space-y-2 border-emerald-500/30"
        >
          <div className="flex items-center justify-between">
            <span className="font-display font-bold text-emerald-300">
              {GameData.vocab.MyTrade || 'Sua Oferta'}
            </span>
            <div className="flex items-center gap-1.5 font-tabular">
              <span className="font-bold text-amber-300 flex items-center gap-1">
                <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={15} />
                {tradeData.myGold.toLocaleString('pt-BR')}
              </span>
              <button
                type="button"
                title="Adicionar Ouro"
                disabled={player.gold <= tradeData.myGold}
                onClick={() => setAmountModal({ amountType: AmountType.ADD_TRADE_GOLD })}
                className="rpg-btn px-1.5 py-0.5 text-[10px]"
              >
                <Plus className="w-3 h-3 text-emerald-300" />
              </button>
              <button
                type="button"
                title="Remover Ouro"
                disabled={tradeData.myGold <= 0}
                onClick={() => setAmountModal({ amountType: AmountType.REMOVE_TRADE_GOLD })}
                className="rpg-btn px-1.5 py-0.5 text-[10px]"
              >
                <Minus className="w-3 h-3 text-rose-300" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {Array.from({ length: maxTradeSlots }).map((_, idx) => {
              const entry = tradeData.myItems[idx];
              const obj = entry ? GameData.getItemObject(entry.kind, entry.id) : null;
              return (
                <button
                  key={`my_${idx}`}
                  type="button"
                  disabled={!obj}
                  onClick={() => {
                    if (obj) {
                      setAmountModal({ amountType: AmountType.REMOVE_TRADE_ITEM, item: obj });
                    }
                  }}
                  onPointerDown={(e) => {
                    if (e.button !== 0 || !obj) return;
                    const sx = e.clientX;
                    const sy = e.clientY;
                    const onMove = (mv: PointerEvent) => {
                      if (Math.hypot(mv.clientX - sx, mv.clientY - sy) > 6) {
                        setDragState({
                          dragType: MouseDragType.TRADE,
                          item: obj,
                          x: mv.clientX,
                          y: mv.clientY,
                        });
                        window.removeEventListener('pointermove', onMove);
                      }
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  onPointerEnter={(e) => {
                    if (obj) setTooltip({ item: obj, x: e.clientX, y: e.clientY });
                  }}
                  onPointerLeave={() => setTooltip(null)}
                  className="relative rpg-slot h-10 flex items-center justify-center"
                >
                  {obj && <GameIcon iconIndex={obj.icon_index} size={22} />}
                  {entry && entry.amount > 1 && (
                    <span className="absolute bottom-0 right-1 text-[10px] font-tabular font-bold text-white">
                      {entry.amount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Confirm Trade Button */}
        <button
          type="button"
          onClick={() => {
            AudioManager.playSystem('ok');
            NetworkClient.sendRaw(ClientPackets.request(RequestType.FINISH_TRADE));
          }}
          className="rpg-btn rpg-btn-gold w-full py-2 font-display text-xs"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{GameData.vocab.Accept || 'Confirmar Troca'}</span>
        </button>
      </div>
    </RpgWindow>
  );
};

// ============================================================================
// 4. Window_Teleport + Window_TeleportInfo
// ============================================================================
export const TeleportWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const player = useGameStore((s) => s.player);
  const teleportId = useGameStore((s) => s.teleportId);
  const selectedIndex = useGameStore((s) => s.selectedTeleportIndex);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const showErrorBanner = useGameStore((s) => s.showErrorBanner);

  if (!player) return null;

  const destinations = GameData.configs.TELEPORTS[teleportId] ?? [];
  const activeDest = destinations[selectedIndex] ?? destinations[0] ?? null;
  const activeMapName = activeDest
    ? GameData.mapInfos[String(activeDest.map_id)]?.name || `Mapa #${activeDest.map_id}`
    : '';
  const minimapUrl = activeDest
    ? GameData.resolveGraphic('Minimaps', String(activeDest.map_id))
    : null;

  const handleClose = () => {
    NetworkClient.sendRaw(ClientPackets.closeWindow());
    closeWindow('teleport');
  };

  return (
    <RpgWindow
      windowKey="teleport"
      title={GameData.vocab.Teleport || 'Portal de Teleporte'}
      width={440}
      initialX={Math.max(20, window.innerWidth / 2 - 220)}
      initialY={Math.max(40, window.innerHeight / 2 - 175)}
      zIndex={zIndex}
      onClose={handleClose}
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
        {/* Destination List */}
        <div className="sm:col-span-5 rpg-card p-2 space-y-1 max-h-[250px] overflow-y-auto rpg-scroll">
          {destinations.map((dest, idx) => {
            const mName =
              GameData.mapInfos[String(dest.map_id)]?.name || `Mapa #${dest.map_id}`;
            const isSel = idx === selectedIndex;
            return (
              <button
                key={`${dest.map_id}_${idx}`}
                type="button"
                onClick={() => {
                  AudioManager.playSystem('cursor');
                  useGameStore.setState({ selectedTeleportIndex: idx });
                }}
                className={`w-full text-left px-2.5 py-2 rounded flex items-center justify-between gap-2 transition-colors ${
                  isSel
                    ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold'
                    : 'hover:bg-slate-800/70 text-slate-300'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">{mName}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Destination Preview (Window_TeleportInfo) */}
        <div className="sm:col-span-7 rpg-card p-3 flex flex-col justify-between space-y-3">
          {activeDest ? (
            <>
              <div className="space-y-2">
                <div className="font-display font-bold text-amber-200 text-sm">
                  {activeMapName}
                </div>
                <div className="w-full aspect-[5/3] rounded overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
                  {minimapUrl ? (
                    <img
                      src={minimapUrl}
                      alt={activeMapName}
                      className="w-full h-full object-fill pixelated"
                    />
                  ) : (
                    <span className="text-slate-500 text-[11px]">
                      Coordenadas ({activeDest.x}, {activeDest.y})
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1 font-tabular">
                  <span className="text-slate-400 inline-flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-amber-400" />
                    Custo da Viagem:
                  </span>
                  <span
                    className={`font-extrabold ${
                      player.gold >= activeDest.gold ? 'text-amber-300' : 'text-rose-400'
                    }`}
                  >
                    {activeDest.gold > 0
                      ? `${activeDest.gold.toLocaleString('pt-BR')} ${GameData.currencyUnit()}`
                      : 'Grátis'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (player.gold < activeDest.gold) {
                    showErrorBanner(GameData.vocab.NotEnoughMoney || 'Ouro insuficiente!');
                    return;
                  }
                  AudioManager.playSystem('ok');
                  NetworkClient.sendRaw(ClientPackets.choiceTeleport(selectedIndex));
                  closeWindow('teleport');
                }}
                className="rpg-btn rpg-btn-gold w-full py-2 font-display"
              >
                <Navigation className="w-4 h-4" />
                <span>{GameData.vocab.Go || 'Viajar Agora'}</span>
              </button>
            </>
          ) : (
            <div className="m-auto text-slate-500">Nenhum destino configurado.</div>
          )}
        </div>
      </div>
    </RpgWindow>
  );
};
