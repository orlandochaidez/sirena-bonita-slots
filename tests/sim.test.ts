import { describe, it, expect } from 'vitest';
import { simulate } from './simulate';
describe('math simulation (200k spins, quick check; full 1M via `npm run sim`)', () => {
  it('RTP, hit rate and feature frequency stay in the target bands', () => {
    const r = simulate(200_000, 'vitest-sim');
    expect(r.rtp).toBeGreaterThan(2.0); expect(r.rtp).toBeLessThan(3.2); // generous GRAND by request
    expect(r.hitRate).toBeGreaterThan(0.40); expect(r.hitRate).toBeLessThan(0.50);
    expect(r.holdWinEvery).toBeGreaterThan(12); expect(r.holdWinEvery).toBeLessThan(18);
  }, 60_000);
});
