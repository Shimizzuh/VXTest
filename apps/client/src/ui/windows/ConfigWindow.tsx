import React from 'react';
import { LogOut, Monitor, Settings, Users, Volume2, Music } from 'lucide-react';
import { ClientPackets } from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { GameData } from '../../data/gameData';
import { NetworkClient } from '../../network/networkClient';
import { useGameStore } from '../../state/gameStore';
import { RpgWindow } from '../common/RpgPrimitives';

export const ConfigWindow: React.FC<{ onClose: () => void; zIndex?: number }> = ({
  onClose,
  zIndex = 60,
}) => {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const scene = useGameStore((s) => s.scene);

  return (
    <RpgWindow
      windowKey="config"
      title={GameData.vocab.Configs}
      width={340}
      initialX={Math.max(20, window.innerWidth / 2 - 170)}
      initialY={Math.max(40, window.innerHeight / 2 - 190)}
      zIndex={zIndex}
      onClose={onClose}
    >
      <div className="space-y-3.5 text-xs">
        {/* Music Volume */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="inline-flex items-center gap-1.5 text-amber-200 font-semibold">
              <Music className="w-3.5 h-3.5" />
              {GameData.vocab.Music}
            </span>
            <span className="font-tabular text-amber-300 font-bold">{settings.musicVolume}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.musicVolume}
            onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>

        {/* Sound Volume */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="inline-flex items-center gap-1.5 text-amber-200 font-semibold">
              <Volume2 className="w-3.5 h-3.5" />
              {GameData.vocab.Sound}
            </span>
            <span className="font-tabular text-amber-300 font-bold">{settings.soundVolume}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.soundVolume}
            onChange={(e) => updateSettings({ soundVolume: Number(e.target.value) })}
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>

        {/* Fullscreen & VSync */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="rpg-card p-2 space-y-1.5">
            <div className="text-slate-400 font-semibold">{GameData.vocab.FullScreen}</div>
            <button
              type="button"
              onClick={() => updateSettings({ fullscreen: !settings.fullscreen })}
              className={`rpg-btn w-full py-1 text-xs ${settings.fullscreen ? 'rpg-btn-gold' : ''}`}
            >
              {settings.fullscreen ? GameData.vocab.Activated : GameData.vocab.Disabled}
            </button>
          </div>
          <div className="rpg-card p-2 space-y-1.5">
            <div className="text-slate-400 font-semibold">{GameData.vocab.FPS}</div>
            <button
              type="button"
              onClick={() => updateSettings({ vsync: !settings.vsync })}
              className={`rpg-btn w-full py-1 text-xs ${settings.vsync ? 'rpg-btn-gold' : ''}`}
            >
              {settings.vsync ? GameData.vocab.Vsync : GameData.vocab.NoLimit}
            </button>
          </div>
        </div>

        {/* Camera Pixel Zoom */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="inline-flex items-center gap-1.5 text-amber-200 font-semibold">
              <Monitor className="w-3.5 h-3.5" />
              Escala da Câmera (Pixel-Art):
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 1.25, 1.5, 2].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => updateSettings({ cameraZoom: z })}
                className={`rpg-btn py-1 text-xs font-tabular ${
                  settings.cameraZoom === z ? 'rpg-btn-gold' : ''
                }`}
              >
                {z}x
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Touch Controls Mode */}
        <div>
          <div className="text-amber-200 font-semibold mb-1">Controles Touch (Mobile):</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'on', label: 'Ativado' },
                { id: 'off', label: 'Oculto' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateSettings({ touchControls: opt.id })}
                className={`rpg-btn py-1 text-xs ${
                  settings.touchControls === opt.id ? 'rpg-btn-gold' : ''
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Server Gateway URL (editable on Login screen) */}
        {scene === 'login' && (
          <div>
            <label className="block text-amber-200 font-semibold mb-1">
              Gateway WebSocket (Servidor):
            </label>
            <input
              type="text"
              value={settings.wsUrl}
              onChange={(e) => updateSettings({ wsUrl: e.target.value })}
              className="rpg-input w-full font-tabular text-xs"
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            AudioManager.playSystem('ok');
            onClose();
          }}
          className="rpg-btn rpg-btn-gold w-full py-2 font-display"
        >
          {GameData.system.terms.commands[9] || 'Salvar'}
        </button>
      </div>
    </RpgWindow>
  );
};

// ============================================================================
// Window_Menu (M)
// ============================================================================
export const MenuWindow: React.FC<{ zIndex: number }> = ({ zIndex }) => {
  const closeWindow = useGameStore((s) => s.closeWindow);
  const openWindow = useGameStore((s) => s.openWindow);
  const setScene = useGameStore((s) => s.setScene);

  return (
    <RpgWindow
      windowKey="menu"
      title={GameData.vocab.Menu}
      width={250}
      initialX={Math.max(20, window.innerWidth / 2 - 125)}
      initialY={Math.max(60, window.innerHeight / 2 - 120)}
      zIndex={zIndex}
      onClose={() => closeWindow('menu')}
    >
      <div className="space-y-2 text-xs">
        <button
          type="button"
          onClick={() => {
            closeWindow('menu');
            openWindow('config');
          }}
          className="rpg-btn w-full py-2 justify-start px-3"
        >
          <Settings className="w-4 h-4 text-amber-300" />
          <span>{GameData.vocab.Configs}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            closeWindow('menu');
            NetworkClient.sendRaw(ClientPackets.logout());
          }}
          className="rpg-btn w-full py-2 justify-start px-3"
        >
          <Users className="w-4 h-4 text-sky-300" />
          <span>{GameData.vocab.BackSelection}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            closeWindow('menu');
            NetworkClient.disconnect();
            setScene('login');
          }}
          className="rpg-btn rpg-btn-crimson w-full py-2 justify-start px-3"
        >
          <LogOut className="w-4 h-4" />
          <span>{GameData.vocab.BackLogin}</span>
        </button>
      </div>
    </RpgWindow>
  );
};
