// Game state machine: balance, bets, the one-spin-at-a-time lock, settlement,
// progression and persistence. The bet is deducted exactly once in beginSpin()
// and the win is paid exactly once in settle(). The pending spin is saved
// before any animation, so a reload mid-spin settles it instead of losing it.
import { BETS, START_BALANCE, JACKPOTS, JACKPOT_GROWTH_PER_SECOND, DAILY_BONUS, WIN_TIERS, JackpotTier } from './config';
import { playSpin, matchesForce, ForceKind, SpinResult, Growth, zeroGrowth, jackpotValue } from './slot';
import { makeMasterSeed } from './rng';
import { KV, loadJSON, saveJSON } from '../storage/storage';

export const SAVE_KEY = 'sirenaBonita.v1';

export interface HistoryEntry { i: number; seed: string; bet: number; win: number; t: number; feat: string }
export interface Settings { music: number; sfx: number; turbo: boolean; lowFx: boolean | null }
export interface Stats {
  spins: number; wagered: number; won: number; biggestWin: number;
  holdWins: number; freeSpinTriggers: number; jackpots: Record<JackpotTier, number>;
  bigWins: number; megaWins: number; epicWins: number;
}
export interface PendingSpin { seed: string; bet: number; win: number; growthAfter: Growth; feat: string; index: number }
export interface SaveData {
  v: 1;
  balance: number;
  betIndex: number;
  masterSeed: string;
  spinIndex: number;
  growth: Growth;
  pending: PendingSpin | null;
  settings: Settings;
  stats: Stats;
  xp: number;
  level: number;
  achievements: string[];
  history: HistoryEntry[];
  lastDaily: number;
}

export const ACHIEVEMENTS: { id: string; name: string; desc: string }[] = [
  { id: 'first_spin', name: 'First Spin', desc: 'Spin the reels once' },
  { id: 'first_win', name: 'Lucky Start', desc: 'Win anything' },
  { id: 'big_win', name: 'Big Winner', desc: 'Land a BIG WIN (5x bet)' },
  { id: 'mega_win', name: 'Mega Fiesta', desc: 'Land a MEGA WIN (15x bet)' },
  { id: 'epic_win', name: 'Epic Legend', desc: 'Land an EPIC WIN (40x bet)' },
  { id: 'hold_win', name: 'Cash Keeper', desc: 'Trigger HOLD & SPIN' },
  { id: 'free_spins', name: 'La Sirena Sings', desc: 'Trigger FREE SPINS' },
  { id: 'jp_mini', name: 'Mini Jackpot', desc: 'Win the MINI jackpot' },
  { id: 'jp_minor', name: 'Minor Jackpot', desc: 'Win the MINOR jackpot' },
  { id: 'jp_major', name: 'Major Jackpot', desc: 'Win the MAJOR jackpot' },
  { id: 'jp_grand', name: 'GRAND Jackpot', desc: 'Win the GRAND jackpot' },
  { id: 'spins_100', name: 'Regular', desc: 'Spin 100 times' },
  { id: 'spins_1000', name: 'High Roller', desc: 'Spin 1,000 times' },
  { id: 'max_bet', name: 'All In', desc: 'Spin at MAX BET' },
  { id: 'level_5', name: 'Fiesta Rising', desc: 'Reach level 5' },
  { id: 'level_10', name: 'Fiesta Legend', desc: 'Reach level 10' },
];

export function xpForLevel(level: number): number { return Math.round(200 * Math.pow(level, 1.5)); }

export function freshSave(masterSeed = makeMasterSeed()): SaveData {
  return {
    v: 1, balance: START_BALANCE, betIndex: 0, masterSeed, spinIndex: 0, growth: zeroGrowth(), pending: null,
    settings: { music: 0.6, sfx: 0.9, turbo: false, lowFx: null },
    stats: { spins: 0, wagered: 0, won: 0, biggestWin: 0, holdWins: 0, freeSpinTriggers: 0, jackpots: { MINI: 0, MINOR: 0, MAJOR: 0, GRAND: 0 }, bigWins: 0, megaWins: 0, epicWins: 0 },
    xp: 0, level: 1, achievements: [], history: [], lastDaily: 0,
  };
}

function sane(d: any): d is SaveData {
  return d && d.v === 1 && Number.isFinite(d.balance) && d.balance >= 0 && Number.isInteger(d.betIndex) && typeof d.masterSeed === 'string' && Number.isInteger(d.spinIndex) && d.growth && d.settings && d.stats;
}

export interface SettleReport { win: number; recovered: boolean; levelUps: number; levelReward: number; newAchievements: string[] }

export class GameState {
  data: SaveData;
  spinning = false;
  constructor(private kv: KV, seedOverride?: string) {
    const loaded = loadJSON<SaveData>(kv, SAVE_KEY);
    const base = freshSave(seedOverride);
    if (sane(loaded)) {
      this.data = { ...base, ...loaded, settings: { ...base.settings, ...loaded.settings }, stats: { ...base.stats, ...loaded.stats } };
      if (seedOverride) this.data.masterSeed = seedOverride;
      this.data.betIndex = Math.max(0, Math.min(BETS.length - 1, this.data.betIndex));
    } else this.data = base;
  }
  save(): boolean { return saveJSON(this.kv, SAVE_KEY, this.data); }

  get bet() { return BETS[this.data.betIndex]; }
  get balance() { return this.data.balance; }
  setBetIndex(i: number) { if (this.spinning) return; this.data.betIndex = Math.max(0, Math.min(BETS.length - 1, i)); this.save(); }
  jackpot(tier: JackpotTier) { return jackpotValue(tier, this.bet, this.data.growth); }

  /** Called if a previous session ended mid-spin. Pays the decided result exactly once. */
  recoverPending(): SettleReport | null {
    if (!this.data.pending) return null;
    const r = this.settle();
    return r ? { ...r, recovered: true } : null;
  }

  canSpin(): boolean { return !this.spinning && !this.data.pending && this.data.balance >= this.bet; }

  /** Deducts the bet ONCE and decides the whole outcome. Returns null if not allowed. */
  beginSpin(force?: ForceKind): SpinResult | null {
    if (!this.canSpin()) return null;
    const bet = this.bet;
    const d = this.data;
    d.balance -= bet;
    for (const t of Object.keys(JACKPOTS) as JackpotTier[]) d.growth[t] = Math.min(JACKPOTS[t].cap, d.growth[t] + JACKPOTS[t].growthPerSpin);
    let seed = `${d.masterSeed}:${d.spinIndex}`;
    let result = playSpin(seed, bet, d.growth);
    if (force && !matchesForce(result, force)) {
      // Debug only: scan alternative seeds for a real engine outcome with the feature.
      // If none is found within the budget, keep the normal spin (never fabricate).
      const normal = { seed, result };
      let found = false;
      for (let k = 0; k < 200000 && !found; k++) {
        const s2 = `${d.masterSeed}:${d.spinIndex}:force-${force}-${k}`;
        const r2 = playSpin(s2, bet, d.growth);
        if (matchesForce(r2, force)) { seed = s2; result = r2; found = true; }
      }
      if (!found) { seed = normal.seed; result = normal.result; }
    }
    const feat = [result.base.holdWin ? 'H&W' : '', result.base.freeSpinsAwarded ? 'FS' : '', ...result.jackpots.map((j) => j.tier)].filter(Boolean).join(' ');
    d.pending = { seed, bet, win: result.totalWin, growthAfter: result.growthAfter, feat, index: d.spinIndex };
    d.spinIndex++;
    d.stats.spins++; d.stats.wagered += bet;
    if (result.base.holdWin) d.stats.holdWins++;
    if (result.base.freeSpinsAwarded) d.stats.freeSpinTriggers++;
    this.spinning = true;
    this.save();
    return result;
  }

  /** Pays the pending spin ONCE. Safe to call repeatedly. */
  settle(): SettleReport | null {
    const d = this.data;
    const p = d.pending;
    this.spinning = false;
    if (!p) return null;
    d.balance += p.win;
    d.growth = { ...p.growthAfter };
    d.pending = null;
    d.stats.won += p.win;
    d.stats.biggestWin = Math.max(d.stats.biggestWin, p.win);
    for (const tier of ['MINI', 'MINOR', 'MAJOR', 'GRAND'] as JackpotTier[]) if (p.feat.includes(tier)) d.stats.jackpots[tier]++;
    const x = p.win / p.bet;
    if (x >= WIN_TIERS.EPIC) d.stats.epicWins++; else if (x >= WIN_TIERS.MEGA) d.stats.megaWins++; else if (x >= WIN_TIERS.BIG) d.stats.bigWins++;
    d.history.unshift({ i: p.index, seed: p.seed, bet: p.bet, win: p.win, t: Date.now(), feat: p.feat });
    if (d.history.length > 50) d.history.length = 50;
    // XP: bigger bets earn more
    const betIdx = Math.max(0, BETS.indexOf(p.bet));
    d.xp += 10 * (betIdx + 1);
    let levelUps = 0, levelReward = 0;
    while (d.xp >= xpForLevel(d.level)) {
      d.xp -= xpForLevel(d.level); d.level++; levelUps++;
      const reward = 1_000_000 * d.level; levelReward += reward; d.balance += reward;
    }
    const newAchievements = this.checkAchievements(p);
    this.save();
    return { win: p.win, recovered: false, levelUps, levelReward, newAchievements };
  }

  private checkAchievements(p: PendingSpin): string[] {
    const d = this.data; const s = d.stats; const x = p.win / p.bet;
    const conds: Record<string, boolean> = {
      first_spin: s.spins >= 1, first_win: p.win > 0, big_win: x >= WIN_TIERS.BIG, mega_win: x >= WIN_TIERS.MEGA, epic_win: x >= WIN_TIERS.EPIC,
      hold_win: s.holdWins > 0, free_spins: s.freeSpinTriggers > 0,
      jp_mini: s.jackpots.MINI > 0, jp_minor: s.jackpots.MINOR > 0, jp_major: s.jackpots.MAJOR > 0, jp_grand: s.jackpots.GRAND > 0,
      spins_100: s.spins >= 100, spins_1000: s.spins >= 1000, max_bet: p.bet === BETS[BETS.length - 1], level_5: d.level >= 5, level_10: d.level >= 10,
    };
    const got: string[] = [];
    for (const [id, ok] of Object.entries(conds)) if (ok && !d.achievements.includes(id)) { d.achievements.push(id); got.push(id); }
    return got;
  }

  /** Jackpot meters creep up over time too. */
  tickGrowth(dtSec: number) {
    for (const t of Object.keys(JACKPOTS) as JackpotTier[]) {
      this.data.growth[t] = Math.min(JACKPOTS[t].cap, this.data.growth[t] + JACKPOT_GROWTH_PER_SECOND * dtSec);
    }
  }

  dailyReadyIn(now = Date.now()): number { return Math.max(0, this.data.lastDaily + DAILY_BONUS.everyMs - now); }
  claimDaily(now = Date.now()): number {
    if (this.spinning || this.dailyReadyIn(now) > 0) return 0;
    this.data.lastDaily = now; this.data.balance += DAILY_BONUS.amount; this.save(); return DAILY_BONUS.amount;
  }
  /** Out of play coins: top back up so the fun never stops (play money only). */
  refillIfBroke(): number {
    if (this.spinning || this.data.pending) return 0;
    if (this.data.balance < BETS[0]) { const add = START_BALANCE - this.data.balance; this.data.balance = START_BALANCE; this.save(); return add; }
    return 0;
  }
  resetAll() { const s = this.data.settings; this.data = freshSave(); this.data.settings = s; this.spinning = false; this.save(); }
}
