import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AmountType, Group, MouseDragType } from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { EQUIP_SLOT_NAMES_PT, GameData, GUILD_FLAG_COLORS } from '../../data/gameData';
import type { AnyGameItem, RpgArmor, RpgSkill, RpgState, RpgWeapon } from '../../data/types';
import {
  computePlayerTotalParam,
  useGameStore,
  WindowKey,
} from '../../state/gameStore';

// ============================================================================
// 1. Pixel-Perfect 24x24 IconSet Cutter
// ============================================================================
export const GameIcon: React.FC<{
  iconIndex: number;
  size?: number;
  className?: string;
}> = ({ iconIndex, size = 24, className = '' }) => {
  const url = GameData.resolveGraphic('System', 'IconSet');
  if (!url || iconIndex < 0) return <span style={{ width: size, height: size }} className="inline-block" />;
  const sx = (iconIndex % 16) * 24;
  const sy = Math.floor(iconIndex / 16) * 24;
  const scale = size / 24;
  return (
    <span
      className={`inline-block shrink-0 overflow-hidden pixelated ${className}`}
      style={{ width: size, height: size }}
    >
      <span
        className="block pixelated"
        style={{
          width: 24,
          height: 24,
          backgroundImage: `url("${url}")`,
          backgroundPosition: `-${sx}px -${sy}px`,
          backgroundRepeat: 'no-repeat',
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top left',
        }}
      />
    </span>
  );
};

// ============================================================================
// 2. Pixel-Perfect 96x96 Face Portrait Cutter
// ============================================================================
export const FacePortrait: React.FC<{
  faceName: string;
  faceIndex: number;
  size?: number;
  className?: string;
}> = ({ faceName, faceIndex, size = 72, className = '' }) => {
  const url = GameData.resolveGraphic('Faces', faceName);
  if (!url || !faceName) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center bg-slate-900/80 text-xs text-amber-300/60 font-display ${className}`}
      >
        VXA
      </div>
    );
  }
  const sx = (faceIndex % 4) * 96;
  const sy = Math.floor(faceIndex / 4) * 96;
  const scale = size / 96;
  return (
    <div
      className={`overflow-hidden shrink-0 pixelated ${className}`}
      style={{ width: size, height: size }}
    >
      <div
        className="pixelated"
        style={{
          width: 96,
          height: 96,
          backgroundImage: `url("${url}")`,
          backgroundPosition: `-${sx}px -${sy}px`,
          backgroundRepeat: 'no-repeat',
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      />
    </div>
  );
};

// ============================================================================
// 3. Animated Character + 9-Slot Paperdoll Canvas Preview
// ============================================================================
const imgMemo = new Map<string, HTMLImageElement>();
function getCachedImg(url: string | null, onLoad: () => void): HTMLImageElement | null {
  if (!url) return null;
  const hit = imgMemo.get(url);
  if (hit && hit.complete) return hit;
  if (!hit) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = onLoad;
    img.src = url;
    imgMemo.set(url, img);
  }
  return null;
}

export const CharacterPreviewCanvas: React.FC<{
  characterName: string;
  characterIndex: number;
  sex?: number;
  equips?: number[];
  animate?: boolean;
  scale?: number;
  className?: string;
}> = ({
  characterName,
  characterIndex,
  sex = 0,
  equips = [],
  animate = true,
  scale = 2,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    let frame = 0;
    let timer: number | undefined;
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      const seq = [0, 1, 2, 1];
      const pat = animate ? seq[frame % 4] : 1;

      const charUrl = GameData.resolveGraphic('Characters', characterName);
      const charImg = getCachedImg(charUrl, () => setTick((t) => t + 1));
      if (charImg && charImg.width > 0) {
        const isBig = characterName.includes('$');
        const cw = isBig ? Math.floor(charImg.width / 3) : Math.floor(charImg.width / 12);
        const ch = isBig ? Math.floor(charImg.height / 4) : Math.floor(charImg.height / 8);
        const sx = ((isBig ? 0 : (characterIndex % 4) * 3) + pat) * cw;
        const sy = (isBig ? 0 : Math.floor(characterIndex / 4) * 4) * ch;
        const dw = cw * scale;
        const dh = ch * scale;
        const dx = Math.round((canvas.width - dw) / 2);
        const dy = Math.round(canvas.height - dh - 4);

        // Soft shadow oval
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(canvas.width / 2, canvas.height - 6, 12 * scale * 0.5, 4 * scale * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.drawImage(charImg, sx, sy, cw, ch, dx, dy, dw, dh);

        // 9-slot Paperdolls (front direction = PAPERDOLL_DOWN_DIR)
        const order = GameData.configs?.PAPERDOLL_DOWN_DIR ?? [3, 5, 2, 7, 6, 8, 1, 0, 4];
        for (const slotId of order) {
          const eqId = equips[slotId] ?? 0;
          if (!eqId) continue;
          const eqObj = slotId === 0 ? GameData.weapons[eqId] : GameData.armors[eqId];
          const pdName = eqObj?.vxaos?.paperdollName;
          if (!pdName) continue;
          const pdUrl = GameData.resolvePaperdoll(pdName, sex);
          const pdImg = getCachedImg(pdUrl, () => setTick((t) => t + 1));
          if (!pdImg || pdImg.width === 0) continue;
          const isPdBig = pdName.includes('$');
          const pw = isPdBig ? Math.floor(pdImg.width / 3) : Math.floor(pdImg.width / 12);
          const ph = isPdBig ? Math.floor(pdImg.height / 4) : Math.floor(pdImg.height / 8);
          const pdIdx = eqObj?.vxaos?.paperdollIndex ?? 0;
          const psx = ((isPdBig ? 0 : (pdIdx % 4) * 3) + pat) * pw;
          const psy = (isPdBig ? 0 : Math.floor(pdIdx / 4) * 4) * ph;
          ctx.drawImage(
            pdImg,
            psx,
            psy,
            pw,
            ph,
            Math.round((canvas.width - pw * scale) / 2),
            Math.round(canvas.height - ph * scale - 4),
            pw * scale,
            ph * scale,
          );
        }
      }
    };

    draw();
    if (animate) {
      timer = window.setInterval(() => {
        frame++;
        draw();
      }, 210);
    }
    return () => {
      if (timer) window.clearInterval(timer);
    };
  }, [characterName, characterIndex, sex, equips, animate, scale]);

  return (
    <canvas
      ref={canvasRef}
      width={Math.round(48 * scale)}
      height={Math.round(52 * scale)}
      className={`pixelated ${className}`}
    />
  );
};

// ============================================================================
// 4. Guild 8x8 Pixel Emblem Renderer
// ============================================================================
export const GuildEmblemCanvas: React.FC<{
  flag: number[];
  pixelSize?: number;
  className?: string;
}> = ({ flag, pixelSize = 5, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 64; i++) {
      const colorId = flag[i] ?? 255;
      const x = (i % 8) * pixelSize;
      const y = Math.floor(i / 8) * pixelSize;
      if (colorId < 16) {
        ctx.fillStyle = GUILD_FLAG_COLORS[colorId] ?? '#fbbf24';
        ctx.fillRect(x, y, pixelSize, pixelSize);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, y, pixelSize, pixelSize);
      }
    }
  }, [flag, pixelSize]);

  return (
    <canvas
      ref={canvasRef}
      width={8 * pixelSize}
      height={8 * pixelSize}
      className={`pixelated rounded border border-amber-500/40 bg-slate-950/90 ${className}`}
    />
  );
};

// ============================================================================
// 5. Draggable & Mobile-Responsive Ornate RPG Window
// ============================================================================
export const RpgWindow: React.FC<{
  windowKey?: WindowKey;
  title: string;
  subtitle?: string;
  initialX?: number;
  initialY?: number;
  width?: number | string;
  onClose?: () => void;
  zIndex?: number;
  className?: string;
  children: React.ReactNode;
}> = ({
  windowKey,
  title,
  subtitle,
  initialX = 120,
  initialY = 90,
  width = 360,
  onClose,
  zIndex = 30,
  className = '',
  children,
}) => {
  const focusWindow = useGameStore((s) => s.focusWindow);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: initialX, y: initialY };
    const maxW = typeof width === 'number' ? width : 360;
    return {
      x: Math.max(8, Math.min(window.innerWidth - maxW - 8, initialX)),
      y: Math.max(8, Math.min(window.innerHeight - 180, initialY)),
    };
  });
  const dragOffset = useRef<{ dx: number; dy: number } | null>(null);

  const isCompactViewport =
    typeof window !== 'undefined' && (window.innerWidth < 860 || window.innerHeight < 520);

  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isCompactViewport) return;
    if ((e.target as HTMLElement).closest('button')) return;
    if (windowKey) focusWindow(windowKey);
    dragOffset.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOffset.current) return;
    const maxW = typeof width === 'number' ? width : 340;
    const nx = Math.max(4, Math.min(window.innerWidth - Math.min(maxW, 240), e.clientX - dragOffset.current.dx));
    const ny = Math.max(4, Math.min(window.innerHeight - 48, e.clientY - dragOffset.current.dy));
    setPos({ x: nx, y: ny });
  };

  const onHeaderPointerUp = () => {
    dragOffset.current = null;
  };

  return (
    <div
      onPointerDown={() => {
        if (windowKey) focusWindow(windowKey);
      }}
      style={
        isCompactViewport
          ? {
              zIndex,
              width: typeof width === 'number' ? `min(94dvw, ${width}px)` : width,
              maxHeight: '88dvh',
            }
          : {
              left: pos.x,
              top: pos.y,
              width,
              zIndex,
              maxWidth: '95dvw',
              maxHeight: '90dvh',
            }
      }
      className={`${
        isCompactViewport
          ? 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2'
          : 'fixed'
      } rpg-window flex flex-col overflow-hidden text-slate-100 ${className}`}
    >
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
        className={`rpg-window-header flex items-center justify-between px-3.5 py-2 ${
          isCompactViewport ? '' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rotate-45 bg-amber-400 shadow-[0_0_6px_#fbbf24] shrink-0" />
          <h3 className="font-display text-xs sm:text-sm font-bold text-amber-200 truncate">
            {title}
          </h3>
          {subtitle && (
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-300 font-tabular">
              {subtitle}
            </span>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              AudioManager.playSystem('cancel');
              onClose();
            }}
            aria-label="Fechar janela"
            className="rounded p-1 text-slate-300 hover:bg-red-500/20 hover:text-red-300 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto rpg-scroll p-3">{children}</div>
    </div>
  );
};

// ============================================================================
// 6. Rich Item / Equip / Skill / State Comparative Tooltip (Sprite_Desc)
// ============================================================================
export const ItemTooltipOverlay: React.FC = () => {
  const tooltip = useGameStore((s) => s.tooltip);
  const player = useGameStore((s) => s.player);
  const openWindows = useGameStore((s) => s.openWindows);

  if (!tooltip || !player) return null;
  const { item, x, y, context, shopPrice } = tooltip;

  const isAdmin = player.group === Group.ADMIN;
  const myLevel = GameData.levelFromExp(player.classId, player.exp);
  const isShopOpen = openWindows.includes('shop');

  const isWeapon = item.kindTag === 'weapon';
  const isArmor = item.kindTag === 'armor';
  const isItem = item.kindTag === 'item';
  const isSkill = item.kindTag === 'skill';

  const left = Math.min(window.innerWidth - 268, x + 16);
  const top = Math.min(window.innerHeight - 280, Math.max(8, y + 12));

  let titleColor = 'text-sky-300';
  if (isItem && GameData.isKeyItem(item as AnyGameItem)) titleColor = 'text-amber-300';
  else if ((isWeapon || isArmor) && (item as RpgWeapon | RpgArmor).vxaos?.vip) titleColor = 'text-purple-300';
  else if (isSkill) titleColor = 'text-emerald-300';

  const statsObj = {
    mhp: computePlayerTotalParam(player, 0),
    mmp: computePlayerTotalParam(player, 1),
    atk: computePlayerTotalParam(player, 2),
    def: computePlayerTotalParam(player, 3),
    mat: computePlayerTotalParam(player, 4),
    mdf: computePlayerTotalParam(player, 5),
    agi: computePlayerTotalParam(player, 6),
    luk: computePlayerTotalParam(player, 7),
    hp: player.hp,
    mp: player.mp,
    level: myLevel,
  };

  return (
    <div
      style={{ left, top, width: 256 }}
      className="pointer-events-none fixed z-[90] rpg-window p-3 text-xs shadow-2xl border-amber-400/60"
    >
      <div className="flex items-center gap-2.5 border-b border-slate-700/70 pb-2 mb-2">
        <div className="rpg-slot p-1">
          <GameIcon iconIndex={item.icon_index} size={24} />
        </div>
        <div className="min-w-0 flex-1">
          <div className={`font-bold leading-tight ${titleColor}`}>
            {item.name}
            {isAdmin && <span className="ml-1 text-[10px] text-slate-400">#{item.id}</span>}
          </div>
          {isWeapon && (
            <div className="text-[10px] text-amber-200/80">
              {(item as RpgWeapon).vxaos.twoHanded ? GameData.vocab.TwoHanded : GameData.vocab.OneHanded}
            </div>
          )}
          {isArmor && (
            <div className="text-[10px] text-amber-200/80">
              {EQUIP_SLOT_NAMES_PT[(item as RpgArmor).etype_id] ?? 'Protetor'}
            </div>
          )}
          {isSkill && <div className="text-[10px] text-emerald-300/80">Habilidade</div>}
        </div>
      </div>

      {item.description && (
        <p className="text-slate-300/90 leading-relaxed mb-2.5 text-[11px]">
          {item.description.replace(/\n+/g, ' ')}
        </p>
      )}

      {/* Skill Details */}
      {isSkill && (() => {
        const sk = item as RpgSkill;
        const baseDmg = GameData.evalSkillBaseDamage(sk, statsObj, player.variables);
        return (
          <div className="space-y-1 border-t border-slate-800 pt-2 font-tabular">
            {baseDmg > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-400">{GameData.vocab.BaseDamage}</span>
                <span className="text-rose-300 font-bold">{baseDmg.toLocaleString('pt-BR')}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400">{GameData.vocab.MPCost}</span>
              <span className="text-sky-300 font-bold">{sk.mp_cost}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{GameData.vocab.Hit}</span>
              <span className="text-slate-200">{sk.success_rate}%</span>
            </div>
            {sk.vxaos.range > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-400">Alcance:</span>
                <span className="text-amber-300">{sk.vxaos.range} tiles</span>
              </div>
            )}
            {sk.vxaos.aoe > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-400">Área (AOE):</span>
                <span className="text-orange-300">{sk.vxaos.aoe} tiles</span>
              </div>
            )}
          </div>
        );
      })()}

      {/* Consumable / Normal Item Details */}
      {isItem && (() => {
        const it = item as AnyGameItem & { consumable: boolean };
        return (
          <div className="space-y-1 border-t border-slate-800 pt-2">
            <div className="flex justify-between">
              <span className="text-slate-400">{GameData.vocab.Consumable}</span>
              <span className="text-slate-200">{it.consumable ? GameData.vocab.Yes : GameData.vocab.No}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{GameData.vocab.ItemType}</span>
              <span className="text-slate-200">
                {GameData.isKeyItem(it) ? 'Importante' : GameData.vocab.Normal}
              </span>
            </div>
            {it.vxaos.level > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-400">Nível mín.:</span>
                <span className={myLevel < it.vxaos.level ? 'text-red-400 font-bold' : 'text-slate-200'}>
                  {it.vxaos.level}
                </span>
              </div>
            )}
            {it.vxaos.soulbound && (
              <div className="text-emerald-400 font-semibold pt-0.5">{GameData.vocab.Soulbound}</div>
            )}
          </div>
        );
      })()}

      {/* Weapon & Armor Stats + Live Comparison */}
      {(isWeapon || isArmor) && (() => {
        const eq = item as RpgWeapon | RpgArmor;
        const equippedId = player.equips[eq.etype_id] ?? 0;
        const currentEquipped =
          equippedId > 0
            ? eq.etype_id === 0
              ? GameData.weapons[equippedId]
              : GameData.armors[equippedId]
            : null;
        const paramIndices = isWeapon ? [2, 3, 4, 5, 6, 7] : [0, 1, 3, 4, 5, 7];
        const canClassEquip = GameData.isEquippableByClass(player.classId, eq);

        return (
          <div className="space-y-1.5 border-t border-slate-800 pt-2">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-tabular text-[11px]">
              {paramIndices.map((pid) => {
                const val = eq.params[pid] ?? 0;
                const curVal = currentEquipped?.params[pid] ?? 0;
                const diff = context !== 'equip' ? val - curVal : 0;
                if (val === 0 && diff === 0) return null;
                return (
                  <div key={pid} className="flex items-center justify-between">
                    <span className="text-slate-400">{GameData.paramName(pid).slice(0, 4)}:</span>
                    <span>
                      <span className="text-slate-100 font-semibold">{val}</span>
                      {diff !== 0 && (
                        <span className={`ml-1 ${diff > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          ({diff > 0 ? `+${diff}` : diff})
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-1 space-y-0.5 text-[11px] border-t border-slate-800/80">
              {eq.vxaos.level > 0 && (
                <div className={myLevel < eq.vxaos.level ? 'text-rose-400 font-semibold' : 'text-slate-300'}>
                  Nível exigido: {eq.vxaos.level}
                </div>
              )}
              {eq.kindTag === 'armor' && eq.vxaos.sex < 2 && (
                <div className={player.sex !== eq.vxaos.sex ? 'text-rose-400' : 'text-slate-300'}>
                  Sexo: {eq.vxaos.sex === 0 ? GameData.vocab.Male : GameData.vocab.Female}
                </div>
              )}
              {eq.vxaos.vip && <div className="text-purple-300 font-semibold">Exclusivo VIP</div>}
              <div className={canClassEquip ? 'text-emerald-400' : 'text-rose-400'}>
                {canClassEquip ? GameData.vocab.Equipable : GameData.vocab.NotEquipable}{' '}
                {GameData.classes[player.classId]?.name}
              </div>
              {eq.vxaos.soulbound && (
                <div className="text-amber-300 font-semibold">{GameData.vocab.Soulbound}</div>
              )}
            </div>
          </div>
        );
      })()}

      {/* State Tooltip */}
      {item.kindTag === 'state' && (
        <div className="text-[11px] text-amber-200/80">Estado ativo (#{(item as RpgState).id})</div>
      )}

      {/* Shop Buy / Sell Price Footer */}
      {isShopOpen && 'price' in item && (
        <div className="mt-2 pt-1.5 border-t border-amber-500/30 flex items-center justify-between font-tabular">
          <span className="text-slate-400">{context === 'shopBuy' ? 'Preço:' : 'Venda:'}</span>
          <span className="text-amber-300 font-bold flex items-center gap-1">
            <GameIcon iconIndex={GameData.configs.GOLD_ICON} size={16} />
            {(context === 'shopBuy'
              ? (shopPrice ?? item.price)
              : Math.floor(item.price / 2)
            ).toLocaleString('pt-BR')}
          </span>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 7. Pointer Drag-and-Drop Ghost + Drop-to-Ground Handler
// ============================================================================
export const DragGhostOverlay: React.FC = () => {
  const dragState = useGameStore((s) => s.dragState);
  const setDragState = useGameStore((s) => s.setDragState);
  const setAmountModal = useGameStore((s) => s.setAmountModal);

  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      useGameStore.setState((s) =>
        s.dragState ? { dragState: { ...s.dragState, x: e.clientX, y: e.clientY } } : s,
      );
    };
    const onUp = (e: PointerEvent) => {
      const cur = useGameStore.getState().dragState;
      setDragState(null);
      if (!cur) return;

      // Check if dropped onto a marked drop-zone element
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const dropZone = el?.closest('[data-drop-zone]') as HTMLElement | null;
      if (dropZone) {
        dropZone.dispatchEvent(
          new CustomEvent('vxa-item-drop', {
            bubbles: true,
            detail: cur,
          }),
        );
        return;
      }

      // If dragged from Inventory onto open map canvas (outside any rpg-window), prompt DROP_ITEM!
      const overWindow = el?.closest('.rpg-window');
      if (!overWindow && cur.dragType === MouseDragType.ITEM && cur.item.kindTag !== 'skill') {
        const gameItem = cur.item as AnyGameItem;
        const p = useGameStore.getState().player;
        const kind = GameData.getKindOfItem(gameItem);
        const owned =
          kind === 2
            ? p?.weapons[gameItem.id] ?? 0
            : kind === 3
              ? p?.armors[gameItem.id] ?? 0
              : p?.items[gameItem.id] ?? 0;
        if (owned === 1) {
          if (GameData.isSoulbound(gameItem)) {
            useGameStore.getState().showErrorBanner(GameData.vocab.SoulboundItem);
          } else {
            // Confirm or drop 1 directly via AmountModal prefilled
            setAmountModal({ amountType: AmountType.DROP_ITEM, item: gameItem });
          }
        } else if (owned > 1) {
          setAmountModal({ amountType: AmountType.DROP_ITEM, item: gameItem });
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [Boolean(dragState), setDragState, setAmountModal]);

  if (!dragState) return null;

  return (
    <div
      style={{ left: dragState.x - 16, top: dragState.y - 16 }}
      className="pointer-events-none fixed z-[100] rpg-slot p-1.5 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.5)] scale-110"
    >
      <GameIcon iconIndex={dragState.item.icon_index} size={26} />
    </div>
  );
};
