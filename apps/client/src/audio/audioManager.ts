import { Howl } from 'howler';
import { GameData } from '../data/gameData';
import type { RpgAudioFile } from '../data/types';

export type SynthSoundPreset =
  | 'cursor'
  | 'ok'
  | 'cancel'
  | 'buzzer'
  | 'equip'
  | 'shop'
  | 'attack'
  | 'damage'
  | 'heal'
  | 'levelup'
  | 'drop';

class AudioEngine {
  private musicVolume = 80; // 0..100
  private soundVolume = 80; // 0..100

  private currentBgmName = '';
  private currentBgmHowl: Howl | null = null;
  private currentBgsName = '';
  private currentBgsHowl: Howl | null = null;
  private seCache = new Map<string, Howl>();

  private ctx: AudioContext | null = null;
  private ambientTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(100, Math.round(vol)));
    if (this.currentBgmHowl) {
      this.currentBgmHowl.volume((this.musicVolume / 100) * 0.7);
    }
    if (this.musicVolume === 0 && this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  setSoundVolume(vol: number): void {
    this.soundVolume = Math.max(0, Math.min(100, Math.round(vol)));
    if (this.currentBgsHowl) {
      this.currentBgsHowl.volume((this.soundVolume / 100) * 0.6);
    }
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  getSoundVolume(): number {
    return this.soundVolume;
  }

  playBgm(bgm?: RpgAudioFile | null): void {
    if (!bgm || !bgm.name) {
      this.stopBgm();
      return;
    }
    if (this.currentBgmName === bgm.name) return;
    this.stopBgm();
    this.currentBgmName = bgm.name;

    const url = GameData.resolveAudio('BGM', bgm.name);
    if (url) {
      const vol = ((this.musicVolume / 100) * ((bgm.volume ?? 100) / 100)) * 0.75;
      this.currentBgmHowl = new Howl({
        src: [url],
        loop: true,
        volume: vol,
        rate: (bgm.pitch ?? 100) / 100,
      });
      this.currentBgmHowl.play();
    } else {
      this.startAmbientBgm(bgm.name);
    }
  }

  stopBgm(): void {
    this.currentBgmName = '';
    if (this.currentBgmHowl) {
      this.currentBgmHowl.stop();
      this.currentBgmHowl.unload();
      this.currentBgmHowl = null;
    }
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  playBgs(bgs?: RpgAudioFile | null): void {
    if (!bgs || !bgs.name) {
      this.stopBgs();
      return;
    }
    if (this.currentBgsName === bgs.name) return;
    this.stopBgs();
    this.currentBgsName = bgs.name;

    const url = GameData.resolveAudio('BGS', bgs.name);
    if (url) {
      const vol = ((this.soundVolume / 100) * ((bgs.volume ?? 100) / 100)) * 0.65;
      this.currentBgsHowl = new Howl({
        src: [url],
        loop: true,
        volume: vol,
        rate: (bgs.pitch ?? 100) / 100,
      });
      this.currentBgsHowl.play();
    }
  }

  stopBgs(): void {
    this.currentBgsName = '';
    if (this.currentBgsHowl) {
      this.currentBgsHowl.stop();
      this.currentBgsHowl.unload();
      this.currentBgsHowl = null;
    }
  }

  playMe(me?: RpgAudioFile | null): void {
    if (!me || !me.name) return;
    const url = GameData.resolveAudio('ME', me.name);
    if (url) {
      const savedBgm = this.currentBgmHowl;
      if (savedBgm) savedBgm.pause();
      const howl = new Howl({
        src: [url],
        volume: (this.musicVolume / 100) * ((me.volume ?? 100) / 100),
        rate: (me.pitch ?? 100) / 100,
        onend: () => {
          if (savedBgm && this.currentBgmHowl === savedBgm) savedBgm.play();
        },
      });
      howl.play();
    } else {
      this.playSynth('levelup');
    }
  }

  playSe(se?: RpgAudioFile | null, fallbackPreset: SynthSoundPreset = 'attack'): void {
    if (!se || !se.name) return;
    if (this.soundVolume <= 0) return;

    const url = GameData.resolveAudio('SE', se.name);
    if (url) {
      let howl = this.seCache.get(url);
      if (!howl) {
        howl = new Howl({ src: [url] });
        this.seCache.set(url, howl);
      }
      const id = howl.play();
      howl.volume((this.soundVolume / 100) * ((se.volume ?? 80) / 100), id);
      howl.rate((se.pitch ?? 100) / 100, id);
      return;
    }

    const lower = se.name.toLowerCase();
    if (lower.includes('heal') || lower.includes('recov')) this.playSynth('heal');
    else if (lower.includes('up')) this.playSynth('levelup');
    else if (lower.includes('damage') || lower.includes('blow')) this.playSynth('damage');
    else if (lower.includes('shop') || lower.includes('coin')) this.playSynth('shop');
    else if (lower.includes('equip')) this.playSynth('equip');
    else if (lower.includes('cursor')) this.playSynth('cursor');
    else if (lower.includes('cancel')) this.playSynth('cancel');
    else if (lower.includes('buzzer')) this.playSynth('buzzer');
    else this.playSynth(fallbackPreset);
  }

  /**
   * Matches RPG Maker VX Ace Sound module indices in System.sounds[0..23]:
   * 0=cursor, 1=ok, 2=cancel, 3=buzzer, 4=equip, 5=save, 14=shop, 21=item
   */
  playSystem(preset: SynthSoundPreset): void {
    if (this.soundVolume <= 0) return;
    const sysMap: Partial<Record<SynthSoundPreset, number>> = {
      cursor: 0,
      ok: 1,
      cancel: 2,
      buzzer: 3,
      equip: 4,
      shop: 14,
      heal: 16,
      drop: 21,
    };
    const idx = sysMap[preset];
    const se = idx !== undefined ? GameData.system?.sounds?.[idx] : undefined;
    if (se?.name && GameData.resolveAudio('SE', se.name)) {
      this.playSe(se, preset);
      return;
    }
    this.playSynth(preset);
  }

  private playSynth(preset: SynthSoundPreset): void {
    if (this.soundVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const gainScale = (this.soundVolume / 100) * 0.16;
    const now = ctx.currentTime;

    const tone = (freqStart: number, freqEnd: number, dur: number, type: OscillatorType, delay = 0, vol = 1) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + delay + dur);
      }
      gain.gain.setValueAtTime(gainScale * vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    };

    switch (preset) {
      case 'cursor':
        tone(660, 880, 0.045, 'triangle', 0, 0.55);
        break;
      case 'ok':
        tone(523.25, 659.25, 0.07, 'triangle', 0, 0.8);
        tone(783.99, 1046.5, 0.11, 'triangle', 0.055, 0.85);
        break;
      case 'cancel':
        tone(392, 261.63, 0.11, 'triangle', 0, 0.75);
        break;
      case 'buzzer':
        tone(165, 145, 0.12, 'sawtooth', 0, 0.75);
        tone(145, 130, 0.14, 'sawtooth', 0.09, 0.75);
        break;
      case 'equip':
        tone(440, 880, 0.06, 'sine', 0, 0.75);
        tone(660, 1320, 0.1, 'triangle', 0.05, 0.85);
        break;
      case 'shop':
        tone(987.77, 987.77, 0.06, 'sine', 0, 0.85);
        tone(1318.5, 1318.5, 0.18, 'sine', 0.06, 0.9);
        break;
      case 'attack':
        tone(320, 95, 0.11, 'sawtooth', 0, 0.9);
        break;
      case 'damage':
        tone(190, 65, 0.15, 'square', 0, 0.95);
        break;
      case 'heal':
        tone(523.25, 659.25, 0.12, 'sine', 0, 0.8);
        tone(659.25, 783.99, 0.12, 'sine', 0.09, 0.8);
        tone(783.99, 1046.5, 0.22, 'sine', 0.18, 0.9);
        break;
      case 'drop':
        tone(587.33, 880, 0.09, 'sine', 0, 0.85);
        break;
      case 'levelup':
        tone(523.25, 523.25, 0.11, 'triangle', 0, 0.95);
        tone(659.25, 659.25, 0.11, 'triangle', 0.11, 0.95);
        tone(783.99, 783.99, 0.11, 'triangle', 0.22, 0.95);
        tone(1046.5, 1046.5, 0.35, 'triangle', 0.33, 1.0);
        break;
    }
  }

  private startAmbientBgm(name: string): void {
    // Gentle harp/lute arpeggio loop when external RTP OGG file is absent, activated once user interacts
    const lower = name.toLowerCase();
    const scale = lower.includes('dungeon') || lower.includes('cave')
      ? [220, 261.63, 293.66, 329.63, 392, 329.63]
      : lower.includes('town')
        ? [261.63, 329.63, 392, 523.25, 392, 329.63]
        : [293.66, 369.99, 440, 587.33, 440, 369.99];
    let step = 0;
    this.ambientTimer = window.setInterval(() => {
      if (this.musicVolume <= 0 || !this.ctx || this.ctx.state !== 'running') return;
      const freq = scale[step % scale.length];
      step++;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const vol = (this.musicVolume / 100) * 0.035;
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.15);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    }, 650);
  }

  unlock(): void {
    this.ensureContext();
  }
}

export const AudioManager = new AudioEngine();
