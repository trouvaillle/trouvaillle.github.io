---
layout: none
permalink: /app/dev-hunter/main.js
date: 2025-06-24 03:51:00 +0900
visible: false
---
// Dev Hunter 3D — bootstrap. All game logic lives in ./src/*.
import { Game } from './src/game.js';

function showError(error) {
  console.error('[dev-hunter]', error);
  const container = document.getElementById('game-container') || document.body;
  const panel = document.createElement('div');
  panel.className = 'error-panel';
  const message = error instanceof Error ? error.stack || error.message : String(error);
  panel.innerHTML = `
    <div class="box">
      <h2>DEV HUNTER FAILED TO BOOT</h2>
      <p></p>
    </div>
  `;
  panel.querySelector('p').textContent = message;
  container.appendChild(panel);
}

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

async function boot() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) throw new Error('Canvas #game-canvas is missing.');
  if (!webglAvailable()) {
    throw new Error('WebGL 2 is not available in this browser or GPU is blocklisted.');
  }

  const game = new Game({ canvas });
  window.__DEV_HUNTER__ = game;
  await game.init();
  document.body.classList.add('ready');
}

boot().catch(showError);

window.addEventListener('unhandledrejection', (event) => {
  if (document.querySelector('.error-panel')) return;
  showError(event.reason);
});
