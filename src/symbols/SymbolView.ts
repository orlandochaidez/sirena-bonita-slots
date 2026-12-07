import Phaser from 'phaser';
import { SYMBOLS, JackpotTier, SymId } from '../engine/config';
import { Cell, CoinVal } from '../engine/slot';
import { short } from '../ui/format';
import { FONT } from '../ui/text';

export const JP_COLORS: Record<JackpotTier, { tex: string; text: string; tint: number; css: string }> = {
  GRAND: { tex: 'coin_grand', text: 'GRAND', tint: 0xff3030, css: '#ff4040' },
  MAJOR: { tex: 'coin_major', text: 'MAJOR', tint: 0xc040ff, css: '#d060ff' },
  MINOR: { tex: 'coin_minor', text: 'MINOR', tint: 0x3090ff, css: '#50a8ff' },
  MINI: { tex: 'coin_mini', text: 'MINI', tint: 0x30e060, css: '#50ff80' },
};

const SYM_SCALE: Partial<Record<SymId, number>> = { SIRENA: 0.98, WILD: 0.98, A: 0.82, K: 0.82, Q: 0.82, J: 0.82, T: 0.82, COIN: 0.9 };

export function texFor(cell: Cell, blur = false): string {
  let k = SYMBOLS[cell.sym].texture;
  if (cell.sym === 'COIN' && cell.coin?.kind === 'jackpot') k = JP_COLORS[cell.coin.tier].tex;
  return blur ? (cell.sym === 'COIN' ? 'coin_blur' : k + '_blur') : k;
}

/** A symbol cell as a container: image (+ value/label text for coins). */
export function makeSymbol(scene: Phaser.Scene, cell: Cell, size: number, coinValue: (c: CoinVal) => number, blur = false): Phaser.GameObjects.Container {
  const ctn = scene.add.container(0, 0);
  const key = texFor(cell, blur);
  const img = scene.add.image(0, 0, key);
  const frameH = blur ? img.height - 80 : img.height;
  const s = (size * (SYM_SCALE[cell.sym] ?? 0.94)) / Math.max(img.width, frameH);
  img.setScale(s);
  ctn.add(img);
  ctn.setData('img', img);
  ctn.setData('baseScale', s);
  ctn.setData('cell', cell);
  if (cell.sym === 'COIN' && cell.coin && !blur) addCoinLabel(scene, ctn, cell.coin, size, coinValue);
  return ctn;
}

export function addCoinLabel(scene: Phaser.Scene, ctn: Phaser.GameObjects.Container, coin: CoinVal, size: number, coinValue: (c: CoinVal) => number) {
  if (coin.kind === 'cash') {
    const t = scene.add.text(0, 2, short(coinValue(coin)), {
      fontFamily: FONT, fontSize: `${Math.round(size * 0.25)}px`, color: '#fff', stroke: '#5a1a00', strokeThickness: Math.round(size * 0.045),
    }).setOrigin(0.5).setPadding(2, 2, 2, 2);
    const ctx = t.context; const g = ctx.createLinearGradient(0, 0, 0, t.height);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#fff2a8'); g.addColorStop(1, '#ff9a1a'); t.setFill(g);
    t.setShadow(0, 3, '#000', 6, true, true);
    ctn.add(t); ctn.setData('label', t);
  } else {
    const jp = JP_COLORS[coin.tier];
    const t = scene.add.text(0, 2, jp.text, {
      fontFamily: FONT, fontSize: `${Math.round(size * (coin.tier === 'GRAND' ? 0.2 : 0.2))}px`, color: '#ffffff', stroke: '#200010', strokeThickness: Math.round(size * 0.04),
    }).setOrigin(0.5).setPadding(2, 2, 2, 2);
    const ctx = t.context; const g = ctx.createLinearGradient(0, 0, 0, t.height);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#fff3b0'); g.addColorStop(1, '#ffc640'); t.setFill(g);
    t.setShadow(0, 3, '#000', 6, true, true);
    ctn.add(t); ctn.setData('label', t);
  }
}
