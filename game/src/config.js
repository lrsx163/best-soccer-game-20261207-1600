// Golden Boot match configuration: pitch geometry, team identities, difficulty tuning.
// All distances are in pitch metres; the renderer maps metres to canvas pixels.

export const VIEW = { width: 1280, height: 720 };

export const PITCH = {
  length: 100,          // goal line to goal line, metres (x axis)
  width: 62,            // touchline to touchline, metres (y axis)
  marginX: 6,           // run-off behind each goal
  marginY: 5,           // run-off beyond each touchline
  goalWidth: 11,        // distance between posts
  goalDepth: 2.4,
  boxDepth: 13,         // penalty box depth from goal line
  boxWidth: 32,
  sixDepth: 5,
  sixWidth: 18,
  spotDist: 9,          // penalty spot distance
  circleR: 8.5,
  cornerR: 1.2,
};

export const TEAMS = [
  {
    id: 'portside',
    name: 'Portside Athletic',
    short: 'POR',
    kit: '#0fb5a8',
    kitDark: '#077a70',
    shorts: '#0b2e4f',
    socks: '#e8f6f3',
    skin: ['#f2c79b', '#c98d5e', '#8a5a3b', '#f7d7b5', '#6e452a'],
    hair: ['#241a12', '#0d0d0d', '#5a3a1a', '#caa46a', '#101820'],
    players: [
      { role: 'GK', name: 'Maro', number: 1 },
      { role: 'DF', name: 'Tess', number: 4 },
      { role: 'MF', name: 'Ivo', number: 8 },
      { role: 'MF', name: 'Lena', number: 10 },
      { role: 'FW', name: 'Kito', number: 9 },
    ],
  },
  {
    id: 'northfield',
    name: 'Northfield United',
    short: 'NOR',
    kit: '#e8452c',
    kitDark: '#a92a16',
    shorts: '#f5f0e6',
    socks: '#2b2b2b',
    skin: ['#c98d5e', '#f2c79b', '#6e452a', '#f7d7b5', '#8a5a3b'],
    hair: ['#0d0d0d', '#7a4a1f', '#241a12', '#d8d8d8', '#3a2410'],
    players: [
      { role: 'GK', name: 'Bram', number: 1 },
      { role: 'DF', name: 'Sana', number: 5 },
      { role: 'MF', name: 'Rune', number: 6 },
      { role: 'MF', name: 'Odile', number: 7 },
      { role: 'FW', name: 'Vasko', number: 11 },
    ],
  },
];

// Home formation in normalised pitch coords: x from own goal (0) to opponent goal (1),
// y across the pitch (0 top touchline, 1 bottom touchline).
export const FORMATION = [
  { x: 0.03, y: 0.50 },  // GK
  { x: 0.20, y: 0.50 },  // DF
  { x: 0.38, y: 0.28 },  // MF left
  { x: 0.38, y: 0.72 },  // MF right
  { x: 0.55, y: 0.50 },  // FW
];

export const DIFFICULTY = {
  rookie: {
    label: 'Rookie',
    aiSpeed: 0.86,
    aiReaction: 0.55,
    aiShotError: 0.16,
    aiPress: 0.55,
    gkReach: 0.8,
    playerTackleBonus: 0.12,
  },
  pro: {
    label: 'Pro',
    aiSpeed: 0.97,
    aiReaction: 0.8,
    aiShotError: 0.09,
    aiPress: 0.8,
    gkReach: 1.0,
    playerTackleBonus: 0.0,
  },
  legend: {
    label: 'Legend',
    aiSpeed: 1.07,
    aiReaction: 1.0,
    aiShotError: 0.05,
    aiPress: 1.0,
    gkReach: 1.18,
    playerTackleBonus: -0.08,
  },
};

export const MATCH_LENGTHS = [
  { label: '2 min', halfSeconds: 60 },
  { label: '4 min', halfSeconds: 120 },
  { label: '6 min', halfSeconds: 180 },
];

export const PHYSICS = {
  ballFriction: 0.62,       // velocity retained per second on grass (exponential)
  ballAirFriction: 0.9,
  gravity: 22,              // ball height fall, m/s^2 (arcade)
  dribbleSpeed: 7.2,        // m/s with the ball
  runSpeed: 8.6,
  sprintSpeed: 11.2,
  aiBaseSpeed: 8.4,
  passSpeed: 15,
  shotSpeedMin: 13,
  shotSpeedMax: 27,
  playerRadius: 0.85,
  ballRadius: 0.35,
  tackleRange: 1.7,
  slideRange: 2.6,
  controlRange: 1.15,
};

export const STAR = {
  maxStars: 3,
  speedPerStar: 0.05,
  shotPerStar: 0.09,
};

export function pitchToWorld(nx, ny, side) {
  // side 0 attacks +x (left to right), side 1 attacks -x.
  const x = side === 0 ? nx * PITCH.length : (1 - nx) * PITCH.length;
  const y = ny * PITCH.width;
  return { x, y };
}
