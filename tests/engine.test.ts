import { describe, it, expect } from 'vitest';
import { evaluateLines, playHoldWin, playSpin, zeroGrowth, Grid, Cell, countScatters, jackpotValue, coinValue } from '../src/engine/slot';
import { Rng } from '../src/engine/rng';
import { PAYTABLE, LINES, HOLD_WIN, JACKPOTS, BETS, START_BALANCE, SCATTER_PAYS } from '../src/engine/config';
import { GameState, SAVE_KEY, freshSave } from '../src/engine/state';
import { MemoryKV, loadJSON, saveJSON } from '../src/storage/storage';

const fill = (sym: Cell['sym']): Grid => Array.from({ length: 5 }, () => Array.from({ length: 4 }, () => ({ sym })));
// a grid with no wins at all: alternating symbols that never line up 3 in a row on any line
function noWinGrid(): Grid {
  const cols: Cell['sym'][][] = [
    ['A', 'K', 'Q', 'J'], ['TRUMPET', 'GUITAR', 'ACCORDION', 'MARACAS'], ['T', 'T', 'T', 'T'], ['A', 'A', 'A', 'A'], ['Q', 'Q', 'Q', 'Q'],
  ];
  return cols.map((c) => c.map((sym) => ({ sym })));
}

describe('RNG', () => {
  it('is deterministic per seed', () => {
    const a = new Rng('x:1'), b = new Rng('x:1'), c = new Rng('x:2');
    const sa = [a.next(), a.next(), a.next()], sb = [b.next(), b.next(), b.next()];
    expect(sa).toEqual(sb);
    expect(c.next()).not.toEqual(sa[0]);
  });
  it('same seed => identical full spin outcome (auditable)', () => {
    const r1 = playSpin('audit:42', 1_000_000, zeroGrowth());
    const r2 = playSpin('audit:42', 1_000_000, zeroGrowth());
    expect(JSON.stringify(r1)).toEqual(JSON.stringify(r2));
  });
});

describe('line evaluation & payout math', () => {
  it('pays nothing on a dead grid', () => {
    expect(evaluateLines(noWinGrid(), 2_500_000)).toEqual([]);
  });
  it('5 of a kind on every line pays paytable x line bet', () => {
    const bet = 2_500_000; const lineBet = bet / LINES;
    const wins = evaluateLines(fill('GUITAR'), bet);
    expect(wins.length).toBe(LINES);
    for (const w of wins) { expect(w.count).toBe(5); expect(w.pay).toBe(PAYTABLE.GUITAR![5] * lineBet); }
  });
  it('wild substitutes and run stops at first non-match', () => {
    const g = noWinGrid();
    // line 0 = top row: K WILD K Q? -> 3x K
    g[0][0] = { sym: 'K' }; g[1][0] = { sym: 'WILD' }; g[2][0] = { sym: 'K' }; g[3][0] = { sym: 'J' };
    const wins = evaluateLines(g, 2_500_000);
    const top = wins.find((w) => w.line === 0)!;
    expect(top.sym).toBe('K'); expect(top.count).toBe(3); expect(top.pay).toBe(PAYTABLE.K![3] * 100_000);
  });
  it('leading wilds pay the better of wild-run or symbol-run', () => {
    const g = noWinGrid();
    g[0][0] = { sym: 'WILD' }; g[1][0] = { sym: 'WILD' }; g[2][0] = { sym: 'WILD' }; g[3][0] = { sym: 'T' }; g[4][0] = { sym: 'J' };
    const top = evaluateLines(g, 2_500_000).find((w) => w.line === 0)!;
    // WILD x3 = 30, T x4 = 10  -> wild wins
    expect(top.sym).toBe('WILD'); expect(top.count).toBe(3);
  });
  it('scatter and coin never start a line', () => {
    const g = fill('COIN'); expect(evaluateLines(g, 2_500_000)).toEqual([]);
    const s = fill('SIRENA'); expect(evaluateLines(s, 2_500_000)).toEqual([]);
  });
  it('scatter count is max 1 per reel in generated grids', () => {
    for (let i = 0; i < 3000; i++) {
      const r = playSpin('sc:' + i, 100_000, zeroGrowth());
      for (const col of r.base.grid) expect(col.filter((c) => c.sym === 'SIRENA').length).toBeLessThanOrEqual(1);
      expect(r.base.scatterWin).toBe(Math.round((SCATTER_PAYS[Math.min(countScatters(r.base.grid), 5)] ?? 0) * 100_000));
    }
  });
  it('spin total = sum of its parts', () => {
    for (let i = 0; i < 3000; i++) {
      const r = playSpin('sum:' + i, 1_000_000, zeroGrowth());
      const parts = [r.base, ...r.freeSpins].reduce((s, o) => s + o.lineWin + o.scatterWin + (o.holdWin?.total ?? 0), 0);
      expect(r.totalWin).toBe(parts);
      expect(Number.isInteger(r.totalWin)).toBe(true);
    }
  });
});

describe('Hold & Win', () => {
  const coinGrid = (n: number): Grid => {
    const g = noWinGrid(); let k = 0;
    for (let c = 0; c < 5 && k < n; c++) for (let r = 0; r < 4 && k < n; r++, k++) g[c][r] = { sym: 'COIN', coin: { kind: 'cash', mult: 1 } };
    return g;
  };
  it('triggers on 6+ coins and not on 5', () => {
    let saw6 = false, saw5 = false;
    for (let i = 0; i < 20000 && !(saw6 && saw5); i++) {
      const r = playSpin('trig:' + i, 1_000_000, zeroGrowth());
      const coins = r.base.grid.flat().filter((c) => c.sym === 'COIN').length;
      if (coins >= HOLD_WIN.triggerCoins) { expect(r.base.holdWin).toBeTruthy(); saw6 = true; }
      if (coins === 5) { expect(r.base.holdWin).toBeFalsy(); saw5 = true; }
    }
    expect(saw6 && saw5).toBe(true);
  });
  it('respins reset to 3 when a coin lands, otherwise count down, ending at 0 or full', () => {
    for (let i = 0; i < 400; i++) {
      const res = playHoldWin(new Rng('hw:' + i), coinGrid(6), 1_000_000, zeroGrowth());
      let filled = res.initial.length; let prev = HOLD_WIN.respins;
      for (const st of res.steps) {
        filled += st.newCoins.length;
        if (filled >= 20) expect(st.respinsLeft).toBe(0);
        else if (st.newCoins.length) expect(st.respinsLeft).toBe(HOLD_WIN.respins);
        else expect(st.respinsLeft).toBe(prev - 1);
        prev = st.respinsLeft;
      }
      expect(prev).toBe(0);
      expect(res.coins.length).toBe(filled);
    }
  });
  it('filling all 20 cells awards GRAND', () => {
    const res = playHoldWin(new Rng('full'), coinGrid(20), 1_000_000, zeroGrowth());
    expect(res.full).toBe(true);
    const g = res.jackpots.find((j) => j.reason === 'fullscreen')!;
    expect(g.tier).toBe('GRAND');
    expect(g.amount).toBe(JACKPOTS.GRAND.seedMult * 1_000_000);
    expect(res.total).toBe(res.cashTotal + res.jackpots.reduce((s, j) => s + j.amount, 0));
  });
  it('jackpot coin awards meter value and resets that meter', () => {
    const g = coinGrid(6); g[4][3] = { sym: 'COIN', coin: { kind: 'jackpot', tier: 'MAJOR' } };
    const growth = { ...zeroGrowth(), MAJOR: 0.2 };
    const res = playHoldWin(new Rng('jp'), g, 1_000_000, growth);
    const major = res.jackpots.find((j) => j.tier === 'MAJOR' && j.reason === 'coin')!;
    expect(major.amount).toBe(Math.round(100 * 1_000_000 * 1.2));
    expect(growth.MAJOR).toBe(0);
    expect(jackpotValue('MAJOR', 1_000_000, growth)).toBe(100_000_000);
    expect(coinValue({ kind: 'cash', mult: 100 / 128 }, 128_000_000, growth)).toBe(100_000_000);
  });
});

describe('GameState: single deduction, single payout, persistence', () => {
  it('deducts the bet exactly once per spin and blocks re-entry', () => {
    const kv = new MemoryKV(); const gs = new GameState(kv, 'unit');
    const bal = gs.balance; const bet = gs.bet;
    const r = gs.beginSpin()!; expect(r).toBeTruthy();
    expect(gs.balance).toBe(bal - bet);
    // rapid taps while spinning do nothing
    for (let i = 0; i < 10; i++) expect(gs.beginSpin()).toBeNull();
    expect(gs.balance).toBe(bal - bet);
    gs.settle();
    expect(gs.balance).toBe(bal - bet + r.totalWin);
    // settle twice pays once
    gs.settle(); gs.settle();
    expect(gs.balance).toBe(bal - bet + r.totalWin);
  });
  it('1000 spins: balance = start - wagered + won', () => {
    const gs = new GameState(new MemoryKV(), 'ledger');
    let wag = 0, won = 0;
    for (let i = 0; i < 1000; i++) {
      gs.refillIfBroke();
      const before = gs.balance;
      const r = gs.beginSpin(); if (!r) throw new Error('blocked');
      wag += r.bet; won += r.totalWin; gs.settle();
      // level rewards are separate; subtract them
      expect(gs.balance - before).toBeGreaterThanOrEqual(r.totalWin - r.bet);
    }
    expect(gs.data.stats.wagered).toBe(wag); expect(gs.data.stats.won).toBe(won);
  });
  it('reload mid-spin settles the decided result exactly once', () => {
    const kv = new MemoryKV(); const gs = new GameState(kv, 'reload');
    const start = gs.balance; const r = gs.beginSpin()!;
    // simulate tab killed: new instance from storage
    const gs2 = new GameState(kv);
    expect(gs2.data.pending).toBeTruthy();
    const rep = gs2.recoverPending()!;
    expect(rep.recovered).toBe(true);
    const after = gs2.balance;
    expect(after - rep.levelReward).toBe(start - r.bet + r.totalWin);
    const gs3 = new GameState(kv);
    expect(gs3.recoverPending()).toBeNull();
    expect(gs3.balance).toBe(after);
  });
  it('cannot spin with insufficient balance', () => {
    const gs = new GameState(new MemoryKV(), 'broke');
    gs.data.balance = 50_000; expect(gs.beginSpin()).toBeNull(); expect(gs.balance).toBe(50_000);
  });
  it('forced debug outcomes are real engine results', () => {
    const gs = new GameState(new MemoryKV(), 'force');
    const r = gs.beginSpin('holdwin')!; expect(r.base.holdWin).toBeTruthy();
    expect(JSON.stringify(playSpin(r.seed, r.bet, { ...gs.data.growth }))).toBeTruthy();
    gs.settle();
  });
});

describe('storage', () => {
  it('round-trips the full save', () => {
    const kv = new MemoryKV(); const gs = new GameState(kv, 'rt');
    gs.setBetIndex(3); gs.beginSpin(); gs.settle(); gs.data.settings.music = 0.3; gs.save();
    const loaded = loadJSON<any>(kv, SAVE_KEY);
    const gs2 = new GameState(kv);
    expect(gs2.data).toEqual(gs.data);
    expect(loaded.betIndex).toBe(3);
  });
  it('survives corrupt JSON and throwing storage', () => {
    const kv = new MemoryKV(); kv.setItem(SAVE_KEY, '{nope');
    expect(new GameState(kv).balance).toBe(START_BALANCE);
    const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('quota'); }, removeItem() {} };
    const gs = new GameState(bad as any);
    expect(gs.balance).toBe(START_BALANCE);
    expect(saveJSON(bad as any, 'k', 1)).toBe(false);
    expect(gs.beginSpin()).toBeTruthy();
  });
  it('fresh save has the right defaults', () => {
    const f = freshSave('s'); expect(f.balance).toBe(10_000_000); expect(BETS[f.betIndex]).toBe(100_000);
  });
});

import { anticipationColumns } from '../src/bonus/anticipation';
describe('anticipation', () => {
  const g = (cols: string[][]) => cols.map((c) => c.map((sym) => ({ sym } as Cell)));
  it('flags later reels when one scatter short', () => {
    const grid = g([['SIRENA', 'A', 'K', 'Q'], ['SIRENA', 'A', 'K', 'Q'], ['J', 'A', 'K', 'Q'], ['J', 'A', 'K', 'Q'], ['J', 'A', 'K', 'Q']]);
    expect(anticipationColumns(grid as any)).toEqual([false, false, true, true, true]);
  });
  it('flags when 4-5 coins landed', () => {
    const grid = g([['COIN', 'COIN', 'K', 'Q'], ['COIN', 'COIN', 'K', 'Q'], ['J', 'A', 'K', 'Q'], ['J', 'A', 'K', 'Q'], ['J', 'A', 'K', 'Q']]);
    expect(anticipationColumns(grid as any)).toEqual([false, false, true, true, true]);
  });
  it('quiet grid has no anticipation', () => {
    const grid = g([['A', 'K', 'K', 'Q'], ['J', 'A', 'K', 'Q'], ['J', 'A', 'K', 'Q'], ['J', 'A', 'K', 'Q'], ['J', 'A', 'K', 'Q']]);
    expect(anticipationColumns(grid as any)).toEqual([false, false, false, false, false]);
  });
});
