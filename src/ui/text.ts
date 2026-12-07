import Phaser from 'phaser';

export const FONT = '"Arial Black", "Arial Bold", Gadget, Impact, sans-serif';

/** Gold gradient text with dark outline. */
export function goldText(scene: Phaser.Scene, x: number, y: number, str: string, size: number, opts: { stroke?: number; colors?: string[]; shadow?: boolean } = {}) {
  const t = scene.add.text(x, y, str, {
    fontFamily: FONT, fontSize: `${size}px`, color: '#ffd76a', stroke: '#3a1300', strokeThickness: opts.stroke ?? Math.max(3, Math.round(size * 0.12)), align: 'center',
  }).setOrigin(0.5).setPadding(4, 4, 4, 4);
  applyGradient(t, opts.colors ?? ['#fff6c8', '#ffd24a', '#e08a00', '#ffcc33']);
  if (opts.shadow !== false) t.setShadow(0, Math.round(size * 0.06), '#000000', Math.round(size * 0.12), true, true);
  return t;
}

export function applyGradient(t: Phaser.GameObjects.Text, colors: string[]) {
  const ctx = t.context; const h = Math.max(1, t.height);
  const grd = ctx.createLinearGradient(0, 0, 0, h);
  colors.forEach((c, i) => grd.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c));
  t.setFill(grd);
}

export function plainText(scene: Phaser.Scene, x: number, y: number, str: string, size: number, color = '#ffffff', stroke = '#000000') {
  return scene.add.text(x, y, str, { fontFamily: FONT, fontSize: `${size}px`, color, stroke, strokeThickness: Math.max(2, Math.round(size * 0.1)), align: 'center' }).setOrigin(0.5).setPadding(3, 3, 3, 3);
}
