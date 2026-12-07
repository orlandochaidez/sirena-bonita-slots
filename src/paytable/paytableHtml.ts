import { PAYTABLE, PAYLINES, SCATTER_PAYS, SYMBOLS, SymId, HOLD_WIN, FREE_SPINS, JACKPOTS, COIN_CASH_TIERS, MAX_BET, LINES, MEASURED, WIN_TIERS } from '../engine/config';
import { short } from '../ui/format';

const img = (tex: string) => `assets/${tex}.webp`;

/** Paytable built straight from config, with pays shown in coins at the current bet. */
export function paytableHtml(bet: number): string {
  const lineBet = bet / LINES;
  const order: SymId[] = ['WILD', 'GUITAR', 'TRUMPET', 'MARACAS', 'ACCORDION', 'A', 'K', 'Q', 'J', 'T'];
  const rows = order.map((id) => {
    const p = PAYTABLE[id]!;
    return `<div class="pt-sym"><img src="${img(SYMBOLS[id].texture)}" alt="${SYMBOLS[id].name}"><div class="pt-pays">
      ${[5, 4, 3].map((n) => `<div><b>${n}</b> ${short(p[n] * lineBet)}</div>`).join('')}</div></div>`;
  }).join('');
  const lines = PAYLINES.map((l, i) => {
    let cells = '';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) cells += `<i class="${l[c] === r ? 'on' : ''}"></i>`;
    return `<div class="pl"><span>${i + 1}</span><div class="plg">${cells}</div></div>`;
  }).join('');
  const coinVals = COIN_CASH_TIERS.map((t) => short(t.mult * bet)).join(' · ');
  return `
  <h2>PAYTABLE</h2>
  <p class="muted">Pays shown at your current total bet of <b>${short(bet)}</b> (${LINES} fixed lines, line bet ${short(lineBet)}). Wins pay left to right on adjacent reels from reel 1. Highest win per line. Line wins add together.</p>
  <div class="pt-grid">${rows}</div>
  <p class="muted"><b>WILD</b> appears on reels 2, 3 and 4 and substitutes for all symbols except the Sirena scatter and Fiesta Cash coins.</p>
  <h3>SIRENA SCATTER · FREE SPINS</h3>
  <div class="pt-feature"><img src="${img('sym_sirena')}"><div>
    ${FREE_SPINS.triggerScatters}+ Sirenas anywhere award <b>${FREE_SPINS.awarded} FREE SPINS</b> with all line and scatter wins <b>x${FREE_SPINS.winMultiplier}</b>. 3+ Sirenas during free spins add +${FREE_SPINS.retrigger} (max ${FREE_SPINS.maxTotal}).
    Scatter pays: 5 = ${short(SCATTER_PAYS[5] * bet)}, 4 = ${short(SCATTER_PAYS[4] * bet)}, 3 = ${short(SCATTER_PAYS[3] * bet)}.</div></div>
  <h3>FIESTA CASH · HOLD &amp; SPIN</h3>
  <div class="pt-feature"><img src="${img('coin')}"><div>
    Land <b>${HOLD_WIN.triggerCoins} or more Fiesta Cash Coins</b> to start HOLD &amp; SPIN. Coins lock in place and you get <b>${HOLD_WIN.respins} respins</b>. Every new coin resets the respins to ${HOLD_WIN.respins}. When respins run out, every coin is collected.
    Fill all 20 positions to win the <b>GRAND</b> jackpot.<br>Coin values at this bet: ${coinVals}.</div></div>
  <h3>JACKPOTS</h3>
  <div class="pt-jp">
    <div class="g">GRAND<br><b>${short(JACKPOTS.GRAND.seedMult * bet)}+</b></div>
    <div class="ma">MAJOR<br><b>${short(JACKPOTS.MAJOR.seedMult * bet)}+</b></div>
    <div class="mi">MINOR<br><b>${short(JACKPOTS.MINOR.seedMult * bet)}+</b></div>
    <div class="mn">MINI<br><b>${short(JACKPOTS.MINI.seedMult * bet)}+</b></div>
  </div>
  <p class="muted">MINI, MINOR and MAJOR coins can land in the base game and in Hold &amp; Spin; GRAND coins only in Hold &amp; Spin respins. Jackpot seeds scale with your bet and the meters grow as you play.</p>
  <h3>WIN CELEBRATIONS</h3>
  <p class="muted">BIG WIN ${WIN_TIERS.BIG}x bet · MEGA WIN ${WIN_TIERS.MEGA}x · EPIC WIN ${WIN_TIERS.EPIC}x. Tap to skip any celebration.</p>
  <h3>PAYLINES</h3>
  <div class="pls">${lines}</div>
  <h3>GAME MATH</h3>
  <p class="muted">Every spin's result is decided by a seeded random number generator before the reels move. Measured over ${MEASURED.spins.toLocaleString()} simulated spins: return ${(MEASURED.rtp * 100).toFixed(1)}%, a win on ${(MEASURED.hitRate * 100).toFixed(1)}% of spins, Hold &amp; Spin about 1 in ${MEASURED.holdWinFrequency.toFixed(1)}, Free Spins about 1 in ${MEASURED.freeSpinFrequency.toFixed(0)}. Max bet is ${short(MAX_BET)}.</p>
  <p class="disclaimer">Play coins only. Not real gambling. Coins have no cash value and can't be bought, sold or withdrawn.</p>`;
}
