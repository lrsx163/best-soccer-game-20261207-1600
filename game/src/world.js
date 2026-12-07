// Golden Boot match world: players, ball physics, possession, shooting and passing,
// tackles and fouls, goals, throw-ins, corners, goal kicks, free kicks, the clock,
// team statistics and the Golden Boot star system. Pure simulation, no drawing.

import { FORMATION, PHYSICS, PITCH, STAR, TEAMS, pitchToWorld } from './config.js';
import { clamp, dist, makeRng } from './random.js';
import { decideAiPlayer } from './ai.js';

const GOAL_TOP = 2.4; // crossbar height in metres; higher shots sail over

function makePlayer(teamIndex, index) {
  const info = TEAMS[teamIndex].players[index];
  return {
    team: teamIndex,
    index,
    role: info.role,
    name: info.name,
    number: info.number,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: teamIndex === 0 ? 0 : Math.PI,
    runPhase: 0,
    stamina: 1,
    stars: 0,
    goals: 0,
    slideT: 0,
    downT: 0,
    tackleCd: 0,
    kickCd: 0,
    diveT: 0,
    diveVx: 0,
    diveVy: 0,
    homeX: 0,
    homeY: 0,
    targetX: 0,
    targetY: 0,
    intent: null,
    celebrateT: 0,
  };
}

export function createWorld(seed, options) {
  const rng = makeRng(seed || 7);
  const difficulty = options.difficulty;
  const halfSeconds = options.halfSeconds;

  const players = [];
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < 5; i++) players.push(makePlayer(t, i));
  }

  const world = {
    rng,
    difficulty,
    halfSeconds,
    players,
    ball: {
      x: PITCH.length / 2,
      y: PITCH.width / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      owner: null,
      lastTouch: null,
      shotBy: null,
      passTarget: null,
      spin: 0,
    },
    phase: 'kickoff',
    phaseT: 1.6,
    half: 1,
    clock: 0, // seconds played in this half
    score: [0, 0],
    stats: [
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, fouls: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, fouls: 0, possession: 0 },
    ],
    possessionTeam: 0,
    hype: [20, 20],
    surgeT: [0, 0],
    controlled: null,
    charge: 0,
    charging: false,
    restart: null, // { kind, team, x, y, taker }
    lastGoal: null, // { team, scorer, minute }
    banner: '',
    bannerT: 0,
    events: [],
    kickoffTeam: 0,
    finished: false,
    winnerText: '',
    time: 0,
  };

  function attackDir(team) {
    // Team 0 attacks +x in the first half; sides swap at half time.
    const base = team === 0 ? 1 : -1;
    return world.half === 1 ? base : -base;
  }
  world.attackDir = attackDir;

  function goalX(team) {
    // The goal a team defends.
    return attackDir(team) > 0 ? 0 : PITCH.length;
  }
  world.goalX = goalX;

  function placeFormation(kickoffTeam) {
    for (const p of players) {
      const side = attackDir(p.team) > 0 ? 0 : 1;
      const home = pitchToWorld(FORMATION[p.index].x, FORMATION[p.index].y, side);
      p.homeX = home.x;
      p.homeY = home.y;
      p.x = home.x;
      p.y = home.y;
      p.vx = 0;
      p.vy = 0;
      p.facing = attackDir(p.team) > 0 ? 0 : Math.PI;
      p.slideT = 0;
      p.downT = 0;
      p.diveT = 0;
    }
    // Kickoff: the FW and one MF of the kickoff team stand at the centre spot.
    const fw = players[kickoffTeam * 5 + 4];
    const mf = players[kickoffTeam * 5 + 3];
    fw.x = PITCH.length / 2 - attackDir(kickoffTeam) * 0.8;
    fw.y = PITCH.width / 2;
    mf.x = PITCH.length / 2 - attackDir(kickoffTeam) * 2.2;
    mf.y = PITCH.width / 2 + 1.4;
    world.ball.x = PITCH.length / 2;
    world.ball.y = PITCH.width / 2;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    world.ball.owner = fw;
    world.ball.lastTouch = fw;
    world.ball.shotBy = null;
    world.ball.passTarget = null;
    world.possessionTeam = kickoffTeam;
    world.controlled = kickoffTeam === 0 ? fw : nearestPlayer(0, world.ball.x, world.ball.y, true);
  }

  function nearestPlayer(team, x, y, skipGk) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team) continue;
      if (skipGk && p.role === 'GK') continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }
  world.nearestPlayer = nearestPlayer;

  function emit(type, data) {
    world.events.push(Object.assign({ type }, data || {}));
  }
  world.emit = emit;

  function banner(text, seconds) {
    world.banner = text;
    world.bannerT = seconds || 2;
  }
  world.banner = banner;

  function matchMinute() {
    const base = (world.half - 1) * 45;
    return Math.min(90, Math.floor(base + (world.clock / halfSeconds) * 45) + 1);
  }
  world.matchMinute = matchMinute;

  function clockText() {
    const total = (world.half - 1) * 45 * 60 + (world.clock / halfSeconds) * 45 * 60;
    const m = Math.floor(total / 60);
    const s = Math.floor(total % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  world.clockText = clockText;

  // ---- actions -----------------------------------------------------------

  function giveBall(player) {
    world.ball.owner = player;
    world.ball.lastTouch = player;
    world.ball.passTarget = null;
    world.ball.shotBy = null;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    world.ball.z = 0;
    world.ball.x = player.x + Math.cos(player.facing) * 0.95;
    world.ball.y = player.y + Math.sin(player.facing) * 0.95;
    world.possessionTeam = player.team;
    if (player.team === 0) world.controlled = player;
  }

  function kickBall(player, angle, speed, height) {
    const b = world.ball;
    b.owner = null;
    b.lastTouch = player;
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.vz = height || 0;
    b.z = Math.max(b.z, 0.01);
    b.spin = rng.range(-4, 4);
    player.kickCd = 0.35;
    player.facing = angle;
  }

  function doPass(player, aimAngle) {
    const mates = players.filter((p) => p.team === player.team && p !== player && p.role !== 'GK');
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const ang = Math.atan2(m.y - player.y, m.x - player.x);
      let diff = Math.abs(((ang - aimAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const d = dist(player.x, player.y, m.x, m.y);
      const forward = (m.x - player.x) * attackDir(player.team);
      const score = -diff * 14 - d * 0.05 + forward * 0.12;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    if (!best) return;
    const d = dist(player.x, player.y, best.x, best.y);
    const travel = d / PHYSICS.passSpeed;
    const tx = best.x + best.vx * travel * 0.85;
    const ty = best.y + best.vy * travel * 0.85;
    const angle = Math.atan2(ty - player.y, tx - player.x);
    const speed = clamp(d / Math.max(0.25, travel), 9, 21);
    world.ball.passTarget = best;
    kickBall(player, angle, speed, 0);
    world.stats[player.team].passes++;
    emit('pass', { x: player.x, y: player.y });
  }

  function doShoot(player, aimAngle, power) {
    const starBoost = 1 + player.stars * STAR.shotPerStar;
    const speed = (PHYSICS.shotSpeedMin + (PHYSICS.shotSpeedMax - PHYSICS.shotSpeedMin) * power) * starBoost;
    const height = power * power * 6.5;
    const spread = power > 0.85 ? rng.range(-0.045, 0.045) : rng.range(-0.015, 0.015);
    world.ball.shotBy = player;
    world.ball.passTarget = null;
    kickBall(player, aimAngle + spread, speed, height);
    world.stats[player.team].shots++;
    world.hype[player.team] = clamp(world.hype[player.team] + 6, 0, 100);
    emit('shoot', { power, x: player.x, y: player.y });
  }

  function doTackle(player, slide) {
    if (player.tackleCd > 0 || player.downT > 0) return;
    const b = world.ball;
    player.tackleCd = slide ? 0.9 : 0.55;
    const range = slide ? PHYSICS.slideRange : PHYSICS.tackleRange;
    if (slide) {
      player.slideT = 0.42;
      const lunge = 5.2;
      player.vx += Math.cos(player.facing) * lunge;
      player.vy += Math.sin(player.facing) * lunge;
    }
    emit('tackle', { slide, x: player.x, y: player.y });
    const carrier = b.owner;
    if (carrier && carrier.team !== player.team) {
      const d = dist(player.x, player.y, carrier.x, carrier.y);
      if (d <= range + PHYSICS.playerRadius) {
        const toCarrier = Math.atan2(carrier.y - player.y, carrier.x - player.x);
        const facingDiff = Math.abs(((toCarrier - carrier.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        const fromBehind = facingDiff < 0.9; // carrier facing away from tackler
        let chance = slide ? 0.68 : 0.5;
        if (player.team === 0) chance += difficulty.playerTackleBonus;
        if (fromBehind) chance -= 0.25;
        chance += (player.stamina - carrier.stamina) * 0.15;
        if (rng.chance(clamp(chance, 0.15, 0.92))) {
          world.stats[player.team].tackles++;
          giveBall(player);
          emit('steal', { x: player.x, y: player.y });
          return;
        }
        // Missed: a slide that takes the man is a foul.
        if (slide && rng.chance(fromBehind ? 0.75 : 0.35)) {
          foul(player, carrier);
          return;
        }
        if (slide) player.downT = 0.9;
        return;
      }
      if (slide) player.downT = 0.8;
    } else if (!carrier && b.z < 1.2) {
      const d = dist(player.x, player.y, b.x, b.y);
      if (d <= range && rng.chance(0.8)) {
        giveBall(player);
        world.stats[player.team].tackles++;
      } else if (slide) {
        player.downT = 0.8;
      }
    }
  }

  function foul(offender, victim) {
    world.stats[offender.team].fouls++;
    emit('foul', { x: victim.x, y: victim.y });
    banner('FOUL — ' + TEAMS[victim.team].short + ' free kick', 1.6);
    startRestart('freekick', victim.team, clamp(victim.x, 3, PITCH.length - 3), clamp(victim.y, 3, PITCH.width - 3));
  }

  function startRestart(kind, team, x, y) {
    const taker = kind === 'goalkick'
      ? players[team * 5]
      : nearestPlayer(team, x, y, kind !== 'goalkick');
    world.restart = { kind, team, x, y, taker };
    world.phase = 'restart';
    world.phaseT = kind === 'corner' ? 1.1 : 0.9;
    world.ball.owner = null;
    world.ball.x = x;
    world.ball.y = y;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    world.ball.shotBy = null;
    world.ball.passTarget = null;
    taker.x = x - attackDir(team) * 0.6;
    taker.y = y;
    taker.vx = 0;
    taker.vy = 0;
    // Opponents back off 6 m on free kicks and corners.
    if (kind === 'freekick' || kind === 'corner') {
      for (const p of players) {
        if (p.team === team) continue;
        const d = dist(p.x, p.y, x, y);
        if (d < 6) {
          const ang = Math.atan2(p.y - y, p.x - x);
          p.x = clamp(x + Math.cos(ang) * 6, 1, PITCH.length - 1);
          p.y = clamp(y + Math.sin(ang) * 6, 1, PITCH.width - 1);
        }
      }
    }
    if (team === 0) world.controlled = taker;
    emit('restart', { kind, team });
  }

  function takeRestart() {
    const r = world.restart;
    if (!r) return;
    const taker = r.taker;
    world.phase = 'play';
    world.restart = null;
    if (r.kind === 'goalkick') {
      const mate = players[taker.team * 5 + 2 + rng.int(0, 1)];
      const angle = Math.atan2(mate.y - taker.y, mate.x - taker.x);
      world.ball.passTarget = mate;
      kickBall(taker, angle, 17, 3.2);
      emit('pass', { x: taker.x, y: taker.y });
      return;
    }
    if (r.kind === 'corner') {
      const gx = attackDir(taker.team) > 0 ? PITCH.length : 0;
      const tx = gx - attackDir(taker.team) * 6;
      const ty = PITCH.width / 2 + rng.range(-3, 3);
      const angle = Math.atan2(ty - taker.y, tx - taker.x);
      kickBall(taker, angle, 16, 4.2);
      world.ball.passTarget = players[taker.team * 5 + 4];
      emit('pass', { x: taker.x, y: taker.y });
      return;
    }
    // Throw-in and free kick: play it to a team-mate.
    const aim = Math.atan2(PITCH.width / 2 - taker.y, (PITCH.length / 2 - taker.x) * attackDir(taker.team) + taker.x - taker.x);
    giveBall(taker);
    if (taker.team !== 0 || r.kind === 'throwin') {
      doPass(taker, aim);
    }
  }

  function goalScored(team) {
    const b = world.ball;
    const scorer = b.shotBy && b.shotBy.team === team ? b.shotBy : b.lastTouch;
    world.score[team]++;
    if (scorer) {
      scorer.goals++;
      if (scorer.stars < STAR.maxStars) scorer.stars++;
      scorer.celebrateT = 2.2;
    }
    world.stats[team].onTarget++;
    world.hype[team] = clamp(world.hype[team] + 35, 0, 100);
    world.hype[1 - team] = clamp(world.hype[1 - team] - 15, 0, 100);
    world.lastGoal = { team, scorer, minute: matchMinute() };
    world.phase = 'goal';
    world.phaseT = 2.6;
    const starText = scorer && scorer.stars >= STAR.maxStars ? ' — ON FIRE!' : scorer ? ' ★'.repeat(scorer.stars) : '';
    banner('GOAL! ' + TEAMS[team].name + (scorer ? ' — ' + scorer.name : '') + starText, 2.4);
    emit('goal', { team, x: b.x, y: b.y, scorer });
  }

  function checkGoalOrOut() {
    if (world.phase !== 'play') return;
    const b = world.ball;
    const midY = PITCH.width / 2;
    const inMouth = Math.abs(b.y - midY) < PITCH.goalWidth / 2;
    if (b.x < 0 || b.x > PITCH.length) {
      const attackingTeam = b.x > PITCH.length ? (attackDir(0) > 0 ? 0 : 1) : (attackDir(0) > 0 ? 1 : 0);
      if (inMouth && b.z < GOAL_TOP) {
        goalScored(attackingTeam);
        return;
      }
      // Behind the goal: corner if a defender touched last, else goal kick.
      const defendingTeam = 1 - attackingTeam;
      const lastTeam = b.lastTouch ? b.lastTouch.team : attackingTeam;
      if (b.shotBy && b.shotBy.team === attackingTeam && inMouth) {
        // Over the bar still counts as on target for the stats line.
        world.stats[attackingTeam].onTarget++;
      }
      if (lastTeam === defendingTeam) {
        banner('Corner — ' + TEAMS[attackingTeam].short, 1.4);
        const cx = b.x > PITCH.length ? PITCH.length - 0.6 : 0.6;
        const cy = b.y < midY ? 0.6 : PITCH.width - 0.6;
        startRestart('corner', attackingTeam, cx, cy);
      } else {
        banner('Goal kick — ' + TEAMS[defendingTeam].short, 1.4);
        const gx = goalX(defendingTeam) + (goalX(defendingTeam) === 0 ? PITCH.sixDepth : -PITCH.sixDepth);
        startRestart('goalkick', defendingTeam, gx, midY);
      }
      return;
    }
    if (b.y < 0 || b.y > PITCH.width) {
      const lastTeam = b.lastTouch ? b.lastTouch.team : 0;
      const team = 1 - lastTeam;
      banner('Throw-in — ' + TEAMS[team].short, 1.2);
      startRestart('throwin', team, clamp(b.x, 2, PITCH.length - 2), b.y < 0 ? 0.7 : PITCH.width - 0.7);
    }
  }

  function postBounce() {
    if (world.phase !== 'play') return;
    const b = world.ball;
    const midY = PITCH.width / 2;
    const posts = [
      { x: 0, y: midY - PITCH.goalWidth / 2 },
      { x: 0, y: midY + PITCH.goalWidth / 2 },
      { x: PITCH.length, y: midY - PITCH.goalWidth / 2 },
      { x: PITCH.length, y: midY + PITCH.goalWidth / 2 },
    ];
    for (const post of posts) {
      const d = dist(b.x, b.y, post.x, post.y);
      if (d < PHYSICS.ballRadius + 0.18 && b.z < GOAL_TOP) {
        const ang = Math.atan2(b.y - post.y, b.x - post.x);
        const speed = Math.hypot(b.vx, b.vy) * 0.62;
        b.vx = Math.cos(ang) * speed;
        b.vy = Math.sin(ang) * speed;
        b.x = post.x + Math.cos(ang) * (PHYSICS.ballRadius + 0.2);
        b.y = post.y + Math.sin(ang) * (PHYSICS.ballRadius + 0.2);
        if (b.shotBy) world.stats[b.shotBy.team].onTarget++;
        emit('post', { x: post.x, y: post.y });
      }
    }
  }

  function movePlayer(p, tx, ty, speed, dt) {
    if (p.downT > 0 || p.diveT > 0) return;
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const starBoost = 1 + p.stars * STAR.speedPerStar;
    const maxSpeed = speed * starBoost * (0.75 + p.stamina * 0.25);
    let wantX = 0;
    let wantY = 0;
    if (d > 0.15) {
      const s = Math.min(maxSpeed, d * 3.2);
      wantX = (dx / d) * s;
      wantY = (dy / d) * s;
      p.facing = Math.atan2(dy, dx);
    }
    const accel = p.slideT > 0 ? 2.2 : 9;
    p.vx += (wantX - p.vx) * Math.min(1, accel * dt);
    p.vy += (wantY - p.vy) * Math.min(1, accel * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const runSpeed = Math.hypot(p.vx, p.vy);
    p.runPhase += runSpeed * dt * 1.6;
    p.x = clamp(p.x, -2.5, PITCH.length + 2.5);
    p.y = clamp(p.y, -2.5, PITCH.width + 2.5);
  }

  function updateBall(dt) {
    const b = world.ball;
    if (b.owner) {
      const o = b.owner;
      const lead = 0.95;
      b.x = o.x + Math.cos(o.facing) * lead;
      b.y = o.y + Math.sin(o.facing) * lead;
      b.z = 0;
      b.vx = o.vx;
      b.vy = o.vy;
      return;
    }
    const friction = b.z > 0.05 ? PHYSICS.ballAirFriction : PHYSICS.ballFriction;
    const retain = Math.pow(friction, dt);
    b.vx *= retain;
    b.vy *= retain;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) {
      b.vz -= PHYSICS.gravity * dt;
      b.z += b.vz * dt;
      if (b.z <= 0) {
        b.z = 0;
        if (Math.abs(b.vz) > 1.5) {
          b.vz = -b.vz * 0.42;
          emit('bounce', { x: b.x, y: b.y });
        } else {
          b.vz = 0;
        }
      }
    }
    postBounce();
    checkGoalOrOut();
    if (world.phase !== 'play') return;

    // Pickups: a low, slow-enough ball can be controlled.
    const speed = Math.hypot(b.vx, b.vy);
    for (const p of players) {
      if (p.kickCd > 0 || p.downT > 0) continue;
      const d = dist(p.x, p.y, b.x, b.y);
      const reach = PHYSICS.controlRange + (p.role === 'GK' ? 1.05 : 0);
      if (d > reach || b.z > 1.7) continue;
      const isShot = b.shotBy && b.shotBy.team !== p.team;
      if (p.role === 'GK' && isShot) {
        const saveChance = clamp(1.02 - speed * 0.02, 0.3, 0.93) * difficulty.gkReach;
        if (rng.chance(saveChance)) {
          world.stats[b.shotBy.team].onTarget++;
          if (rng.chance(0.55)) {
            giveBall(p);
            emit('save', { x: p.x, y: p.y, caught: true });
          } else {
            const ang = Math.atan2(b.y - p.y, b.x - p.x) + rng.range(-0.7, 0.7);
            const out = rng.range(7, 12);
            b.vx = Math.cos(ang) * out;
            b.vy = Math.sin(ang) * out;
            b.vz = rng.range(1, 3);
            b.lastTouch = p;
            b.shotBy = null;
            emit('save', { x: p.x, y: p.y, caught: false });
          }
          return;
        }
        continue;
      }
      if (speed > 17 && b.passTarget !== p) {
        // Too hot to control cleanly: deflect.
        if (rng.chance(0.5)) {
          const ang = Math.atan2(b.y - p.y, b.x - p.x);
          b.vx = Math.cos(ang) * speed * 0.4;
          b.vy = Math.sin(ang) * speed * 0.4;
          b.lastTouch = p;
          b.shotBy = null;
          emit('deflect', { x: p.x, y: p.y });
          return;
        }
        continue;
      }
      giveBall(p);
      emit('control', { x: p.x, y: p.y });
      return;
    }
  }

  function updateControlled(control, dt) {
    const p = world.controlled;
    if (!p) return;
    const b = world.ball;
    const hasBall = b.owner === p;
    const moving = Math.hypot(control.moveX, control.moveY) > 0.12;

    if (control.switchPressed && !hasBall) {
      const next = nearestPlayer(0, b.x, b.y, true);
      if (next && next !== p) world.controlled = next;
      return;
    }

    if (moving) {
      const wantSprint = control.sprint && p.stamina > 0.05;
      let speed = hasBall ? PHYSICS.dribbleSpeed : PHYSICS.runSpeed;
      if (wantSprint) {
        speed = hasBall ? PHYSICS.dribbleSpeed * 1.32 : PHYSICS.sprintSpeed;
        if (world.surgeT[0] <= 0) p.stamina = clamp(p.stamina - dt * 0.16, 0, 1);
      }
      const tx = p.x + control.moveX * 6;
      const ty = p.y + control.moveY * 6;
      movePlayer(p, tx, ty, speed, dt);
    } else {
      movePlayer(p, p.x, p.y, 0, dt);
      if (control.aimAngle !== null && control.aimAngle !== undefined) p.facing = control.aimAngle;
    }

    const aim = control.aimAngle !== null && control.aimAngle !== undefined
      ? control.aimAngle
      : (moving ? Math.atan2(control.moveY, control.moveX) : p.facing);

    if (hasBall) {
      if (control.passPressed) {
        doPass(p, aim);
        world.charging = false;
        world.charge = 0;
        return;
      }
      if (control.shootHeld) {
        world.charging = true;
        world.charge = clamp(world.charge + dt / 0.75, 0, 1);
      } else if (world.charging) {
        doShoot(p, aim, Math.max(0.18, world.charge));
        world.charging = false;
        world.charge = 0;
        return;
      }
    } else {
      world.charging = false;
      world.charge = 0;
      if (control.tacklePressed) doTackle(p, control.sprint);
      else if (control.shootPressed) doTackle(p, false);
    }
  }

  function endHalf() {
    if (world.half === 1) {
      world.half = 2;
      world.clock = 0;
      world.phase = 'halftime';
      world.phaseT = 2.4;
      banner('HALF TIME — ' + TEAMS[0].short + ' ' + world.score[0] + ' : ' + world.score[1] + ' ' + TEAMS[1].short, 2.2);
      emit('halftime', {});
    } else {
      world.phase = 'fulltime';
      world.finished = true;
      const [a, c] = world.score;
      world.winnerText = a === c
        ? 'A draw at the final whistle'
        : TEAMS[a > c ? 0 : 1].name + ' win the Portside Street League';
      banner('FULL TIME', 3);
      emit('fulltime', {});
    }
  }

  function update(dt, control) {
    world.time += dt;
    if (world.bannerT > 0) world.bannerT -= dt;
    for (const p of players) {
      p.tackleCd = Math.max(0, p.tackleCd - dt);
      p.kickCd = Math.max(0, p.kickCd - dt);
      p.slideT = Math.max(0, p.slideT - dt);
      p.celebrateT = Math.max(0, p.celebrateT - dt);
      if (p.downT > 0) {
        p.downT -= dt;
        p.vx *= 0.8;
        p.vy *= 0.8;
      }
      if (p.diveT > 0) {
        p.diveT -= dt;
        p.x += p.diveVx * dt;
        p.y += p.diveVy * dt;
        p.diveVx *= 0.86;
        p.diveVy *= 0.86;
      }
      const regen = world.hype[p.team] >= 100 ? 0.09 : 0.045;
      p.stamina = clamp(p.stamina + regen * dt, 0, 1);
    }
    for (let t = 0; t < 2; t++) {
      world.surgeT[t] = Math.max(0, world.surgeT[t] - dt);
      if (world.hype[t] >= 100 && world.surgeT[t] <= 0) {
        world.surgeT[t] = 8;
        world.hype[t] = 55;
        if (t === 0) banner('CROWD SURGE — free sprint!', 1.6);
        emit('surge', { team: t });
      }
      world.hype[t] = clamp(world.hype[t] - dt * 0.7, 0, 100);
    }

    if (world.phase === 'kickoff') {
      world.phaseT -= dt;
      updateBall(dt);
      if (world.phaseT <= 0) {
        world.phase = 'play';
        emit('whistle', {});
        if (world.ball.owner && world.ball.owner.team !== 0) {
          doPass(world.ball.owner, Math.atan2(0, -attackDir(world.ball.owner.team)));
        }
      }
      return;
    }
    if (world.phase === 'goal') {
      world.phaseT -= dt;
      updateBall(dt);
      for (const p of players) {
        if (p.celebrateT > 0) {
          p.runPhase += dt * 6;
        }
      }
      if (world.phaseT <= 0) {
        placeFormation(1 - world.lastGoal.team);
        world.phase = 'kickoff';
        world.phaseT = 1.2;
      }
      return;
    }
    if (world.phase === 'restart') {
      world.phaseT -= dt;
      for (const p of players) {
        if (world.restart && p === world.restart.taker) continue;
        const intent = decideAiPlayer(world, p, dt, true);
        if (intent) movePlayer(p, intent.tx, intent.ty, intent.speed, dt);
      }
      if (world.phaseT <= 0) takeRestart();
      return;
    }
    if (world.phase === 'halftime') {
      world.phaseT -= dt;
      if (world.phaseT <= 0) {
        placeFormation(1);
        world.phase = 'kickoff';
        world.phaseT = 1.4;
        banner('Second half — teams swap ends', 1.8);
      }
      return;
    }
    if (world.phase !== 'play') return;

    world.clock += dt;
    world.stats[world.possessionTeam].possession += dt;
    if (world.clock >= halfSeconds) {
      endHalf();
      return;
    }

    // The controlled player follows the ball when a team-mate wins it.
    if (world.ball.owner && world.ball.owner.team === 0) world.controlled = world.ball.owner;

    updateControlled(control, dt);

    for (const p of players) {
      if (p === world.controlled && p.team === 0) continue;
      const intent = decideAiPlayer(world, p, dt, false);
      if (!intent) continue;
      movePlayer(p, intent.tx, intent.ty, intent.speed, dt);
      if (intent.action === 'pass') doPass(p, intent.aim);
      else if (intent.action === 'shoot') doShoot(p, intent.aim, intent.power || 0.6);
      else if (intent.action === 'tackle') doTackle(p, intent.slide);
      else if (intent.action === 'clear') {
        const angle = Math.atan2(PITCH.width / 2 - p.y, attackDir(p.team) * 30);
        kickBall(p, angle, 19, 3.5);
        world.ball.passTarget = null;
        emit('pass', { x: p.x, y: p.y });
      } else if (intent.action === 'gkdistribute') {
        const mate = players[p.team * 5 + 2 + rng.int(0, 2)];
        const angle = Math.atan2(mate.y - p.y, mate.x - p.x);
        world.ball.passTarget = mate;
        kickBall(p, angle, 16, 3);
        emit('pass', { x: p.x, y: p.y });
      }
    }

    updateBall(dt);
  }

  placeFormation(0);
  world.update = update;
  world.placeFormation = placeFormation;
  world.giveBall = giveBall;
  world.doPass = doPass;
  world.doShoot = doShoot;
  world.startRestart = startRestart;

  return world;
}
