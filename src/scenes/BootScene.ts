import Phaser from 'phaser';
import { SYMBOLS } from '../engine/config';

const IMAGES = [
  'bg', 'logo', 'frame9', 'spin', 'coin', 'coin_grand', 'coin_major', 'coin_minor', 'coin_mini',
  'plaque_grand', 'plaque_major', 'plaque_minor', 'plaque_mini',
  'sym_wild', 'sym_sirena', 'sym_guitar', 'sym_trumpet', 'sym_maracas', 'sym_accordion', 'sym_A', 'sym_K', 'sym_Q', 'sym_J', 'sym_10',
];
const LOOPS = ['music', 'reel_loop'];
export const SOUNDS = ['music', 'spin', 'reel_loop', 'reel_stop', 'coin_land', 'coin_collect', 'win_small', 'win_big', 'jackpot', 'bonus_trigger', 'lightning'];

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    const bar = document.getElementById('bootbar');
    this.load.on('progress', (p: number) => { if (bar) bar.style.width = `${15 + p * 85}%`; });
    this.load.setPath('assets/');
    for (const k of IMAGES) this.load.image(k, `${k}.webp`);
    for (const k of SOUNDS) this.load.audio(k, LOOPS.includes(k) ? [`audio/${k}.ogg`, `audio/${k}.mp3`] : [`audio/${k}.mp3`]);
  }
  create() {
    this.makeBlurTextures();
    this.makeFxTextures();
    document.getElementById('boot')?.remove();
    this.scene.start('Game');
  }
  /** Vertical motion-blur copies of every symbol, used while reels spin. */
  private makeBlurTextures() {
    const keys = [...new Set(Object.values(SYMBOLS).map((s) => s.texture))];
    for (const k of keys) {
      const src = this.textures.get(k).getSourceImage() as HTMLImageElement;
      const w = src.width, h = src.height, pad = 40;
      const ct = this.textures.createCanvas(k + '_blur', w, h + pad * 2)!;
      const ctx = ct.getContext();
      const steps = 9;
      for (let i = 0; i < steps; i++) {
        ctx.globalAlpha = 0.22;
        ctx.drawImage(src, 0, pad + (i - (steps - 1) / 2) * 9);
      }
      ct.refresh();
    }
  }
  private makeFxTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    // soft glow dot
    const glow = this.textures.createCanvas('fx_glow', 64, 64)!; const c = glow.getContext();
    const grd = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,240,180,0.8)'); grd.addColorStop(1, 'rgba(255,200,80,0)');
    c.fillStyle = grd; c.fillRect(0, 0, 64, 64); glow.refresh();
    // spark (4-point star)
    const sp = this.textures.createCanvas('fx_spark', 48, 48)!; const s = sp.getContext();
    const sg = s.createRadialGradient(24, 24, 0, 24, 24, 24); sg.addColorStop(0, '#fff'); sg.addColorStop(0.25, 'rgba(255,230,140,.9)'); sg.addColorStop(1, 'rgba(255,180,40,0)');
    s.fillStyle = sg; s.beginPath(); s.moveTo(24, 0); s.quadraticCurveTo(27, 21, 48, 24); s.quadraticCurveTo(27, 27, 24, 48); s.quadraticCurveTo(21, 27, 0, 24); s.quadraticCurveTo(21, 21, 24, 0); s.fill(); sp.refresh();
    // confetti rectangle
    g.clear(); g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 14, 24); g.generateTexture('fx_confetti', 14, 24);
    // light ray wedge
    const ray = this.textures.createCanvas('fx_ray', 128, 1024)!; const r = ray.getContext();
    const rg = r.createLinearGradient(0, 1024, 0, 0); rg.addColorStop(0, 'rgba(255,230,150,0.9)'); rg.addColorStop(1, 'rgba(255,200,80,0)');
    r.fillStyle = rg; r.beginPath(); r.moveTo(64, 1024); r.lineTo(0, 0); r.lineTo(128, 0); r.closePath(); r.fill(); ray.refresh();
    // ember
    g.clear(); g.fillStyle(0xffffff, 1); g.fillCircle(6, 6, 6); g.generateTexture('fx_dot', 12, 12);
    g.destroy();
  }
}
