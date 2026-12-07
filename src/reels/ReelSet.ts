import Phaser from 'phaser';
import { GRID, SymId } from '../engine/config';
import { Cell, CoinVal, Grid } from '../engine/slot';
import { makeSymbol } from '../symbols/SymbolView';

const STRIP_SYMS: SymId[] = ['A', 'K', 'Q', 'J', 'T', 'ACCORDION', 'MARACAS', 'TRUMPET', 'GUITAR', 'WILD', 'COIN', 'SIRENA', 'A', 'K', 'Q', 'J', 'T', 'COIN'];

export interface SpinOpts {
  turbo: boolean;
  anticipation: boolean[]; // per column: slow down with a glow (could complete a feature)
  onColumnStop: (col: number) => void;
  onAnticipate?: (col: number) => void;
}

/** 5x4 masked reels with staggered stops, motion blur and an anticipation slowdown. */
export class ReelSet {
  readonly root: Phaser.GameObjects.Container;
  private cols: Phaser.GameObjects.Container[] = [];
  private cells: Phaser.GameObjects.Container[][] = []; // [col][row] visible cells
  private tweens: Phaser.Tweens.Tween[] = [];
  private glows: Phaser.GameObjects.Rectangle[] = [];
  private maskShape: Phaser.GameObjects.Graphics;
  readonly w: number; readonly h: number;
  private slam = false;

  constructor(private scene: Phaser.Scene, public cellW: number, public cellH: number, private coinValue: (c: CoinVal) => number) {
    this.w = cellW * GRID.cols; this.h = cellH * GRID.rows;
    this.root = scene.add.container(0, 0);
    // column backgrounds
    const bg = scene.add.graphics();
    for (let c = 0; c < GRID.cols; c++) {
      bg.fillStyle(c % 2 ? 0x052830 : 0x07333c, 0.92);
      bg.fillRect(-this.w / 2 + c * cellW, -this.h / 2, cellW, this.h);
    }
    bg.lineStyle(3, 0xb8862b, 0.55);
    for (let c = 1; c < GRID.cols; c++) bg.lineBetween(-this.w / 2 + c * cellW, -this.h / 2 + 6, -this.w / 2 + c * cellW, this.h / 2 - 6);
    this.root.add(bg);
    for (let c = 0; c < GRID.cols; c++) {
      const glow = scene.add.rectangle(this.colX(c), 0, cellW - 6, this.h - 6, 0xffcc33, 0).setStrokeStyle(8, 0xffd44a, 1).setAlpha(0);
      this.glows.push(glow);
    }
    for (let c = 0; c < GRID.cols; c++) {
      const col = scene.add.container(this.colX(c), -this.h / 2);
      this.cols.push(col); this.root.add(col);
      this.cells.push([]);
    }
    this.glows.forEach((g) => this.root.add(g));
    this.maskShape = scene.make.graphics({}, false);
    this.root.setMask(this.maskShape.createGeometryMask());
  }

  /** Must be called whenever root moves/scales so the mask follows. */
  updateMask() {
    const m = this.root.getWorldTransformMatrix();
    const s = m.scaleX;
    this.maskShape.clear().fillStyle(0xffffff).fillRect(m.tx - (this.w / 2) * s, m.ty - (this.h / 2) * s, this.w * s, this.h * s);
  }

  colX(c: number) { return -this.w / 2 + this.cellW * (c + 0.5); }
  rowY(r: number) { return this.cellH * (r + 0.5); }
  /** Local (root) position of a cell center. */
  cellLocal(c: number, r: number) { return { x: this.colX(c), y: -this.h / 2 + this.rowY(r) }; }
  cellWorld(c: number, r: number) {
    const p = this.cellLocal(c, r); const m = this.root.getWorldTransformMatrix();
    return { x: m.tx + p.x * m.scaleX, y: m.ty + p.y * m.scaleY };
  }
  cell(c: number, r: number) { return this.cells[c][r]; }

  setGrid(grid: Grid) {
    for (let c = 0; c < GRID.cols; c++) {
      this.cols[c].removeAll(true);
      this.cells[c] = [];
      for (let r = 0; r < GRID.rows; r++) {
        const s = makeSymbol(this.scene, grid[c][r], this.cellW, this.coinValue);
        s.setPosition(0, this.rowY(r));
        this.cols[c].add(s); this.cells[c].push(s);
      }
    }
  }

  slamStop() {
    this.slam = true;
    for (const t of this.tweens) if (t.isPlaying()) t.timeScale = 4;
  }

  spin(grid: Grid, opts: SpinOpts): Promise<void> {
    this.slam = false;
    const base = opts.turbo ? 420 : 900;
    const stagger = opts.turbo ? 90 : 200;
    const antExtra = opts.turbo ? 900 : 1700;
    const speed = opts.turbo ? 5200 : 4200; // px/s while at full speed
    let extra = 0;
    const promises: Promise<void>[] = [];
    this.tweens = [];
    for (let c = 0; c < GRID.cols; c++) {
      if (opts.anticipation[c]) extra += antExtra;
      const duration = base + c * stagger + extra;
      promises.push(this.spinColumn(c, grid[c], duration, opts.anticipation[c] ? speed * 0.55 : speed, opts));
    }
    return Promise.all(promises).then(() => undefined);
  }

  private spinColumn(c: number, finals: Cell[], duration: number, speed: number, opts: SpinOpts): Promise<void> {
    return new Promise((resolve) => {
      const col = this.cols[c];
      const old = [...this.cells[c]];
      const nRand = Math.max(6, Math.ceil(((duration / 1000) * speed) / this.cellH));
      // build strip above current cells: randoms, then finals at the very top
      const strip: Phaser.GameObjects.Container[] = [];
      for (let i = 0; i < nRand; i++) {
        const sym = STRIP_SYMS[(Math.random() * STRIP_SYMS.length) | 0];
        const cell: Cell = sym === 'COIN' ? { sym, coin: { kind: 'cash', mult: 1 } } : { sym };
        const s = makeSymbol(this.scene, cell, this.cellW, this.coinValue, true);
        s.setPosition(0, this.rowY(0) - (i + 1) * this.cellH);
        col.add(s); strip.push(s);
      }
      const finalsObjs: Phaser.GameObjects.Container[] = [];
      for (let r = GRID.rows - 1; r >= 0; r--) {
        const s = makeSymbol(this.scene, finals[r], this.cellW, this.coinValue);
        s.setPosition(0, this.rowY(r) - (nRand + GRID.rows) * this.cellH);
        col.add(s); finalsObjs[r] = s;
      }
      const dist = (nRand + GRID.rows) * this.cellH;
      // piecewise ease: quick accel, constant speed, back-out settle with matched velocity
      const a = 0.08, b = 0.84, k = 4.70158;
      const V = 1 / (a / 2 + (b - a) + (1 - b) / k);
      const R = (V * (1 - b)) / k;
      const back = (t: number) => { const s = 1.70158; const u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; };
      const ease = (p: number) => {
        if (p < a) return (V * p * p) / (2 * a);
        if (p < b) return (V * a) / 2 + V * (p - a);
        return 1 - R + R * back((p - b) / (1 - b));
      };
      const startY = col.y;
      const holder = { p: 0 };
      // wind-up bump
      const all = [...old, ...strip, ...finalsObjs];
      const baseY = all.map((o) => o.y);
      const tw = this.scene.tweens.add({
        targets: holder, p: 1, duration, ease: 'Linear',
        onUpdate: () => {
          const off = ease(holder.p) * dist;
          for (let i = 0; i < all.length; i++) all[i].y = baseY[i] + off;
        },
        onComplete: () => {
          old.forEach((o) => o.destroy()); strip.forEach((o) => o.destroy());
          col.y = startY;
          for (let r = 0; r < GRID.rows; r++) finalsObjs[r].y = this.rowY(r);
          this.cells[c] = finalsObjs;
          this.showGlow(c, false);
          opts.onColumnStop(c);
          if (c + 1 < GRID.cols && opts.anticipation[c + 1] && !this.slam) { this.showGlow(c + 1, true); opts.onAnticipate?.(c + 1); }
          resolve();
        },
      });
      if (this.slam) tw.timeScale = 4;
      this.tweens.push(tw);
    });
  }

  showGlow(c: number, on: boolean) {
    const g = this.glows[c];
    this.scene.tweens.killTweensOf(g);
    if (on) {
      g.setAlpha(1);
      this.scene.tweens.add({ targets: g, alpha: 0.35, duration: 260, yoyo: true, repeat: -1 });
    } else g.setAlpha(0);
  }

  /** Dim all cells except the given set. Pass null to reset. */
  dimExcept(keep: Set<string> | null, alpha = 0.3) {
    for (let c = 0; c < GRID.cols; c++) for (let r = 0; r < GRID.rows; r++) {
      const o = this.cells[c][r]; if (!o) continue;
      o.setAlpha(!keep || keep.has(`${c},${r}`) ? 1 : alpha);
    }
  }
}
