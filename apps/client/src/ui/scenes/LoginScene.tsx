import React, { useEffect, useState } from 'react';
import { KeyRound, Mail, Settings, ShieldCheck, Sparkles, User, Wifi, WifiOff } from 'lucide-react';
import { AudioManager } from '../../audio/audioManager';
import { GameData } from '../../data/gameData';
import { NetworkClient } from '../../network/networkClient';
import { useGameStore } from '../../state/gameStore';
import { ConfigWindow } from '../windows/ConfigWindow';

export const LoginScene: React.FC = () => {
  const rememberedUser = useGameStore((s) => s.rememberedUser);
  const serverOnline = useGameStore((s) => s.serverOnline);
  const latencyMs = useGameStore((s) => s.latencyMs);
  const alertModal = useGameStore((s) => s.alertModal);
  const showAlert = useGameStore((s) => s.showAlert);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [user, setUser] = useState(rememberedUser || 'admin');
  const [pass, setPass] = useState(rememberedUser === 'admin' ? 'admin' : '');
  const [repeatPass, setRepeatPass] = useState('');
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(true);
  const [showConfig, setShowConfig] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const minChars = GameData.configs.MIN_CHARACTERS;
  const maxChars = GameData.configs.MAX_CHARACTERS;

  useEffect(() => {
    AudioManager.playBgm(GameData.system.title_bgm);
  }, []);

  // Switch back to login tab automatically when registration succeeds
  useEffect(() => {
    if (alertModal === GameData.vocab.Successful && mode === 'register') {
      setMode('login');
    }
  }, [alertModal, mode]);

  const titleBgUrl =
    GameData.resolveGraphic('Titles1', GameData.system.title1_name || 'Title1') ??
    GameData.resolveGraphic('Titles1', 'Title1');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    AudioManager.unlock();
    if (user.trim().length < minChars || pass.length < minChars) {
      showAlert(`Usuário e senha devem ter no mínimo ${minChars} caracteres.`);
      return;
    }
    setSubmitting(true);
    await NetworkClient.login(user.trim(), pass, remember);
    setSubmitting(false);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    AudioManager.unlock();
    if (user.trim().length < minChars) {
      showAlert(`Usuário deve ter pelo menos ${minChars} caracteres!`);
      return;
    }
    if (pass.length < minChars) {
      showAlert(`Senha deve ter pelo menos ${minChars} caracteres!`);
      return;
    }
    if (pass !== repeatPass) {
      showAlert(GameData.vocab.PasswordsNotMatch);
      return;
    }
    if (!email.includes('@') || !email.includes('.')) {
      showAlert(GameData.vocab.InvalidEmail);
      return;
    }
    setSubmitting(true);
    await NetworkClient.registerAccount(user.trim(), pass, email.trim());
    setSubmitting(false);
  };

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden safe-pad">
      {/* Original Title Artwork with Modern Atmospheric Vignette */}
      {titleBgUrl && (
        <div
          className="absolute inset-0 bg-cover bg-center scale-105 opacity-45 transition-transform duration-1000"
          style={{ backgroundImage: `url("${titleBgUrl}")` }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-[#060913]/80 via-[#090d1b]/70 to-[#05070e]/95" />

      {/* Top Status Bar */}
      <div className="absolute top-3 left-4 right-4 flex items-center justify-between z-10">
        <div className="rpg-window px-3 py-1.5 flex items-center gap-2.5 text-xs">
          {serverOnline ? (
            <>
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold text-emerald-300">Servidor Online</span>
              {latencyMs !== null && (
                <span className="text-slate-400 font-tabular">{latencyMs} ms</span>
              )}
            </>
          ) : (
            <>
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              <WifiOff className="w-3.5 h-3.5 text-rose-400" />
              <span className="font-semibold text-rose-300">Servidor Off-line</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            AudioManager.unlock();
            AudioManager.playSystem('ok');
            setShowConfig((v) => !v);
          }}
          className="rpg-btn text-xs px-3 py-1.5"
        >
          <Settings className="w-4 h-4 text-amber-300" />
          <span>{GameData.vocab.Configs}</span>
        </button>
      </div>

      {/* Main Centered Auth Card */}
      <div className="relative z-10 w-full max-w-md px-3">
        <div className="text-center mb-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-300 text-[11px] font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>VXA-OS ENGINE • v2.1.6 CROSS-PLATFORM</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-300 to-amber-600 drop-shadow-[0_2px_10px_rgba(251,191,36,0.3)]">
            {GameData.system.game_title || 'VXA-OS Online'}
          </h1>
        </div>

        <div className="rpg-window overflow-hidden">
          {/* Mode Switcher Tabs */}
          <div className="grid grid-cols-2 border-b border-amber-500/30 bg-slate-950/60">
            <button
              type="button"
              onClick={() => {
                AudioManager.playSystem('cursor');
                setMode('login');
              }}
              className={`py-2.5 text-xs sm:text-sm font-display font-bold transition-colors ${
                mode === 'login'
                  ? 'bg-amber-500/15 text-amber-300 border-b-2 border-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {GameData.vocab.Login}
            </button>
            <button
              type="button"
              onClick={() => {
                AudioManager.playSystem('cursor');
                setMode('register');
              }}
              className={`py-2.5 text-xs sm:text-sm font-display font-bold transition-colors ${
                mode === 'register'
                  ? 'bg-amber-500/15 text-amber-300 border-b-2 border-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {GameData.vocab.NewAcc}
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-amber-200/90 mb-1">
                  {GameData.vocab.Username}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    maxLength={maxChars}
                    value={user}
                    onChange={(e) => setUser(e.target.value)}
                    placeholder="Digite seu usuário"
                    className="rpg-input w-full pl-9"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-amber-200/90 mb-1">
                  {GameData.vocab.Password}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    maxLength={maxChars}
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                    placeholder="••••••••"
                    className="rpg-input w-full pl-9"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-0.5">
                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="accent-amber-400 rounded"
                  />
                  <span>{GameData.vocab.Remember}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setUser('admin');
                    setPass('admin');
                  }}
                  className="text-[11px] text-amber-300/80 hover:text-amber-200 underline"
                >
                  Preencher Admin Demo
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting || user.trim().length < minChars || pass.length < minChars}
                className="rpg-btn rpg-btn-gold w-full py-2.5 text-sm font-display"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{submitting ? 'Conectando...' : GameData.vocab.Connect}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-amber-200/90 mb-1">
                  {GameData.vocab.Username}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    maxLength={maxChars}
                    value={user}
                    onChange={(e) => setUser(e.target.value)}
                    placeholder={`${minChars} a ${maxChars} caracteres`}
                    className="rpg-input w-full pl-9"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-amber-200/90 mb-1">
                    {GameData.vocab.Password}
                  </label>
                  <input
                    type="password"
                    maxLength={maxChars}
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                    className="rpg-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-200/90 mb-1">
                    {GameData.vocab.RepeatPass}
                  </label>
                  <input
                    type="password"
                    maxLength={maxChars}
                    value={repeatPass}
                    onChange={(e) => setRepeatPass(e.target.value)}
                    className="rpg-input w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-amber-200/90 mb-1">
                  {GameData.vocab.Email}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    maxLength={40}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@dominio.com"
                    className="rpg-input w-full pl-9"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="rpg-btn rpg-btn-emerald w-full py-2.5 text-sm font-display mt-1"
              >
                <span>{submitting ? 'Registrando...' : GameData.vocab.Register}</span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Config Window */}
      {showConfig && <ConfigWindow onClose={() => setShowConfig(false)} />}

      {/* Alert Modal (Window_Alert) */}
      {alertModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4">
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
      )}
    </div>
  );
};
