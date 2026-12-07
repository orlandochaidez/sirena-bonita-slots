import Phaser from 'phaser';

interface PoolCoin { img: Phaser.GameObjects.Image; vx: number; vy: number; spin: number; phase: number; active: boolean; scale: number }

/** All visual effects. Respects lowFx (fewer particles, no shake). */
export class Fx {
  lowFx = false;
  private coins: PoolCoin[] = [];
  readonly coinLayer: Phaser.GameObjects.Container;
  private sparkEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private fireEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private confettiEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private emberEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private showerUntil = 0;
  private showerRate = 0;
  private showerAcc = 0;

  constructor(private scene: Phaser.Scene, public top: Phaser.GameObjects.Container) {
    this.coinLayer = scene.add.container(0, 0);
    top.add(this.coinLayer);
    this.sparkEmitter = scene.add.particles(0, 0, 'fx_spark', {
      emitting: false, lifespan: { min: 400, max: 900 }, speed: { min: 150, max: 600 }, scale: { start: 1.1, end: 0 },
      alpha: { start: 1, end: 0 }, blendMode: 'ADD', gravityY: 400, rotate: { min: 0, max: 360 },
    });
    this.fireEmitter = scene.add.particles(0, 0, 'fx_glow', {
      emitting: false, lifespan: { min: 700, max: 1400 }, speed: { min: 200, max: 700 }, scale: { start: 0.7, end: 0 },
      alpha: { start: 1, end: 0 }, blendMode: 'ADD', gravityY: 260,
      tint: [0xff4040, 0xffd040, 0x40ff80, 0x50a0ff, 0xff60ff, 0xffffff],
    });
    this.confettiEmitter = scene.add.particles(0, 0, 'fx_confetti', {
      emitting: false, lifespan: 3200, speedY: { min: 250, max: 600 }, speedX: { min: -220, max: 220 }, gravityY: 250,
      rotate: { start: 0, end: 720 }, scaleX: { start: 1, end: 0.2, ease: 'Sine.easeInOut' }, scaleY: 1,
      tint: [0xff3b3b, 0xffd23b, 0x3bff8a, 0x3bb2ff, 0xff3bf0, 0xffffff],
    });
    top.add([this.sparkEmitter, this.fireEmitter, this.confettiEmitter]);
    scene.events.on('update', this.update, this);
  }

  ambientEmbers(layer: Phaser.GameObjects.Container, w: number, h: number) {
    this.emberEmitter?.destroy();
    this.emberEmitter = this.scene.add.particles(0, 0, 'fx_dot', {
      x: { min: 0, max: w }, y: h + 10, lifespan: { min: 4000, max: 8000 }, speedY: { min: -160, max: -60 }, speedX: { min: -30, max: 30 },
      scale: { start: 0.9, end: 0.1 }, alpha: { start: 0.9, end: 0 }, tint: [0xffa020, 0xff6010, 0xffe070], blendMode: 'ADD',
      frequency: this.lowFx ? 400 : 110, quantity: 1,
    });
    layer.add(this.emberEmitter);
  }
  setLowFx(v: boolean) { this.lowFx = v; if (this.emberEmitter) this.emberEmitter.frequency = v ? 400 : 110; }

  sparkle(x: number, y: number, n = 14) { this.sparkEmitter.explode(this.lowFx ? Math.ceil(n / 3) : n, x, y); }

  fireworks(x: number, y: number, n = 40) {
    this.fireEmitter.explode(this.lowFx ? 12 : n, x, y);
    this.sparkEmitter.explode(this.lowFx ? 4 : 12, x, y);
  }

  confetti(w: number, seconds = 2.5) {
    const n = this.lowFx ? 2 : 6;
    const ev = this.scene.time.addEvent({ delay: 60, repeat: Math.floor((seconds * 1000) / 60), callback: () => {
      for (let i = 0; i < n; i++) this.confettiEmitter.emitParticleAt(Math.random() * w, -30);
    } });
    return ev;
  }

  /** Spinning coins pouring down (sprite pooled). rate = coins/sec */
  coinShower(rate: number, ms: number) {
    this.showerRate = this.lowFx ? rate * 0.3 : rate;
    this.showerUntil = this.scene.time.now + ms;
  }
  stopShower() { this.showerUntil = 0; }
  /** Move the coin shower into another container (e.g. between a dim layer and a title), or back to the top layer. */
  coinsInto(parent: Phaser.GameObjects.Container | null, index?: number) {
    const target = parent ?? this.top;
    (this.coinLayer.parentContainer as Phaser.GameObjects.Container | null)?.remove(this.coinLayer);
    if (index === undefined) target.add(this.coinLayer); else target.addAt(this.coinLayer, index);
  }

  burstCoins(x: number, y: number, n: number) {
    for (let i = 0; i < (this.lowFx ? Math.ceil(n / 3) : n); i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = 700 + Math.random() * 900;
      this.spawnCoin(x, y, Math.cos(a) * sp, Math.sin(a) * sp);
    }
  }

  private spawnCoin(x: number, y: number, vx: number, vy: number) {
    let c = this.coins.find((k) => !k.active);
    if (!c) {
      if (this.coins.length >= 160) return;
      const img = this.scene.add.image(0, 0, 'coin');
      this.coinLayer.add(img);
      c = { img, vx: 0, vy: 0, spin: 0, phase: 0, active: false, scale: 0.4 };
      this.coins.push(c);
    }
    c.active = true; c.vx = vx; c.vy = vy; c.spin = 6 + Math.random() * 10; c.phase = Math.random() * 6; c.scale = 0.22 + Math.random() * 0.2;
    c.img.setPosition(x, y).setVisible(true).setAlpha(1).setRotation(Math.random() * 0.6 - 0.3);
  }

  private update(_t: number, dtMs: number) {
    const dt = Math.min(0.05, dtMs / 1000);
    const H = this.scene.scale.height, W = this.scene.scale.width;
    if (this.scene.time.now < this.showerUntil) {
      this.showerAcc += this.showerRate * dt;
      while (this.showerAcc >= 1) { this.showerAcc--; this.spawnCoin(Math.random() * W, -60, (Math.random() - 0.5) * 200, 300 + Math.random() * 500); }
    }
    for (const c of this.coins) {
      if (!c.active) continue;
      c.vy += 1500 * dt;
      c.phase += c.spin * dt;
      c.img.x += c.vx * dt; c.img.y += c.vy * dt;
      c.img.setScale(c.scale * Math.cos(c.phase), c.scale);
      if (c.img.y > H + 80) { c.active = false; c.img.setVisible(false); }
    }
  }

  /** Jagged lightning bolt between two points; fades out. */
  lightning(layer: Phaser.GameObjects.Container, x1: number, y1: number, x2: number, y2: number, color = 0x9fe8ff, width = 6) {
    const g = this.scene.add.graphics();
    layer.add(g);
    const draw = () => {
      g.clear();
      const pts = this.bolt(x1, y1, x2, y2, 5);
      g.lineStyle(width * 2.4, color, 0.25); g.strokePoints(pts);
      g.lineStyle(width, color, 0.9); g.strokePoints(pts);
      g.lineStyle(Math.max(1, width / 3), 0xffffff, 1); g.strokePoints(pts);
    };
    draw();
    g.setBlendMode(Phaser.BlendModes.ADD);
    this.scene.time.addEvent({ delay: 50, repeat: 3, callback: draw });
    this.scene.tweens.add({ targets: g, alpha: 0, delay: 180, duration: 260, onComplete: () => g.destroy() });
  }

  bolt(x1: number, y1: number, x2: number, y2: number, depth: number): Phaser.Math.Vector2[] {
    let pts = [new Phaser.Math.Vector2(x1, y1), new Phaser.Math.Vector2(x2, y2)];
    let off = Math.hypot(x2 - x1, y2 - y1) * 0.18;
    for (let d = 0; d < depth; d++) {
      const np: Phaser.Math.Vector2[] = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const nx = -(b.y - a.y), ny = b.x - a.x; const L = Math.hypot(nx, ny) || 1;
        const r = (Math.random() - 0.5) * 2 * off;
        np.push(new Phaser.Math.Vector2(mx + (nx / L) * r, my + (ny / L) * r), b);
      }
      pts = np; off *= 0.55;
    }
    return pts;
  }

  /** Animated electric border around a locked coin cell. Returns the graphics (destroy to stop). */
  lightningBorder(layer: Phaser.GameObjects.Container, cx: number, cy: number, w: number, h: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    layer.add(g);
    const x0 = cx - w / 2, y0 = cy - h / 2;
    const corners = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]];
    const redraw = () => {
      if (!g.active) return;
      g.clear();
      g.lineStyle(10, 0x66ccff, 0.18); g.strokeRoundedRect(x0 + 2, y0 + 2, w - 4, h - 4, 14);
      for (let i = 0; i < 4; i++) {
        const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4];
        const pts = this.bolt(ax, ay, bx, by, this.lowFx ? 2 : 3);
        g.lineStyle(5, 0x7fdcff, 0.75); g.strokePoints(pts);
        g.lineStyle(2, 0xffffff, 0.95); g.strokePoints(pts);
      }
    };
    redraw();
    const ev = this.scene.time.addEvent({ delay: this.lowFx ? 220 : 90, loop: true, callback: redraw });
    g.once('destroy', () => ev.remove());
    return g;
  }

  shake(ms = 300, intensity = 0.012) { if (!this.lowFx) this.scene.cameras.main.shake(ms, intensity); }
  zoomPunch(amount = 1.06, ms = 220) {
    if (this.lowFx) return;
    const cam = this.scene.cameras.main;
    this.scene.tweens.add({ targets: cam, zoom: amount, duration: ms / 2, yoyo: true, ease: 'Sine.easeOut', onComplete: () => cam.setZoom(1) });
  }
  flash(ms = 200, r = 255, g = 230, b = 150) { this.scene.cameras.main.flash(ms, r, g, b); }

  /** Rotating light rays behind something. */
  rays(layer: Phaser.GameObjects.Container, x: number, y: number, count = 12, length = 900, tint = 0xffd060): Phaser.GameObjects.Container {
    const c = this.scene.add.container(x, y);
    for (let i = 0; i < count; i++) {
      const r = this.scene.add.image(0, 0, 'fx_ray').setOrigin(0.5, 1).setRotation((i / count) * Math.PI * 2).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.32);
      r.setScale(1.2, length / 1024);
      c.add(r);
    }
    layer.add(c);
    this.scene.tweens.add({ targets: c, rotation: Math.PI * 2, duration: 14000, repeat: -1 });
    return c;
  }
}
