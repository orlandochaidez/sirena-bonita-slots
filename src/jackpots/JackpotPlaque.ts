import Phaser from 'phaser';
import { JackpotTier } from '../engine/config';
import { goldText, applyGradient, FONT } from '../ui/text';

/** A jackpot meter plaque (GRAND red, MAJOR purple, MINOR blue, MINI green) with a sweeping shine. */
export function makeJackpotPlaque(scene: Phaser.Scene, tier: JackpotTier, x: number, y: number, width: number) {
  const c = scene.add.container(x, y);
  const img = scene.add.image(0, 0, `plaque_${tier.toLowerCase()}`); img.setScale(width / img.width);
  const h = img.displayHeight;
  const big = tier === 'GRAND';
  const title = goldText(scene, 0, -h * 0.5 + 2, tier, big ? 44 : 30, { colors: ['#ffffff', '#ffe680', '#ffb020'] });
  const val = scene.add.text(0, h * 0.06, '0', { fontFamily: FONT, fontSize: `${big ? 46 : 30}px`, color: '#fff', stroke: '#000', strokeThickness: 5 }).setOrigin(0.5).setPadding(2, 2, 2, 2);
  applyGradient(val, ['#ffffff', '#fff1a0', '#ffbf2a']);
  const shine = scene.add.image(-width / 2, 0, 'fx_ray').setRotation(Math.PI / 2 + 0.3).setScale(0.6, h / 600).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
  c.add([img, shine, title, val]);
  scene.tweens.add({ targets: shine, x: width / 2, duration: 1800, repeat: -1, repeatDelay: 2200 + Math.random() * 2000, ease: 'Sine.easeInOut' });
  return { container: c, value: val };
}
