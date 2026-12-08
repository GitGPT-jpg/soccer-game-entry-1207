// Meadow Rovers Cup entry point: sizes the canvas, runs the fixed-step match loop,
// turns match events into sound and status announcements, and stages screenshot scenes.

import { STEP, VIEW } from './config.js';
import { seedFromQuery } from './random.js';
import { EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_SAVE, EVENT_WHISTLE, createMatch, startMatch, stepMatch } from './world.js';
import { brains, keeperDiveCue } from './ai.js';
import { createInput } from './input.js';
import { drawMatch } from './render.js';
import { playGoalCheer, playKick, playSave, playWhistle, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

let viewScale = 1;
let viewOffsetX = 0;
let viewOffsetY = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  viewScale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  viewOffsetX = (canvas.width - VIEW.width * viewScale) / 2;
  viewOffsetY = (canvas.height - VIEW.height * viewScale) / 2;
}

function toLogical(clientX, clientY) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  return {
    x: (clientX * dpr - viewOffsetX) / viewScale,
    y: (clientY * dpr - viewOffsetY) / viewScale,
  };
}

function announce(text) {
  if (status) status.textContent = text;
}

function handleEvents(events, state) {
  if (events & EVENT_GOAL) {
    playGoalCheer();
    playWhistle();
    announce(state.message);
  } else if (events & EVENT_FULLTIME) {
    playWhistle(true);
    announce(state.message);
  } else if (events & EVENT_SAVE) {
    playSave();
  } else if (events & EVENT_WHISTLE) {
    playWhistle();
  } else if (events & EVENT_KICK) {
    playKick();
  }
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = seedFromQuery(params);

resize();
window.addEventListener('resize', resize);

if (shotName) {
  // Screenshot mode: stage the scene, draw one frame, and hold it still for the camera.
  const state = stageShot(shotName, seed);
  ctx.setTransform(viewScale, 0, 0, viewScale, viewOffsetX, viewOffsetY);
  drawMatch(ctx, state, 3.2, new Set());
  document.title = `Meadow Rovers Cup — ${shotName}`;
} else {
  const state = createMatch(seed);
  const input = createInput(canvas, toLogical);
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  announce('Meadow Rovers Cup. Press Enter to kick off.');

  canvas.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += dt;
    elapsed += dt;
    while (accumulator >= STEP) {
      const human = input.read(state, state.players[state.controlled]);
      if (human.restart) {
        startMatch(state);
        announce('Match restarted. Meadow Rovers kick off.');
      }
      keeperDiveCue(state);
      const events = stepMatch(state, STEP, human, brains);
      handleEvents(events, state);
      accumulator -= STEP;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d1f16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(viewScale, 0, 0, viewScale, viewOffsetX, viewOffsetY);
    drawMatch(ctx, state, elapsed, input.state.buttonsDown);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
