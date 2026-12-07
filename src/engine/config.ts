// ============================================================================
// Sirena Bonita: Fiesta Cash — single source of truth for all game math and rules.
// Every number that affects payouts lives here. Measured results from the
// 1,000,000-spin simulation (tests/simulate.ts) are recorded in MEASURED below.
// PLAY COINS ONLY. Not real gambling. No real money value, no cash-out.
// ============================================================================

export type SymId =
  | 'WILD' | 'SIRENA' | 'COIN'
  | 'GUITAR' | 'TRUMPET' | 'MARACAS' | 'ACCORDION'
  | 'A' | 'K' | 'Q' | 'J' | 'T';

export type JackpotTier = 'MINI' | 'MINOR' | 'MAJOR' | 'GRAND';
export const JACKPOT_TIERS: JackpotTier[] = ['GRAND', 'MAJOR', 'MINOR', 'MINI'];

export interface SymbolDef {
  id: SymId;
  name: string;
  kind: 'wild' | 'scatter' | 'coin' | 'high' | 'low';
  texture: string;
}

export const SYMBOLS: Record<SymId, SymbolDef> = {
  WILD: { id: 'WILD', name: 'Fiesta Star Wild', kind: 'wild', texture: 'sym_wild' },
  SIRENA: { id: 'SIRENA', name: 'Sirena Scatter', kind: 'scatter', texture: 'sym_sirena' },
  COIN: { id: 'COIN', name: 'Fiesta Cash Coin', kind: 'coin', texture: 'coin' },
  GUITAR: { id: 'GUITAR', name: 'Vihuela Guitar', kind: 'high', texture: 'sym_guitar' },
  TRUMPET: { id: 'TRUMPET', name: 'Mariachi Trumpet', kind: 'high', texture: 'sym_trumpet' },
  MARACAS: { id: 'MARACAS', name: 'Maracas', kind: 'high', texture: 'sym_maracas' },
  ACCORDION: { id: 'ACCORDION', name: 'Accordion', kind: 'high', texture: 'sym_accordion' },
  A: { id: 'A', name: 'A', kind: 'low', texture: 'sym_A' },
  K: { id: 'K', name: 'K', kind: 'low', texture: 'sym_K' },
  Q: { id: 'Q', name: 'Q', kind: 'low', texture: 'sym_Q' },
  J: { id: 'J', name: 'J', kind: 'low', texture: 'sym_J' },
  T: { id: 'T', name: '10', kind: 'low', texture: 'sym_10' },
};

export const PAYING_SYMBOLS: SymId[] = ['WILD', 'GUITAR', 'TRUMPET', 'MARACAS', 'ACCORDION', 'A', 'K', 'Q', 'J', 'T'];

// 25 fixed paylines on a 5x4 grid. Each entry = row index (0=top .. 3=bottom) for reels 1..5.
export const PAYLINES: number[][] = [
  [0, 0, 0, 0, 0], [1, 1, 1, 1, 1], [2, 2, 2, 2, 2], [3, 3, 3, 3, 3],
  [0, 1, 2, 1, 0], [3, 2, 1, 2, 3], [1, 2, 3, 2, 1], [2, 1, 0, 1, 2],
  [0, 1, 0, 1, 0], [3, 2, 3, 2, 3], [1, 0, 1, 0, 1], [2, 3, 2, 3, 2],
  [0, 0, 1, 2, 3], [3, 3, 2, 1, 0], [1, 1, 2, 3, 3], [2, 2, 1, 0, 0],
  [0, 1, 1, 1, 0], [3, 2, 2, 2, 3], [1, 2, 2, 2, 1], [2, 1, 1, 1, 2],
  [0, 0, 1, 0, 0], [3, 3, 2, 3, 3], [1, 1, 0, 1, 1], [2, 2, 3, 2, 2],
  [0, 1, 2, 3, 3],
];

// Line pays, in multiples of the LINE bet (line bet = total bet / 25).
// Left-to-right, adjacent reels starting at reel 1. WILD substitutes for all
// paying symbols (not SIRENA scatter, not COIN).
export const PAYTABLE: Partial<Record<SymId, Record<number, number>>> = {
  WILD: { 3: 30, 4: 120, 5: 600 },
  GUITAR: { 3: 24, 4: 90, 5: 400 },
  TRUMPET: { 3: 18, 4: 60, 5: 250 },
  MARACAS: { 3: 14, 4: 45, 5: 180 },
  ACCORDION: { 3: 12, 4: 36, 5: 140 },
  A: { 3: 6, 4: 16, 5: 60 },
  K: { 3: 6, 4: 15, 5: 55 },
  Q: { 3: 5, 4: 12, 5: 45 },
  J: { 3: 4, 4: 10, 5: 40 },
  T: { 3: 4, 4: 10, 5: 40 },
};

// Scatter pays in multiples of the TOTAL bet, anywhere on screen (max 1 per reel).
export const SCATTER_PAYS: Record<number, number> = { 3: 2, 4: 10, 5: 50 };

// Per-reel symbol weights (independent weighted draw per cell, seeded RNG).
// COIN is decided separately by COIN_CHANCE_PER_CELL before these weights apply.
export const REEL_WEIGHTS: Record<Exclude<SymId, 'COIN'>, number[]> = {
  //          r1   r2   r3   r4   r5
  WILD: [0, 11, 12, 11, 0],
  SIRENA: [3.6, 3.6, 3.6, 3.6, 3.6],
  GUITAR: [3, 3, 3, 3, 3],
  TRUMPET: [4, 4, 4, 4, 4],
  MARACAS: [5, 5, 5, 5, 5],
  ACCORDION: [6, 6, 6, 6, 6],
  A: [16, 16, 16, 16, 16],
  K: [17, 17, 17, 17, 17],
  Q: [18, 18, 18, 18, 18],
  J: [19, 19, 19, 19, 19],
  T: [20, 20, 20, 20, 20],
};

// Chance that any cell is a COIN (base game and free spins).
export const COIN_CHANCE_PER_CELL = 0.15;

// Coin cash values as a multiple of total bet. Chosen so that at MAX BET (128M)
// they read exactly 100M, 300M, 400M, 900M, 3B, 6B, 20B.
export const MAX_BET = 128_000_000;
export const COIN_CASH_TIERS: { mult: number; weight: number }[] = [
  { mult: 100 / 128, weight: 2400 },
  { mult: 300 / 128, weight: 330 },
  { mult: 400 / 128, weight: 120 },
  { mult: 900 / 128, weight: 36 },
  { mult: 3000 / 128, weight: 4 },
  { mult: 6000 / 128, weight: 1.2 },
  { mult: 20000 / 128, weight: 0.2 },
];
// Jackpot coins (weights on the same scale as COIN_CASH_TIERS). GRAND coins
// boosted so GRAND hits about 1 in 206 spins (user request); filling all 20 cells also awards GRAND.
export const COIN_JACKPOT_WEIGHTS_BASE: Record<JackpotTier, number> = { MINI: 16, MINOR: 4, MAJOR: 0.6, GRAND: 20 };
export const COIN_JACKPOT_WEIGHTS_BONUS: Record<JackpotTier, number> = { MINI: 16, MINOR: 4, MAJOR: 0.6, GRAND: 60 };

// Jackpot seeds as multiples of total bet, plus progressive growth.
export const JACKPOTS: Record<JackpotTier, { seedMult: number; growthPerSpin: number; cap: number }> = {
  MINI: { seedMult: 10, growthPerSpin: 0.0008, cap: 0.5 },
  MINOR: { seedMult: 25, growthPerSpin: 0.0006, cap: 0.5 },
  MAJOR: { seedMult: 100, growthPerSpin: 0.0004, cap: 0.5 },
  GRAND: { seedMult: 300, growthPerSpin: 0.0002, cap: 0.5 },
};
// Purely cosmetic-feeling but real: meters also creep up over time (fraction of seed per second).
export const JACKPOT_GROWTH_PER_SECOND = 0.00004;

// HOLD & SPIN (Fiesta Cash coins lock, respins reset on every new coin)
export const HOLD_WIN = {
  triggerCoins: 6,
  respins: 3,
  // chance each EMPTY cell lands a coin on a respin
  coinChancePerEmptyCell: 0.018,
  fullScreenAward: 'GRAND' as JackpotTier,
};

// FREE SPINS
export const FREE_SPINS = {
  triggerScatters: 3,
  awarded: 8,
  retrigger: 5,
  maxTotal: 50,
  winMultiplier: 2,
};

// Bets and balance (play coins only)
export const BETS = [100_000, 500_000, 1_000_000, 5_000_000, 10_000_000, 50_000_000, 128_000_000];
export const START_BALANCE = 10_000_000;
export const DAILY_BONUS = { amount: 5_000_000, everyMs: 4 * 60 * 60 * 1000 };

// Win celebration tiers, multiples of total bet
export const WIN_TIERS = { BIG: 5, MEGA: 15, EPIC: 40 };

export const GRID = { cols: 5, rows: 4 };
export const LINES = PAYLINES.length;

// Measured with `npm run sim` (1,000,000 base spins, seed "sim-v1"). See README.
export const MEASURED = {
  spins: 1_000_000,
  rtp: 2.5426,            // 254% (GRAND boosted on request 2026-12-06: about 1 in 206 spins)
  hitRate: 0.4302,        // 43.0% of spins pay something
  holdWinFrequency: 14.77, // Hold & Win once every 14.8 spins
  freeSpinFrequency: 115.8, // Free Spins once every 116 spins
};
