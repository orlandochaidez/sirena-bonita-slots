import Phaser from 'phaser';

/** Music + SFX buses with separate volumes. Audio unlocks on first tap (Phaser handles the
 *  WebAudio resume on the first user gesture; music starts from that gesture). */
export class Sound {
  musicVol = 0.6;
  sfxVol = 0.9;
  private music?: Phaser.Sound.BaseSound;
  private loops = new Map<string, Phaser.Sound.BaseSound>();
  unlocked = false;
  constructor(private scene: Phaser.Scene) {}

  setVolumes(music: number, sfx: number) {
    this.musicVol = music; this.sfxVol = sfx;
    if (this.music) (this.music as any).setVolume(0.55 * music);
    for (const s of this.loops.values()) (s as any).setVolume(0.5 * sfx);
  }
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    const sm = this.scene.sound as any;
    try { if (sm.context && sm.context.state === 'suspended') sm.context.resume(); } catch { /* ignore */ }
    this.startMusic();
  }
  startMusic() {
    if (!this.unlocked) return;
    if (!this.music) this.music = this.scene.sound.add('music', { loop: true, volume: 0.55 * this.musicVol });
    if (!this.music.isPlaying) this.music.play();
  }
  duckMusic(on: boolean) {
    if (!this.music) return;
    this.scene.tweens.add({ targets: this.music, volume: (on ? 0.15 : 0.55) * this.musicVol, duration: 400 });
  }
  play(key: string, opts: { volume?: number; rate?: number; detune?: number } = {}) {
    if (!this.unlocked || this.sfxVol <= 0) return;
    try { this.scene.sound.play(key, { volume: (opts.volume ?? 1) * this.sfxVol, rate: opts.rate ?? 1, detune: opts.detune ?? 0 }); } catch { /* ignore */ }
  }
  loop(key: string, on: boolean, rate = 1) {
    let s = this.loops.get(key);
    if (on) {
      if (!this.unlocked) return;
      if (!s) { s = this.scene.sound.add(key, { loop: true, volume: 0.5 * this.sfxVol }); this.loops.set(key, s); }
      (s as any).setRate?.(rate);
      if (!s.isPlaying) s.play();
    } else if (s && s.isPlaying) s.stop();
  }
}
