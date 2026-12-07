// Entry: tiny boot chunk; Phaser is code-split and loaded dynamically.
const bar = document.getElementById('bootbar') as HTMLElement | null;
if (bar) bar.style.width = '15%';
import('./game').then((m) => m.startGame()).catch((e) => {
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = 'Could not start the game: ' + (e?.message ?? e);
  console.error(e);
});
