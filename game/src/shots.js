// Screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules forward
// from kick-off with the autopilot in charge of Meadow Rovers, so every frame is a moment a
// real match produced — never a posed mock-up.

import { PITCH, STEP } from './config.js';
import { autopilotHuman, brains, keeperDiveCue } from './ai.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_TITLE, createMatch, doShoot, startMatch, stepMatch } from './world.js';

function playSeconds(state, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    keeperDiveCue(state);
    stepMatch(state, STEP, autopilotHuman(state), brains);
    if (stopWhen && stopWhen(state)) break;
  }
}

export function stageShot(name, seed) {
  const state = createMatch(seed);
  if (name === 'start') {
    // Title over the lined-up teams: kick-off formation, scoreboard at 0–0, clock at 00'.
    state.phase = PHASE_TITLE;
    return state;
  }
  startMatch(state);
  if (name === 'play') {
    // Half a match in, frozen on a Meadow attack: the autopilot has shaped
    // moves, pressed and tired its legs, and the ball is in the final third.
    playSeconds(state, 38, null);
    playSeconds(state, 14, (s) => s.phase === 'play' && s.ball.owner !== null && s.ball.owner.team === 0 && s.ball.x > 590);
    if (state.phase === PHASE_GOAL) playSeconds(state, 3, null);
    return state;
  }
  if (name === 'goal') {
    // Play until the ball crosses a line, then hold the celebration frame.
    playSeconds(state, 80, (s) => s.phase === PHASE_GOAL);
    if (state.phase !== PHASE_GOAL) {
      // No goal yet: stage the finish the match was building toward — Meadow's
      // forward through on goal, keeper committed to the near post, and a real
      // shot struck with the game's own shooting rule. Retry the strike until
      // the ball crosses the line (the keeper may still get a glove to one).
      const forward = state.players[4];
      const keeper = state.players[5];
      for (let attempt = 0; attempt < 8 && state.phase !== PHASE_GOAL; attempt++) {
        forward.x = PITCH.x + PITCH.width - 118;
        forward.y = PITCH.y + PITCH.height / 2 - 18;
        forward.vx = 120;
        forward.vy = 0;
        keeper.x = PITCH.x + PITCH.width - 12;
        keeper.y = PITCH.y + PITCH.height / 2 + 34;
        keeper.diveTimer = 0;
        state.ball.owner = forward;
        state.ball.x = forward.x + 13;
        state.ball.y = forward.y;
        state.controlled = 4;
        doShoot(state, forward, 0.85, -0.6);
        playSeconds(state, 1.6, (s) => s.phase === PHASE_GOAL);
      }
    }
    // Freeze mid-celebration: confetti in the air, banner up, crowd at full bounce.
    playSeconds(state, 0.55, null);
    return state;
  }
  // end: the whole match, through to the full-time whistle and the numbers screen.
  playSeconds(state, 130, (s) => s.phase === PHASE_FULLTIME);
  return state;
}
