// The match itself: players, the ball, kick-offs, goals, restarts and the clock.
// stepMatch advances one fixed tick given the human's intent; ai.js fills in everyone else.

import { BALL, FORMATION, GOAL_HALF, KICK, MATCH_SECONDS, NAMES, PITCH, PLAYER, TEAMS, clampToPitch, goalMouth, pitchPoint, targetGoal } from './config.js';
import { makeRng } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_FULLTIME = 'fulltime';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_WHISTLE = 16;

function makePlayer(team, index) {
  const spot = FORMATION[index];
  const home = pitchPoint(team, spot);
  return {
    team: team.id,
    index,
    role: spot.role,
    name: NAMES[team.id][index],
    x: home.x,
    y: home.y,
    vx: 0,
    vy: 0,
    homeX: home.x,
    homeY: home.y,
    faceX: team.attackDir,
    faceY: 0,
    stamina: 1,
    tackleTimer: 0,
    kickTimer: 0,
    diveTimer: 0,
    runPhase: index * 1.7 + team.id * 0.9,
    intent: { x: 0, y: 0, sprint: false },
  };
}

export function createMatch(seed) {
  const state = {
    rng: makeRng(seed),
    phase: PHASE_TITLE,
    phaseTimer: 0,
    clock: 0,
    score: [0, 0],
    players: TEAMS.flatMap((team) => FORMATION.map((_, i) => makePlayer(team, i))),
    ball: { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2, vx: 0, vy: 0, owner: null, lastTouch: 0, spin: 0 },
    controlled: 4, // index into players: Meadow's forward starts under the human's thumb
    shotCharge: 0,
    charging: false,
    banner: '',
    bannerTeam: -1,
    scorerName: '',
    restart: null,
    confetti: [],
    crowdEnergy: 0.25,
    stats: { shots: [0, 0], passes: [0, 0], saves: [0, 0], tackles: [0, 0] },
    kickoffTeam: 0,
    message: 'Press Enter or tap KICK OFF',
    messageTimer: 0,
    messageSeen: '',
  };
  resetForKickoff(state, 0);
  return state;
}

export function teamPlayers(state, teamId) {
  return state.players.filter((p) => p.team === teamId);
}

export function keeperOf(state, teamId) {
  return state.players[teamId * 5];
}

export function resetForKickoff(state, teamId) {
  for (const p of state.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.faceX = TEAMS[p.team].attackDir;
    p.faceY = 0;
    p.diveTimer = 0;
  }
  const taker = state.players[teamId * 5 + 4];
  taker.x = PITCH.x + PITCH.width / 2 - TEAMS[teamId].attackDir * 14;
  taker.y = PITCH.y + PITCH.height / 2;
  state.ball.x = PITCH.x + PITCH.width / 2;
  state.ball.y = PITCH.y + PITCH.height / 2;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.owner = taker;
  state.ball.lastTouch = teamId;
  state.kickoffTeam = teamId;
  state.controlled = teamId === 0 ? 4 : nearestMeadow(state, state.ball);
  state.charging = false;
  state.shotCharge = 0;
}

export function nearestMeadow(state, point) {
  let best = 1;
  let bestDist = Infinity;
  for (let i = 1; i < 5; i++) {
    const p = state.players[i];
    const d = (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function setBallOwner(state, player) {
  state.ball.owner = player;
  state.ball.lastTouch = player.team;
  state.ball.vx = 0;
  state.ball.vy = 0;
  if (player.team === 0 && player.role !== 'GK') state.controlled = player.index;
}

function looseBall(state, vx, vy, lastTouch) {
  state.ball.owner = null;
  state.ball.vx = vx;
  state.ball.vy = vy;
  state.ball.lastTouch = lastTouch;
}

export function kickBall(state, player, dirX, dirY, speed, kind) {
  const len = Math.hypot(dirX, dirY) || 1;
  const bx = player.x + (dirX / len) * (PLAYER.radius + BALL.radius + 2);
  const by = player.y + (dirY / len) * (PLAYER.radius + BALL.radius + 2);
  state.ball.x = bx;
  state.ball.y = by;
  looseBall(state, (dirX / len) * speed, (dirY / len) * speed, player.team);
  player.kickTimer = 0.28;
  player.faceX = dirX / len;
  player.faceY = dirY / len;
  if (kind === 'pass') state.stats.passes[player.team]++;
  if (kind === 'shot') state.stats.shots[player.team]++;
  return EVENT_KICK;
}

export function passTarget(state, passer, aimX, aimY) {
  // The teammate whose run best matches the aim: forward and open beats sideways and crowded.
  const mates = teamPlayers(state, passer.team).filter((p) => p !== passer && p.role !== 'GK');
  const aimLen = Math.hypot(aimX, aimY) || 1;
  let best = mates[0];
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy) || 1;
    const alignment = (dx / dist) * (aimX / aimLen) + (dy / dist) * (aimY / aimLen);
    const forward = TEAMS[passer.team].attackDir * (dx / dist);
    const openness = nearestOpponentDistance(state, mate);
    const score = alignment * 2.2 + forward * 0.9 + Math.min(openness, 90) / 90 - dist / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function nearestOpponentDistance(state, player) {
  let best = Infinity;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    best = Math.min(best, Math.hypot(other.x - player.x, other.y - player.y));
  }
  return best;
}

export function doPass(state, passer, aimX, aimY) {
  const target = passTarget(state, passer, aimX, aimY);
  if (!target) return EVENT_NONE;
  // Lead the runner a little so the pass travels into space rather than at feet.
  const lead = 0.22;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const dist = Math.hypot(tx - passer.x, ty - passer.y);
  const speed = Math.min(KICK.passSpeed + dist * 0.35, 470);
  return kickBall(state, passer, tx - passer.x, ty - passer.y, speed, 'pass');
}

export function doShoot(state, shooter, power, aimBiasY = 0) {
  const goal = targetGoal(TEAMS[shooter.team]);
  const corner = state.rng.chance(0.5) ? -1 : 1;
  const aimY = goal.y + corner * GOAL_HALF * state.rng.range(0.38, 0.76) + aimBiasY * 14;
  const dist = Math.hypot(goal.x - shooter.x, aimY - shooter.y);
  const spread = state.rng.range(-1, 1) * (dist / 620) * (1.0 - power * 0.55) * 13;
  const speed = KICK.shotMinSpeed + (KICK.shotMaxSpeed - KICK.shotMinSpeed) * power;
  return kickBall(state, shooter, goal.x - shooter.x, aimY + spread - shooter.y, speed, 'shot');
}

function movePlayer(state, p, dt) {
  const intent = p.intent;
  const mag = Math.hypot(intent.x, intent.y);
  const wantsSprint = intent.sprint && p.stamina > 0.08 && mag > 0.1;
  let speed = p.role === 'GK' ? PLAYER.keeperSpeed : PLAYER.walkSpeed;
  if (wantsSprint) {
    speed = PLAYER.sprintSpeed;
    p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  } else {
    p.stamina = Math.min(1, p.stamina + PLAYER.staminaRegen * dt);
  }
  speed *= 0.72 + 0.28 * p.stamina; // tired legs are slower legs
  if (state.ball.owner === p) speed *= 0.9; // dribbling costs a step
  const tx = mag > 0.01 ? (intent.x / Math.max(mag, 1)) * speed : 0;
  const ty = mag > 0.01 ? (intent.y / Math.max(mag, 1)) * speed : 0;
  const blend = Math.min(1, dt * 10);
  p.vx += (tx - p.vx) * blend;
  p.vy += (ty - p.vy) * blend;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const moving = Math.hypot(p.vx, p.vy);
  if (moving > 12) {
    p.faceX = p.vx / moving;
    p.faceY = p.vy / moving;
    p.runPhase += dt * moving * 0.055;
  }
  if (p.role !== 'GK') clampToPitch(p, PLAYER.radius);
  else {
    const mouth = goalMouth(TEAMS[p.team]);
    p.x = Math.min(mouth.x + 66, Math.max(mouth.x - 4, p.x));
    if (TEAMS[p.team].attackDir === -1) p.x = Math.max(mouth.x - 66, Math.min(mouth.x + 4, p.x));
    p.y = Math.min(PITCH.y + PITCH.height - PLAYER.radius, Math.max(PITCH.y + PLAYER.radius, p.y));
  }
  p.tackleTimer = Math.max(0, p.tackleTimer - dt);
  p.kickTimer = Math.max(0, p.kickTimer - dt);
  p.diveTimer = Math.max(0, p.diveTimer - dt);
}

function separatePlayers(state) {
  for (let i = 0; i < state.players.length; i++) {
    for (let j = i + 1; j < state.players.length; j++) {
      const a = state.players[i];
      const b = state.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 1.7;
      if (dist > 0.01 && dist < min) {
        const push = ((min - dist) / dist) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

function tryTackle(state, tackler) {
  const owner = state.ball.owner;
  if (!owner || owner.team === tackler.team || tackler.tackleTimer > 0) return EVENT_NONE;
  const dist = Math.hypot(owner.x - tackler.x, owner.y - tackler.y);
  if (dist > PLAYER.tackleRange) return EVENT_NONE;
  tackler.tackleTimer = PLAYER.tackleCooldown;
  // A tackle from the front wins more often than a desperate lunge from behind.
  const front = (tackler.x - owner.x) * owner.faceX + (tackler.y - owner.y) * owner.faceY;
  const chance = front > 0 ? 0.62 : 0.34;
  if (state.rng.chance(chance)) {
    state.stats.tackles[tackler.team]++;
    setBallOwner(state, tackler);
    owner.stamina = Math.max(0, owner.stamina - 0.05);
    return EVENT_KICK;
  }
  tackler.stamina = Math.max(0, tackler.stamina - 0.04);
  return EVENT_NONE;
}

function keeperSaveCheck(state, keeper) {
  const ball = state.ball;
  if (ball.owner || ball.lastTouch === keeper.team) return EVENT_NONE;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 130) return EVENT_NONE;
  const dist = Math.hypot(ball.x - keeper.x, ball.y - keeper.y);
  // Reaction time is real: the harder the shot, the closer it must pass to be kept out.
  const reaction = speed > 500 ? 0.68 : speed > 400 ? 0.82 : 1;
  const reach = (keeper.diveTimer > 0 ? KICK.keeperDiveReach : KICK.keeperReach) * reaction;
  if (dist > reach + BALL.radius) return EVENT_NONE;
  // Parry it wide, away from the goal mouth, and let the scramble continue.
  const away = ball.y >= keeper.y ? 1 : -1;
  const dirX = TEAMS[keeper.team].attackDir;
  looseBall(state, dirX * speed * 0.42, away * speed * 0.55, keeper.team);
  keeper.diveTimer = 0.45;
  state.stats.saves[keeper.team]++;
  return EVENT_SAVE;
}

function collectLooseBall(state) {
  const ball = state.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  let best = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    const dist = Math.hypot(ball.x - p.x, ball.y - p.y);
    // A struck shot flies past outfielders unless it hits them squarely; only
    // a slower ball can be gathered cleanly at a player's feet.
    const reach = p.role === 'GK' ? 20 : speed > 235 ? PLAYER.radius : PLAYER.radius + BALL.radius + 3;
    if (dist < reach && dist < bestDist) {
      best = p;
      bestDist = dist;
    }
  }
  if (!best) return;
  if (best.role === 'GK' && speed > 210) {
    keeperSaveCheck(state, best);
    return;
  }
  setBallOwner(state, best);
}

function goalScored(state, scoringTeam) {
  state.score[scoringTeam]++;
  state.phase = PHASE_GOAL;
  state.phaseTimer = 2.6;
  state.banner = 'GOAL!';
  state.bannerTeam = scoringTeam;
  state.crowdEnergy = 1;
  const scorer = state.players.find((p) => p.team === scoringTeam && p.kickTimer > 0) || state.players[scoringTeam * 5 + 4];
  state.scorerName = scorer.name;
  state.message = `${TEAMS[scoringTeam].name} score — ${scorer.name} finds the net`;
  spawnConfetti(state, scoringTeam);
  return EVENT_GOAL;
}

function spawnConfetti(state, teamId) {
  const colors = teamId === 0 ? ['#0fb5a3', '#ffd23f', '#ffffff', '#37e0c8'] : ['#ff6b5e', '#ffd23f', '#ffffff', '#ff9d8a'];
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: state.rng.range(PITCH.x, PITCH.x + PITCH.width),
      y: state.rng.range(PITCH.y - 40, PITCH.y + 30),
      vx: state.rng.range(-24, 24),
      vy: state.rng.range(26, 84),
      size: state.rng.range(3, 6),
      color: colors[i % colors.length],
      life: state.rng.range(1.4, 2.6),
      spin: state.rng.range(0, Math.PI * 2),
    });
  }
}

function startRestart(state, kind, teamId, x, y) {
  state.phase = PHASE_RESTART;
  state.phaseTimer = 0.85;
  state.restart = { kind, teamId, x, y };
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.x = x;
  state.ball.y = y;
  state.message = kind === 'corner' ? `Corner to ${TEAMS[teamId].name}` : kind === 'goalkick' ? `Goal kick — ${TEAMS[teamId].name}` : `Throw-in — ${TEAMS[teamId].name}`;
}

function finishRestart(state) {
  const r = state.restart;
  state.restart = null;
  state.phase = PHASE_PLAY;
  if (!r) return;
  if (r.kind === 'goalkick') {
    setBallOwner(state, keeperOf(state, r.teamId));
    return;
  }
  let taker = null;
  let best = Infinity;
  for (const p of teamPlayers(state, r.teamId)) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - r.x, p.y - r.y);
    if (d < best) {
      best = d;
      taker = p;
    }
  }
  if (taker) {
    taker.x = r.x;
    taker.y = r.y;
    setBallOwner(state, taker);
  }
}

function ballOutOfPlay(state) {
  const ball = state.ball;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const midY = PITCH.y + PITCH.height / 2;
  const inMouth = Math.abs(ball.y - midY) <= GOAL_HALF;

  if (ball.x < left - BALL.radius && inMouth) return goalScored(state, 1);
  if (ball.x > right + BALL.radius && inMouth) return goalScored(state, 0);

  if (ball.y < top - BALL.radius || ball.y > bottom + BALL.radius) {
    const teamId = ball.lastTouch === 0 ? 1 : 0;
    const y = ball.y < top ? top + 8 : bottom - 8;
    startRestart(state, 'throw', teamId, Math.min(right - 12, Math.max(left + 12, ball.x)), y);
    return EVENT_WHISTLE;
  }
  if (ball.x < left - BALL.radius || ball.x > right + BALL.radius) {
    const defendingTeam = ball.x < left ? 0 : 1;
    const attackingTeam = defendingTeam === 0 ? 1 : 0;
    if (ball.lastTouch === attackingTeam) {
      const mouth = goalMouth(TEAMS[defendingTeam]);
      startRestart(state, 'goalkick', defendingTeam, mouth.x + TEAMS[defendingTeam].attackDir * 30, midY);
    } else {
      const cx = ball.x < left ? left + 10 : right - 10;
      const cy = ball.y < midY ? top + 10 : bottom - 10;
      startRestart(state, 'corner', attackingTeam, cx, cy);
    }
    return EVENT_WHISTLE;
  }
  return EVENT_NONE;
}

function updateConfetti(state, dt) {
  for (const piece of state.confetti) {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.vy += 30 * dt;
    piece.spin += dt * 4;
    piece.life -= dt;
  }
  state.confetti = state.confetti.filter((piece) => piece.life > 0);
  state.crowdEnergy = Math.max(0.22, state.crowdEnergy - dt * 0.16);
}

export function startMatch(state) {
  state.phase = PHASE_PLAY;
  state.clock = 0;
  state.score = [0, 0];
  state.stats = { shots: [0, 0], passes: [0, 0], saves: [0, 0], tackles: [0, 0] };
  for (const p of state.players) p.stamina = 1;
  resetForKickoff(state, 0);
  state.message = 'Meadow Rovers kick off — attack the goal on the right';
  return EVENT_WHISTLE;
}

export function stepMatch(state, dt, human, brains) {
  let events = EVENT_NONE;
  updateConfetti(state, dt);

  if (state.phase === PHASE_TITLE) {
    if (human.start) events |= startMatch(state);
    return events;
  }
  if (state.phase === PHASE_FULLTIME) {
    if (human.start) events |= startMatch(state);
    return events;
  }
  if (state.phase === PHASE_GOAL) {
    state.phaseTimer -= dt;
    for (const p of state.players) {
      p.intent = { x: 0, y: 0, sprint: false };
      movePlayer(state, p, dt);
    }
    if (state.phaseTimer <= 0) {
      state.banner = '';
      resetForKickoff(state, state.bannerTeam === 0 ? 1 : 0);
      state.phase = PHASE_PLAY;
      state.message = `${TEAMS[state.kickoffTeam].name} kick off`;
    }
    return events;
  }
  if (state.phase === PHASE_RESTART) {
    state.phaseTimer -= dt;
    for (const p of state.players) {
      p.intent = brains.repositionIntent(state, p);
      movePlayer(state, p, dt);
    }
    if (state.phaseTimer <= 0) finishRestart(state);
    return events;
  }

  // Live play. Event messages (kick-offs, restarts) fade after a few seconds
  // so the strip never narrates a moment that has already passed.
  if (state.message !== state.messageSeen) {
    state.messageSeen = state.message;
    state.messageTimer = 4;
  } else if (state.message) {
    state.messageTimer -= dt;
    if (state.messageTimer <= 0) {
      state.message = '';
      state.messageSeen = '';
    }
  }
  state.clock += dt;
  if (state.clock >= MATCH_SECONDS) {
    state.clock = MATCH_SECONDS;
    state.phase = PHASE_FULLTIME;
    state.banner = 'FULL TIME';
    state.bannerTeam = state.score[0] === state.score[1] ? -1 : state.score[0] > state.score[1] ? 0 : 1;
    state.message = fullTimeMessage(state);
    return EVENT_FULLTIME | EVENT_WHISTLE;
  }

  const controlled = state.players[state.controlled];
  brains.planIntents(state, human);

  // Human actions on the controlled player.
  if (human.switchPlayer && state.ball.owner?.team !== 0) {
    state.controlled = nearestMeadow(state, state.ball);
  }
  if (state.ball.owner === controlled) {
    const aimX = human.moveX !== 0 || human.moveY !== 0 ? human.moveX : controlled.faceX;
    const aimY = human.moveX !== 0 || human.moveY !== 0 ? human.moveY : controlled.faceY;
    if (human.pass) events |= doPass(state, controlled, aimX, aimY);
    if (human.shootHeld) {
      state.charging = true;
      state.shotCharge = Math.min(1, state.shotCharge + dt / KICK.shotChargeSeconds);
    }
    if (human.shootReleased && state.charging) {
      events |= doShoot(state, controlled, 0.35 + state.shotCharge * 0.65, human.moveY);
      state.charging = false;
      state.shotCharge = 0;
    }
  } else {
    state.charging = false;
    state.shotCharge = 0;
    if (human.tackle) events |= tryTackle(state, controlled);
  }

  // AI actions: tackles, passes and shots the brains asked for this tick.
  for (const action of brains.pendingActions(state)) {
    if (action.type === 'tackle') events |= tryTackle(state, action.player);
    else if (action.type === 'pass' && state.ball.owner === action.player) events |= doPass(state, action.player, action.aimX, action.aimY);
    else if (action.type === 'shoot' && state.ball.owner === action.player) events |= doShoot(state, action.player, action.power, action.aimBiasY || 0);
    else if (action.type === 'clear' && state.ball.owner === action.player) {
      const goal = targetGoal(TEAMS[action.player.team]);
      events |= kickBall(state, action.player, goal.x - action.player.x, (action.player.y < PITCH.y + PITCH.height / 2 ? -0.5 : 0.5), 430, 'pass');
    }
  }

  for (const p of state.players) movePlayer(state, p, dt);
  separatePlayers(state);

  // Ball: glued to the dribbler's feet, or rolling with friction.
  const ball = state.ball;
  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + owner.faceX * BALL.dribbleGap;
    ball.y = owner.y + owner.faceY * BALL.dribbleGap;
    ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.06;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.max(0, 1 - BALL.friction * dt * 1.05);
    ball.vx *= damp;
    ball.vy *= damp;
    ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.05;
    events |= keeperSaveCheck(state, keeperOf(state, 0));
    events |= keeperSaveCheck(state, keeperOf(state, 1));
    collectLooseBall(state);
    if (!ball.owner) events |= ballOutOfPlay(state);
  }

  // Keep the human on the Meadow player nearest the action when defending.
  if (ball.owner && ball.owner.team === 1) {
    const nearest = nearestMeadow(state, ball);
    if (nearest !== state.controlled) state.controlled = nearest;
  }
  return events;
}

export function fullTimeMessage(state) {
  const [home, away] = state.score;
  if (home > away) return `Meadow Rovers win ${home}–${away}. The meadow end is bouncing.`;
  if (away > home) return `Harbor City win ${away}–${home}. Meadow Rovers fall short.`;
  return `Honours even at ${home}–${away}. A fair draw under the lights.`;
}

export function clockLabel(state) {
  const minute = Math.min(90, Math.floor(state.clock));
  return `${String(minute).padStart(2, '0')}'`;
}
