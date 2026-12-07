// Golden Boot team AI: formation shapes that shift with the ball, pressing and
// containment when defending, support runs and through-balls when attacking,
// curved finishing, and a goalkeeper who reads the shot early, tracks the
// ball's curl, dives, parries wide and distributes.

import { PHYSICS, PITCH } from './config.js';
import { clamp, dist } from './random.js';

function shiftedHome(world, p) {
  const b = world.ball;
  const attack = world.attackDir(p.team);
  const ownGoalX = world.goalX(p.team);
  const ballPull = clamp((b.x - ownGoalX) * attack, 0, PITCH.length) / PITCH.length;
  const hasBall = world.possessionTeam === p.team;
  const push = hasBall ? 9 : -4;
  const hx = p.homeX + attack * (ballPull * 16 + push) * (p.role === 'GK' ? 0.15 : 1);
  const hy = p.homeY + (b.y - PITCH.width / 2) * (p.role === 'GK' ? 0.1 : 0.32);
  return {
    x: clamp(hx, 2, PITCH.length - 2),
    y: clamp(hy, 2, PITCH.width - 2),
  };
}

// Where a spinning ball crosses the goal line: straight-line prediction plus
// the sideways drift the Magnus effect adds over the flight.
function predictedCrossY(world, gx) {
  const b = world.ball;
  const t = Math.abs((gx - b.x) / b.vx);
  const drift = 0.5 * PHYSICS.magnus * b.spin * b.vx * t * t;
  return { t, crossY: b.y + b.vy * t + drift };
}

function goalkeeperIntent(world, p, dt) {
  const b = world.ball;
  const gx = world.goalX(p.team);
  const dir = world.attackDir(p.team); // pointing away from own goal
  const midY = PITCH.width / 2;
  const ballDist = dist(p.x, p.y, b.x, b.y);
  const diff = world.difficulty;

  if (b.owner === p) {
    p.gkHoldT = (p.gkHoldT || 0) + dt;
    if (p.gkHoldT > 0.9) {
      p.gkHoldT = 0;
      return { tx: p.x, ty: p.y, speed: 0, action: 'gkdistribute' };
    }
    return { tx: p.x, ty: p.y, speed: 0 };
  }
  p.gkHoldT = 0;

  // Shot incoming: predict the crossing point (curl included) and dive.
  const movingToGoal = (gx === 0 && b.vx < -4) || (gx === PITCH.length && b.vx > 4);
  if (!b.owner && movingToGoal && b.z < 2.6) {
    const { t, crossY } = predictedCrossY(world, gx);
    if (t < 1.4 && Math.abs(crossY - midY) < PITCH.goalWidth / 2 + 1.5) {
      const diveY = clamp(crossY, midY - PITCH.goalWidth / 2, midY + PITCH.goalWidth / 2);
      if (p.diveT <= 0 && Math.abs(diveY - p.y) > 0.7) {
        p.diveT = 0.45;
        p.diveVx = dir * 1.2;
        p.diveVy = clamp((diveY - p.y) * 6.5, -13, 13) * diff.gkReach;
        world.emit('dive', { team: p.team, keeper: p.name, x: p.x, y: p.y });
      }
      return { tx: gx + dir * 0.8, ty: diveY, speed: 10 };
    }
  }

  // Anticipation: an opponent carrier shaping to shoot gives the keeper a
  // tell. The keeper cheats toward the far corner the shooter's body shape
  // points at — scaled by how well this difficulty reads the game — so a
  // telegraphed shot is covered and only a disguised or bent one beats him.
  let readBias = 0;
  const carrier = b.owner;
  if (carrier && carrier.team !== p.team) {
    const carrierGoalDist = Math.abs(gx - carrier.x);
    const charging = carrier.team === 0 && world.charging;
    if (carrierGoalDist < 34 && (charging || carrierGoalDist < 22)) {
      const aimSide = Math.sin(carrier.facing) >= 0 ? 1 : -1;
      const farSide = carrier.y < midY ? 1 : -1;
      const tell = charging ? aimSide : farSide;
      readBias = tell * diff.gkRead * (charging ? 2.6 : 1.4);
    }
  }

  // Track the ball along the goal arc; advance when the ball is far away.
  const angle = Math.atan2(b.y - midY, Math.abs(b.x - gx) + 6);
  const advance = clamp(10 - ballDist * 0.08, 1.2, 6);
  const tx = gx + dir * advance;
  const ty = clamp(
    midY + Math.tan(angle) * advance * 1.4 + readBias,
    midY - PITCH.goalWidth / 2 - 1,
    midY + PITCH.goalWidth / 2 + 1,
  );
  const looseClose = !b.owner && ballDist < 9 && b.z < 1.2;
  return { tx: looseClose ? b.x : tx, ty: looseClose ? b.y : ty, speed: looseClose ? 9 : 6.5 };
}

function carrierIntent(world, p, dt) {
  const b = world.ball;
  const attack = world.attackDir(p.team);
  const targetGoalX = attack > 0 ? PITCH.length : 0;
  const midY = PITCH.width / 2;
  const goalDist = Math.abs(targetGoalX - p.x);
  const diff = world.difficulty;
  const isAiTeam = p.team === 1;

  p.thinkT = (p.thinkT || 0) - dt;
  const nearestOpp = world.nearestPlayer(1 - p.team, p.x, p.y, true);
  const pressure = nearestOpp ? dist(p.x, p.y, nearestOpp.x, nearestOpp.y) : 99;

  if (p.thinkT <= 0) {
    p.thinkT = 0.22 / (isAiTeam ? diff.aiReaction : 1);
    const inRange = goalDist < 30 && Math.abs(p.y - midY) < 22;
    const clearLane = pressure > 2.6;
    if (inRange && (clearLane || goalDist < 16) && world.rng.chance(0.72)) {
      const aimY = midY + world.rng.range(-1, 1) * (PITCH.goalWidth / 2 - 1.0) * (isAiTeam ? 1 : 0.8);
      let aim = Math.atan2(aimY - p.y, targetGoalX - p.x);
      const power = clamp(goalDist / 32, 0.4, 0.95);
      if (isAiTeam) aim += world.rng.range(-diff.aiShotError, diff.aiShotError) + world.rng.range(-power * 0.05, power * 0.05);
      // Bend it round the keeper: curl toward the far corner from the
      // shooter's side, strongest from the edge of the box.
      const side = p.y < midY ? 1 : -1;
      const curl = clamp(side * attack * world.rng.range(0.25, 0.8), -1, 1);
      return { tx: p.x, ty: p.y, speed: 0, action: 'shoot', aim, power, curl };
    }
    // Through-ball: a forward runner level with the last defender is the cue.
    const runner = world.players
      .filter((m) => m.team === p.team && m !== p && m.role === 'FW')
      .sort((a, c) => (c.x - a.x) * attack - (a.x - c.x) * attack)[0];
    if (runner && pressure < 5.5 && goalDist > 24) {
      const runnerForward = (runner.x - p.x) * attack;
      const lastDef = world.players
        .filter((m) => m.team !== p.team && m.role !== 'GK')
        .reduce((best, m) => Math.max(best, (m.x - p.x) * attack), -99);
      if (runnerForward > 4 && runnerForward > lastDef - 6 && world.rng.chance(isAiTeam ? 0.55 : 0.7)) {
        const aim = Math.atan2(runner.y - p.y, runner.x - p.x);
        return { tx: p.x, ty: p.y, speed: 0, action: 'through', aim };
      }
    }
    if (pressure < 4.0 && world.rng.chance(isAiTeam ? 0.5 : 0.7)) {
      const aim = Math.atan2(midY - p.y, attack * 20);
      return { tx: p.x, ty: p.y, speed: 0, action: 'pass', aim };
    }
    if (p.role === 'DF' && pressure < 3.5 && goalDist > 60) {
      return { tx: p.x, ty: p.y, speed: 0, action: 'clear' };
    }
  }

  // Dribble: head for goal, swerve away from the nearest opponent.
  let tx = targetGoalX;
  let ty = midY + Math.sin(world.time * 0.7 + p.index * 2.1) * 6;
  if (nearestOpp && pressure < 6) {
    ty = p.y + (p.y < nearestOpp.y ? -7 : 7);
    tx = p.x + attack * 10;
  }
  const speed = (isAiTeam ? PHYSICS.aiBaseSpeed * diff.aiSpeed : PHYSICS.runSpeed) * 1.02;
  return { tx: clamp(tx, 1, PITCH.length - 1), ty: clamp(ty, 2, PITCH.width - 2), speed };
}

function supportIntent(world, p) {
  const b = world.ball;
  const home = shiftedHome(world, p);
  const attack = world.attackDir(p.team);
  // Forwards curve their runs to stay level with the ball, then attack the
  // space a through-ball would find; midfielders offer a passing lane.
  if (p.role === 'FW') {
    const curve = Math.sin(world.time * 0.9 + p.index) * 3.5;
    return {
      tx: clamp(b.x + attack * 12, 2, PITCH.length - 2),
      ty: clamp(PITCH.width / 2 + (p.homeY > PITCH.width / 2 ? 7 : -7) + curve, 3, PITCH.width - 3),
      speed: 8.2,
    };
  }
  if (p.role === 'MF') {
    const side = p.index === 2 ? -1 : 1;
    return {
      tx: clamp((home.x + b.x) / 2 + attack * 4, 2, PITCH.length - 2),
      ty: clamp(b.y + side * 10, 3, PITCH.width - 3),
      speed: 7.6,
    };
  }
  return { tx: home.x, ty: home.y, speed: 7.2 };
}

function defendIntent(world, p, dt) {
  const b = world.ball;
  const home = shiftedHome(world, p);
  const carrier = b.owner;
  const diff = world.difficulty;
  const pressScale = p.team === 1 ? diff.aiPress : 0.9;

  // Rank defenders by distance to the ball: closest presses, next contains.
  const mates = world.players
    .filter((m) => m.team === p.team && m.role !== 'GK')
    .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
  const rank = mates.indexOf(p);

  if (carrier && carrier.team !== p.team) {
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (rank === 0) {
      const lead = 0.35;
      const tx = carrier.x + carrier.vx * lead;
      const ty = carrier.y + carrier.vy * lead;
      const intent = { tx, ty, speed: 8.8 * pressScale + 1.2 };
      if (d < PHYSICS.tackleRange + 0.5) {
        intent.action = 'tackle';
        intent.slide = d > PHYSICS.tackleRange - 0.4 && world.rng.chance(0.4);
      }
      return intent;
    }
    if (rank === 1) {
      // Contain: stay goal-side, tight to the carrier's shooting lane, and
      // shade the side the carrier would bend a shot toward.
      const gx = world.goalX(p.team);
      const toGoal = Math.atan2(PITCH.width / 2 - carrier.y, gx - carrier.x);
      const tx = carrier.x + Math.cos(toGoal) * 3.4;
      const ty = carrier.y + Math.sin(toGoal) * 3.4;
      return { tx, ty, speed: 8.6 };
    }
    return { tx: home.x, ty: home.y, speed: 7.4 };
  }

  if (!carrier) {
    if (rank === 0) {
      return { tx: b.x + b.vx * 0.25, ty: b.y + b.vy * 0.25, speed: 9.0 };
    }
    if (rank === 1 && world.ball.passTarget && world.ball.passTarget.team !== p.team) {
      // Track the through-ball runner, not just the ball.
      const runner = world.ball.passTarget;
      return { tx: runner.x + runner.vx * 0.3, ty: runner.y + runner.vy * 0.3, speed: 8.6 };
    }
    return { tx: home.x, ty: home.y, speed: 7.2 };
  }

  return { tx: home.x, ty: home.y, speed: 7.2 };
}

export function decideAiPlayer(world, p, dt, positioningOnly) {
  if (p.downT > 0) return null;
  const b = world.ball;

  if (positioningOnly) {
    if (p.role === 'GK') return goalkeeperIntent(world, p, dt);
    const home = shiftedHome(world, p);
    return { tx: home.x, ty: home.y, speed: 6.5 };
  }

  if (p.role === 'GK') return goalkeeperIntent(world, p, dt);

  if (b.owner === p) return carrierIntent(world, p, dt);

  if (b.passTarget === p) {
    return { tx: b.x + b.vx * 0.2, ty: b.y + b.vy * 0.2, speed: 9.2 };
  }

  if (world.possessionTeam === p.team && b.owner) return supportIntent(world, p);

  return defendIntent(world, p, dt);
}
