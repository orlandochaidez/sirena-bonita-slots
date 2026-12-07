import { GameState, ACHIEVEMENTS, xpForLevel } from '../engine/state';
import { paytableHtml } from '../paytable/paytableHtml';
import { short, full } from './format';
import { DAILY_BONUS } from '../engine/config';

const CSS = `
#dfui{position:absolute;inset:0;pointer-events:none;z-index:10;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#dfui .scrim{position:absolute;inset:0;background:rgba(2,16,22,.72);pointer-events:auto;display:flex;align-items:center;justify-content:center;animation:dffade .18s ease-out}
@keyframes dffade{from{opacity:0}to{opacity:1}}
@keyframes dftoast{from{transform:translateX(-50%) scale(.9);opacity:0}to{transform:translateX(-50%) scale(1);opacity:1}}
@keyframes dfpop{from{transform:scale(.9);opacity:0}to{transform:scale(1);opacity:1}}
#dfui .panel{position:relative;width:min(92vw,560px);max-height:min(84vh,900px);overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;
 background:linear-gradient(180deg,#0a4a56,#06303c 55%,#04222c);border:3px solid #e0a83a;border-radius:22px;box-shadow:0 0 0 2px #5a3000 inset,0 0 40px rgba(255,180,60,.35),0 20px 60px #000;
 color:#ffe9b8;padding:22px 20px 26px;animation:dfpop .2s ease-out;box-sizing:border-box}
#dfui h2{margin:0 0 12px;text-align:center;font:900 26px/1.1 "Arial Black",system-ui;letter-spacing:2px;background:linear-gradient(#fff6c8,#ffd24a 50%,#e08a00);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #3a1300)}
#dfui h3{margin:18px 0 6px;font:900 16px "Arial Black",system-ui;color:#ffd24a;letter-spacing:1px}
#dfui .close{position:sticky;top:-10px;float:right;margin:-10px -6px 0 0;width:40px;height:40px;border-radius:50%;border:2px solid #e0a83a;background:#8a1245;color:#ffe9b8;font:900 20px system-ui;cursor:pointer;z-index:2}
#dfui .muted{color:#e9c99a;font-size:14px;line-height:1.45;margin:6px 0}
#dfui .disclaimer{margin-top:16px;padding:10px;border-radius:10px;background:rgba(0,0,0,.35);border:1px dashed #e0a83a;color:#ffd24a;font-weight:800;text-align:center}
#dfui .row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 4px;border-bottom:1px solid rgba(224,168,58,.25);font-size:16px}
#dfui input[type=range]{width:55%;accent-color:#ffc23a}
#dfui .btn{display:block;width:100%;margin:10px 0 0;padding:13px;border-radius:14px;border:2px solid #e0a83a;background:linear-gradient(#c2185b,#7a0f3d);color:#ffe9b8;font:800 16px system-ui;cursor:pointer;letter-spacing:.5px}
#dfui .btn.gold{background:linear-gradient(#ffe27a,#d08a10);color:#3a1300}
#dfui .btn:disabled{opacity:.5}
#dfui .grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#dfui .seg{display:flex;gap:6px}#dfui .seg button{flex:1;padding:8px 4px;border-radius:10px;border:2px solid #a8741a;background:#06303c;color:#ffe9b8;font-weight:800;cursor:pointer}
#dfui .seg button.on{background:linear-gradient(#ffe27a,#d08a10);color:#3a1300}
#dfui .pt-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#dfui .pt-sym{display:flex;align-items:center;gap:8px;background:rgba(0,0,0,.3);border-radius:12px;padding:6px}
#dfui .pt-sym img{width:64px;height:64px;object-fit:contain}
#dfui .pt-pays{font-size:14px;line-height:1.35}#dfui .pt-pays b{color:#ffd24a;display:inline-block;width:14px}
#dfui .pt-feature{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.45;color:#ffe9b8}
#dfui .pt-feature img{width:72px;height:72px;object-fit:contain;flex:none}
#dfui .pt-jp{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;font:900 12px "Arial Black",system-ui}
#dfui .pt-jp div{border-radius:10px;padding:8px 2px;border:2px solid #e0a83a}#dfui .pt-jp b{font-size:14px}
#dfui .pt-jp .g{background:#8a0a10}#dfui .pt-jp .ma{background:#5a1488}#dfui .pt-jp .mi{background:#14468a}#dfui .pt-jp .mn{background:#147a32}
#dfui .pls{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
#dfui .pl{background:rgba(0,0,0,.3);border-radius:8px;padding:4px;text-align:center;font-size:11px;color:#ffd24a}
#dfui .plg{display:grid;grid-template-columns:repeat(5,1fr);gap:1px;margin-top:2px}#dfui .plg i{display:block;aspect-ratio:1;background:#0a3d47;border-radius:2px}#dfui .plg i.on{background:#ffcc33}
#dfui table{width:100%;border-collapse:collapse;font-size:13px}#dfui td,#dfui th{padding:6px 4px;border-bottom:1px solid rgba(224,168,58,.2);text-align:right}#dfui td:first-child,#dfui th:first-child{text-align:left}
#dfui .ach{display:flex;gap:10px;align-items:center;padding:8px;border-radius:12px;margin:6px 0;background:rgba(0,0,0,.3)}#dfui .ach.got{background:linear-gradient(90deg,rgba(255,200,60,.25),rgba(0,0,0,.3));border:1px solid #e0a83a}
#dfui .ach .ic{font-size:26px;width:34px;text-align:center}#dfui .ach small{display:block;color:#e9c99a}
#dfui .autopick{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}#dfui .autopick button{padding:18px;font:900 26px "Arial Black",system-ui;border-radius:16px;border:3px solid #e0a83a;background:linear-gradient(#2fbf55,#0d6a26);color:#fff;text-shadow:0 2px 0 #063;cursor:pointer}
#dfui .toast{position:absolute;left:50%;top:14%;transform:translateX(-50%);padding:12px 20px;border-radius:16px;background:linear-gradient(#8a1245,#4a0a28);border:2px solid #e0a83a;color:#ffe9b8;font:800 16px system-ui;box-shadow:0 8px 30px #000;animation:dftoast .2s ease-out;white-space:nowrap;max-width:90vw;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
`;

export interface MenuHooks {
  state: () => GameState;
  onSettingsChanged: () => void;
  onStartDemo: () => void;
  onClaimDaily: () => void;
  onReset: () => void;
  onAuto: (n: number) => void;
  isBusy: () => boolean;
}

export class Menus {
  private root: HTMLDivElement;
  private open: HTMLDivElement | null = null;
  constructor(private hooks: MenuHooks) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.root = document.createElement('div'); this.root.id = 'dfui';
    document.getElementById('game')!.appendChild(this.root);
  }
  get isOpen() { return !!this.open; }
  close() { this.open?.remove(); this.open = null; }

  private show(html: string, wire?: (p: HTMLDivElement) => void) {
    this.close();
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    scrim.innerHTML = `<div class="panel"><button class="close" aria-label="Close">✕</button>${html}</div>`;
    scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) this.close(); });
    scrim.querySelector('.close')!.addEventListener('click', () => this.close());
    this.root.appendChild(scrim); this.open = scrim;
    wire?.(scrim.querySelector('.panel') as HTMLDivElement);
  }

  toast(msg: string, ms = 2200) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    this.root.appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, ms);
  }

  main() {
    const s = this.hooks.state(); const d = s.data;
    const ready = s.dailyReadyIn();
    const dailyLabel = ready <= 0 ? `Claim daily bonus (${short(DAILY_BONUS.amount)})` : `Daily bonus in ${fmtDur(ready)}`;
    this.show(`<h2>MENU</h2>
      <div class="muted" style="text-align:center">Level <b>${d.level}</b> · XP ${d.xp}/${xpForLevel(d.level)} · Balance <b>${full(d.balance)}</b></div>
      <button class="btn gold" data-a="daily" ${ready > 0 ? 'disabled' : ''}>${dailyLabel}</button>
      <div class="grid2">
        <button class="btn" data-a="settings">⚙️ Settings</button>
        <button class="btn" data-a="paytable">📜 Paytable</button>
        <button class="btn" data-a="stats">📊 Stats</button>
        <button class="btn" data-a="history">🕘 History</button>
        <button class="btn" data-a="ach">🏆 Achievements</button>
        <button class="btn" data-a="info">ℹ️ Info</button>
      </div>
      <button class="btn" data-a="demo">▶ Demo mode (auto plays, tap to exit)</button>`, (p) => {
      p.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'daily') { this.close(); this.hooks.onClaimDaily(); }
        else if (a === 'settings') this.settings();
        else if (a === 'paytable') this.paytable();
        else if (a === 'stats') this.stats();
        else if (a === 'history') this.history();
        else if (a === 'ach') this.achievements();
        else if (a === 'info') this.info();
        else if (a === 'demo') { this.close(); this.hooks.onStartDemo(); }
      }));
    });
  }

  settings() {
    const st = this.hooks.state().data.settings;
    const lf = st.lowFx === null ? 'auto' : st.lowFx ? 'on' : 'off';
    this.show(`<h2>SETTINGS</h2>
      <div class="row"><span>🎵 Music</span><input type="range" min="0" max="100" value="${Math.round(st.music * 100)}" data-k="music"></div>
      <div class="row"><span>🔊 Sound FX</span><input type="range" min="0" max="100" value="${Math.round(st.sfx * 100)}" data-k="sfx"></div>
      <div class="row"><span>⚡ Turbo spins</span><div class="seg" data-k="turbo"><button data-v="off" class="${!st.turbo ? 'on' : ''}">Off</button><button data-v="on" class="${st.turbo ? 'on' : ''}">On</button></div></div>
      <div class="row"><span>✨ Low effects</span><div class="seg" data-k="lowFx"><button data-v="auto" class="${lf === 'auto' ? 'on' : ''}">Auto</button><button data-v="on" class="${lf === 'on' ? 'on' : ''}">On</button><button data-v="off" class="${lf === 'off' ? 'on' : ''}">Off</button></div></div>
      <p class="muted">Low effects turns on by itself on slow devices or when your system asks for reduced motion.</p>
      <button class="btn" data-a="reset">Reset progress (balance, stats, levels)</button>`, (p) => {
      p.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((r) => r.addEventListener('input', () => {
        (st as any)[r.dataset.k!] = Number(r.value) / 100; this.hooks.onSettingsChanged();
      }));
      p.querySelectorAll<HTMLDivElement>('.seg').forEach((seg) => seg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        seg.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on');
        const k = seg.dataset.k!, v = b.dataset.v!;
        if (k === 'turbo') st.turbo = v === 'on';
        if (k === 'lowFx') st.lowFx = v === 'auto' ? null : v === 'on';
        this.hooks.onSettingsChanged();
      })));
      p.querySelector('[data-a=reset]')!.addEventListener('click', (e) => {
        const b = e.currentTarget as HTMLButtonElement;
        if (this.hooks.isBusy()) { this.toast('Wait for the spin to finish'); return; }
        if (b.dataset.confirm) { this.hooks.onReset(); this.close(); this.toast('Progress reset'); }
        else { b.dataset.confirm = '1'; b.textContent = 'Tap again to confirm reset'; }
      });
    });
  }

  paytable() { this.show(paytableHtml(this.hooks.state().bet)); }

  stats() {
    const d = this.hooks.state().data; const s = d.stats;
    const rtp = s.wagered ? ((s.won / s.wagered) * 100).toFixed(1) + '%' : '—';
    this.show(`<h2>STATS</h2><table>
      <tr><td>Spins</td><td>${full(s.spins)}</td></tr>
      <tr><td>Total bet</td><td>${full(s.wagered)}</td></tr>
      <tr><td>Total won</td><td>${full(s.won)}</td></tr>
      <tr><td>Your return</td><td>${rtp}</td></tr>
      <tr><td>Biggest win</td><td>${full(s.biggestWin)}</td></tr>
      <tr><td>BIG / MEGA / EPIC wins</td><td>${s.bigWins} / ${s.megaWins} / ${s.epicWins}</td></tr>
      <tr><td>Hold &amp; Spin</td><td>${s.holdWins}</td></tr>
      <tr><td>Free spins features</td><td>${s.freeSpinTriggers}</td></tr>
      <tr><td>GRAND / MAJOR / MINOR / MINI</td><td>${s.jackpots.GRAND} / ${s.jackpots.MAJOR} / ${s.jackpots.MINOR} / ${s.jackpots.MINI}</td></tr>
      <tr><td>Level</td><td>${d.level}</td></tr>
      <tr><td>Achievements</td><td>${d.achievements.length} / ${ACHIEVEMENTS.length}</td></tr>
    </table><p class="disclaimer">Play coins only. Not real gambling.</p>`);
  }

  history() {
    const h = this.hooks.state().data.history;
    const rows = h.map((e) => `<tr><td>#${e.i}</td><td>${short(e.bet)}</td><td style="color:${e.win ? '#7dff9a' : '#e9c99a'}">${e.win ? short(e.win) : '—'}</td><td>${e.feat || ''}</td></tr>`).join('');
    this.show(`<h2>HISTORY</h2><p class="muted">Your last ${h.length} spins. Each spin's result comes from its own seed (shown on tap) so any spin can be replayed and audited.</p>
      <table><tr><th>Spin</th><th>Bet</th><th>Win</th><th>Feature</th></tr>${rows || '<tr><td colspan=4>No spins yet</td></tr>'}</table>`, (p) => {
      p.querySelectorAll('tr').forEach((tr, i) => { if (i > 0 && h[i - 1]) (tr as HTMLElement).title = 'seed ' + h[i - 1].seed; });
    });
  }

  achievements() {
    const got = new Set(this.hooks.state().data.achievements);
    this.show(`<h2>ACHIEVEMENTS</h2>${ACHIEVEMENTS.map((a) => `<div class="ach ${got.has(a.id) ? 'got' : ''}"><div class="ic">${got.has(a.id) ? '🏆' : '🔒'}</div><div><b>${a.name}</b><small>${a.desc}</small></div></div>`).join('')}`);
  }

  info() {
    this.show(`<h2>SIRENA BONITA · FIESTA CASH</h2>
      <p class="disclaimer" style="font-size:18px">Play coins only. Not real gambling.</p>
      <p class="muted">This is a free social slot game for entertainment. Coins are virtual play coins: they have no cash value, can't be purchased, and can't be cashed out or exchanged for anything.</p>
      <p class="muted">Free coins: claim a daily bonus every 4 hours, earn level-up rewards, and if you run out your balance is refilled to 10M.</p>
      <p class="muted">Every outcome is fully decided by a seeded random number generator before the reels animate. Spin history keeps each spin's seed.</p>
      <p class="muted">Controls: tap SPIN (or press Space). Tap SPIN while reels spin to stop them faster. Tap anywhere to skip celebrations. Long-press SPIN or tap AUTO for auto spins.</p>
      <p class="muted">All art, music and sound effects are original to this game.</p>`);
  }

  autoPicker() {
    this.show(`<h2>AUTO SPIN</h2><div class="autopick">${[10, 25, 50, 100].map((n) => `<button data-n="${n}">${n}</button>`).join('')}</div>
      <p class="muted" style="text-align:center">Tap STOP at any time.</p>`, (p) => {
      p.querySelectorAll<HTMLButtonElement>('[data-n]').forEach((b) => b.addEventListener('click', () => { this.close(); this.hooks.onAuto(Number(b.dataset.n)); }));
    });
  }
}

export function fmtDur(ms: number) {
  const s = Math.ceil(ms / 1000); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`;
}
