import React from 'react';
import { GameData } from '../../data/gameData';
import { GameWorldCanvas } from '../../engine/GameWorldCanvas';
import { useGameStore, WindowKey } from '../../state/gameStore';
import { DragGhostOverlay, ItemTooltipOverlay } from '../common/RpgPrimitives';
import { ChatWindow } from '../hud/ChatWindow';
import { MapHUD } from '../hud/MapHUD';
import { MobileControls } from '../hud/MobileControls';
import { AdminPanelWindow } from '../windows/AdminPanelWindow';
import { SkillsWindow, StatusWindow } from '../windows/CharacterWindows';
import { ConfigWindow, MenuWindow } from '../windows/ConfigWindow';
import {
  BankWindow,
  ShopWindow,
  TeleportWindow,
  TradeWindow,
} from '../windows/EconomyWindows';
import { EquipInventoryWindow } from '../windows/EquipInventoryWindow';
import {
  AmountModal,
  ChoiceModal,
  EventMessageOverlay,
  MapAlertModal,
} from '../windows/ModalsAndMessages';
import {
  CreateGuildWindow,
  FriendsWindow,
  GuildWindow,
  QuestDialogueWindow,
  QuestsWindow,
} from '../windows/SocialWindows';

function renderWindowByKey(
  winKey: WindowKey,
  zIndex: number,
  closeWindow: (w: WindowKey) => void,
): React.ReactNode {
  switch (winKey) {
    case 'equip':
      return <EquipInventoryWindow key="equip" zIndex={zIndex} />;
    case 'skill':
      return <SkillsWindow key="skill" zIndex={zIndex} />;
    case 'status':
      return <StatusWindow key="status" zIndex={zIndex} />;
    case 'quest':
      return <QuestsWindow key="quest" zIndex={zIndex} />;
    case 'questDialogue':
      return <QuestDialogueWindow key="questDialogue" zIndex={zIndex} />;
    case 'friend':
      return <FriendsWindow key="friend" zIndex={zIndex} />;
    case 'guild':
      return <GuildWindow key="guild" zIndex={zIndex} />;
    case 'createGuild':
      return <CreateGuildWindow key="createGuild" zIndex={zIndex} />;
    case 'shop':
      return <ShopWindow key="shop" zIndex={zIndex} />;
    case 'bank':
      return <BankWindow key="bank" zIndex={zIndex} />;
    case 'trade':
      return <TradeWindow key="trade" zIndex={zIndex} />;
    case 'teleport':
      return <TeleportWindow key="teleport" zIndex={zIndex} />;
    case 'menu':
      return <MenuWindow key="menu" zIndex={zIndex} />;
    case 'config':
      return (
        <ConfigWindow
          key="config"
          zIndex={zIndex}
          onClose={() => closeWindow('config')}
        />
      );
    case 'panel':
      return <AdminPanelWindow key="panel" zIndex={zIndex} />;
    default:
      return null;
  }
}

export const MapScene: React.FC = () => {
  const openWindows = useGameStore((s) => s.openWindows);
  const closeWindow = useGameStore((s) => s.closeWindow);
  const screen = useGameStore((s) => s.screen);

  const picturesList = Object.values(screen.pictures);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#05070e]">
      {/* 1. Real-Time PixiJS v8 Tilemap, Sprites, Paperdolls, Projectiles & Combat Popups */}
      <GameWorldCanvas />

      {/* 2. RGSS3 Screen Pictures Layer (Codes 231/232/235) */}
      {picturesList.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {picturesList.map((pic) => {
            const url = GameData.resolveGraphic('Pictures', pic.name);
            if (!url) return null;
            return (
              <img
                key={pic.id}
                src={url}
                alt={pic.name}
                style={{
                  left: pic.x,
                  top: pic.y,
                  opacity: Math.max(0, Math.min(1, pic.opacity / 255)),
                  transform: `${pic.origin === 1 ? 'translate(-50%, -50%) ' : ''}scale(${
                    pic.zoomX / 100
                  }, ${pic.zoomY / 100})`,
                  transformOrigin: pic.origin === 1 ? 'center center' : 'top left',
                  mixBlendMode: pic.blendType === 1 ? 'screen' : 'normal',
                }}
                className="absolute pixelated"
              />
            );
          })}
        </div>
      )}

      {/* 3. Screen Fadeout Overlay (Codes 221/222) */}
      <div
        className={`pointer-events-none fixed inset-0 z-15 bg-black transition-opacity duration-500 ${
          screen.fadeBlack ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* 4. Persistent HUD, Chat & Ergonomic Mobile Touch Controls */}
      <MapHUD />
      <ChatWindow />
      <MobileControls />

      {/* 5. Focus-Ordered Interactive RPG Windows */}
      {openWindows.map((winKey, idx) => renderWindowByKey(winKey, 35 + idx, closeWindow))}

      {/* 6. Event Interpreter Dialogues, Modals, Comparative Tooltips & Drag Ghost */}
      <EventMessageOverlay />
      <ChoiceModal />
      <AmountModal />
      <MapAlertModal />
      <ItemTooltipOverlay />
      <DragGhostOverlay />
    </div>
  );
};
