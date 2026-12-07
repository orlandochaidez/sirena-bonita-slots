// Pure slot math. No Phaser, no DOM. Every outcome (base spin, Hold & Win
// respins, free spins) is generated up-front from a single seeded RNG before
// any animation plays.
import {
  SymId, JackpotTier, GRID, PAYLINES, PAYTABLE, SCATTER_PAYS, REEL_WEIGHTS,
  COIN_CHANCE_PER_CELL, COIN_CASH_TIERS, COIN_JACKPOT_WEIGHTS_BASE, COIN_JACKPOT_WEIGHTS_BONUS,
  HOLD_WIN, FREE_SPINS, JACKPOTS, LINES,
} from './config';
import { Rng } from './rng';

export type CoinVal = { kind: 'cash'; mult: number } | { kind: 'jackpot'; tier: JackpotTier };
export interface Cell { sym: SymId; coin?: CoinVal }
export type Grid = Cell[][]; // grid[col][row]

export interface LineWin { line: number; sym: SymId; count: number; pay: number; cells: [number, number][] }
export interface PlacedCoin { col: number; row: number; coin: CoinVal; value: number }
export interface HoldWinStep { newCoins: PlacedCoin[]; respinsLeft: number }
export interface JackpotAward { tier: JackpotTier; amount: number; reason: 'coin' | 'fullscreen' }
export interface HoldWinResult {
  initial: PlacedCoin[];
  steps: HoldWinStep[];
  coins: PlacedCoin[];       // all coins at the end
  full: boolean;
  cashTotal: number;
  jackpots: JackpotAward[];
  total: number;
}
export interface SpinOutcome {
  grid: Grid;
  lineWins: LineWin[];
  lineWin: number;
  scatterCount: number;
  scatterWin: number;
  multiplier: number;
  holdWin?: HoldWinResult;
  freeSpinsAwarded: number;
  win: number; // credits paid by this outcome (multiplied line+scatter, plus hold & win)
}
export interface SpinResult {
  seed: string;
  bet: number;
  base: SpinOutcome;
  freeSpins: SpinOutcome[];
  totalWin: number;
  jackpots: JackpotAward[];
  growthAfter: Record<JackpotTier, number>;
}

export type Growth = Record<JackpotTier, number>;
export const zeroGrowth = (): Growth => ({ MINI: 0, MINOR: 0, MAJOR: 0, GRAND: 0 });

export function jackpotValue(tier: JackpotTier, bet: number, growth: Growth): number {
  return Math.round(JACKPOTS[tier].seedMult * bet * (1 + growth[tier]));
}

export function coinValue(coin: CoinVal, bet: number, growth: Growth): number {
  return coin.kind === 'cash' ? Math.round(coin.mult * bet) : jackpotValue(coin.tier, bet, growth);
}

// ---------- symbol draws ----------
const SYM_KEYS = Object.keys(REEL_WEIGHTS) as Exclude<SymId, 'COIN'>[];
const REEL_TABLES = Array.from({ length: GRID.cols }, (_, c) => {
  const w = SYM_KEYS.map((k) => REEL_WEIGHTS[k][c]);
  const noScatter = SYM_KEYS.map((k, i) => (k === 'SIRENA' ? 0 : w[i]));
  return { w, total: w.reduce((a, b) => a + b, 0), noScatter, totalNS: noScatter.reduce((a, b) => a + b, 0) };
});

function coinTable(bonus: boolean) {
  const jw = bonus ? COIN_JACKPOT_WEIGHTS_BONUS : COIN_JACKPOT_WEIGHTS_BASE;
  const items: CoinVal[] = [
    ...COIN_CASH_TIERS.map((t) => ({ kind: 'cash' as const, mult: t.mult })),
    ...(['MINI', 'MINOR', 'MAJOR', 'GRAND'] as JackpotTier[]).map((tier) => ({ kind: 'jackpot' as const, tier })),
  ];
  const weights = [...COIN_CASH_TIERS.map((t) => t.weight), jw.MINI, jw.MINOR, jw.MAJOR, jw.GRAND];
  return { items, weights, total: weights.reduce((a, b) => a + b, 0) };
}
const COIN_BASE = coinTable(false);
const COIN_BONUS = coinTable(true);

export function drawCoin(rng: Rng, bonus: boolean): CoinVal {
  const t = bonus ? COIN_BONUS : COIN_BASE;
  return rng.weighted(t.items, t.weights, t.total);
}

export function generateGrid(rng: Rng): Grid {
  const grid: Grid = [];
  for (let c = 0; c < GRID.cols; c++) {
    const col: Cell[] = [];
    let hasScatter = false;
    const tbl = REEL_TABLES[c];
    for (let r = 0; r < GRID.rows; r++) {
      if (rng.next() < COIN_CHANCE_PER_CELL) { col.push({ sym: 'COIN', coin: drawCoin(rng, false) }); continue; }
      const sym = hasScatter ? rng.weighted(SYM_KEYS, tbl.noScatter, tbl.totalNS) : rng.weighted(SYM_KEYS, tbl.w, tbl.total);
      if (sym === 'SIRENA') hasScatter = true;
      col.push({ sym });
    }
    grid.push(col);
  }
  return grid;
}

// ---------- evaluation ----------
function payFor(sym: SymId, count: number): number {
  return PAYTABLE[sym]?.[count] ?? 0;
}

export function evaluateLines(grid: Grid, bet: number): LineWin[] {
  const lineBet = bet / LINES;
  const wins: LineWin[] = [];
  PAYLINES.forEach((rows, li) => {
    const syms = rows.map((r, c) => grid[c][r].sym);
    if (syms[0] === 'SIRENA' || syms[0] === 'COIN') return;
    // wild-only run
    let wildRun = 0;
    while (wildRun < 5 && syms[wildRun] === 'WILD') wildRun++;
    const target = syms.find((s) => s !== 'WILD');
    let best: { sym: SymId; count: number; pay: number } | null = null;
    if (wildRun >= 3) best = { sym: 'WILD', count: wildRun, pay: payFor('WILD', wildRun) };
    if (target && target !== 'SIRENA' && target !== 'COIN') {
      let n = 0;
      while (n < 5 && (syms[n] === target || syms[n] === 'WILD')) n++;
      const p = payFor(target, n);
      if (p > 0 && (!best || p > best.pay)) best = { sym: target, count: n, pay: p };
    }
    if (best && best.pay > 0) {
      wins.push({
        line: li, sym: best.sym, count: best.count,
        pay: Math.round(best.pay * lineBet),
        cells: rows.slice(0, best.count).map((r, c) => [c, r] as [number, number]),
      });
    }
  });
  return wins;
}

export function countScatters(grid: Grid): number {
  let n = 0;
  for (const col of grid) for (const cell of col) if (cell.sym === 'SIRENA') n++;
  return n;
}

export function countCoins(grid: Grid): number {
  let n = 0;
  for (const col of grid) for (const cell of col) if (cell.sym === 'COIN') n++;
  return n;
}

// ---------- Hold & Win ----------
export function playHoldWin(rng: Rng, grid: Grid, bet: number, growth: Growth): HoldWinResult {
  const cells: (PlacedCoin | null)[] = Array(GRID.cols * GRID.rows).fill(null);
  const initial: PlacedCoin[] = [];
  for (let c = 0; c < GRID.cols; c++) for (let r = 0; r < GRID.rows; r++) {
    const cell = grid[c][r];
    if (cell.sym === 'COIN' && cell.coin) {
      const pc = { col: c, row: r, coin: cell.coin, value: 0 };
      cells[c * GRID.rows + r] = pc; initial.push(pc);
    }
  }
  const steps: HoldWinStep[] = [];
  let respins = HOLD_WIN.respins;
  let filled = initial.length;
  while (respins > 0 && filled < cells.length) {
    const newCoins: PlacedCoin[] = [];
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) continue;
      if (rng.next() < HOLD_WIN.coinChancePerEmptyCell) {
        const pc = { col: Math.floor(i / GRID.rows), row: i % GRID.rows, coin: drawCoin(rng, true), value: 0 };
        cells[i] = pc; newCoins.push(pc); filled++;
      }
    }
    respins = newCoins.length ? HOLD_WIN.respins : respins - 1;
    if (filled >= cells.length) respins = 0;
    steps.push({ newCoins, respinsLeft: respins });
  }
  // value coins (jackpots resolve in collection order: column-major, which is the order the UI collects)
  const coins = cells.filter((x): x is PlacedCoin => !!x);
  const jackpots: JackpotAward[] = [];
  let cashTotal = 0;
  for (const pc of coins) {
    if (pc.coin.kind === 'cash') { pc.value = Math.round(pc.coin.mult * bet); cashTotal += pc.value; }
    else {
      pc.value = jackpotValue(pc.coin.tier, bet, growth);
      jackpots.push({ tier: pc.coin.tier, amount: pc.value, reason: 'coin' });
      growth[pc.coin.tier] = 0;
    }
  }
  const full = filled >= cells.length;
  if (full) {
    const tier = HOLD_WIN.fullScreenAward;
    const amount = jackpotValue(tier, bet, growth);
    jackpots.push({ tier, amount, reason: 'fullscreen' });
    growth[tier] = 0;
  }
  const total = cashTotal + jackpots.reduce((s, j) => s + j.amount, 0);
  return { initial, steps, coins, full, cashTotal, jackpots, total };
}

// ---------- one reel outcome ----------
function playOutcome(rng: Rng, bet: number, growth: Growth, multiplier: number, inFree: boolean): SpinOutcome {
  const grid = generateGrid(rng);
  const lineWins = evaluateLines(grid, bet);
  const lineWin = lineWins.reduce((s, w) => s + w.pay, 0) * multiplier;
  const scatterCount = countScatters(grid);
  const scatterWin = Math.round((SCATTER_PAYS[Math.min(scatterCount, 5)] ?? 0) * bet) * multiplier;
  const freeSpinsAwarded = scatterCount >= FREE_SPINS.triggerScatters ? (inFree ? FREE_SPINS.retrigger : FREE_SPINS.awarded) : 0;
  let holdWin: HoldWinResult | undefined;
  if (countCoins(grid) >= HOLD_WIN.triggerCoins) holdWin = playHoldWin(rng, grid, bet, growth);
  const win = lineWin + scatterWin + (holdWin?.total ?? 0);
  return { grid, lineWins, lineWin, scatterCount, scatterWin, multiplier, holdWin, freeSpinsAwarded, win };
}

/** Full spin: base game + any free spins / hold & win, all decided now. */
export function playSpin(seed: string, bet: number, growthIn: Growth): SpinResult {
  const rng = new Rng(seed);
  const growth = { ...growthIn };
  const base = playOutcome(rng, bet, growth, 1, false);
  const freeSpins: SpinOutcome[] = [];
  let remaining = base.freeSpinsAwarded;
  let total = remaining;
  while (remaining > 0) {
    remaining--;
    const o = playOutcome(rng, bet, growth, FREE_SPINS.winMultiplier, true);
    if (o.freeSpinsAwarded) {
      const add = Math.min(o.freeSpinsAwarded, FREE_SPINS.maxTotal - total);
      o.freeSpinsAwarded = Math.max(0, add);
      remaining += o.freeSpinsAwarded; total += o.freeSpinsAwarded;
    }
    freeSpins.push(o);
  }
  const all = [base, ...freeSpins];
  const totalWin = all.reduce((s, o) => s + o.win, 0);
  const jackpots = all.flatMap((o) => o.holdWin?.jackpots ?? []);
  return { seed, bet, base, freeSpins, totalWin, jackpots, growthAfter: growth };
}

export type ForceKind = 'holdwin' | 'free' | 'grand' | 'bigwin' | 'jackpot';
export function matchesForce(r: SpinResult, kind: ForceKind): boolean {
  switch (kind) {
    case 'holdwin': return !!r.base.holdWin;
    case 'free': return r.base.freeSpinsAwarded > 0;
    case 'grand': return !!r.base.holdWin?.full;
    case 'jackpot': return !!r.base.holdWin && r.base.holdWin.jackpots.length > 0;
    case 'bigwin': return !r.base.holdWin && r.base.freeSpinsAwarded === 0 && r.totalWin >= r.bet * 15;
  }
}
