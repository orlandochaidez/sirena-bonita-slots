import Phaser from 'phaser';
import { BETS, GRID, JackpotTier, WIN_TIERS, FREE_SPINS, HOLD_WIN, PAYLINES, DAILY_BONUS, MAX_BET } from '../engine/config';
import { GameState, xpForLevel, ACHIEVEMENTS } from '../engine/state';
import { SpinResult, SpinOutcome, HoldWinResult, CoinVal, coinValue, countScatters, ForceKind, PlacedCoin } from '../engine/slot';
import { defaultKV, MemoryKV } from '../storage/storage';
import { ReelSet } from '../reels/ReelSet';
import { makeSymbol, JP_COLORS } from '../symbols/SymbolView';
import { Fx } from '../fx/Fx';
import { Sound } from '../audio/Sound';
import { Menus } from '../ui/Menus';
import { goldText, plainText } from '../ui/text';
import { short, full } from '../ui/format';
import { anticipationColumns } from '../bonus/anticipation';
import { makeJackpotPlaque } from '../jackpots/JackpotPlaque';

const W = 1080;
const CELL_W = 184, CELL_H = 168;
type Tier = 'BIG' | 'MEGA' | 'EPIC';

export class GameScene extends Phaser.Scene {
  state!: GameState;
  snd!: Sound;
  fx!: Fx;
  reels!: ReelSet;
  menus!: Menus;

  // layers
  private bgLayer!: Phaser.GameObjects.Container;
  private topG!: Phaser.GameObjects.Container;
  private midG!: Phaser.GameObjects.Container;
  private botG!: Phaser.GameObjects.Container;
  private overlay!: Phaser.GameObjects.Container;
  private fxTop!: Phaser.GameObjects.Container;
  private bg!: Phaser.GameObjects.Image;
  private eyes: Phaser.GameObjects.Image[] = [];

  // ui
  private jpTexts = new Map<JackpotTier, Phaser.GameObjects.Text>();
  private jpPlaques = new Map<JackpotTier, Phaser.GameObjects.Container>();
  private winText!: Phaser.GameObjects.Text;
  private winLabel!: Phaser.GameObjects.Text;
  private balanceText!: Phaser.GameObjects.Text;
  private betText!: Phaser.GameObjects.Text;
  private spinBtn!: Phaser.GameObjects.Container;
  private spinArrow!: Phaser.GameObjects.Text;
  private autoBtn!: Phaser.GameObjects.Container;
  private autoText!: Phaser.GameObjects.Text;
  private turboBtn!: Phaser.GameObjects.Container;
  private turboText!: Phaser.GameObjects.Text;
  private betMinus!: Phaser.GameObjects.Container;
  private betPlus!: Phaser.GameObjects.Container;
  private levelText!: Phaser.GameObjects.Text;
  private xpBar!: Phaser.GameObjects.Rectangle;
  private dailyText!: Phaser.GameObjects.Text;
  private dailyBtn!: Phaser.GameObjects.Container;
  private logo!: Phaser.GameObjects.Image;
  private featureTitle!: Phaser.GameObjects.Text;
  private featureSub!: Phaser.GameObjects.Text;
  private lineGfx!: Phaser.GameObjects.Graphics;
  private hwLayer!: Phaser.GameObjects.Container;
  private frame!: Phaser.GameObjects.GameObject;

  // state
  busy = false;
  private reelsSpinning = false;
  private autoLeft = 0;
  private shownBalance = 0;
  private shownWin = 0;
  private skipFlag = false;
  private idleLineTimer?: Phaser.Time.TimerEvent;
  private demo: { saved: GameState } | null = null;
  private lastGrowthSave = 0;
  private fpsSamples: number[] = [];
  private forceNext: ForceKind | null = null;
  private lastGrid: SpinOutcome['grid'] | null = null;
  spinCount = 0; // completed spins this session (for tests)
  errors: string[] = [];

  constructor() { super('Game'); }

  create() {
    const params = new URLSearchParams(location.search);
    const seed = params.get('seed') || undefined;
    this.state = new GameState(defaultKV(), seed);
    const f = params.get('force'); if (f) this.forceNext = f as ForceKind;
    this.snd = new Sound(this);
    this.snd.setVolumes(this.state.data.settings.music, this.state.data.settings.sfx);

    this.bgLayer = this.add.container(0, 0);
    this.topG = this.add.container(0, 0);
    this.midG = this.add.container(0, 0);
    this.botG = this.add.container(0, 0);
    this.overlay = this.add.container(0, 0);
    this.fxTop = this.add.container(0, 0);
    this.fx = new Fx(this, this.fxTop);

    this.buildBackground();
    this.buildTop();
    this.buildReels();
    this.buildBottom();
    this.menus = new Menus({
      state: () => this.state,
      onSettingsChanged: () => this.applySettings(),
      onStartDemo: () => this.startDemo(),
      onClaimDaily: () => this.claimDaily(),
      onReset: () => { this.state.resetAll(); this.shownBalance = this.state.balance; this.refreshAll(); },
      onAuto: (n) => this.startAuto(n),
      isBusy: () => this.busy,
    });
    this.applySettings();
    this.layout();
    this.game.events.on('df-relayout', () => this.layout());

    // first grid (deterministic from the seed so the opening screen is pretty)
    const intro = this.introGrid();
    this.reels.setGrid(intro);
    this.lastGrid = intro;

    // Unlock audio on first tap anywhere
    this.input.once('pointerdown', () => this.snd.unlock());
    this.input.keyboard?.on('keydown-SPACE', () => { this.snd.unlock(); this.onSpinPressed(); });
    this.input.on('pointerdown', () => { this.skipFlag = true; if (this.demo && !this.menus.isOpen) this.stopDemo(); });
    this.input.keyboard?.on('keydown-ESC', () => this.menus.close());

    // Recover a spin interrupted by reload / tab kill
    const rec = this.state.recoverPending();
    this.shownBalance = this.state.balance;
    if (rec) this.time.delayedCall(400, () => this.menus.toast(`Previous spin settled: +${short(rec.win)}`, 3200));
    const refill = this.state.refillIfBroke(); if (refill) this.shownBalance = this.state.balance;
    this.refreshAll();

    document.addEventListener('visibilitychange', () => { if (document.hidden) this.state.save(); });
    window.addEventListener('pagehide', () => this.state.save());
    this.exposeDebug();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.refreshDaily() });
    this.events.on('update', this.tick, this);
  }

  // -------------------------------------------------------------- layout
  private buildBackground() {
    this.bg = this.add.image(W / 2, 0, 'bg').setOrigin(0.5, 0);
    this.bgLayer.add(this.bg);
    // fiesta string-light glows under the papel picado
    for (const [x, y] of [[210, 120], [870, 120]]) {
      const e = this.add.image(x, y, 'fx_glow').setTint(0xffc46a).setBlendMode(Phaser.BlendModes.ADD).setScale(1.6).setAlpha(0.5);
      this.eyes.push(e); this.bgLayer.add(e);
      this.tweens.add({ targets: e, alpha: 0.25, scale: 0.8, duration: 900 + Math.random() * 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const embers = this.add.container(0, 0); this.bgLayer.add(embers);
    this.fx.ambientEmbers(embers, W, 1920);
    this.bgLayer.setData('embers', embers);
  }

  private plaque(tier: JackpotTier, x: number, y: number, width: number): Phaser.GameObjects.Container {
    const p = makeJackpotPlaque(this, tier, x, y, width);
    this.jpTexts.set(tier, p.value); this.jpPlaques.set(tier, p.container);
    return p.container;
  }

  private buildTop() {
    // level + xp (top-left), daily (top-right of center), menu (top-right)
    const lvBg = this.add.rectangle(170, 52, 270, 56, 0x04262e, 0.85).setStrokeStyle(3, 0xe0a83a);
    this.levelText = plainText(this, 92, 52, 'LV 1', 26, '#ffd24a');
    const xpBack = this.add.rectangle(225, 52, 150, 16, 0x000000, 0.7).setOrigin(0.5);
    this.xpBar = this.add.rectangle(150, 52, 150, 16, 0x41e06a).setOrigin(0, 0.5);
    this.dailyBtn = this.button(862, 52, 196, 60, '', () => this.claimDaily(), 0x8a1245);
    this.dailyText = plainText(this, 0, 0, 'BONUS', 21, '#ffe9b8'); this.dailyBtn.add(this.dailyText);
    const menu = this.button(1010, 52, 84, 64, '☰', () => { if (!this.demo) this.menus.main(); }, 0x8a1245);
    this.logo = this.add.image(W / 2, 150, 'logo'); this.logo.setScale(560 / this.logo.width);
    this.tweens.add({ targets: this.logo, scale: this.logo.scale * 1.03, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.featureTitle = goldText(this, W / 2, 130, 'HOLD & SPIN', 78).setVisible(false);
    this.featureSub = goldText(this, W / 2, 215, 'RESPINS: 3', 46, { colors: ['#ffffff', '#c8f4ff', '#58c8ff'] }).setVisible(false);
    this.topG.add([lvBg, xpBack, this.xpBar, this.levelText, this.dailyBtn, menu, this.logo, this.featureTitle, this.featureSub]);
    this.topG.add(this.plaque('GRAND', W / 2, 368, 600));
    this.topG.add(this.plaque('MAJOR', 190, 518, 340));
    this.topG.add(this.plaque('MINOR', 540, 518, 340));
    this.topG.add(this.plaque('MINI', 890, 518, 340));
  }

  private buildReels() {
    this.reels = new ReelSet(this, CELL_W, CELL_H, (c) => this.coinVal(c));
    const fw = this.reels.w + 112, fh = this.reels.h + 108;
    this.frame = (this.game.renderer.type === Phaser.WEBGL
      ? this.add.nineslice(0, 0, 'frame9', undefined, fw, fh, 56, 56, 54, 54)
      : this.add.image(0, 0, 'frame9').setDisplaySize(fw, fh)) as any;
    this.lineGfx = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.hwLayer = this.add.container(0, 0);
    this.reels.root.add(this.hwLayer);
    const holder = this.add.container(W / 2, 972, [this.reels.root, this.frame, this.lineGfx]);
    this.midG.add(holder);
    this.midG.setData('holder', holder);
  }

  private buildBottom() {
    // WIN meter
    const winBg = this.add.graphics();
    winBg.fillStyle(0x000000, 0.6).fillRoundedRect(W / 2 - 360, 1382, 720, 90, 30);
    winBg.lineStyle(4, 0xe0a83a, 1).strokeRoundedRect(W / 2 - 360, 1382, 720, 90, 30);
    this.winLabel = goldText(this, W / 2 - 270, 1427, 'WIN', 40);
    this.winText = goldText(this, W / 2 + 50, 1427, '0', 58);
    // balance / bet
    const panel = (x: number, label: string) => {
      const g = this.add.graphics();
      g.fillStyle(0x03202a, 0.85).fillRoundedRect(x - 230, 1486, 460, 92, 24);
      g.lineStyle(3, 0xb8862b, 1).strokeRoundedRect(x - 230, 1486, 460, 92, 24);
      const l = plainText(this, x, 1507, label, 22, '#e9c99a');
      const v = goldText(this, x, 1548, '0', 42);
      return { g, l, v };
    };
    const bal = panel(275, 'BALANCE'); this.balanceText = bal.v;
    const bt = panel(805, 'TOTAL BET'); this.betText = bt.v;
    this.betMinus = this.button(620, 1532, 68, 68, '−', () => this.changeBet(-1), 0x8a1245);
    this.betPlus = this.button(990, 1532, 68, 68, '+', () => this.changeBet(1), 0x8a1245);
    // spin
    this.spinBtn = this.add.container(W / 2, 1738);
    const spinImg = this.add.image(0, 0, 'spin'); spinImg.setScale(272 / spinImg.width);
    this.spinArrow = goldText(this, 0, 0, 'SPIN', 58, { colors: ['#ffffff', '#ffffff', '#e8ffe8'] });
    const spinGlow = this.add.image(0, 0, 'fx_glow').setScale(6.5).setTint(0x60ff90).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
    this.spinBtn.add([spinGlow, spinImg, this.spinArrow]);
    this.spinBtn.setSize(272, 272).setInteractive(new Phaser.Geom.Circle(136, 136, 136), Phaser.Geom.Circle.Contains);
    this.tweens.add({ targets: spinGlow, alpha: 0.12, duration: 900, yoyo: true, repeat: -1 });
    let pressTimer: Phaser.Time.TimerEvent | undefined; let longPressed = false;
    this.spinBtn.on('pointerdown', () => {
      this.snd.unlock(); longPressed = false;
      this.tweens.add({ targets: this.spinBtn, scale: 0.92, duration: 70, yoyo: true });
      pressTimer = this.time.delayedCall(650, () => { longPressed = true; if (!this.busy && !this.autoLeft) this.menus.autoPicker(); });
    });
    this.spinBtn.on('pointerup', () => { pressTimer?.remove(); if (!longPressed) this.onSpinPressed(); });
    this.spinBtn.on('pointerout', () => pressTimer?.remove());
    // auto + turbo
    this.autoBtn = this.button(200, 1738, 200, 104, '', () => this.onAutoPressed(), 0x0d6a26);
    this.autoText = plainText(this, 0, 0, 'AUTO', 34, '#ffffff'); this.autoBtn.add(this.autoText);
    this.turboBtn = this.button(880, 1738, 200, 104, '', () => this.toggleTurbo(), 0x8a1245);
    this.turboText = plainText(this, 0, 0, 'TURBO', 32, '#ffffff'); this.turboBtn.add(this.turboText);
    const discBg = this.add.rectangle(W / 2, 1898, 470, 36, 0x000000, 0.55).setStrokeStyle(1, 0xb8862b, 0.6);
    const disc = plainText(this, W / 2, 1897, 'Play coins only. Not real gambling.', 22, '#ffe9b8');
    this.botG.add([winBg, this.winLabel, this.winText, bal.g, bal.l, bal.v, bt.g, bt.l, bt.v, this.betMinus, this.betPlus, this.autoBtn, this.turboBtn, discBg, disc, this.spinBtn]);
  }

  private button(x: number, y: number, w: number, h: number, label: string, cb: () => void, color = 0x8a1245) {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    const draw = (hi: boolean) => {
      g.clear();
      g.fillStyle(0x000000, 0.45).fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, Math.min(24, h / 2));
      g.fillStyle(hi ? Phaser.Display.Color.IntegerToColor(color).lighten(18).color : color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, Math.min(24, h / 2));
      g.fillStyle(0xffffff, 0.16).fillRoundedRect(-w / 2 + 6, -h / 2 + 5, w - 12, h * 0.38, Math.min(18, h / 3));
      g.lineStyle(4, 0xe0a83a, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, Math.min(24, h / 2));
    };
    draw(false);
    c.add(g);
    if (label) c.add(plainText(this, 0, -2, label, Math.round(h * 0.55), '#ffe9b8'));
    c.setSize(w, h).setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => { this.snd.unlock(); draw(true); this.tweens.add({ targets: c, scale: 0.93, duration: 60, yoyo: true }); });
    c.on('pointerup', () => { draw(false); if (c.getData('disabled')) return; cb(); });
    c.on('pointerout', () => draw(false));
    return c;
  }
  private setEnabled(b: Phaser.GameObjects.Container, on: boolean) { b.setData('disabled', !on); b.setAlpha(on ? 1 : 0.45); }

  /** Distributes extra height on tall phones; keeps everything inside 1080 width. */
  layout() {
    const H = this.scale.height;
    const extra = Math.max(0, H - 1920);
    const VW = this.scale.width;
    this.cameras.main.setSize(VW, H);
    this.cameras.main.setScroll(-(VW - W) / 2, 0);
    const s = Math.max(VW / this.bg.width, H / this.bg.height);
    this.bg.setScale(s).setPosition(W / 2, 0);
    for (let i = 0; i < this.eyes.length; i++) { this.eyes[i].x = W / 2 + ((i ? 870 : 210) - 540) * s; this.eyes[i].y = 120 * s; }
    this.topG.y = extra * 0.3;
    this.midG.y = extra * 0.5;
    this.botG.y = extra * 0.85;
    const embers = this.bgLayer.getData('embers') as Phaser.GameObjects.Container;
    this.fx.ambientEmbers(embers, W, H);
    this.reels.updateMask();
  }

  // -------------------------------------------------------------- helpers
  private coinVal(c: CoinVal) { return coinValue(c, this.state.bet, this.state.data.growth); }
  get turbo() { return this.state.data.settings.turbo; }
  private wait(ms: number) { return new Promise<void>((r) => this.time.delayedCall(ms, r)); }
  /** Wait for ms or until the player taps (skip). */
  private waitOrTap(ms: number): Promise<void> {
    this.skipFlag = false;
    return new Promise((res) => {
      const start = this.time.now;
      const ev = this.time.addEvent({ delay: 30, loop: true, callback: () => {
        if (this.skipFlag || this.time.now - start >= ms) { ev.remove(); res(); }
      } });
    });
  }

  private introGrid() {
    const g: SpinOutcome['grid'] = [];
    const pattern: any[][] = [
      ['A', 'COIN', 'ACCORDION', 'K'], ['TRUMPET', 'WILD', 'Q', 'COIN'], ['SIRENA', 'GUITAR', 'COIN', 'J'], ['MARACAS', 'Q', 'WILD', 'A'], ['T', 'COIN', 'TRUMPET', 'ACCORDION'],
    ];
    const coins: CoinVal[] = [{ kind: 'cash', mult: 300 / 128 }, { kind: 'jackpot', tier: 'MINI' }, { kind: 'cash', mult: 900 / 128 }, { kind: 'cash', mult: 100 / 128 }];
    let k = 0;
    for (let c = 0; c < 5; c++) g.push(pattern[c].map((sym) => (sym === 'COIN' ? { sym, coin: coins[k++ % coins.length] } : { sym })));
    return g;
  }

  private applySettings() {
    const st = this.state.data.settings;
    this.snd.setVolumes(st.music, st.sfx);
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const low = st.lowFx === null ? reduced || this.autoLowFx : st.lowFx;
    this.fx.setLowFx(low);
    this.state.save();
    this.refreshButtons();
  }
  private autoLowFx = false;

  // -------------------------------------------------------------- per-frame
  private tick(_t: number, dt: number) {
    // jackpot meters creep up
    this.state.tickGrowth(dt / 1000);
    if (this.time.now - this.lastGrowthSave > 5000 && !this.busy) { this.lastGrowthSave = this.time.now; this.state.save(); }
    for (const [tier, t] of this.jpTexts) {
      const v = full(this.state.jackpot(tier));
      if (t.text !== v) t.setText(v);
    }
    // FPS watchdog for auto low-FX
    if (this.fpsSamples.length < 240) {
      this.fpsSamples.push(this.game.loop.actualFps);
      if (this.fpsSamples.length === 240) {
        const avg = this.fpsSamples.slice(60).reduce((a, b) => a + b, 0) / 180;
        if (avg < 40) { this.autoLowFx = true; this.applySettings(); }
      }
    }
  }

  // -------------------------------------------------------------- refresh UI
  refreshAll() {
    this.balanceText.setText(full(this.shownBalance));
    this.betText.setText(short(this.state.bet) + (this.state.bet === MAX_BET ? ' MAX' : ''));
    this.levelText.setText(`LV ${this.state.data.level}`);
    this.xpBar.width = 150 * Math.min(1, this.state.data.xp / xpForLevel(this.state.data.level));
    this.refreshDaily();
    this.refreshButtons();
  }
  private refreshDaily() {
    const ms = this.state.dailyReadyIn();
    if (ms <= 0) { this.dailyText.setText('🎁 FREE ' + short(DAILY_BONUS.amount)); this.dailyText.setColor('#ffe680'); }
    else { const s = Math.ceil(ms / 1000); this.dailyText.setText(`🎁 ${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`); this.dailyText.setColor('#e9c99a'); }
  }
  private refreshButtons() {
    const idle = !this.busy;
    this.setEnabled(this.betMinus, idle && this.state.data.betIndex > 0);
    this.setEnabled(this.betPlus, idle && this.state.data.betIndex < BETS.length - 1);
    this.turboText.setText(this.turbo ? 'TURBO\nON' : 'TURBO').setFontSize(this.turbo ? 28 : 32);
    this.turboText.setColor(this.turbo ? '#ffe680' : '#ffffff');
    this.autoText.setText(this.autoLeft > 0 ? `STOP\n${this.autoLeft === Infinity ? '∞' : this.autoLeft}` : 'AUTO').setFontSize(this.autoLeft > 0 ? 30 : 34);
    this.spinArrow.setText(this.busy ? (this.reelsSpinning ? 'STOP' : '•••') : 'SPIN');
  }
  private balTween?: Phaser.Tweens.Tween;
  private animateBalance(to: number, ms = 600) {
    const from = this.shownBalance; this.shownBalance = to;
    const o = { v: from };
    this.balTween?.stop();
    this.balTween = this.tweens.add({ targets: o, v: to, duration: ms, ease: 'Cubic.easeOut', onUpdate: () => this.balanceText.setText(full(o.v)), onComplete: () => this.balanceText.setText(full(to)) });
  }
  private setWin(v: number, animate = true, ms = 700): Promise<void> {
    const from = this.shownWin; this.shownWin = v;
    if (!animate || from === v) { this.winText.setText(v ? full(v) : '0'); return Promise.resolve(); }
    const o = { v: from };
    return new Promise((res) => this.tweens.add({ targets: o, v, duration: ms, ease: 'Cubic.easeOut', onUpdate: () => this.winText.setText(full(o.v)), onComplete: () => { this.winText.setText(full(v)); res(); } }));
  }

  // -------------------------------------------------------------- controls
  private changeBet(d: number) {
    if (this.busy) return;
    this.state.setBetIndex(this.state.data.betIndex + d);
    this.snd.play('coin_collect', { rate: 0.8 + this.state.data.betIndex * 0.08 });
    this.reels.setGrid(this.lastGrid ?? this.introGrid()); // re-label coin values
    this.refreshAll();
    this.tweens.add({ targets: this.betText, scale: 1.15, duration: 90, yoyo: true });
  }
  private toggleTurbo() { this.state.data.settings.turbo = !this.turbo; this.state.save(); this.refreshButtons(); }
  private onAutoPressed() {
    if (this.autoLeft > 0) { this.autoLeft = 0; this.refreshButtons(); return; }
    if (this.demo) return;
    this.menus.autoPicker();
  }
  private startAuto(n: number) { this.autoLeft = n; this.refreshButtons(); if (!this.busy) this.runSpin(); }
  onSpinPressed() {
    if (this.menus.isOpen) return;
    if (this.busy) { if (this.reelsSpinning) this.reels.slamStop(); else this.skipFlag = true; return; }
    if (this.autoLeft > 0) { this.autoLeft = 0; this.refreshButtons(); return; }
    this.runSpin();
  }

  private claimDaily() {
    if (this.busy) { this.menus.toast('Finish the spin first'); return; }
    const got = this.state.claimDaily();
    if (!got) { this.menus.toast(`Next free coins in ${Math.ceil(this.state.dailyReadyIn() / 60000)} min`); return; }
    this.snd.play('win_big'); this.fx.burstCoins(770, 80 + this.topG.y, 30); this.fx.coinShower(40, 1200);
    this.animateBalance(this.state.balance, 1200);
    this.menus.toast(`+${short(got)} free play coins!`);
    this.refreshAll();
  }

  // -------------------------------------------------------------- spin flow
  async runSpin(force?: ForceKind) {
    if (this.busy) return;
    if (!force && this.forceNext) { force = this.forceNext; this.forceNext = null; }
    if (!this.state.canSpin()) {
      if (this.state.balance < this.state.bet) {
        const refill = this.state.refillIfBroke();
        if (refill) { this.menus.toast(`Out of coins! Here's a free refill to ${short(this.state.balance)}`); this.animateBalance(this.state.balance); }
        else this.menus.toast('Not enough coins. Lower your bet or claim the bonus.');
      }
      this.autoLeft = 0; this.refreshButtons();
      return;
    }
    this.busy = true;
    this.idleLineTimer?.remove(); this.lineGfx.clear(); this.reels.dimExcept(null);
    let result: SpinResult | null = null;
    try {
      result = this.state.beginSpin(force);
      if (!result) { this.busy = false; return; }
      if (this.autoLeft > 0 && this.autoLeft !== Infinity) this.autoLeft--;
      this.animateBalance(this.state.balance, 300);
      this.setWin(0, false);
      this.refreshButtons();
      await this.playOutcome(result.base, result, false);
      if (result.base.holdWin) await this.playHoldWin(result.base.holdWin, result.bet);
      if (result.freeSpins.length) await this.playFreeSpins(result);
      // final celebration on the spin's total
      const x = result.totalWin / result.bet;
      if (x >= WIN_TIERS.BIG) await this.bigWin(result.totalWin, result.bet);
    } catch (e: any) {
      console.error(e); this.errors.push(String(e?.stack || e));
    } finally {
      const rep = this.state.settle();
      this.reelsSpinning = false;
      this.snd.loop('reel_loop', false);
      if (rep) {
        this.animateBalance(this.state.balance, rep.win ? 900 : 300);
        if (result) this.setWin(result.totalWin, false);
        if (rep.levelUps) this.levelUp(rep.levelReward);
        rep.newAchievements.forEach((id, i) => this.time.delayedCall(600 + i * 1800, () => this.menus.toast('🏆 ' + (ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id), 1700)));
      }
      this.busy = false;
      this.spinCount++;
      this.refreshAll();
      if (result && result.base.lineWins.length && !result.freeSpins.length && !result.base.holdWin) this.startIdleLines(result.base);
    }
    if (this.demo && this.demo.saved && (this.demo as any).exit) { this.finishDemo(); return; }
    if (this.autoLeft > 0 || this.demo) this.time.delayedCall(this.turbo ? 150 : 400, () => { if ((this.autoLeft > 0 || this.demo) && !this.busy) this.runSpin(); });
  }

  /** Spin the reels to an outcome and present its line/scatter wins. */
  private async playOutcome(o: SpinOutcome, r: SpinResult, inFree: boolean) {
    this.reelsSpinning = true; this.refreshButtons();
    this.snd.play('spin'); this.snd.loop('reel_loop', true);
    const ant = anticipationColumns(o.grid);
    let coinsSoFar = 0, scatSoFar = 0;
    await this.reels.spin(o.grid, {
      turbo: this.turbo,
      anticipation: ant,
      onColumnStop: (c) => {
        this.snd.play('reel_stop', { volume: 0.9, detune: c * 40 });
        const col = o.grid[c];
        const coins = col.filter((x) => x.sym === 'COIN').length, sc = col.filter((x) => x.sym === 'SIRENA').length;
        coinsSoFar += coins; scatSoFar += sc;
        if (coins) { this.snd.play('coin_land', { detune: coinsSoFar * 60 }); }
        if (sc) this.snd.play('bonus_trigger', { volume: 0.35, rate: 1.6 + scatSoFar * 0.1 });
        for (let r2 = 0; r2 < GRID.rows; r2++) {
          const cell = col[r2];
          if (cell.sym === 'COIN' || cell.sym === 'SIRENA') {
            const obj = this.reels.cell(c, r2); const p = this.reels.cellWorld(c, r2);
            this.tweens.add({ targets: obj, scale: 1.18, duration: 120, yoyo: true });
            this.fx.sparkle(p.x, p.y + this.midG.y * 0, 8);
          }
        }
        if (c === GRID.cols - 1) this.snd.loop('reel_loop', false);
      },
      onAnticipate: () => this.snd.play('lightning', { volume: 0.5 }),
    });
    this.reelsSpinning = false; this.refreshButtons();
    this.lastGrid = o.grid;
    // present line wins + scatter
    const lineSum = o.lineWin + o.scatterWin;
    if (o.lineWins.length || o.scatterWin) {
      const keep = new Set<string>();
      o.lineWins.forEach((lw) => lw.cells.forEach(([c, rr]) => keep.add(`${c},${rr}`)));
      if (o.scatterWin) o.grid.forEach((col, c) => col.forEach((cell, rr) => { if (cell.sym === 'SIRENA') keep.add(`${c},${rr}`); }));
      this.drawLines(o.lineWins.map((l) => l.line));
      this.reels.dimExcept(keep, 0.45);
      keep.forEach((k) => { const [c, rr] = k.split(',').map(Number); const obj = this.reels.cell(c, rr); this.tweens.add({ targets: obj, scale: 1.12, duration: 220, yoyo: true, repeat: 1 }); });
      const x = lineSum / r.bet;
      this.snd.play(x >= WIN_TIERS.BIG ? 'win_big' : 'win_small', { volume: x >= WIN_TIERS.BIG ? 0.6 : 0.9 });
      this.fx.sparkle(W / 2, this.winText.y + this.botG.y, 18);
      await this.setWin(this.shownWin + lineSum, true, this.turbo ? 350 : 800);
      if (inFree && o.multiplier > 1) this.menus.toast(`x${o.multiplier} free spin win: +${short(lineSum)}`, 1200);
      await this.waitOrTap(this.turbo ? 400 : 900);
      this.lineGfx.clear(); this.reels.dimExcept(null);
    }
    if (o.freeSpinsAwarded && inFree) {
      this.snd.play('bonus_trigger'); this.fx.flash(250);
      await this.banner(`+${o.freeSpinsAwarded} FREE SPINS`, 'RETRIGGER!', 1600);
    }
  }

  private drawLines(lines: number[], alpha = 1) {
    const g = this.lineGfx; g.clear();
    const colors = [0xffe14a, 0xff4a6a, 0x4affb0, 0x4ac8ff, 0xff9a2a, 0xd07aff];
    lines.forEach((li, i) => {
      const pts = PAYLINES[li].map((r, c) => { const p = this.reels.cellLocal(c, r); return new Phaser.Math.Vector2(p.x, p.y); });
      pts.unshift(new Phaser.Math.Vector2(pts[0].x - CELL_W / 2, pts[0].y));
      pts.push(new Phaser.Math.Vector2(pts[pts.length - 1].x + CELL_W / 2, pts[pts.length - 1].y));
      const col = colors[i % colors.length];
      g.lineStyle(18, col, 0.25 * alpha); g.strokePoints(pts);
      g.lineStyle(7, col, 0.95 * alpha); g.strokePoints(pts);
      g.lineStyle(2, 0xffffff, alpha); g.strokePoints(pts);
    });
  }

  private startIdleLines(o: SpinOutcome) {
    let i = 0;
    const show = () => {
      if (this.busy) return;
      const lw = o.lineWins[i % o.lineWins.length]; i++;
      this.drawLines([lw.line], 0.9);
      const keep = new Set(lw.cells.map(([c, r]) => `${c},${r}`));
      this.reels.dimExcept(keep, 0.55);
    };
    this.idleLineTimer = this.time.addEvent({ delay: 1300, loop: true, callback: show, startAt: 1300 });
  }

  // -------------------------------------------------------------- banners & celebrations
  private async banner(title: string, sub: string, ms: number, color: string[] = ['#ffffff', '#ffe680', '#ff9a1a']) {
    const H = this.scale.height;
    const dim = this.add.rectangle(W / 2, H / 2, W * 3, H, 0x000000, 0).setInteractive();
    const rays = this.fx.rays(this.overlay, W / 2, H * 0.45, 14, 900);
    rays.setAlpha(0);
    const t = goldText(this, W / 2, H * 0.43, title, 104, { colors: color }).setScale(0);
    const s = goldText(this, W / 2, H * 0.43 + 110, sub, 52, { colors: ['#ffffff', '#c8f4ff', '#58c8ff'] }).setAlpha(0);
    this.overlay.add([dim, t, s]); this.overlay.sendToBack(dim);
    this.tweens.add({ targets: dim, fillAlpha: 0.6, duration: 200 });
    this.tweens.add({ targets: rays, alpha: 1, duration: 300 });
    this.tweens.add({ targets: t, scale: 1, duration: 520, ease: 'Back.easeOut' });
    this.tweens.add({ targets: s, alpha: 1, duration: 400, delay: 250 });
    this.fx.fireworks(W / 2, H * 0.43, 40); this.fx.shake(250, 0.01);
    await this.waitOrTap(ms);
    this.tweens.add({ targets: [t, s, rays, dim], alpha: 0, duration: 250, onComplete: () => { t.destroy(); s.destroy(); rays.destroy(); dim.destroy(); } });
    await this.wait(260);
  }

  /** BIG / MEGA / EPIC celebration with count-up; tap to skip. */
  private async bigWin(amount: number, bet: number) {
    const x = amount / bet;
    const tier: Tier = x >= WIN_TIERS.EPIC ? 'EPIC' : x >= WIN_TIERS.MEGA ? 'MEGA' : 'BIG';
    const H = this.scale.height;
    const lv = tier === 'EPIC' ? 3 : tier === 'MEGA' ? 2 : 1;
    const dur = this.turbo ? 1500 + lv * 500 : 2500 + lv * 1500;
    this.snd.duckMusic(true);
    this.snd.play(lv >= 2 ? 'jackpot' : 'win_big');
    const dim = this.add.rectangle(W / 2, H / 2, W * 3, H, 0x000000, 0).setInteractive();
    this.overlay.add(dim);
    this.tweens.add({ targets: dim, fillAlpha: 0.65, duration: 250 });
    const rays = this.fx.rays(this.overlay, W / 2, H * 0.42, 10 + lv * 4, 1000, lv === 3 ? 0xff80ff : 0xffd060);
    const colors = lv === 3 ? ['#ffffff', '#ffb0ff', '#c040ff'] : lv === 2 ? ['#ffffff', '#a8ffef', '#20c8a0'] : ['#ffffff', '#ffe680', '#ff9a1a'];
    const title = goldText(this, W / 2, H * 0.36, `${tier} WIN`, 150, { colors }).setScale(0);
    const amt = goldText(this, W / 2, H * 0.36 + 215, '0', 110);
    this.overlay.add([title, amt]);
    this.tweens.add({ targets: title, scale: 1, duration: 600, ease: 'Back.easeOut' });
    this.tweens.add({ targets: title, angle: { from: -3, to: 3 }, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.fx.coinsInto(this.overlay, this.overlay.getIndex(rays) + 1);
    this.fx.coinShower(25 + lv * 30, dur);
    this.fx.shake(300 + lv * 150, 0.006 * lv); this.fx.zoomPunch(1.02 + lv * 0.02);
    const fw = this.time.addEvent({ delay: 700 - lv * 120, loop: true, callback: () => this.fx.fireworks(150 + Math.random() * 780, H * (0.2 + Math.random() * 0.4), 30 + lv * 10) });
    const conf = lv >= 2 ? this.fx.confetti(W, dur / 1000) : null;
    const o = { v: 0 };
    const tw = this.tweens.add({ targets: o, v: amount, duration: dur, ease: 'Quad.easeOut', onUpdate: () => amt.setText(full(o.v)) });
    this.skipFlag = false;
    await this.waitOrTap(dur);
    tw.complete(); amt.setText(full(amount));
    this.tweens.add({ targets: amt, scale: 1.2, duration: 160, yoyo: true });
    await this.waitOrTap(this.autoLeft || this.demo ? 900 : 1600);
    fw.remove(); conf?.remove(); this.fx.stopShower();
    this.time.delayedCall(1500, () => this.fx.coinsInto(null));
    this.tweens.add({ targets: [title, amt, rays, dim], alpha: 0, duration: 300, onComplete: () => { title.destroy(); amt.destroy(); rays.destroy(); dim.destroy(); } });
    this.snd.duckMusic(false);
    await this.wait(320);
  }

  /** Jackpot sequence: darken, title explodes in, coin shower, lightning, fireworks, fanfare, count-up, award. */
  private async jackpotSequence(tier: JackpotTier, amount: number) {
    const H = this.scale.height;
    const lv = tier === 'GRAND' ? 4 : tier === 'MAJOR' ? 3 : tier === 'MINOR' ? 2 : 1;
    const jp = JP_COLORS[tier];
    this.snd.duckMusic(true);
    const dim = this.add.rectangle(W / 2, H / 2, W * 3, H, 0x000000, 0).setInteractive();
    this.overlay.add(dim);
    await new Promise<void>((r) => this.tweens.add({ targets: dim, fillAlpha: 0.82, duration: 350, onComplete: () => r() }));
    this.snd.play('jackpot', { volume: 1 }); this.snd.play('lightning');
    this.fx.flash(300, 255, 255, 255);
    const rays = this.fx.rays(this.overlay, W / 2, H * 0.4, 12 + lv * 4, 1100, jp.tint);
    const coin = this.add.image(W / 2, H * 0.4, jp.tex).setScale(0);
    const title = goldText(this, W / 2, H * 0.4, tier, 170, { colors: ['#ffffff', '#fff2a0', jp.css] }).setScale(4).setAlpha(0);
    const sub = goldText(this, W / 2, H * 0.4 - 190, 'JACKPOT!', 90).setAlpha(0);
    const amt = goldText(this, W / 2, H * 0.4 + 200, '0', 104);
    this.overlay.add([coin, title, sub, amt]);
    this.tweens.add({ targets: coin, scale: 2.2, duration: 700, ease: 'Back.easeOut' });
    this.tweens.add({ targets: coin, angle: 360, duration: 6000, repeat: -1 });
    this.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 450, ease: 'Cubic.easeIn', delay: 150, onComplete: () => { this.fx.shake(500, 0.02); this.fx.zoomPunch(1.08, 300); this.fx.fireworks(W / 2, H * 0.4, 80); } });
    this.tweens.add({ targets: sub, alpha: 1, y: H * 0.4 - 170, duration: 400, delay: 500 });
    this.fx.coinsInto(this.overlay, this.overlay.getIndex(rays) + 1); // coins fall behind the title
    this.fx.coinShower(25 + lv * 18, 2500 + lv * 1500);
    const bolts = this.time.addEvent({ delay: 380 - lv * 50, loop: true, callback: () => {
      const a = Math.random() * Math.PI * 2; const r = 420 + Math.random() * 200;
      this.fx.lightning(this.overlay, W / 2, H * 0.4, W / 2 + Math.cos(a) * r, H * 0.4 + Math.sin(a) * r, jp.tint === 0xff3030 ? 0xffb0a0 : 0x9fe8ff, 6);
      if (Math.random() < 0.4) this.snd.play('lightning', { volume: 0.35 });
    } });
    const fw = this.time.addEvent({ delay: 600 - lv * 80, loop: true, callback: () => this.fx.fireworks(120 + Math.random() * 840, H * (0.15 + Math.random() * 0.5), 30 + lv * 10) });
    const conf = this.fx.confetti(W, 1.5 + lv);
    const dur = (this.turbo ? 1500 : 2500) + lv * 900;
    const o = { v: 0 };
    const tw = this.tweens.add({ targets: o, v: amount, duration: dur, ease: 'Quad.easeOut', delay: 500, onUpdate: () => amt.setText(full(o.v)) });
    await this.waitOrTap(dur + 500);
    tw.complete(); amt.setText(full(amount)); this.snd.play('win_big');
    const tap = plainText(this, W / 2, H * 0.4 + 320, 'TAP TO COLLECT', 40, '#ffe680').setAlpha(0);
    this.overlay.add(tap); this.tweens.add({ targets: tap, alpha: 1, duration: 300, yoyo: true, repeat: -1, hold: 400 });
    await this.waitOrTap(this.autoLeft || this.demo ? 1500 : 6000);
    bolts.remove(); fw.remove(); conf.remove(); this.fx.stopShower();
    this.time.delayedCall(1500, () => this.fx.coinsInto(null));
    const plq = this.jpPlaques.get(tier)!;
    this.tweens.add({ targets: plq, scale: 1.15, duration: 200, yoyo: true, repeat: 2 });
    this.tweens.add({ targets: [coin, title, sub, amt, rays, dim, tap], alpha: 0, duration: 450, onComplete: () => [coin, title, sub, amt, rays, dim, tap].forEach((x) => x.destroy()) });
    this.snd.duckMusic(false);
    await this.wait(470);
  }

  private levelUp(reward: number) {
    this.snd.play('win_small');
    this.menus.toast(`⭐ LEVEL ${this.state.data.level}! +${short(reward)} bonus coins`, 2600);
    this.fx.sparkle(150, 52 + this.topG.y, 20);
  }

  // -------------------------------------------------------------- HOLD & SPIN
  private async playHoldWin(hw: HoldWinResult, bet: number) {
    this.idleLineTimer?.remove();
    // trigger moment: lightning between coins, banner
    this.snd.play('bonus_trigger'); this.snd.play('lightning');
    const pts = hw.initial.map((pc) => this.reels.cellWorld(pc.col, pc.row));
    for (let i = 0; i < pts.length - 1; i++) this.time.delayedCall(i * 70, () => this.fx.lightning(this.fxTop, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y));
    hw.initial.forEach((pc) => { const o = this.reels.cell(pc.col, pc.row); this.tweens.add({ targets: o, scale: 1.25, duration: 160, yoyo: true, repeat: 2 }); });
    this.fx.shake(300, 0.012);
    await this.wait(700);
    await this.banner('FIESTA CASH!', `${hw.initial.length} COINS · HOLD & SPIN`, 1800, ['#ffffff', '#ffe680', '#ff4a8a']);
    this.snd.duckMusic(true);
    // enter mode
    this.logo.setVisible(false);
    this.featureTitle.setText('HOLD & SPIN').setVisible(true);
    this.featureSub.setText('RESPINS: 3').setVisible(true);
    this.reels.dimExcept(new Set(hw.initial.map((p) => `${p.col},${p.row}`)), 0);
    const cellObjs = new Map<string, { obj: Phaser.GameObjects.Container; border: Phaser.GameObjects.Graphics; pc: PlacedCoin }>();
    const empties = new Map<string, Phaser.GameObjects.Container>();
    const lock = (pc: PlacedCoin, fresh: boolean) => {
      const k = `${pc.col},${pc.row}`;
      const p = this.reels.cellLocal(pc.col, pc.row);
      const obj = makeSymbol(this, { sym: 'COIN', coin: pc.coin }, CELL_W, (c) => this.coinVal(c));
      obj.setPosition(p.x, p.y);
      const border = this.fx.lightningBorder(this.hwLayer, p.x, p.y, CELL_W - 10, CELL_H - 10);
      this.hwLayer.add(obj);
      cellObjs.set(k, { obj, border, pc });
      empties.get(k)?.destroy(); empties.delete(k);
      if (fresh) {
        obj.setScale(1.8).setAlpha(0);
        this.tweens.add({ targets: obj, scale: 1, alpha: 1, duration: 300, ease: 'Back.easeOut' });
        const w = this.reels.cellWorld(pc.col, pc.row);
        this.fx.lightning(this.fxTop, w.x, w.y - 500, w.x, w.y, 0x9fe8ff, 8);
        this.fx.sparkle(w.x, w.y, 18); this.fx.flash(120, 160, 220, 255);
      }
    };
    // empty tiles
    for (let c = 0; c < GRID.cols; c++) for (let r = 0; r < GRID.rows; r++) {
      const p = this.reels.cellLocal(c, r);
      const t = this.add.container(p.x, p.y);
      const bgc = this.add.rectangle(0, 0, CELL_W - 12, CELL_H - 12, 0x04222a, 0.9).setStrokeStyle(3, 0x6a3a10);
      const ghost = this.add.image(0, 0, 'coin_blur').setScale((CELL_W * 0.8) / 240).setAlpha(0);
      t.add([bgc, ghost]); t.setData('ghost', ghost);
      this.hwLayer.add(t); empties.set(`${c},${r}`, t);
    }
    hw.initial.forEach((pc) => lock(pc, false));
    const arcs = this.time.addEvent({ delay: this.fx.lowFx ? 900 : 380, loop: true, callback: () => {
      const list = [...cellObjs.values()];
      if (list.length < 2) return;
      const a = list[(Math.random() * list.length) | 0].pc, b2 = list[(Math.random() * list.length) | 0].pc;
      if (a === b2) return;
      const pa = this.reels.cellWorld(a.col, a.row), pb = this.reels.cellWorld(b2.col, b2.row);
      this.fx.lightning(this.fxTop, pa.x, pa.y, pb.x, pb.y, 0x9fe8ff, 4);
    } });
    await this.wait(500);
    let respins = HOLD_WIN.respins;
    for (const step of hw.steps) {
      // spin empty cells
      this.featureSub.setText(`RESPINS: ${respins}`);
      this.snd.play('spin', { volume: 0.6 });
      for (const e of empties.values()) {
        const ghost = e.getData('ghost') as Phaser.GameObjects.Image;
        ghost.setAlpha(0.7);
        this.tweens.add({ targets: ghost, y: { from: -40, to: 40 }, duration: 90, repeat: -1, yoyo: true });
      }
      await this.wait(this.turbo ? 450 : 850);
      for (const e of empties.values()) { const g = e.getData('ghost') as Phaser.GameObjects.Image; this.tweens.killTweensOf(g); g.setAlpha(0).setY(0); }
      this.snd.play('reel_stop');
      if (step.newCoins.length) {
        for (const pc of step.newCoins) { lock(pc, true); this.snd.play('coin_land'); this.snd.play('lightning', { volume: 0.4 }); await this.wait(this.turbo ? 120 : 260); }
        respins = step.respinsLeft;
        this.featureSub.setText(`RESPINS: ${respins}`);
        this.tweens.add({ targets: this.featureSub, scale: 1.35, duration: 160, yoyo: true });
        this.fx.sparkle(W / 2, this.featureSub.y + this.topG.y, 20);
      } else {
        respins = step.respinsLeft;
        this.featureSub.setText(`RESPINS: ${respins}`);
      }
      await this.wait(this.turbo ? 250 : 500);
    }
    // collect
    arcs.remove();
    this.featureSub.setText(hw.full ? 'FULL SCREEN!' : 'COLLECT!');
    if (hw.full) { this.snd.play('bonus_trigger'); this.fx.flash(400, 255, 80, 80); this.fx.shake(600, 0.02); await this.wait(900); }
    await this.wait(400);
    let running = this.shownWin;
    const ordered = [...hw.coins].sort((a, b) => a.col - b.col || a.row - b.row);
    let n = 0;
    const meter = { x: W / 2 + 50, y: this.winText.y + this.botG.y };
    for (const pc of ordered) {
      const co = cellObjs.get(`${pc.col},${pc.row}`)!;
      const w = this.reels.cellWorld(pc.col, pc.row);
      this.tweens.add({ targets: co.obj, scale: 1.3, duration: 120, yoyo: true });
      const fly = this.add.image(w.x, w.y, pc.coin.kind === 'jackpot' ? JP_COLORS[pc.coin.tier].tex : 'coin').setScale(0.5);
      this.fxTop.add(fly);
      this.tweens.add({ targets: fly, x: meter.x, y: meter.y, scale: 0.18, duration: this.turbo ? 220 : 380, ease: 'Cubic.easeIn', onComplete: () => { fly.destroy(); this.fx.sparkle(meter.x, meter.y, 10); } });
      await this.wait(this.turbo ? 220 : 380);
      if (pc.coin.kind === 'jackpot') {
        await this.jackpotSequence(pc.coin.tier, pc.value);
      } else {
        this.snd.play('coin_collect', { rate: 1 + Math.min(1, n * 0.04) });
      }
      co.border.destroy(); co.obj.setAlpha(0.35);
      running += pc.value; n++;
      this.setWin(running, true, this.turbo ? 150 : 260);
      this.tweens.add({ targets: this.winText, scale: 1.12, duration: 80, yoyo: true });
    }
    for (const j of hw.jackpots.filter((x) => x.reason === 'fullscreen')) {
      await this.jackpotSequence(j.tier, j.amount);
      running += j.amount; this.setWin(running, true, 600);
    }
    await this.wait(600);
    // exit mode
    for (const { border, obj } of cellObjs.values()) { border.destroy(); obj.destroy(); }
    for (const e of empties.values()) e.destroy();
    this.hwLayer.removeAll(true);
    this.reels.dimExcept(null);
    this.featureTitle.setVisible(false); this.featureSub.setVisible(false); this.logo.setVisible(true);
    this.snd.duckMusic(false);
    void bet;
  }

  // -------------------------------------------------------------- FREE SPINS
  private async playFreeSpins(r: SpinResult) {
    // highlight scatters
    const keep = new Set<string>();
    r.base.grid.forEach((col, c) => col.forEach((cell, rr) => { if (cell.sym === 'SIRENA') keep.add(`${c},${rr}`); }));
    this.reels.dimExcept(keep, 0.35);
    keep.forEach((k) => { const [c, rr] = k.split(',').map(Number); this.tweens.add({ targets: this.reels.cell(c, rr), scale: 1.25, duration: 200, yoyo: true, repeat: 3 }); });
    this.snd.play('bonus_trigger'); await this.wait(900);
    this.reels.dimExcept(null);
    await this.banner(`${r.base.freeSpinsAwarded} FREE SPINS`, `LA SIRENA CANTA · ALL WINS x${FREE_SPINS.winMultiplier}`, 2000);
    this.logo.setVisible(false);
    this.featureTitle.setText('FREE SPINS').setVisible(true);
    this.bg.setTint(0xffb0ff, 0xffb0ff, 0xffd090, 0xffd090);
    let total = r.base.freeSpinsAwarded;
    let fsWin = 0;
    for (let i = 0; i < r.freeSpins.length; i++) {
      const o = r.freeSpins[i];
      this.featureSub.setText(`${i + 1} / ${total}  ·  x${FREE_SPINS.winMultiplier}`).setVisible(true);
      await this.wait(this.turbo ? 150 : 350);
      await this.playOutcome(o, r, true);
      if (o.holdWin) await this.playHoldWin(o.holdWin, r.bet);
      this.featureTitle.setText('FREE SPINS').setVisible(true); this.logo.setVisible(false);
      total += o.freeSpinsAwarded;
      fsWin += o.win;
    }
    this.bg.clearTint();
    this.featureTitle.setVisible(false); this.featureSub.setVisible(false); this.logo.setVisible(true);
    await this.banner('FREE SPINS WIN', full(fsWin), 2200);
  }

  // -------------------------------------------------------------- demo mode
  private startDemo() {
    if (this.busy || this.demo) return;
    this.demo = { saved: this.state };
    this.state = new GameState(new MemoryKV(), 'demo-' + Date.now().toString(36));
    this.state.data.settings = { ...this.demo.saved.data.settings };
    this.state.setBetIndex(2); this.balTween?.stop();
    this.shownBalance = this.state.balance; this.shownWin = 0; this.setWin(0, false);
    this.refreshAll();
    this.menus.toast('DEMO MODE · tap anywhere to exit', 2500);
    this.time.delayedCall(800, () => { this.skipFlag = false; if (this.demo) this.runSpin(); });
  }
  private stopDemo() {
    if (!this.demo) return;
    (this.demo as any).exit = true;
    if (!this.busy) this.finishDemo();
  }
  private finishDemo() {
    if (!this.demo) return;
    this.state = this.demo.saved; this.demo = null; this.autoLeft = 0; this.balTween?.stop();
    this.shownBalance = this.state.balance; this.setWin(0, false);
    this.reels.setGrid(this.lastGrid ?? this.introGrid());
    this.refreshAll(); this.menus.toast('Demo ended');
  }

  // -------------------------------------------------------------- debug / test hooks
  private exposeDebug() {
    const self = this;
    (window as any).__DF = {
      get busy() { return self.busy; },
      get spins() { return self.spinCount; },
      get balance() { return self.state.balance; },
      get shownBalance() { return self.shownBalance; },
      get balanceText() { return self.balanceText.text; },
      get bet() { return self.state.bet; },
      get pending() { return self.state.data.pending; },
      get errors() { return self.errors; },
      get lastHistory() { return self.state.data.history[0]; },
      get stats() { return self.state.data.stats; },
      forceNext(kind: ForceKind) { self.forceNext = kind; },
      spin(kind?: ForceKind) { self.runSpin(kind); },
      setBet(i: number) { self.state.setBetIndex(i); self.refreshAll(); },
      skip() { self.skipFlag = true; },
      press() { self.onSpinPressed(); },
      menus: () => self.menus,
      /** Visual preview of a jackpot celebration (no coins are paid). */
      previewJackpot(tier: JackpotTier) { if (self.busy) return; self.busy = true; self.refreshButtons(); self.jackpotSequence(tier, self.state.jackpot(tier)).finally(() => { self.busy = false; self.refreshButtons(); }); },
      get phase() { return self.overlay.list.length ? 'overlay' : 'idle'; },
      countScatters,
    };
  }
}
