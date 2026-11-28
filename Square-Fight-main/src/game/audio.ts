import { AudioSettings, EquipmentLevel } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private settings: AudioSettings = {
    masterVolume: 0.75,
    musicVolume: 0.3,
    sfxVolume: 0.85,
    muted: false,
  };
  private unlocked = false;
  private musicInterval: number | null = null;
  private musicStep = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  public updateSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.4, now, 0.03);
  }

  private ready(): boolean {
    return (
      this.unlocked &&
      !!this.ctx &&
      !!this.sfxGain &&
      !this.settings.muted &&
      this.settings.masterVolume > 0
    );
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    target: 'sfx' | 'music' = 'sfx',
    delay = 0
  ): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    gain.connect(target === 'sfx' ? this.sfxGain : this.musicGain);

    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;

    const gain = this.ctx.createGain();
    const t0 = this.ctx.currentTime;
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t0);
  }

  public playShoot(level: EquipmentLevel): void {
    if (!this.ready()) return;
    switch (level) {
      case 1:
        this.playTone(580, 220, 0.085, 'square', 0.14);
        break;
      case 2:
        this.playTone(720, 360, 0.07, 'triangle', 0.16);
        this.playTone(960, 520, 0.05, 'sine', 0.09);
        break;
      case 3:
        this.playNoise(0.12, 2200, 0.22);
        this.playTone(460, 880, 0.1, 'triangle', 0.16);
        break;
      case 4:
        this.playNoise(0.2, 950, 0.28);
        this.playTone(170, 52, 0.24, 'sawtooth', 0.28);
        this.playTone(340, 120, 0.18, 'sine', 0.14);
        break;
      case 5:
        this.playTone(1180, 420, 0.1, 'sawtooth', 0.15);
        this.playTone(1640, 820, 0.09, 'sine', 0.12);
        break;
    }
  }

  public playJump(): void {
    if (!this.ready()) return;
    this.playTone(220, 450, 0.09, 'sine', 0.13);
  }

  public playLand(): void {
    if (!this.ready()) return;
    this.playTone(115, 58, 0.045, 'triangle', 0.07);
  }

  public playImpact(isPlayer: boolean, level: EquipmentLevel): void {
    if (!this.ready()) return;
    if (isPlayer) {
      const pitch = 240 + level * 45;
      this.playTone(pitch, 95, 0.09, 'square', 0.16);
    } else {
      this.playTone(165, 85, 0.045, 'triangle', 0.07);
    }
  }

  public playElimination(): void {
    if (!this.ready()) return;
    this.playNoise(0.22, 1400, 0.26);
    this.playTone(320, 65, 0.28, 'sawtooth', 0.24);
  }

  public playRespawn(): void {
    if (!this.ready()) return;
    this.playTone(260, 520, 0.13, 'sine', 0.14);
    this.playTone(390, 780, 0.13, 'triangle', 0.11, 'sfx', 0.05);
  }

  public playWormhole(): void {
    if (!this.ready()) return;
    this.playTone(210, 680, 0.14, 'sine', 0.15);
    this.playTone(540, 270, 0.14, 'triangle', 0.1, 'sfx', 0.04);
  }

  public playCrateSpawn(): void {
    if (!this.ready()) return;
    this.playTone(460, 690, 0.12, 'sine', 0.09);
  }

  public playUpgrade(newLevel: EquipmentLevel): void {
    if (!this.ready()) return;
    const base = 440 + (newLevel - 1) * 70;
    this.playTone(base, base, 0.07, 'triangle', 0.18, 'sfx', 0);
    this.playTone(base * 1.25, base * 1.25, 0.08, 'triangle', 0.18, 'sfx', 0.055);
    this.playTone(base * 1.5, base * 1.8, 0.15, 'sine', 0.2, 'sfx', 0.11);
  }

  public playDowngrade(): void {
    if (!this.ready()) return;
    this.playTone(480, 290, 0.12, 'sawtooth', 0.14, 'sfx', 0);
    this.playTone(290, 170, 0.18, 'sawtooth', 0.16, 'sfx', 0.1);
  }

  public playRechargeComplete(): void {
    if (!this.ready()) return;
    this.playTone(540, 880, 0.1, 'sine', 0.13);
  }

  public playMatchStart(): void {
    if (!this.ready()) return;
    this.playTone(330, 330, 0.09, 'square', 0.14, 'sfx', 0);
    this.playTone(440, 440, 0.09, 'square', 0.14, 'sfx', 0.1);
    this.playTone(659.25, 659.25, 0.22, 'square', 0.17, 'sfx', 0.2);
  }

  public playVictory(): void {
    if (!this.ready()) return;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    fanfare.forEach((n, i) => {
      const isFinale = i === fanfare.length - 1;
      this.playTone(n, n, isFinale ? 0.55 : 0.14, 'triangle', isFinale ? 0.22 : 0.17, 'sfx', i * 0.085);
    });
    // Warm bass triumph chord underneath finale
    this.playTone(261.63, 261.63, 0.55, 'sine', 0.18, 'sfx', 0.26);
    this.playTone(392.0, 392.0, 0.55, 'sine', 0.14, 'sfx', 0.26);
  }

  public startMusic(): void {
    if (this.musicInterval !== null) return;
    const bassline = [110, 110, 146.83, 130.81, 98, 98, 130.81, 123.47];
    const arp = [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 493.88];
    this.musicInterval = window.setInterval(() => {
      if (
        !this.unlocked ||
        !this.ctx ||
        this.settings.muted ||
        this.settings.musicVolume <= 0.01
      ) {
        return;
      }
      if (this.ctx.state === 'suspended') return;
      const idx = this.musicStep % bassline.length;
      this.playTone(bassline[idx], bassline[idx] * 0.98, 0.18, 'triangle', 0.15, 'music');
      if (this.musicStep % 2 === 0) {
        this.playTone(arp[idx], arp[idx], 0.1, 'sine', 0.06, 'music');
      }
      this.musicStep++;
    }, 220);
  }

  public stopMusic(): void {
    if (this.musicInterval !== null) {
      window.clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }
}

export const soundEngine = new SoundEngine();
