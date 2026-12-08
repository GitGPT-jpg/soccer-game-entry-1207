// All the drawing: a striped pitch with full markings, two kits you can tell apart at speed,
// a scoreboard with the match clock, animated stands, and the goal and full-time moments.

import { BALL, GOAL_DEPTH, GOAL_HALF, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { BUTTONS } from './input.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_TITLE, clockLabel } from './world.js';

const CROWD_COLORS = ['#ffd9a0', '#f4fbf7', '#ffb3a7', '#a7e8df', '#ffe066', '#cdb4f6', '#f6c177', '#9ccfd8'];

function drawStands(ctx, state, time) {
  // Two banks of supporters, top and bottom, bobbing harder when the crowd energy spikes.
  const bounce = 1 + state.crowdEnergy * 3.2;
  for (const bank of [0, 1]) {
    const topY = bank === 0 ? 34 : PITCH.y + PITCH.height + 18;
    ctx.fillStyle = bank === 0 ? '#17382a' : '#143325';
    ctx.fillRect(0, topY - 6, VIEW.width, 52);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 64; i++) {
        const seed = i * 31 + row * 57 + bank * 101;
        const x = 8 + i * 14.8 + ((seed * 7) % 5);
        const wave = Math.sin(time * (2 + state.crowdEnergy * 3) + seed) * bounce;
        const y = topY + row * 13 + wave;
        ctx.fillStyle = CROWD_COLORS[seed % CROWD_COLORS.length];
        ctx.beginPath();
        ctx.arc(x, y, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(20,30,24,0.55)';
        ctx.fillRect(x - 3, y + 2.4, 6, 3.4);
      }
    }
    // A scarf line in club colours along each bank.
    ctx.fillStyle = bank === 0 ? TEAMS[0].kit : TEAMS[1].kit;
    ctx.fillRect(0, topY + 40, VIEW.width, 3);
  }
}

function drawPitch(ctx) {
  const { x, y, width, height } = PITCH;
  // Mowing stripes, two greens alternating down the length of the pitch.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e57' : '#2a914f';
    ctx.fillRect(x + (width / stripes) * i, y, width / stripes + 1, height);
  }
  // Apron around the playing surface.
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 14, y - 14, width + 28, height + 28);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(x, y, width, height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + width / 2, y);
  ctx.lineTo(x + width / 2, y + height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + width / 2, y + height / 2, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(x + width / 2, y + height / 2, 3, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [0, 1]) {
    const dir = side === 0 ? 1 : -1;
    const lineX = side === 0 ? x : x + width;
    const midY = y + height / 2;
    // Penalty box and six-yard box.
    ctx.strokeRect(side === 0 ? lineX : lineX - 108, midY - 108, 108, 216);
    ctx.strokeRect(side === 0 ? lineX : lineX - 44, midY - 52, 44, 104);
    // Penalty spot and arc.
    ctx.beginPath();
    ctx.arc(lineX + dir * 76, midY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lineX + dir * 76, midY, 46, side === 0 ? -0.95 : Math.PI - 0.95, side === 0 ? 0.95 : Math.PI + 0.95);
    ctx.stroke();
    // Corner arcs: quarter circles opening into the pitch.
    for (const cy of [y, y + height]) {
      const top = cy === y;
      const start = side === 0 ? (top ? 0 : -Math.PI / 2) : top ? Math.PI / 2 : Math.PI;
      ctx.beginPath();
      ctx.arc(lineX, cy, 12, start, start + Math.PI / 2);
      ctx.stroke();
    }
    drawGoal(ctx, lineX, midY, dir);
  }
}

function drawGoal(ctx, lineX, midY, dir) {
  const backX = lineX - dir * GOAL_DEPTH;
  // Net: a pale lattice behind the line so a goal reads instantly.
  ctx.fillStyle = 'rgba(244,251,247,0.28)';
  ctx.fillRect(Math.min(lineX, backX), midY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const nx = lineX - dir * (GOAL_DEPTH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(nx, midY - GOAL_HALF);
    ctx.lineTo(nx, midY + GOAL_HALF);
    ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    const ny = midY - GOAL_HALF + (GOAL_HALF * 2 * i) / 6;
    ctx.beginPath();
    ctx.moveTo(lineX, ny);
    ctx.lineTo(backX, ny);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(lineX, midY - GOAL_HALF);
  ctx.lineTo(backX, midY - GOAL_HALF);
  ctx.lineTo(backX, midY + GOAL_HALF);
  ctx.lineTo(lineX, midY + GOAL_HALF);
  ctx.stroke();
}

function drawPlayer(ctx, state, p, time) {
  const team = TEAMS[p.team];
  const isKeeper = p.role === 'GK';
  const kit = isKeeper ? team.keeperKit : team.kit;
  const running = Math.hypot(p.vx, p.vy) > 14;
  const legSwing = running ? Math.sin(p.runPhase) * 5 : 0;
  const dive = p.diveTimer > 0 ? Math.min(1, p.diveTimer / 0.3) : 0;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.14, 1.14);
  // Soft shadow so players sit on the grass.
  ctx.fillStyle = 'rgba(10,40,20,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 9, 11, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (dive > 0) ctx.rotate((p.faceY >= 0 ? 1 : -1) * dive * 0.9);

  // Legs and boots, swinging with the run cycle.
  ctx.strokeStyle = team.skin[p.index];
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, 4);
  ctx.lineTo(-3 + legSwing * 0.6, 11);
  ctx.moveTo(3, 4);
  ctx.lineTo(3 - legSwing * 0.6, 11);
  ctx.stroke();
  ctx.fillStyle = '#1c1c22';
  ctx.fillRect(-5.4 + legSwing * 0.6, 10.4, 4.6, 2.6);
  ctx.fillRect(1 + -legSwing * 0.6, 10.4, 4.6, 2.6);

  // Shorts and shirt with a darker sash, readable from the stands.
  ctx.fillStyle = team.shorts;
  ctx.fillRect(-6, 0, 12, 5.4);
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.roundRect(-7.4, -7.4, 14.8, 9.4, 3);
  ctx.fill();
  ctx.fillStyle = isKeeper ? 'rgba(30,30,40,0.35)' : team.kitDark;
  ctx.fillRect(-7.4, -2.4, 14.8, 2.2);
  // Arms swing opposite the legs; a keeper's gloves are bright.
  ctx.strokeStyle = kit;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-7, -5);
  ctx.lineTo(-10.4, 1 - legSwing * 0.35);
  ctx.moveTo(7, -5);
  ctx.lineTo(10.4, 1 + legSwing * 0.35);
  ctx.stroke();
  if (isKeeper) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-10.6, 1.4 - legSwing * 0.35, 2.5, 0, Math.PI * 2);
    ctx.arc(10.6, 1.4 + legSwing * 0.35, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Head with hair, and a number on the back.
  ctx.fillStyle = team.skin[p.index];
  ctx.beginPath();
  ctx.arc(0, -11.4, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.hair[p.index];
  ctx.beginPath();
  ctx.arc(0, -12.6, 4.6, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = 'bold 7px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(p.index + 1), 0, -0.4);
  ctx.restore();

  // The controlled player carries a ring and a direction tick.
  if (state.players[state.controlled] === p && state.phase !== PHASE_TITLE) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 2, 15 + Math.sin(time * 5) * 1.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(p.x + p.faceX * 19, p.y + p.faceY * 19);
    ctx.lineTo(p.x + p.faceX * 12 - p.faceY * 4, p.y + p.faceY * 12 + p.faceX * 4);
    ctx.lineTo(p.x + p.faceX * 12 + p.faceY * 4, p.y + p.faceY * 12 - p.faceX * 4);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  ctx.fillStyle = 'rgba(10,40,20,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 4.4, BALL.radius, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, BALL.radius + 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22304a';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Pentagons that rotate with the roll, so the ball reads at speed.
  ctx.fillStyle = '#22304a';
  for (let i = 0; i < 3; i++) {
    const angle = ball.spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(angle) * 3.1, ball.y + Math.sin(angle) * 3.1, 1.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawScoreboard(ctx, state) {
  ctx.fillStyle = 'rgba(10,24,17,0.92)';
  ctx.beginPath();
  ctx.roundRect(238, 6, 484, 26, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(TEAMS[0].short, 300, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`${state.score[0]} — ${state.score[1]}`, 480, 20);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(TEAMS[1].short, 660, 20);
  // The match clock sits in its own chip beside the score.
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.roundRect(452, 34, 56, 17, 4);
  ctx.fill();
  ctx.fillStyle = '#22304a';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(clockLabel(state), 480, 43);

  // Stamina of the controlled player, bottom-left of the pitch.
  const controlled = state.players[state.controlled];
  ctx.fillStyle = 'rgba(10,24,17,0.85)';
  ctx.beginPath();
  ctx.roundRect(118, 512, 150, 20, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${controlled.name} · stamina`, 126, 523);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(126, 527, 134, 3);
  ctx.fillStyle = controlled.stamina > 0.3 ? '#37e0c8' : '#ff6b5e';
  ctx.fillRect(126, 527, 134 * controlled.stamina, 3);
  ctx.textAlign = 'center';

  // Shot charge bar while K is held.
  if (state.charging) {
    ctx.fillStyle = 'rgba(10,24,17,0.85)';
    ctx.beginPath();
    ctx.roundRect(404, 512, 152, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('SHOT POWER', 480, 520);
    ctx.fillStyle = state.shotCharge > 0.82 ? '#ff6b5e' : '#ffd23f';
    ctx.fillRect(412, 526, 136 * state.shotCharge, 4);
  }
}

function drawMessage(ctx, state) {
  if (!state.message) return;
  ctx.fillStyle = 'rgba(10,24,17,0.78)';
  const width = Math.min(560, 24 + state.message.length * 6.4);
  ctx.beginPath();
  ctx.roundRect(480 - width / 2, 70, width, 20, 6);
  ctx.fill();
  ctx.fillStyle = '#eafff8';
  ctx.font = '600 11.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.message, 480, 81);
}

function drawButtons(ctx, state, pressed) {
  for (const button of BUTTONS) {
    if (button.id === 'kickoff' && state.phase !== PHASE_TITLE && state.phase !== PHASE_FULLTIME) continue;
    const active = pressed && pressed.has(button.id);
    ctx.fillStyle = active ? '#ffd23f' : button.id === 'kickoff' ? '#0fb5a3' : 'rgba(10,24,17,0.88)';
    ctx.beginPath();
    ctx.roundRect(button.x, button.y, button.w, button.h, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = active || button.id === 'kickoff' ? '#0d2419' : '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1);
  }
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(234,255,248,0.88)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD move · J pass/tackle · hold K shoot · Shift sprint · Tab switch · R restart · click pitch to run there', 118, 557);
}

function drawTitle(ctx, state) {
  // A light veil only: the lined-up teams, both goals and the ball stay visible
  // under the title, so the cover frame shows a complete soccer match.
  ctx.fillStyle = 'rgba(8,20,13,0.34)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('FIVE-A-SIDE UNDER THE LIGHTS', 480, 138);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText('MEADOW ROVERS CUP', 480, 178);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#c9f5ec';
  ctx.fillText('Meadow Rovers vs Harbor City — 90 minutes, winner takes the cup', 480, 206);
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.fillStyle = '#eafff8';
  const lines = [
    'Shape a move: pass into space, press with the nearest shirt, and pick your corner.',
    'Sprinting drains stamina — tired legs are slower legs.',
    'WASD / arrows move · J pass or tackle · hold K to charge a shot',
    'Shift sprint · Tab switch player · mouse: click the pitch to run, buttons to act',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 480, 236 + i * 20));
}

function drawGoalBanner(ctx, state, time) {
  if (state.phase !== PHASE_GOAL) return;
  const team = TEAMS[state.bannerTeam];
  const scale = 1 + Math.sin(time * 9) * 0.03;
  ctx.save();
  ctx.translate(480, 268);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,20,13,0.55)';
  ctx.beginPath();
  ctx.roundRect(-215, -58, 430, 116, 14);
  ctx.fill();
  ctx.fillStyle = team.kit;
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText('GOAL!', 0, -6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`${team.name} — ${state.scorerName}`, 0, 28);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${state.score[0]} — ${state.score[1]}   ·   ${clockLabel(state)}`, 0, 50);
  ctx.restore();
}

function drawFullTime(ctx, state) {
  if (state.phase !== PHASE_FULLTIME) return;
  ctx.fillStyle = 'rgba(8,20,13,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('FULL TIME', 480, 170);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(`${state.score[0]} — ${state.score[1]}`, 480, 216);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = '#c9f5ec';
  ctx.fillText(state.message, 480, 248);
  // The match in numbers, so the result screen proves a whole game happened.
  const rows = [
    ['Shots', state.stats.shots],
    ['Passes', state.stats.passes],
    ['Saves', state.stats.saves],
    ['Tackles won', state.stats.tackles],
  ];
  ctx.font = '600 13px system-ui, sans-serif';
  rows.forEach(([label, values], i) => {
    const y = 284 + i * 20;
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(String(values[0]), 420, y);
    ctx.fillStyle = '#eafff8';
    ctx.fillText(label, 480, y);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(String(values[1]), 540, y);
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('Press R or tap KICK OFF for a rematch', 480, 438);
}

function drawConfetti(ctx, state) {
  for (const piece of state.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.spin);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
}

export function drawMatch(ctx, state, time, pressed) {
  // Night sky and floodlight glow behind the stands.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#10261c');
  sky.addColorStop(0.5, '#17382a');
  sky.addColorStop(1, '#0d1f16');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const glow = ctx.createRadialGradient(480, 300, 60, 480, 300, 560);
  glow.addColorStop(0, 'rgba(255,240,180,0.13)');
  glow.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  drawStands(ctx, state, time);
  drawPitch(ctx);

  // Players sorted by depth so nearer shirts overlap farther ones.
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, state, p, time);
  drawBall(ctx, state);
  drawConfetti(ctx, state);

  drawScoreboard(ctx, state);
  drawMessage(ctx, state);
  drawButtons(ctx, state, pressed);
  drawHelp(ctx);
  drawGoalBanner(ctx, state, time);
  if (state.phase === PHASE_TITLE) drawTitle(ctx, state);
  drawFullTime(ctx, state);
}
