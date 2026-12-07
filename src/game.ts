import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';

export const DESIGN_W = 1080;
export const DESIGN_H = 1920;
export const MAX_H = 2340;

// Short portrait screens (iPhone SE/8 with Safari bars, ~1.3-1.75 h/w) get a WIDER
// game instead of black side bars: the art fills the sides, the 1080 play column stays centered.
const WIDEN_MIN_RATIO = 1.3;
function wantedSize(): { w: number; h: number } {
  const el = document.getElementById('game')!;
  const w = el.clientWidth || window.innerWidth, h = el.clientHeight || window.innerHeight;
  const ratio = h / Math.max(1, w);
  if (DESIGN_W * ratio >= DESIGN_H) return { w: DESIGN_W, h: Math.round(Math.min(MAX_H, DESIGN_W * ratio)) };
  if (ratio >= WIDEN_MIN_RATIO) return { w: Math.round(DESIGN_H / ratio), h: DESIGN_H };
  return { w: DESIGN_W, h: DESIGN_H };
}

export function startGame() {
  const game = new Phaser.Game({
    type: Phaser.AUTO, // WebGL by default, canvas fallback
    parent: 'game',
    backgroundColor: '#03202a',
    width: wantedSize().w,
    height: wantedSize().h,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, powerPreference: 'high-performance' },
    fps: { target: 60 },
    input: { activePointers: 2 },
    audio: { disableWebAudio: false },
    scene: [BootScene, GameScene],
  });
  let t: number | undefined;
  const onResize = () => {
    clearTimeout(t);
    t = window.setTimeout(() => {
      const z = wantedSize();
      if (Math.abs(z.h - game.scale.height) > 4 || Math.abs(z.w - game.scale.width) > 4) {
        game.scale.setGameSize(z.w, z.h);
        game.events.emit('df-relayout');
      }
      game.scale.refresh();
    }, 120);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  (window as any).__DF_GAME = game;
  return game;
}
