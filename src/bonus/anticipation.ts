import { GRID, FREE_SPINS, HOLD_WIN } from '../engine/config';
import { Grid } from '../engine/slot';

/** Which reels get the anticipation slowdown + glow: a reel is "hot" when the reels
 *  before it are one scatter short of Free Spins, or 1–2 coins short of Hold & Win. */
export function anticipationColumns(grid: Grid): boolean[] {
  const out: boolean[] = [];
  let sc = 0, coins = 0;
  for (let c = 0; c < GRID.cols; c++) {
    const scNeed = sc === FREE_SPINS.triggerScatters - 1;
    const coinNeed = coins >= HOLD_WIN.triggerCoins - 2 && coins < HOLD_WIN.triggerCoins;
    out.push(c >= 2 && (scNeed || coinNeed));
    sc += grid[c].filter((x) => x.sym === 'SIRENA').length;
    coins += grid[c].filter((x) => x.sym === 'COIN').length;
  }
  return out;
}
