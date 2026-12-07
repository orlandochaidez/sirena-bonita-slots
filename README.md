# Sirena Bonita — Fiesta Cash 🧜‍♀️🎺

A premium, flashy **play-money** mobile slot game built with **TypeScript + Phaser 3 + Vite**.
A mariachi mermaid sings over a seaside fiesta plaza: 5×4 reels, 25 paylines,
Fiesta Cash coins with HOLD & SPIN, Sirena free spins and four progressive jackpots.
Same engine and mechanics as Dragon Fortune (lucky-lights-slots), fully reskinned —
original art and original synthesized mariachi music/SFX.

> **Play coins only. Not real gambling.** Coins have no cash value and can't be bought, sold, withdrawn or exchanged. No real money, purchases or crypto.

## Features
- 5×4 grid, 25 fixed paylines, Fiesta Star WILD (reels 2–4), Sirena scatter, Fiesta Cash coins
- Symbols from the casino floor: vihuela guitar, mariachi trumpet, maracas, accordion, A/K/Q/J/10 royals
- **HOLD & SPIN**: 6+ cash coins lock with glowing borders, 3 respins that reset on every new coin, coins collected one by one into the WIN meter, fill all 20 for **GRAND**
- **FREE SPINS**: 3+ Sirenas = 8 free spins, all wins ×2, retriggers +5
- **Jackpots** GRAND / MAJOR / MINOR / MINI: bet-scaled seeds, meters that tick up constantly, full jackpot sequence (darken, title explosion, coin shower, lightning, fireworks, fanfare, count-up)
- Win tiers BIG (5×) / MEGA (15×) / EPIC (40×) with scaled effects; tap to skip
- Staggered reel stops, motion blur, anticipation slowdown + glow when a feature is one column away
- Bets 100K → 128M (MAX), start balance 10,000,000, auto spin 10/25/50/100 with STOP, turbo, slam-stop
- Settings (music / SFX volume, turbo, low-FX auto/on/off), paytable, stats, history (with per-spin seeds), achievements, XP & levels, daily free coins every 4 h, demo mode
- Low-FX mode turns on automatically on slow devices (FPS watchdog) or with `prefers-reduced-motion`
- Original art (generated for this game, sheets in `art/`, processed by `tools/process_art.py`) and original synthesized mariachi music/SFX (`tools/synth_audio.py`)

## Fair, auditable math
- Every spin's whole outcome (reels, Hold & Spin respins, free spins, jackpots) is decided by a seeded RNG (`sfc32`, seed = `masterSeed:spinIndex`) **before** the reels animate (`src/engine/slot.ts`).
- The bet is deducted exactly once and the win paid exactly once (`src/engine/state.ts`); the pending result is saved before animation, so a reload or killed tab settles it once.
- All rules and numbers live in one file: `src/engine/config.ts`. Math is identical to Dragon Fortune, so its measured numbers carry over:
  RTP **254%** (GRAND boosted on request, ~1 in 206 spins), hit rate **43.0%**,
  Hold & Spin **1 in 14.8** spins, Free Spins **1 in 116** spins (1,000,000-spin sim).

## Develop
```bash
npm install
npm run dev        # local dev server
npm test           # vitest: payout math, lines, bonus trigger/respin reset, jackpots, single deduction, storage
npm run sim        # 1,000,000-spin simulation
npm run build      # production build into dist/
python3 tools/process_art.py   # regenerate webp assets from art/ sheets
python3 tools/synth_audio.py   # regenerate mariachi music/SFX
```
Debug: `?seed=abc` fixes the master seed; `?force=holdwin|free|jackpot|grand|bigwin` forces the first spin's feature (found by scanning real seeds). `window.__DF` exposes test hooks.

Browser tests (Playwright, Python, run against `dist/`): `tests/e2e_shot.py` (screenshots), `tests/e2e_play.py` (tapped spins with a ledger check, forced Hold & Spin / Free Spins / jackpot / big win, reload mid-spin, paytable) and `tests/e2e_extras.py`.

## Layout
```
src/engine   config, seeded RNG, slot math, game state
src/scenes   Boot (loading, blur/fx textures) and Game
src/reels    masked reel set with blur + anticipation
src/symbols  symbol/coin views
src/bonus    anticipation rules
src/jackpots jackpot meter plaques
src/ui       menus (DOM overlay), text, number formatting
src/audio    music/SFX buses
src/fx       particles, lightning, coin shower, fireworks, rays, shake
src/storage  safe localStorage
art/         generated source sheets (symbols, background, logo, UI)
tools/       art processing + audio synthesis scripts
tests/       vitest unit tests, simulator, Playwright scripts
```
