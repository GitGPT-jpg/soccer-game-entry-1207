// Meadow Rovers Cup tuning: pitch geometry, the two clubs, formations and match pacing.
// Everything is drawn in a fixed 960x600 logical field so screenshots are identical everywhere.

export const VIEW = { width: 960, height: 600 };

// The pitch rectangle inside the view: stands and the scoreboard live outside it.
export const PITCH = { x: 64, y: 96, width: 832, height: 408 };
export const GOAL_HALF = 46; // half the goal mouth, in pixels
export const GOAL_DEPTH = 18;

// One real second is one match minute, so a full match lasts 90 seconds.
export const MATCH_SECONDS = 90;
export const STEP = 1 / 60;

export const BALL = { radius: 6, friction: 0.55, maxSpeed: 620, dribbleGap: 13 };
export const PLAYER = {
  radius: 11,
  walkSpeed: 168,
  sprintSpeed: 252,
  keeperSpeed: 205,
  tackleRange: 24,
  tackleCooldown: 0.55,
  staminaDrain: 0.16,
  staminaRegen: 0.07,
};
export const KICK = {
  passSpeed: 330,
  shotMinSpeed: 380,
  shotMaxSpeed: 640,
  shotChargeSeconds: 0.85,
  keeperReach: 24,
  keeperDiveReach: 40,
};

// The two original clubs. Meadow Rovers (teal) attack right; Harbor City (coral) attack left.
export const TEAMS = [
  {
    id: 0,
    name: 'Meadow Rovers',
    short: 'MEADOW',
    attackDir: 1,
    kit: '#0fb5a3',
    kitDark: '#087f73',
    shorts: '#f4fbf7',
    keeperKit: '#ffd23f',
    skin: ['#f2c79b', '#c98d5e', '#8a5a33', '#f7d7b5', '#a9713f'],
    hair: ['#2b2118', '#5a3d1e', '#111111', '#7a4a21', '#3a2a18'],
  },
  {
    id: 1,
    name: 'Harbor City',
    short: 'HARBOR',
    attackDir: -1,
    kit: '#ff6b5e',
    kitDark: '#c73e33',
    shorts: '#22304a',
    keeperKit: '#7c5cff',
    skin: ['#e8b98a', '#9c6b3d', '#f2c79b', '#6e4525', '#d9a066'],
    hair: ['#171717', '#4a2f16', '#8c5a2b', '#241a10', '#5f3d1a'],
  },
];

// 5-a-side shape in pitch fractions (x from own goal line, y across), keeper first.
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.3 },
  { role: 'DF', x: 0.22, y: 0.7 },
  { role: 'MF', x: 0.42, y: 0.5 },
  { role: 'FW', x: 0.62, y: 0.5 },
];

export const NAMES = [
  ['Ash', 'Bryn', 'Cato', 'Dell', 'Ember'],
  ['Fenn', 'Gale', 'Hollis', 'Ivo', 'Juno'],
];

export function pitchPoint(team, spot) {
  // Formation fractions are measured from the team's own goal, so mirror for the away side.
  const fx = team.attackDir === 1 ? spot.x : 1 - spot.x;
  return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + spot.y * PITCH.height };
}

export function goalMouth(team) {
  // The goal this team defends.
  const x = team.attackDir === 1 ? PITCH.x : PITCH.x + PITCH.width;
  return { x, y: PITCH.y + PITCH.height / 2 };
}

export function targetGoal(team) {
  // The goal this team attacks.
  const x = team.attackDir === 1 ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: PITCH.y + PITCH.height / 2 };
}

export function clampToPitch(p, margin = 4) {
  p.x = Math.min(PITCH.x + PITCH.width - margin, Math.max(PITCH.x + margin, p.x));
  p.y = Math.min(PITCH.y + PITCH.height - margin, Math.max(PITCH.y + margin, p.y));
  return p;
}
