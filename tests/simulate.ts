// 1,000,000-spin Monte Carlo of the real engine (same code the game runs).
// Usage: npx tsx tests/simulate.ts [spins] [seed]
import { playSpin, zeroGrowth, Growth } from '../src/engine/slot';
import { JACKPOTS, JackpotTier } from '../src/engine/config';

export function simulate(n: number, master = 'sim-v1') {
  const bet = 1_000_000;
  let growth: Growth = zeroGrowth();
  let wagered = 0, won = 0, hits = 0, hw = 0, fs = 0, full = 0;
  let baseLine = 0, hwWon = 0, fsWon = 0, scat = 0;
  const jp: Record<string, number> = { MINI: 0, MINOR: 0, MAJOR: 0, GRAND: 0 };
  const tiers = { big: 0, mega: 0, epic: 0 };
  let maxWin = 0;
  for (let i = 0; i < n; i++) {
    for (const t of Object.keys(JACKPOTS) as JackpotTier[]) growth[t] = Math.min(JACKPOTS[t].cap, growth[t] + JACKPOTS[t].growthPerSpin);
    const r = playSpin(`${master}:${i}`, bet, growth);
    growth = r.growthAfter;
    wagered += bet; won += r.totalWin;
    if (r.totalWin > 0) hits++;
    if (r.base.holdWin) { hw++; hwWon += r.base.holdWin.total; if (r.base.holdWin.full) full++; }
    if (r.base.freeSpinsAwarded) { fs++; fsWon += r.freeSpins.reduce((s, o) => s + o.win, 0); }
    baseLine += r.base.lineWin; scat += r.base.scatterWin;
    for (const j of r.jackpots) jp[j.tier]++;
    const x = r.totalWin / bet;
    if (x >= 40) tiers.epic++; else if (x >= 15) tiers.mega++; else if (x >= 5) tiers.big++;
    maxWin = Math.max(maxWin, x);
  }
  return {
    spins: n, rtp: won / wagered, hitRate: hits / n,
    holdWinEvery: n / Math.max(1, hw), freeSpinsEvery: n / Math.max(1, fs), grandFullEvery: full ? n / full : Infinity,
    rtpParts: { lines: baseLine / wagered, scatter: scat / wagered, holdWin: hwWon / wagered, freeSpins: fsWon / wagered },
    avgHoldWinX: hwWon / Math.max(1, hw) / bet, avgFreeSpinsX: fsWon / Math.max(1, fs) / bet,
    jackpots: jp, tiersPer1000: { big: tiers.big / n * 1000, mega: tiers.mega / n * 1000, epic: tiers.epic / n * 1000 }, maxWinX: maxWin,
  };
}

const isMain = process.argv[1] && process.argv[1].includes('simulate');
if (isMain) {
  const n = Number(process.argv[2] ?? 1_000_000);
  const t0 = Date.now();
  const res = simulate(n, process.argv[3] ?? 'sim-v1');
  console.log(JSON.stringify({ ...res, seconds: (Date.now() - t0) / 1000 }, null, 2));
}
