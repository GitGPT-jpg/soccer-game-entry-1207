// The brains: how teammates make runs, how Harbor City press, and how keepers guard the line.
// planIntents sets every player's movement for this tick; pendingActions queues kicks and tackles.

import { PITCH, TEAMS, goalMouth, targetGoal } from './config.js';
import { keeperOf, nearestOpponentDistance } from './world.js';

const pending = [];

function intentToward(p, x, y, sprint = false, arrive = 6) {
  const dx = x - p.x;
  const dy = y - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= arrive) return { x: 0, y: 0, sprint: false };
  return { x: dx / dist, y: dy / dist, sprint };
}

function shiftedHome(state, p) {
  // Formation spots slide toward the ball so the team stays compact and connected.
  const ball = state.ball;
  const pullX = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.24;
  const pullY = (ball.y - (PITCH.y + PITCH.height / 2)) * 0.3;
  return { x: p.homeX + pullX, y: p.homeY + pullY };
}

function keeperIntent(state, keeper) {
  const ball = state.ball;
  const mouth = goalMouth(TEAMS[keeper.team]);
  const dir = TEAMS[keeper.team].attackDir;
  const ballThreat = (dir === 1 ? ball.x < PITCH.x + PITCH.width * 0.42 : ball.x > PITCH.x + PITCH.width * 0.58);
  const lineX = mouth.x + dir * (ballThreat ? 34 : 16);
  const trackY = mouth.y + (ball.y - mouth.y) * 0.5;
  const clampedY = Math.min(mouth.y + 120, Math.max(mouth.y - 120, trackY));
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const shotIncoming = !ball.owner && ballSpeed > 260 && (dir === 1 ? ball.vx < 0 : ball.vx > 0);
  // A struck shot is too fast to chase: set the feet and trust the dive.
  if (shotIncoming) return { x: 0, y: 0, sprint: false };
  // Rush a loose ball that rolls into the box.
  if (!ball.owner && Math.abs(ball.x - mouth.x) < 90 && Math.abs(ball.y - mouth.y) < 130) {
    return intentToward(keeper, ball.x, ball.y, true, 4);
  }
  return intentToward(keeper, lineX, clampedY, ballThreat, 3);
}

function carrierIntent(state, carrier, isHumanTeam) {
  const goal = targetGoal(TEAMS[carrier.team]);
  const dir = TEAMS[carrier.team].attackDir;
  const pressure = nearestOpponentDistance(state, carrier);
  // Dribble into the lane with fewer shirts in it, angling toward goal.
  const lane = carrier.y < PITCH.y + PITCH.height / 2 ? -34 : 34;
  const targetX = carrier.x + dir * 90;
  const targetY = carrier.y + (goal.y - carrier.y) * 0.16 + lane * 0.4;
  const sprint = pressure > 52 && carrier.stamina > 0.3;
  if (!isHumanTeam || carrier.team === 1) {
    const distToGoal = Math.hypot(goal.x - carrier.x, goal.y - carrier.y);
    const shootChance = distToGoal < 150 ? 0.07 : 0.028;
    if (distToGoal < 235 && state.rng.chance(shootChance)) {
      pending.push({ type: 'shoot', player: carrier, power: 0.55 + state.rng.range(0, 0.4), aimBiasY: 0 });
    } else if (pressure < 46 && state.rng.chance(0.022)) {
      pending.push({ type: 'pass', player: carrier, aimX: dir, aimY: carrier.y < goal.y ? 0.45 : -0.45 });
    } else if (carrier.role === 'GK') {
      pending.push({ type: 'pass', player: carrier, aimX: dir, aimY: state.rng.range(-0.4, 0.4) });
    }
  }
  return intentToward(carrier, targetX, targetY, sprint, 2);
}

function supportIntent(state, p) {
  const ball = state.ball;
  const dir = TEAMS[p.team].attackDir;
  const home = shiftedHome(state, p);
  if (ball.owner && ball.owner.team === p.team) {
    // Offer an angle: forwards stretch beyond the ball, defenders stay goalside.
    const stretch = p.role === 'FW' ? 120 : p.role === 'MF' ? 46 : -30;
    const width = p.index % 2 === 0 ? -52 : 52;
    return intentToward(p, home.x + dir * stretch, home.y + width * 0.35, p.role === 'FW', 10);
  }
  return intentToward(p, home.x, home.y, false, 8);
}

function pressIntent(state, p) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (carrier && carrier.team !== p.team) {
    // The closest two press; everyone else screens a passing lane from home.
    const mates = state.players.filter((m) => m.team === p.team && m.role !== 'GK');
    const ranked = [...mates].sort((a, b) => Math.hypot(a.x - carrier.x, a.y - carrier.y) - Math.hypot(b.x - carrier.x, b.y - carrier.y));
    const rank = ranked.indexOf(p);
    if (rank === 0) {
      pending.push({ type: 'tackle', player: p });
      // Cut the angle to goal rather than chasing straight at the ball.
      const goal = goalMouth(TEAMS[p.team]);
      const cutX = carrier.x + (goal.x - carrier.x) * 0.18;
      const cutY = carrier.y + (goal.y - carrier.y) * 0.18;
      return intentToward(p, cutX, cutY, p.stamina > 0.25, 4);
    }
    if (rank === 1) {
      const home = shiftedHome(state, p);
      return intentToward(p, (home.x + carrier.x) / 2, (home.y + carrier.y) / 2, false, 8);
    }
    const home = shiftedHome(state, p);
    return intentToward(p, home.x, home.y, false, 8);
  }
  if (!carrier) {
    // Loose ball: the nearest outfielder from each side races for it.
    const mates = state.players.filter((m) => m.team === p.team && m.role !== 'GK');
    const nearest = mates.reduce((best, m) => (Math.hypot(m.x - ball.x, m.y - ball.y) < Math.hypot(best.x - ball.x, best.y - ball.y) ? m : best), mates[0]);
    if (nearest === p) return intentToward(p, ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12, true, 3);
  }
  return supportIntent(state, p);
}

export const brains = {
  planIntents(state, human) {
    pending.length = 0;
    const controlled = state.players[state.controlled];
    for (const p of state.players) {
      if (p === controlled && !human.autopilot) {
        p.intent = { x: human.moveX, y: human.moveY, sprint: human.sprint };
        continue;
      }
      if (p.role === 'GK') {
        if (state.ball.owner === p) {
          p.intent = { x: 0, y: 0, sprint: false };
          pending.push({ type: 'pass', player: p, aimX: TEAMS[p.team].attackDir, aimY: state.rng.range(-0.5, 0.5) });
        } else {
          p.intent = keeperIntent(state, p);
        }
        continue;
      }
      if (state.ball.owner === p) {
        p.intent = carrierIntent(state, p, p.team === 0);
      } else if (state.ball.owner && state.ball.owner.team === p.team) {
        p.intent = supportIntent(state, p);
      } else {
        p.intent = pressIntent(state, p);
      }
    }
    // When the human's team has the ball and the human is not the carrier, the carrier is an AI
    // teammate: let him play (carrierIntent already queued his pass or shot).
    if (human.autopilot) {
      // Screenshot scenes: the autopilot drives Meadow's carrier like a Harbor player.
      const carrier = state.ball.owner;
      if (carrier && carrier.team === 0 && carrier.role !== 'GK') {
        const goal = targetGoal(TEAMS[0]);
        const distToGoal = Math.hypot(goal.x - carrier.x, goal.y - carrier.y);
        const pressure = nearestOpponentDistance(state, carrier);
        const shootChance = distToGoal < 160 ? 0.09 : 0.04;
        if (distToGoal < 245 && state.rng.chance(shootChance)) {
          pending.push({ type: 'shoot', player: carrier, power: 0.6 + state.rng.range(0, 0.35), aimBiasY: 0 });
        } else if (pressure < 50 && state.rng.chance(0.02)) {
          pending.push({ type: 'pass', player: carrier, aimX: 1, aimY: carrier.y < goal.y ? 0.4 : -0.4 });
        }
      }
    }
  },

  pendingActions() {
    return pending;
  },

  repositionIntent(state, p) {
    if (p.role === 'GK') return keeperIntent(state, p);
    const home = shiftedHome(state, p);
    return intentToward(p, home.x, home.y, false, 10);
  },
};

export function autopilotHuman(state) {
  // The screenshot autopilot: Meadow's controlled player chases, dribbles and tackles like a keen amateur.
  const controlled = state.players[state.controlled];
  const ball = state.ball;
  const input = { moveX: 0, moveY: 0, sprint: false, pass: false, shootHeld: false, shootReleased: false, tackle: false, switchPlayer: false, start: false, autopilot: true };
  if (ball.owner === controlled) {
    const goal = targetGoal(TEAMS[0]);
    const keeper = keeperOf(state, 1);
    // Run at the far corner from the keeper, the way a striker shapes a finish.
    const aimY = goal.y + (keeper.y < goal.y ? 30 : -30);
    const dx = goal.x - controlled.x;
    const dy = aimY - controlled.y;
    const dist = Math.hypot(dx, dy) || 1;
    input.moveX = dx / dist;
    input.moveY = dy / dist;
    input.sprint = nearestOpponentDistance(state, controlled) > 55;
    return input;
  }
  const tx = ball.x + ball.vx * 0.1;
  const ty = ball.y + ball.vy * 0.1;
  const dx = tx - controlled.x;
  const dy = ty - controlled.y;
  const dist = Math.hypot(dx, dy) || 1;
  input.moveX = dx / dist;
  input.moveY = dy / dist;
  input.sprint = dist > 70;
  input.tackle = ball.owner !== null && ball.owner.team === 1 && dist < 30;
  return input;
}

export function keeperDiveCue(state) {
  // Keepers set themselves when a shot is on its way, so saves read as dives.
  for (const teamId of [0, 1]) {
    const keeper = keeperOf(state, teamId);
    const ball = state.ball;
    if (ball.owner) continue;
    const dir = TEAMS[teamId].attackDir;
    const headingAtGoal = dir === 1 ? ball.vx < -160 : ball.vx > 160;
    if (headingAtGoal && Math.abs(ball.x - keeper.x) < 190) keeper.diveTimer = Math.max(keeper.diveTimer, 0.3);
  }
}
