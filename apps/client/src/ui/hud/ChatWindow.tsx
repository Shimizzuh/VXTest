import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Minimize2, Send, Smile } from 'lucide-react';
import { Chat } from '@vxaos/protocol';
import { AudioManager } from '../../audio/audioManager';
import { CHAT_EMOJIS, GameData } from '../../data/gameData';
import { NetworkClient } from '../../network/networkClient';
import { useGameStore } from '../../state/gameStore';

export const ChatWindow: React.FC = () => {
  const chatLines = useGameStore((s) => s.chatLines);
  const setIsTyping = useGameStore((s) => s.setIsTyping);

  const [channel, setChannel] = useState<number>(Chat.MAP);
  const [privateTarget, setPrivateTarget] = useState('');
  const [message, setMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [minimized, setMinimized] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 960 || window.innerHeight < 520 : false,
  );
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 960 || window.innerHeight < 520) {
        setMinimized(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [chatLines, minimized]);

  // Listen for "vxa-private-chat" events from TargetHUD / Friends / Guild
  useEffect(() => {
    const onPriv = (ev: Event) => {
      const targetName = (ev as CustomEvent<string>).detail;
      if (!targetName) return;
      setMinimized(false);
      setChannel(Chat.PRIVATE);
      setPrivateTarget(targetName);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    };
    window.addEventListener('vxa-private-chat', onPriv);
    return () => window.removeEventListener('vxa-private-chat', onPriv);
  }, []);

  // Global Enter key toggles chat focus just like Window_Chat.rb!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      const activeEl = document.activeElement;
      if (
        activeEl &&
        activeEl !== inputRef.current &&
        (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement)
      ) {
        return;
      }
      if (activeEl === inputRef.current) {
        return; // Form submit handles Enter when focused
      }
      e.preventDefault();
      setMinimized(false);
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim()) {
      NetworkClient.sendChatMessage(message, channel, privateTarget);
      setMessage('');
    }
    inputRef.current?.blur();
  };

  const emojiUrl = GameData.resolveGraphic('System', 'Emojis');

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed bottom-3 left-3 z-35 rpg-btn px-3 py-1.5 text-xs"
      >
        <MessageSquare className="w-4 h-4 text-amber-300" />
        <span>Chat ({chatLines.length})</span>
      </button>
    );
  }

  return (
    <div
      className={`fixed bottom-16 lg:bottom-3 left-3 z-25 w-[310px] sm:w-[355px] transition-opacity duration-200 ${
        focused ? 'rpg-window opacity-100' : 'rpg-window opacity-80 hover:opacity-100'
      }`}
    >
      {/* Header / Minimize */}
      <div className="flex items-center justify-between px-2.5 py-1 border-b border-slate-800/80 text-[11px]">
        <div className="flex items-center gap-1">
          {[
            { id: Chat.MAP, label: GameData.vocab.Map },
            { id: Chat.GLOBAL, label: GameData.vocab.All },
            { id: Chat.PARTY, label: GameData.vocab.Party },
            { id: Chat.GUILD, label: GameData.vocab.Guild },
            { id: Chat.PRIVATE, label: GameData.vocab.Private },
          ].map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                AudioManager.playSystem('cursor');
                setChannel(ch.id);
              }}
              className={`px-1.5 py-0.5 rounded font-semibold transition-colors ${
                channel === ch.id
                  ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {ch.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          title="Minimizar Chat"
          className="text-slate-400 hover:text-white p-0.5"
        >
          <Minimize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Messages Scroll Area */}
      <div
        ref={listRef}
        className="h-28 sm:h-32 overflow-y-auto rpg-scroll px-2.5 py-1.5 space-y-0.5 text-xs select-text"
      >
        {chatLines.map((line) => (
          <div
            key={line.id}
            style={{ color: GameData.textColor(line.colorId) }}
            className="leading-snug break-words drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] font-medium"
          >
            {line.text}
          </div>
        ))}
      </div>

      {/* Private Recipient Field */}
      {channel === Chat.PRIVATE && (
        <div className="px-2 pt-1 flex items-center gap-1.5 border-t border-slate-800/70">
          <span className="text-[11px] text-purple-300 font-semibold">Para:</span>
          <input
            type="text"
            maxLength={GameData.configs.MAX_CHARACTERS}
            value={privateTarget}
            onFocus={() => {
              setFocused(true);
              setIsTyping(true);
            }}
            onBlur={() => {
              setFocused(false);
              setIsTyping(false);
            }}
            onChange={(e) => setPrivateTarget(e.target.value)}
            placeholder="Nome do jogador"
            className="rpg-input py-0.5 px-2 text-xs flex-1"
          />
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="relative p-1.5 flex items-center gap-1 border-t border-slate-800/80"
      >
        <input
          ref={inputRef}
          type="text"
          maxLength={100}
          value={message}
          onFocus={() => {
            setFocused(true);
            setIsTyping(true);
          }}
          onBlur={() => {
            setFocused(false);
            setIsTyping(false);
          }}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={GameData.vocab.SecondaryText || 'Pressione Enter para falar...'}
          className="rpg-input py-1 px-2.5 text-xs flex-1"
        />

        <button
          type="button"
          onClick={() => setShowEmojiPicker((v) => !v)}
          title={GameData.vocab.Emojis}
          className="rpg-btn p-1.5"
        >
          <Smile className="w-3.5 h-3.5 text-amber-300" />
        </button>

        <button type="submit" title="Enviar" className="rpg-btn rpg-btn-gold p-1.5">
          <Send className="w-3.5 h-3.5" />
        </button>

        {/* Window_Emoji Popover */}
        {showEmojiPicker && (
          <div className="absolute bottom-11 right-2 rpg-window p-2 grid grid-cols-4 gap-1.5 z-40">
            {CHAT_EMOJIS.map((em, idx) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  setMessage((m) => m + em);
                  setShowEmojiPicker(false);
                  inputRef.current?.focus();
                }}
                className="rpg-slot p-1 flex items-center justify-center w-8 h-8 text-xs font-bold text-amber-200"
              >
                {emojiUrl ? (
                  <span
                    className="inline-block w-6 h-6 pixelated"
                    style={{
                      backgroundImage: `url("${emojiUrl}")`,
                      backgroundPosition: `-${(idx % 4) * 24}px -${Math.floor(idx / 4) * 24}px`,
                    }}
                  />
                ) : (
                  em
                )}
              </button>
            ))}
          </div>
        )}
      </form>
    </div>
  );
};
