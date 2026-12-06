import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AmountType, ChoiceType, ClientPackets, ItemKind } from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { GameData } from '../../data/gameData';
import { NetworkClient } from '../../network/networkClient';
import { useGameStore } from '../../state/gameStore';
import { FacePortrait, GameIcon } from '../common/RpgPrimitives';

// ============================================================================
// 1. Window_Choice (Confirmation & Incoming Player Requests)
// ============================================================================
export const ChoiceModal: React.FC = () => {
  const choiceModal = useGameStore((s) => s.choiceModal);
  const setChoiceModal = useGameStore((s) => s.setChoiceModal);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const isTyping = useGameStore((s) => s.isTyping);

  const handleYes = () => {
    if (!choiceModal) return;
    AudioManager.playSystem('ok');
    const { choiceType, extraIndex = 0, extraName = '' } = choiceModal;
    switch (choiceType) {
      case ChoiceType.REMOVE_FRIEND:
        NetworkClient.sendRaw(ClientPackets.removeFriend(extraIndex));
        break;
      case ChoiceType.REQUEST:
      case ChoiceType.FINISH_TRADE:
        NetworkClient.sendRaw(ClientPackets.acceptRequest());
        break;
      case ChoiceType.LEAVE_PARTY:
        NetworkClient.sendRaw(ClientPackets.leaveParty());
        break;
      case ChoiceType.LEAVE_GUILD:
        NetworkClient.sendRaw(ClientPackets.leaveGuild());
        closeWindow('guild');
        break;
      case ChoiceType.REMOVE_GUILD_MEMBER:
        NetworkClient.sendRaw(ClientPackets.removeGuildMember(extraName));
        break;
      case ChoiceType.CHANGE_GUILD_LEADER:
        NetworkClient.sendRaw(ClientPackets.guildLeader(extraName));
        break;
    }
    setChoiceModal(null);
  };

  const handleNo = () => {
    if (!choiceModal) return;
    AudioManager.playSystem('cancel');
    if (
      choiceModal.choiceType === ChoiceType.REQUEST ||
      choiceModal.choiceType === ChoiceType.FINISH_TRADE
    ) {
      NetworkClient.sendRaw(ClientPackets.declineRequest());
    }
    setChoiceModal(null);
  };

  useEffect(() => {
    if (!choiceModal || isTyping) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyS') handleYes();
      else if (e.code === 'KeyN') handleNo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choiceModal, isTyping]);

  if (!choiceModal) return null;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 p-4">
      <div className="rpg-window max-w-xs w-full p-4 text-center space-y-4 border-amber-400/70">
        <p className="text-xs sm:text-sm text-amber-100 font-medium leading-relaxed">
          {choiceModal.text}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleYes}
            className="rpg-btn rpg-btn-emerald px-5 py-1.5 text-xs"
          >
            {GameData.vocab.Yes || 'Sim'} (S)
          </button>
          <button
            type="button"
            onClick={handleNo}
            className="rpg-btn rpg-btn-crimson px-5 py-1.5 text-xs"
          >
            {GameData.vocab.No || 'Não'} (N)
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. Window_Amount (All 11 Stack / Gold Quantity Operations)
// ============================================================================
export const AmountModal: React.FC = () => {
  const amountModal = useGameStore((s) => s.amountModal);
  const player = useGameStore((s) => s.player);
  const bankData = useGameStore((s) => s.bankData);
  const tradeData = useGameStore((s) => s.tradeData);
  const shopData = useGameStore((s) => s.shopData);
  const drops = useGameStore((s) => s.drops);
  const setAmountModal = useGameStore((s) => s.setAmountModal);
  const showErrorBanner = useGameStore((s) => s.showErrorBanner);

  const [amount, setAmount] = useState<number>(1);

  const computeMaxAmount = (): number => {
    if (!amountModal || !player) return 1;
    const { amountType, item, shopIndex } = amountModal;
    const kind = item ? GameData.getKindOfItem(item) : ItemKind.ITEM;
    const invOwned = item
      ? kind === ItemKind.WEAPON
        ? player.weapons[item.id] ?? 0
        : kind === ItemKind.ARMOR
          ? player.armors[item.id] ?? 0
          : player.items[item.id] ?? 0
      : 0;
    const bankOwned = item
      ? kind === ItemKind.WEAPON
        ? bankData.weapons[item.id] ?? 0
        : kind === ItemKind.ARMOR
          ? bankData.armors[item.id] ?? 0
          : bankData.items[item.id] ?? 0
      : 0;
    const tradeOwned = item
      ? tradeData.myItems.find((e) => e.kind === kind && e.id === item.id)?.amount ?? 0
      : 0;
    const maxItemStack = GameData.configs.MAX_ITEMS || 99;

    switch (amountType) {
      case AmountType.BUY_ITEM: {
        if (!item) return 1;
        const good = shopIndex !== undefined ? shopData?.goods[shopIndex] : undefined;
        const unitPrice = good && good[2] === 1 ? good[3] : item.price;
        const byGold = unitPrice > 0 ? Math.floor(player.gold / unitPrice) : maxItemStack;
        return Math.max(1, Math.min(maxItemStack - invOwned, byGold));
      }
      case AmountType.SELL_ITEM:
      case AmountType.DROP_ITEM:
        return Math.max(1, invOwned);
      case AmountType.ADD_TRADE_ITEM:
        return Math.max(1, invOwned - tradeOwned);
      case AmountType.REMOVE_TRADE_ITEM:
        return Math.max(1, tradeOwned);
      case AmountType.DEPOSIT_ITEM:
        return Math.max(1, Math.min(invOwned, maxItemStack - bankOwned));
      case AmountType.WITHDRAW_ITEM:
        return Math.max(1, Math.min(bankOwned, maxItemStack - invOwned));
      case AmountType.ADD_TRADE_GOLD:
        return Math.max(1, player.gold - tradeData.myGold);
      case AmountType.REMOVE_TRADE_GOLD:
        return Math.max(1, tradeData.myGold);
      case AmountType.DEPOSIT_GOLD:
        return Math.max(1, player.gold);
      case AmountType.WITHDRAW_GOLD:
        return Math.max(1, bankData.gold);
      default:
        return 1;
    }
  };

  useEffect(() => {
    setAmount(1);
  }, [amountModal]);

  if (!amountModal || !player) return null;

  const maxAvailable = computeMaxAmount();

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Math.min(maxAvailable, Math.floor(amount)));
    const { amountType, item, shopIndex = 0 } = amountModal;
    const kind = item ? GameData.getKindOfItem(item) : ItemKind.ITEM;

    switch (amountType) {
      case AmountType.BUY_ITEM: {
        if (!item) break;
        const good = shopData?.goods[shopIndex];
        const unitPrice = good && good[2] === 1 ? good[3] : item.price;
        if (player.gold < unitPrice * qty) {
          showErrorBanner(GameData.vocab.NotEnoughMoney);
          setAmountModal(null);
          return;
        }
        AudioManager.playSystem('shop');
        NetworkClient.sendRaw(ClientPackets.buyItem(shopIndex, qty));
        break;
      }
      case AmountType.SELL_ITEM: {
        if (!item) break;
        AudioManager.playSystem('shop');
        NetworkClient.sendRaw(ClientPackets.sellItem(item.id, kind, qty));
        break;
      }
      case AmountType.DROP_ITEM: {
        if (!item) break;
        if (drops.length >= GameData.configs.MAX_MAP_DROPS) {
          showErrorBanner(GameData.vocab.FullDrops);
          setAmountModal(null);
          return;
        }
        if (GameData.isSoulbound(item)) {
          showErrorBanner(GameData.vocab.SoulboundItem);
          setAmountModal(null);
          return;
        }
        AudioManager.playSystem('ok');
        NetworkClient.sendRaw(ClientPackets.addDrop(item.id, kind, qty));
        break;
      }
      case AmountType.ADD_TRADE_ITEM:
        if (item) NetworkClient.sendRaw(ClientPackets.tradeItem(item.id, kind, qty));
        break;
      case AmountType.REMOVE_TRADE_ITEM:
        if (item) NetworkClient.sendRaw(ClientPackets.tradeItem(item.id, kind, -qty));
        break;
      case AmountType.ADD_TRADE_GOLD:
        NetworkClient.sendRaw(ClientPackets.tradeGold(qty));
        break;
      case AmountType.REMOVE_TRADE_GOLD:
        NetworkClient.sendRaw(ClientPackets.tradeGold(-qty));
        break;
      case AmountType.DEPOSIT_ITEM:
        if (item) NetworkClient.sendRaw(ClientPackets.bankItem(item.id, kind, qty));
        break;
      case AmountType.WITHDRAW_ITEM:
        if (item) NetworkClient.sendRaw(ClientPackets.bankItem(item.id, kind, -qty));
        break;
      case AmountType.DEPOSIT_GOLD:
        NetworkClient.sendRaw(ClientPackets.bankGold(qty));
        break;
      case AmountType.WITHDRAW_GOLD:
        NetworkClient.sendRaw(ClientPackets.bankGold(-qty));
        break;
    }

    setAmountModal(null);
  };

  return (
    <div className="fixed inset-0 z-[78] flex items-center justify-center bg-black/65 p-4">
      <form
        onSubmit={handleConfirm}
        className="rpg-window max-w-xs w-full p-4 space-y-3 text-xs border-amber-400/70"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <span className="font-display font-bold text-amber-200">
            {GameData.vocab.Amount || 'Quantidade'}
          </span>
          {amountModal.item && (
            <span className="inline-flex items-center gap-1.5 text-slate-200 truncate max-w-[165px]">
              <GameIcon iconIndex={amountModal.item.icon_index} size={18} />
              <span className="truncate">{amountModal.item.name}</span>
            </span>
          )}
        </div>

        <input
          type="number"
          min={1}
          max={maxAvailable}
          value={amount}
          onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 1))}
          className="rpg-input w-full text-center font-tabular text-base font-bold"
          autoFocus
        />

        {maxAvailable > 1 && (
          <input
            type="range"
            min={1}
            max={maxAvailable}
            value={Math.min(maxAvailable, amount)}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer"
          />
        )}

        {/* Quick Preset Chips for Fast Mobile & PC Entry */}
        <div className="grid grid-cols-4 gap-1.5 font-tabular">
          {[1, 10, 50, maxAvailable].map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setAmount(Math.min(maxAvailable, preset))}
              className="rpg-btn py-1 text-[11px]"
            >
              {idx === 3 ? `Máx (${maxAvailable})` : preset}
            </button>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              AudioManager.playSystem('cancel');
              setAmountModal(null);
            }}
            className="rpg-btn px-4 py-1.5"
          >
            {GameData.vocab.Cancel}
          </button>
          <button type="submit" className="rpg-btn rpg-btn-gold px-5 py-1.5 font-display">
            {GameData.vocab.Ok}
          </button>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// 3. Window_Message + ChoiceList + NumberInput + KeyItem + ScrollText
// ============================================================================
function renderFormattedRpgText(
  line: string,
  playerName: string,
  variables: number[],
): { nodes: React.ReactNode[]; showGoldBox: boolean } {
  let showGoldBox = false;
  let cleaned = line
    .replace(/\\[.|!><^]/g, '')
    .replace(/\\g/gi, () => {
      showGoldBox = true;
      return '';
    })
    .replace(/\\v\[(\d+)\]/gi, (_, id) => String(variables[Number(id)] ?? 0))
    .replace(/\\n\[(\d+)\]/gi, (_, id) => {
      const n = Number(id);
      return n === 1 ? playerName : GameData.actors[n]?.name ?? playerName;
    });

  const parts = cleaned.split(/(\\c\[\d+\])/gi);
  let curColor = GameData.textColor(0);
  const nodes: React.ReactNode[] = [];

  parts.forEach((seg, idx) => {
    const m = seg.match(/^\\c\[(\d+)\]$/i);
    if (m) {
      curColor = GameData.textColor(Number(m[1]));
    } else if (seg) {
      nodes.push(
        <span key={idx} style={{ color: curColor }}>
          {seg}
        </span>,
      );
    }
  });

  return { nodes, showGoldBox };
}

export const EventMessageOverlay: React.FC = () => {
  const eventMessage = useGameStore((s) => s.eventMessage);
  const player = useGameStore((s) => s.player);
  const [numVal, setNumVal] = useState<string>('0');

  useEffect(() => {
    setNumVal('0');
  }, [eventMessage]);

  useEffect(() => {
    if (!eventMessage) return;
    const hasInteractiveInput =
      eventMessage.choices.length > 0 ||
      eventMessage.numInputDigits > 0 ||
      eventMessage.itemChoiceVarId > 0;

    const onKey = (e: KeyboardEvent) => {
      if (!hasInteractiveInput && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        AudioManager.playSystem('ok');
        useGameStore.setState({ eventMessage: null });
        NetworkClient.sendRaw(ClientPackets.nextEventCommand());
      } else if (
        eventMessage.choices.length > 0 &&
        eventMessage.cancelType > 0 &&
        e.key === 'Escape'
      ) {
        e.preventDefault();
        AudioManager.playSystem('cancel');
        useGameStore.setState({ eventMessage: null });
        NetworkClient.sendRaw(ClientPackets.choice(eventMessage.cancelType - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [eventMessage]);

  if (!eventMessage || !player) return null;

  const posClass =
    eventMessage.position === 0
      ? 'items-start pt-8'
      : eventMessage.position === 1
        ? 'items-center'
        : 'items-end pb-8';

  const bgStyleClass =
    eventMessage.background === 2
      ? 'bg-slate-950/45 backdrop-blur-sm border border-amber-500/20 rounded-xl'
      : eventMessage.background === 1
        ? 'bg-gradient-to-r from-transparent via-slate-950/90 to-transparent border-y border-amber-500/35'
        : 'rpg-window';

  const parsedLines = eventMessage.texts.map((t) =>
    renderFormattedRpgText(t, player.name, player.variables),
  );
  const showGold = parsedLines.some((p) => p.showGoldBox);

  const keyItems = Object.entries(player.items)
    .filter(([idStr, qty]) => qty > 0 && GameData.items[Number(idStr)]?.itype_id === 2)
    .map(([idStr, qty]) => ({ item: GameData.items[Number(idStr)]!, qty }));

  const hasInteractive =
    eventMessage.choices.length > 0 ||
    eventMessage.numInputDigits > 0 ||
    eventMessage.itemChoiceVarId > 0;

  return (
    <div className={`fixed inset-0 z-[70] flex justify-center px-4 ${posClass} bg-black/30`}>
      <div className="w-full max-w-2xl space-y-2">
        {/* Optional Gold Box (\g) */}
        {showGold && (
          <div className="flex justify-end">
            <div className="rpg-window px-3 py-1.5 inline-flex items-center gap-1.5 font-tabular text-xs font-bold text-amber-300">
              <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={16} />
              {player.gold.toLocaleString('pt-BR')} {GameData.currencyUnit()}
            </div>
          </div>
        )}

        {/* Choice List (Code 102) */}
        {eventMessage.choices.length > 0 && (
          <div className="flex justify-end">
            <div className="rpg-window p-2 w-60 space-y-1">
              {eventMessage.choices.map((ch, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    AudioManager.playSystem('ok');
                    useGameStore.setState({ eventMessage: null });
                    NetworkClient.sendRaw(ClientPackets.choice(idx));
                  }}
                  className="rpg-btn w-full justify-between px-3 py-1.5 text-xs"
                >
                  <span>{ch}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-amber-400" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Number Input (Code 103) */}
        {eventMessage.numInputDigits > 0 && (
          <div className="flex justify-end">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                AudioManager.playSystem('ok');
                useGameStore.setState({ eventMessage: null });
                NetworkClient.sendRaw(ClientPackets.choice(Number(numVal) || 0));
              }}
              className="rpg-window p-3 flex items-center gap-2"
            >
              <input
                type="number"
                min={0}
                max={Math.pow(10, eventMessage.numInputDigits) - 1}
                value={numVal}
                onChange={(e) => setNumVal(e.target.value)}
                className="rpg-input w-32 font-tabular text-center font-bold"
                autoFocus
              />
              <button type="submit" className="rpg-btn rpg-btn-gold px-4 py-1.5 text-xs">
                {GameData.vocab.Ok}
              </button>
            </form>
          </div>
        )}

        {/* Key Item Selection (Code 104) */}
        {eventMessage.itemChoiceVarId > 0 && (
          <div className="rpg-window p-3 space-y-2">
            <div className="text-xs font-display font-bold text-amber-200">
              Selecione um Item Importante:
            </div>
            {keyItems.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">
                Você não possui itens importantes no momento.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto rpg-scroll">
                {keyItems.map(({ item, qty }) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      AudioManager.playSystem('ok');
                      useGameStore.setState({ eventMessage: null });
                      NetworkClient.sendRaw(ClientPackets.choice(item.id));
                    }}
                    className="rpg-btn justify-start px-2.5 py-1.5 text-xs"
                  >
                    <GameIcon iconIndex={item.icon_index} size={20} />
                    <span className="truncate">{item.name}</span>
                    <span className="ml-auto font-tabular text-amber-300">x{qty}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  AudioManager.playSystem('cancel');
                  useGameStore.setState({ eventMessage: null });
                  NetworkClient.sendRaw(ClientPackets.choice(0));
                }}
                className="rpg-btn px-3 py-1 text-xs"
              >
                {GameData.vocab.Cancel}
              </button>
            </div>
          </div>
        )}

        {/* Main Dialogue Window */}
        {eventMessage.texts.length > 0 && (
          <div className={`${bgStyleClass} p-4 flex items-center gap-4`}>
            {eventMessage.faceName && (
              <div className="rounded-lg overflow-hidden border border-amber-400/50 bg-slate-950 shrink-0">
                <FacePortrait
                  faceName={eventMessage.faceName}
                  faceIndex={eventMessage.faceIndex}
                  size={84}
                />
              </div>
            )}

            <div className="flex-1 min-w-0 space-y-1 text-sm leading-relaxed">
              {parsedLines.map((pl, idx) => (
                <div key={idx} className="min-h-[1.35rem]">
                  {pl.nodes}
                </div>
              ))}
            </div>

            {!hasInteractive && (
              <button
                type="button"
                onClick={() => {
                  AudioManager.playSystem('ok');
                  useGameStore.setState({ eventMessage: null });
                  NetworkClient.sendRaw(ClientPackets.nextEventCommand());
                }}
                className="rpg-btn rpg-btn-gold px-4 py-2 text-xs font-display self-end shrink-0"
              >
                Continuar
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 4. Map Scene Alert Modal (Window_Alert during active gameplay)
// ============================================================================
export const MapAlertModal: React.FC = () => {
  const alertModal = useGameStore((s) => s.alertModal);
  const showAlert = useGameStore((s) => s.showAlert);

  if (!alertModal) return null;

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/65 p-4">
      <div className="rpg-window max-w-sm w-full p-5 text-center space-y-4">
        <h3 className="font-display text-base font-bold text-amber-300">
          {GameData.vocab.Alert}
        </h3>
        <p className="text-sm text-slate-200 leading-relaxed">{alertModal}</p>
        <button
          type="button"
          onClick={() => {
            AudioManager.playSystem('ok');
            showAlert(null);
          }}
          className="rpg-btn rpg-btn-gold px-8 py-2 text-sm"
        >
          {GameData.vocab.Ok}
        </button>
      </div>
    </div>
  );
};
