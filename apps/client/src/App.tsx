import React, { useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { CursorType } from '@vxaos/protocol';
import { GameData } from './data/gameData';
import { NetworkClient } from './network/networkClient';
import { useGameStore } from './state/gameStore';
import { CharacterScene } from './ui/scenes/CharacterScene';
import { LoginScene } from './ui/scenes/LoginScene';
import { MapScene } from './ui/scenes/MapScene';

const CURSOR_CLASS_MAP: Record<number, string> = {
  [CursorType.NONE]: 'vxa-cursor-none',
  [CursorType.EVENT]: 'vxa-cursor-event',
  [CursorType.ENEMY]: 'vxa-cursor-enemy',
  [CursorType.PLAYER]: 'vxa-cursor-player',
  [CursorType.DROP]: 'vxa-cursor-drop',
};

export const App: React.FC = () => {
  const scene = useGameStore((s) => s.scene);
  const bootError = useGameStore((s) => s.bootError);
  const cursorType = useGameStore((s) => s.cursorType);

  useEffect(() => {
    let mounted = true;
    GameData.loadAll()
      .then(() => {
        if (!mounted) return;
        document.title = GameData.system.game_title
          ? `${GameData.system.game_title} — Modern Cross-Platform`
          : 'VXA-OS Online';
        NetworkClient.startHealthPolling();
        useGameStore.setState({ scene: 'login', bootError: null });
      })
      .catch((err) => {
        if (!mounted) return;
        useGameStore.setState({
          bootError: err instanceof Error ? err.message : String(err),
        });
      });

    return () => {
      mounted = false;
    };
  }, []);

  const cursorClass = CURSOR_CLASS_MAP[cursorType] ?? 'vxa-cursor-none';

  return (
    <div className={`w-full h-full overflow-hidden ${cursorClass}`}>
      {scene === 'boot' && (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
          <div className="rpg-window max-w-md w-full p-6 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 animate-spin" />
              <span>INICIALIZANDO VXA-OS ENGINE</span>
            </div>
            <h1 className="font-display text-xl font-extrabold text-amber-100">
              Carregando Banco de Dados &amp; Gráficos...
            </h1>
            {bootError ? (
              <div className="p-3 rounded bg-rose-950/80 border border-rose-500/50 text-xs text-rose-200 space-y-2">
                <div className="font-bold">Falha ao carregar recursos locais:</div>
                <div className="font-tabular">{bootError}</div>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="rpg-btn rpg-btn-gold px-4 py-1.5 text-xs mt-1"
                >
                  Tentar Novamente
                </button>
              </div>
            ) : (
              <div className="h-2.5 rounded-full bg-slate-950 overflow-hidden border border-amber-500/30">
                <div className="h-full w-2/3 bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-200 animate-pulse" />
              </div>
            )}
          </div>
        </div>
      )}

      {scene === 'login' && <LoginScene />}
      {scene === 'character' && <CharacterScene />}
      {scene === 'map' && <MapScene />}
    </div>
  );
};

export default App;
