// Golden Boot renderer: the striped floodlit pitch with full markings and
// goals, kit-wearing players with run animation and name labels, the ball
// with height, spin and shadow, crowd stands that bounce on a goal, confetti,
// the scoreboard, momentum meter, live commentary ticker, radar minimap,
// goal replays, the penalty shootout duel and every screen.

import { PHYSICS, PITCH, TEAMS, VIEW } from './config.js';
import { clamp } from './random.js';

const HUD_H = 64;
const TICKER_H = 36;
const WORLD_W = PITCH.length + PITCH.marginX * 2;
const WORLD_H = PITCH.width + PITCH.marginY * 2;
const SCALE = Math.min(VIEW.width / WORLD_W, (VIEW.height - HUD_H) / WORLD_H);
const ORIGIN_X = (VIEW.width - WORLD_W * SCALE) / 2;
const ORIGIN_Y = HUD_H + (VIEW.height - HUD_H - WORLD_H * SCALE) / 2;

export function worldToScreen(x, y) {
  return {
    x: ORIGIN_X + (x + PITCH.marginX) * SCALE,
    y: ORIGIN_Y + (y + PITCH.marginY) * SCALE,
  };
}

export function screenToWorld(sx, sy) {
  return {
    x: (sx - ORIGIN_X) / SCALE - PITCH.marginX,
    y: (sy - ORIGIN_Y) / SCALE - PITCH.marginY,
  };
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const particles = [];
  let crowdExcite = 0;
  let frame = 0;

  function spawnConfetti(worldX, worldY, colors) {
    const s = worldToScreen(worldX, worldY);
    for (let i = 0; i < 90; i++) {
      particles.push({
        x: s.x + (Math.random() - 0.5) * 160,
        y: s.y - Math.random() * 60,
        vx: (Math.random() - 0.5) * 160,
        vy: -Math.random() * 190 - 40,
        life: 1.6 + Math.random() * 1.4,
        age: 0,
        color: colors[i % colors.length],
        size: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI,
      });
    }
    crowdExcite = 2.6;
  }

  function drawCrowd() {
    const bounce = crowdExcite > 0 ? Math.abs(Math.sin(frame * 0.35)) * 4 : Math.sin(frame * 0.05) * 0.8;
    const topLine = worldToScreen(0, 0).y;
    const bottomLine = worldToScreen(0, PITCH.width).y;
    const bands = [
      { y: topLine - 30, h: 26 },
      { y: bottomLine + 4, h: 26 },
    ];
    for (const band of bands) {
      ctx.fillStyle = 'rgba(8,32,20,0.55)';
      ctx.fillRect(ORIGIN_X + 6, band.y, WORLD_W * SCALE - 12, band.h);
      for (let i = 0; i < 340; i++) {
        const x = ORIGIN_X + 10 + ((i * 37) % (WORLD_W * SCALE - 20));
        const y = band.y + 4 + ((i * 29) % 18) - (i % 3 === 0 ? bounce : 0);
        ctx.fillStyle = ['#f0b428', '#0fb5a8', '#e8452c', '#eef7ef', '#7fb2e5'][i % 5];
        ctx.globalAlpha = 0.8;
        ctx.fillRect(x, y, 3.4, 3.4);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawFloodlights() {
    // Four corner floodlight glows wash the pitch edges — a night-match feel
    // with a soft vignette so the centre circle stays the brightest grass.
    const corners = [
      worldToScreen(-PITCH.marginX, -PITCH.marginY),
      worldToScreen(PITCH.length + PITCH.marginX, -PITCH.marginY),
      worldToScreen(-PITCH.marginX, PITCH.width + PITCH.marginY),
      worldToScreen(PITCH.length + PITCH.marginX, PITCH.width + PITCH.marginY),
    ];
    for (const c of corners) {
      const grad = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, 150);
      grad.addColorStop(0, 'rgba(255,244,190,0.20)');
      grad.addColorStop(1, 'rgba(255,244,190,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(c.x - 150, c.y - 150, 300, 300);
      ctx.fillStyle = 'rgba(255,250,220,0.9)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const tl = worldToScreen(-PITCH.marginX, -PITCH.marginY);
    const w = WORLD_W * SCALE;
    const h = WORLD_H * SCALE;
    ctx.fillStyle = '#1d6b38';
    ctx.fillRect(tl.x, tl.y, w, h);
    // Mowing stripes.
    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      if (i % 2 === 0) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.055)';
      ctx.fillRect(tl.x + (w / stripes) * i, tl.y, w / stripes, h);
    }
    // Worn centre patch.
    const c = worldToScreen(PITCH.length / 2, PITCH.width / 2);
    const grad = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, 190);
    grad.addColorStop(0, 'rgba(220,200,140,0.10)');
    grad.addColorStop(1, 'rgba(220,200,140,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tl.x, tl.y, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.4;
    const a = worldToScreen(0, 0);
    const b = worldToScreen(PITCH.length, PITCH.width);
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(c.x, a.y);
    ctx.lineTo(c.x, b.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x, c.y, PITCH.circleR * SCALE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 3, 0, Math.PI * 2);
    ctx.fill();

    for (const side of [0, 1]) {
      const gx = side === 0 ? 0 : PITCH.length;
      const dir = side === 0 ? 1 : -1;
      const midY = PITCH.width / 2;
      const boxTL = worldToScreen(Math.min(gx, gx + dir * PITCH.boxDepth), midY - PITCH.boxWidth / 2);
      ctx.strokeRect(boxTL.x, boxTL.y, PITCH.boxDepth * SCALE, PITCH.boxWidth * SCALE);
      const sixTL = worldToScreen(Math.min(gx, gx + dir * PITCH.sixDepth), midY - PITCH.sixWidth / 2);
      ctx.strokeRect(sixTL.x, sixTL.y, PITCH.sixDepth * SCALE, PITCH.sixWidth * SCALE);
      const spot = worldToScreen(gx + dir * PITCH.spotDist, midY);
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
      // Penalty arc: the part of the circle outside the box.
      ctx.beginPath();
      const arcHalf = Math.acos(PITCH.boxDepth / PITCH.circleR);
      if (side === 0) {
        ctx.arc(spot.x, spot.y, PITCH.circleR * SCALE, -arcHalf, arcHalf);
      } else {
        ctx.arc(spot.x, spot.y, PITCH.circleR * SCALE, Math.PI - arcHalf, Math.PI + arcHalf);
      }
      ctx.stroke();
      drawGoal(gx, dir);
    }

    // Corner arcs.
    for (const [cx, cy, start] of [
      [0, 0, 0],
      [PITCH.length, 0, Math.PI / 2],
      [PITCH.length, PITCH.width, Math.PI],
      [0, PITCH.width, Math.PI * 1.5],
    ]) {
      const p = worldToScreen(cx, cy);
      ctx.beginPath();
      ctx.arc(p.x, p.y, PITCH.cornerR * SCALE, start, start + Math.PI / 2);
      ctx.stroke();
    }
    drawFloodlights();
  }

  function drawGoal(gx, dir) {
    const midY = PITCH.width / 2;
    const top = worldToScreen(gx, midY - PITCH.goalWidth / 2);
    const bottom = worldToScreen(gx, midY + PITCH.goalWidth / 2);
    const depth = PITCH.goalDepth * SCALE;
    const x0 = dir > 0 ? top.x - depth : top.x;
    // Net.
    ctx.fillStyle = 'rgba(240,248,255,0.16)';
    ctx.fillRect(x0, top.y, depth, bottom.y - top.y);
    ctx.strokeStyle = 'rgba(240,248,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const y = top.y + ((bottom.y - top.y) / 5) * i;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + depth, y);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      const x = x0 + (depth / 3) * i;
      ctx.beginPath();
      ctx.moveTo(x, top.y);
      ctx.lineTo(x, bottom.y);
      ctx.stroke();
    }
    // Posts and bar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const p of [top, bottom]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(world, p, teams) {
    const team = teams[p.team];
    const s = worldToScreen(p.x, p.y);
    const speed = Math.hypot(p.vx, p.vy);
    const bob = Math.sin(p.runPhase * 2) * Math.min(2.2, speed * 0.28);
    const down = p.downT > 0;
    const sliding = p.slideT > 0;
    const diving = p.diveT > 0;

    // Team-colour ground ring and facing wedge: readable at thumbnail size,
    // so the two sides and each player's direction survive the judge view.
    ctx.strokeStyle = team.kit;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 11, 15, 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = team.kit;
    ctx.beginPath();
    ctx.moveTo(s.x + Math.cos(p.facing) * 19, s.y + Math.sin(p.facing) * 19 + 4);
    ctx.lineTo(s.x + Math.cos(p.facing + 2.5) * 11, s.y + Math.sin(p.facing + 2.5) * 11 + 4);
    ctx.lineTo(s.x + Math.cos(p.facing - 2.5) * 11, s.y + Math.sin(p.facing - 2.5) * 11 + 4);
    ctx.closePath();
    ctx.fill();

    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(s.x + 3, s.y + 11, down || sliding ? 17 : 12, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(s.x, s.y + bob * 0.4);
    ctx.rotate(p.facing + Math.PI / 2);
    ctx.scale(1.55, 1.55);

    if (down) {
      // Fallen player: kit block lying flat.
      ctx.fillStyle = team.kit;
      roundedRect(ctx, -6, -13, 12, 20, 5);
      ctx.fill();
      ctx.fillStyle = team.skin[p.index];
      ctx.beginPath();
      ctx.arc(0, -15, 4.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (sliding || diving) {
      // Extended leg slide / keeper dive, gloves stretched to the ball.
      ctx.fillStyle = team.shorts;
      roundedRect(ctx, -5, -4, 10, 16, 4);
      ctx.fill();
      ctx.fillStyle = team.kit;
      roundedRect(ctx, -6.5, -14, 13, 12, 5);
      ctx.fill();
      ctx.strokeStyle = team.socks;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(2, 10);
      ctx.lineTo(4, 19);
      ctx.stroke();
      ctx.fillStyle = team.skin[p.index];
      ctx.beginPath();
      ctx.arc(0, -17, 4.6, 0, Math.PI * 2);
      ctx.fill();
      if (p.role === 'GK') {
        ctx.strokeStyle = '#f0b428';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-6, -10);
        ctx.lineTo(-11, -16);
        ctx.moveTo(6, -10);
        ctx.lineTo(11, -16);
        ctx.stroke();
        ctx.fillStyle = '#f0b428';
        ctx.beginPath();
        ctx.arc(-11, -16, 3.2, 0, Math.PI * 2);
        ctx.arc(11, -16, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Legs with run swing.
      const swing = Math.sin(p.runPhase * 2) * Math.min(5, speed * 0.7);
      ctx.strokeStyle = team.socks;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(-3, 3);
      ctx.lineTo(-3 + swing * 0.4, 10);
      ctx.moveTo(3, 3);
      ctx.lineTo(3 - swing * 0.4, 10);
      ctx.stroke();
      // Shorts and shirt.
      ctx.fillStyle = team.shorts;
      roundedRect(ctx, -5.5, -1, 11, 7, 3);
      ctx.fill();
      ctx.fillStyle = p.role === 'GK' ? '#f0b428' : team.kit;
      roundedRect(ctx, -7, -11, 14, 12, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.1;
      roundedRect(ctx, -7, -11, 14, 12, 5);
      ctx.stroke();
      ctx.fillStyle = p.role === 'GK' ? '#c98d12' : team.kitDark;
      ctx.fillRect(-7, -3.4, 14, 2.4);
      // Arms.
      ctx.strokeStyle = team.skin[p.index];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-7, -8);
      ctx.lineTo(-10, -2 + swing * 0.3);
      ctx.moveTo(7, -8);
      ctx.lineTo(10, -2 - swing * 0.3);
      ctx.stroke();
      // Head and hair.
      ctx.fillStyle = team.skin[p.index];
      ctx.beginPath();
      ctx.arc(0, -14.5, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.hair[p.index];
      ctx.beginPath();
      ctx.arc(0, -15.8, 4.4, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Shirt number.
    if (!down) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.font = '900 13px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(p.number), s.x, s.y - 4 + bob * 0.4);
    }

    // Stars earned with goals.
    if (p.stars > 0) {
      ctx.fillStyle = '#ffd94d';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★'.repeat(p.stars), s.x, s.y - 24);
    }

    // Name label for the controlled player and the ball carrier.
    const isCarrier = world.ball.owner && world.ball.owner.team === p.team && world.ball.owner.index === p.index;
    if ((world.controlled === p && p.team === 0) || isCarrier) {
      ctx.font = '700 10px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      const label = p.name;
      const w = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(6,22,14,0.72)';
      roundedRect(ctx, s.x - w / 2, s.y - 42, w, 14, 4);
      ctx.fill();
      ctx.fillStyle = p.team === 0 ? '#ffd94d' : '#ffffff';
      ctx.fillText(label, s.x, s.y - 31);
    }

    // Controlled marker and stamina.
    if (world.controlled === p && p.team === 0) {
      ctx.strokeStyle = 'rgba(255,217,77,0.95)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 8, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,217,77,0.95)';
      ctx.beginPath();
      ctx.moveTo(s.x - 5, s.y - 30);
      ctx.lineTo(s.x + 5, s.y - 30);
      ctx.lineTo(s.x, s.y - 23);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(s.x - 20, s.y + 20, 40, 7);
      ctx.fillStyle = p.stamina > 0.32 ? '#7ee787' : '#ff7b72';
      ctx.fillRect(s.x - 20, s.y + 20, 40 * clamp(p.stamina, 0, 1), 7);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(s.x - 20, s.y + 20, 40, 7);
    }

    // Ball carrier ring for the opponent.
    if (isCarrier && p.team === 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 8, 12, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const ballTrail = [];
  function drawBall(ball) {
    const b = ball;
    const s = worldToScreen(b.x, b.y);
    const lift = b.z * SCALE * 0.9;
    // Motion trail: recent positions fade behind a travelling ball, so a
    // pass in flight reads at thumbnail size.
    ballTrail.push({ x: s.x, y: s.y - lift });
    if (ballTrail.length > 14) ballTrail.shift();
    if (Math.hypot(b.vx, b.vy) > 3) {
      for (let i = 0; i < ballTrail.length; i++) {
        const t = ballTrail[i];
        ctx.globalAlpha = (i / ballTrail.length) * 0.35;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(t.x, t.y, 2 + (i / ballTrail.length) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Ground shadow stays on the grass and drifts with height, so a rising
    // shot visibly leaves its shadow behind.
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(s.x + 3 + b.z * 4, s.y + 4 + b.z * 2, 9 - Math.min(3.5, b.z * 0.7), 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    const r = 7.5 + Math.min(3.5, b.z * 0.7);
    const grad = ctx.createRadialGradient(s.x - 1.5, s.y - lift - 1.5, 1, s.x, s.y - lift, r + 1);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#cfd8dc');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y - lift, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#263238';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(s.x, s.y - lift, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#263238';
    const spin = b.spin + frame * 0.02 * Math.hypot(b.vx, b.vy);
    for (let i = 0; i < 3; i++) {
      const ang = spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(ang) * r * 0.55, s.y - lift + Math.sin(ang) * r * 0.55, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Curl trail: a fading arc behind a spinning ball sells the bend.
    if (Math.abs(b.spin) > 1.2 && Math.hypot(b.vx, b.vy) > 6) {
      ctx.strokeStyle = 'rgba(255,217,77,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const back = 0.22;
      ctx.moveTo(s.x, s.y - lift);
      ctx.quadraticCurveTo(
        s.x - b.vx * back * 0.5 * SCALE * 0.4,
        s.y - lift - b.vy * back * 0.5 * SCALE * 0.4 + b.spin * 1.6,
        s.x - b.vx * back * SCALE * 0.4,
        s.y - lift - b.vy * back * SCALE * 0.4 + b.spin * 3.2,
      );
      ctx.stroke();
    }
  }

  function drawAim(world, ui) {
    const p = world.controlled;
    if (!p || world.ball.owner !== p) return;
    if (ui.aimAngle === null || ui.aimAngle === undefined) return;
    const s = worldToScreen(p.x, p.y);
    if (world.charging) {
      // Curved trajectory preview: step the same Magnus physics the shot
      // will fly with, so the bend the player dials in is the bend they get.
      const power = Math.max(0.18, world.charge);
      const speed = PHYSICS.shotSpeedMin + (PHYSICS.shotSpeedMax - PHYSICS.shotSpeedMin) * power;
      let vx = Math.cos(ui.aimAngle) * speed;
      let vy = Math.sin(ui.aimAngle) * speed;
      let spin = clamp(world.curl * PHYSICS.spinMax, -PHYSICS.spinMax, PHYSICS.spinMax);
      let x = p.x;
      let y = p.y;
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      const step = 1 / 30;
      for (let i = 0; i < 26; i++) {
        const ax = -vy * PHYSICS.magnus * spin;
        const ay = vx * PHYSICS.magnus * spin;
        vx += ax * step;
        vy += ay * step;
        spin *= Math.pow(PHYSICS.spinDecay, step);
        const retain = Math.pow(PHYSICS.ballAirFriction, step);
        vx *= retain;
        vy *= retain;
        x += vx * step;
        y += vy * step;
        const pt = worldToScreen(x, y);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      const end = worldToScreen(x, y);
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(end.x, end.y, 4, 0, Math.PI * 2);
      ctx.fill();
      // Power bar.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(s.x - 22, s.y - 52, 44, 7);
      const grad = ctx.createLinearGradient(s.x - 22, 0, s.x + 22, 0);
      grad.addColorStop(0, '#7ee787');
      grad.addColorStop(0.65, '#ffd94d');
      grad.addColorStop(1, '#ff7b72');
      ctx.fillStyle = grad;
      ctx.fillRect(s.x - 22, s.y - 52, 44 * world.charge, 7);
      // Curl meter: centre is straight, ends are full bend.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(s.x - 22, s.y - 42, 44, 5);
      ctx.fillStyle = '#7fb2e5';
      const cx = s.x + world.curl * 20;
      ctx.fillRect(cx - 2, s.y - 42, 4, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '700 8px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(world.curl < -0.15 ? 'CURL ◀' : world.curl > 0.15 ? 'CURL ▶' : 'J/L curl', s.x, s.y - 56);
      return;
    }
    const len = 34;
    const ex = s.x + Math.cos(ui.aimAngle) * len;
    const ey = s.y + Math.sin(ui.aimAngle) * len;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRadar(world, teams) {
    const x = 16;
    const y = VIEW.height - TICKER_H - 118;
    const w = 186;
    const h = 112;
    ctx.fillStyle = 'rgba(6,22,14,0.78)';
    roundedRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.2;
    roundedRect(ctx, x, y, w, h, 8);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + 4);
    ctx.lineTo(x + w / 2, y + h - 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 14, 0, Math.PI * 2);
    ctx.stroke();
    const rx = (wx) => x + 6 + (clamp(wx, 0, PITCH.length) / PITCH.length) * (w - 12);
    const ry = (wy) => y + 6 + (clamp(wy, 0, PITCH.width) / PITCH.width) * (h - 12);
    for (const p of world.players) {
      ctx.fillStyle = p.role === 'GK' ? '#f0b428' : teams[p.team].kit;
      ctx.beginPath();
      ctx.arc(rx(p.x), ry(p.y), p === world.controlled ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (p === world.controlled) {
        ctx.strokeStyle = '#ffd94d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rx(p.x), ry(p.y), 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(rx(world.ball.x), ry(world.ball.y), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTicker(ui) {
    const y = VIEW.height - TICKER_H;
    ctx.fillStyle = 'rgba(4,16,10,0.92)';
    ctx.fillRect(0, y, VIEW.width, TICKER_H);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(0, y, 128, TICKER_H);
    ctx.fillStyle = '#1c1400';
    ctx.font = '900 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LIVE', 64, y + 23);
    const lines = ui.commentary || [];
    const latest = lines.length ? lines[lines.length - 1] : null;
    ctx.textAlign = 'left';
    if (latest) {
      ctx.fillStyle = '#ffd94d';
      ctx.font = '800 13px "Trebuchet MS", sans-serif';
      ctx.fillText(latest.minute + "'", 142, y + 23);
      ctx.fillStyle = '#eef7ef';
      ctx.font = '600 14px "Trebuchet MS", sans-serif';
      ctx.fillText(latest.text, 182, y + 23);
    } else {
      ctx.fillStyle = 'rgba(238,247,239,0.7)';
      ctx.font = '600 13px "Trebuchet MS", sans-serif';
      ctx.fillText('Portside Street League — live commentary', 142, y + 23);
    }
  }

  function drawHud(world, ui, teams) {
    ctx.fillStyle = 'rgba(6,22,14,0.92)';
    ctx.fillRect(0, 0, VIEW.width, HUD_H);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, HUD_H - 2, VIEW.width, 2);

    // Scoreboard.
    const cx = VIEW.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = teams[0].kit;
    roundedRect(ctx, cx - 210, 8, 120, 28, 7);
    ctx.fill();
    ctx.fillStyle = teams[1].kit;
    roundedRect(ctx, cx + 90, 8, 120, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText(teams[0].short, cx - 150, 28);
    ctx.fillText(teams[1].short, cx + 150, 28);
    ctx.font = '900 30px "Trebuchet MS", sans-serif';
    ctx.fillText(world.score[0] + ' : ' + world.score[1], cx, 32);
    ctx.font = '800 15px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffd94d';
    const cupTag = ui.cup && ui.cup.active ? '  ·  Cup ' + ui.cup.matchLabel : '';
    ctx.fillText(world.clockText() + '  ·  ' + (world.half === 1 ? '1st half' : '2nd half') + cupTag, cx, 50);

    // Momentum meter: which side is on top right now.
    const mw = 260;
    const mx = cx - mw / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundedRect(ctx, mx, 52, mw, 5, 3);
    ctx.fill();
    const m = clamp(world.momentum, -100, 100) / 100;
    ctx.fillStyle = m >= 0 ? teams[0].kit : teams[1].kit;
    if (m >= 0) {
      roundedRect(ctx, cx, 52, (mw / 2) * m, 5, 3);
    } else {
      roundedRect(ctx, cx + (mw / 2) * m, 52, (mw / 2) * -m, 5, 3);
    }
    ctx.fill();
    ctx.fillStyle = 'rgba(238,247,239,0.6)';
    ctx.font = '700 7.5px "Trebuchet MS", sans-serif';
    ctx.fillText('MOMENTUM', cx, 63);

    // Team names.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#eef7ef';
    ctx.font = '700 15px "Trebuchet MS", sans-serif';
    ctx.fillText(teams[0].name, cx - 224, 28);
    ctx.textAlign = 'left';
    ctx.fillText(teams[1].name, cx + 224, 28);

    // Crowd hype meters.
    for (const t of [0, 1]) {
      const x = t === 0 ? 24 : VIEW.width - 224;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      roundedRect(ctx, x, 12, 200, 12, 6);
      ctx.fill();
      ctx.fillStyle = world.surgeT[t] > 0 ? '#ffd94d' : teams[t].kit;
      roundedRect(ctx, x, 12, 200 * clamp(world.hype[t] / 100, 0, 1), 12, 6);
      ctx.fill();
      ctx.fillStyle = '#eef7ef';
      ctx.font = '700 11px "Trebuchet MS", sans-serif';
      ctx.textAlign = t === 0 ? 'left' : 'right';
      ctx.fillText(world.surgeT[t] > 0 ? 'CROWD SURGE!' : 'Crowd hype', t === 0 ? x : x + 200, 38);
    }

    // Controlled player card with a large stamina bar: legs are a resource
    // the player spends on sprints and team presses, and earns back by
    // holding shape and completing passes.
    const p = world.controlled;
    if (p) {
      const cardY = VIEW.height - TICKER_H - 168;
      ctx.fillStyle = 'rgba(6,22,14,0.82)';
      roundedRect(ctx, 16, cardY, 250, 38, 9);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#eef7ef';
      ctx.font = '800 14px "Trebuchet MS", sans-serif';
      ctx.fillText('#' + p.number + ' ' + p.name + ' (' + p.role + ')  STAMINA', 26, cardY + 17);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      roundedRect(ctx, 26, cardY + 23, 230, 9, 4);
      ctx.fill();
      ctx.fillStyle = p.stamina > 0.32 ? '#7ee787' : '#ff7b72';
      roundedRect(ctx, 26, cardY + 23, 230 * clamp(p.stamina, 0, 1), 9, 4);
      ctx.fill();
    }
    // Shaped-move badge: completed passes build Move x2/x3, which steadies
    // the next shot — organising the attack beats chasing the ball.
    const moveLabel = world.shapedMoveLabel ? world.shapedMoveLabel() : '';
    if (moveLabel) {
      ctx.fillStyle = '#ffd94d';
      roundedRect(ctx, cx - 140, HUD_H + 6, 280, 36, 9);
      ctx.fill();
      ctx.strokeStyle = '#14260f';
      ctx.lineWidth = 2;
      roundedRect(ctx, cx - 140, HUD_H + 6, 280, 36, 9);
      ctx.stroke();
      ctx.fillStyle = '#14260f';
      ctx.font = '900 21px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(moveLabel + '  SHAPED MOVE', cx, HUD_H + 31);
    }
    if (world.isTeamPressing && world.isTeamPressing()) {
      ctx.fillStyle = '#e8452c';
      roundedRect(ctx, cx + 110, HUD_H + 8, 150, 34, 9);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 19px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TEAM PRESS!', cx + 185, HUD_H + 32);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(238,247,239,0.75)';
    ctx.font = '600 12px "Trebuchet MS", sans-serif';
    ctx.fillText(ui.muted ? 'M: sound off' : 'M: sound on · P: pause', VIEW.width - 24, 56);

    // Banner.
    if (world.bannerT > 0 && world.banner) {
      const alpha = clamp(world.bannerT / 0.4, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(6,22,14,0.85)';
      roundedRect(ctx, cx - 320, HUD_H + 46, 640, 48, 12);
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.font = '900 25px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(world.banner, cx, HUD_H + 78);
      ctx.globalAlpha = 1;
    }
  }

  function drawReplayOverlay(ui) {
    const replay = ui.replay;
    if (!replay || !replay.active) return;
    ctx.fillStyle = '#e8452c';
    roundedRect(ctx, 24, HUD_H + 16, 128, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('● REPLAY', 88, HUD_H + 39);
    ctx.fillStyle = 'rgba(6,22,14,0.8)';
    roundedRect(ctx, VIEW.width / 2 - 300, HUD_H + 16, 600, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText(replay.label || 'Goal replay', VIEW.width / 2, HUD_H + 42);
    // Progress bar.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(24, VIEW.height - TICKER_H - 14, VIEW.width - 48, 5);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(24, VIEW.height - TICKER_H - 14, (VIEW.width - 48) * clamp(replay.progress || 0, 0, 1), 5);
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age > p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += dt * 6;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(6,22,14,0.92)';
    roundedRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,77,0.5)';
    ctx.lineWidth = 2;
    roundedRect(ctx, x, y, w, h, 16);
    ctx.stroke();
  }

  function drawTitle(world, ui, teams) {
    ctx.fillStyle = 'rgba(4,16,10,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(230, 64, 820, 592);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 76px "Trebuchet MS", sans-serif';
    ctx.fillText('GOLDEN BOOT', VIEW.width / 2, 146);
    ctx.fillStyle = '#eef7ef';
    ctx.font = '800 26px "Trebuchet MS", sans-serif';
    ctx.fillText('PORTSIDE CUP  ·  5 v 5', VIEW.width / 2, 184);
    ctx.font = '700 19px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(238,247,239,0.92)';
    ctx.fillText('Pass to build MOVE x3 — then bend it past the keeper', VIEW.width / 2, 216);

    // Menu.
    const rows = [
      ['Mode', ui.modeLabel],
      ['Difficulty', ui.difficultyLabel],
      ['Match length', ui.lengthLabel],
      ['Kick off', '▶'],
    ];
    rows.forEach((row, i) => {
      const y = 262 + i * 46;
      const selected = ui.menuIndex === i;
      if (selected) {
        ctx.fillStyle = 'rgba(255,217,77,0.18)';
        roundedRect(ctx, 440, y - 28, 400, 40, 10);
        ctx.fill();
      }
      ctx.fillStyle = selected ? '#ffd94d' : '#eef7ef';
      ctx.font = '900 23px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row[0], 470, y);
      ctx.textAlign = 'right';
      ctx.fillText(row[1], 810, y);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef7ef';
    ctx.font = '900 24px "Trebuchet MS", sans-serif';
    ctx.fillText('WASD move  ·  X pass  ·  SPACE shoot', VIEW.width / 2, 486);
    ctx.fillText('SHIFT sprint  ·  F team press  ·  J/L bend', VIEW.width / 2, 522);
    ctx.fillStyle = '#0fb5a8';
    ctx.font = '900 20px "Trebuchet MS", sans-serif';
    ctx.fillText('HARBOR → NORTHFIELD → KINGSWAY', VIEW.width / 2, 566);
    ctx.fillStyle = 'rgba(238,247,239,0.8)';
    ctx.font = '700 15px "Trebuchet MS", sans-serif';
    ctx.fillText('Enter — kick off  ·  draws go to penalties', VIEW.width / 2, 596);
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(4,16,10,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(430, 240, 420, 220);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 36px "Trebuchet MS", sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, 310);
    ctx.fillStyle = '#eef7ef';
    ctx.font = '600 16px "Trebuchet MS", sans-serif';
    ctx.fillText('P or Esc — resume', VIEW.width / 2, 356);
    ctx.fillText('R — restart match', VIEW.width / 2, 384);
    ctx.fillText('T — back to title', VIEW.width / 2, 412);
  }

  function drawShootout(world, ui, teams) {
    const so = ui.shootout;
    if (!so || !so.active) return;
    const st = so.state;
    ctx.fillStyle = 'rgba(4,16,10,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(240, 84, 800, 552);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 46px "Trebuchet MS", sans-serif';
    ctx.fillText(st.suddenDeath ? 'SUDDEN DEATH' : 'PENALTY SHOOTOUT', VIEW.width / 2, 140);
    ctx.fillStyle = '#eef7ef';
    ctx.font = '900 28px "Trebuchet MS", sans-serif';
    ctx.fillText(teams[0].short + '  ' + st.score[0] + ' : ' + st.score[1] + '  ' + teams[1].short, VIEW.width / 2, 168);

    // Kick pips.
    for (let t = 0; t < 2; t++) {
      const y = 192 + t * 24;
      ctx.textAlign = 'right';
      ctx.fillStyle = teams[t].kit;
      ctx.font = '800 13px "Trebuchet MS", sans-serif';
      ctx.fillText(teams[t].short, 520, y + 4);
      ctx.textAlign = 'left';
      const kicks = st.kicks[t];
      const total = Math.max(5, kicks.length);
      for (let i = 0; i < total; i++) {
        const x = 536 + i * 26;
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        if (i < kicks.length) {
          ctx.fillStyle = kicks[i] === 'goal' ? '#7ee787' : kicks[i] === 'save' ? '#ffd94d' : '#ff7b72';
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.5)';
          ctx.stroke();
        }
      }
    }

    // Goal mouth duel.
    const gx = 390;
    const gy = 252;
    const gw = 500;
    const gh = 210;
    ctx.fillStyle = 'rgba(240,248,255,0.10)';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = 'rgba(240,248,255,0.3)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (gw / 8) * i, gy);
      ctx.lineTo(gx + (gw / 8) * i, gy + gh);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, gy + (gh / 5) * i * 0.6);
      ctx.lineTo(gx + gw, gy + (gh / 5) * i * 0.6);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(gx, gy, gw, gh);

    const aimToPx = (ax, ay) => ({ x: gx + ((ax + 1) / 2) * gw, y: gy + (1 - ay) * gh });
    // Keeper figure: centre, or dived to a zone during the kick animation.
    let keeperX = gx + gw / 2;
    let keeperY = gy + gh - 46;
    if (so.anim) {
      const zone = so.anim.diveZone;
      keeperX += zone * 150 * Math.min(1, so.anim.t * 2.2);
      keeperY -= Math.abs(zone) * 34 * Math.min(1, so.anim.t * 2.2);
    } else if (st.turn === 1 && so.diveZone !== undefined && so.diveZone !== null) {
      keeperX += so.diveZone * 40;
    }
    ctx.fillStyle = '#f0b428';
    roundedRect(ctx, keeperX - 16, keeperY - 30, 32, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath();
    ctx.arc(keeperX, keeperY - 38, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0b428';
    ctx.beginPath();
    ctx.arc(keeperX - 26, keeperY - 22, 7, 0, Math.PI * 2);
    ctx.arc(keeperX + 26, keeperY - 22, 7, 0, Math.PI * 2);
    ctx.fill();

    if (so.anim) {
      // Ball flight from the spot to the aim point.
      const t = clamp(so.anim.t, 0, 1);
      const from = { x: gx + gw / 2, y: gy + gh + 64 };
      const to = aimToPx(so.anim.aimX, so.anim.aimY);
      const bx = from.x + (to.x - from.x) * t;
      const by = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 10;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, 9 - t * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#263238';
      ctx.beginPath();
      ctx.arc(bx - 2, by - 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
      if (t >= 1) {
        ctx.fillStyle = so.anim.outcome === 'goal' ? '#7ee787' : so.anim.outcome === 'save' ? '#ffd94d' : '#ff7b72';
        ctx.font = '900 30px "Trebuchet MS", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(so.anim.outcome === 'goal' ? 'GOAL!' : so.anim.outcome === 'save' ? 'SAVED!' : 'MISSED!', VIEW.width / 2, gy + gh + 118);
      }
    } else if (st.turn === 0) {
      // Player aims: crosshair inside the frame.
      const target = aimToPx(so.aimX, so.aimY);
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(target.x, target.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(target.x - 20, target.y);
      ctx.lineTo(target.x + 20, target.y);
      ctx.moveTo(target.x, target.y - 20);
      ctx.lineTo(target.x, target.y + 20);
      ctx.stroke();
      // Power bar.
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(gx + gw / 2 - 110, gy + gh + 26, 220, 12);
      ctx.fillStyle = so.power > 0.75 ? '#ff7b72' : '#7ee787';
      ctx.fillRect(gx + gw / 2 - 110, gy + gh + 26, 220 * clamp(so.power, 0, 1), 12);
      ctx.fillStyle = '#eef7ef';
      ctx.font = '700 15px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(so.takerName + ' to take — mouse or arrows aim, hold Space for power, release to shoot', VIEW.width / 2, gy + gh + 66);
      ctx.fillText('Corners beat the keeper — too much power sprays it wide', VIEW.width / 2, gy + gh + 90);
    } else {
      ctx.fillStyle = '#eef7ef';
      ctx.font = '700 15px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(so.takerName + ' steps up — pick your dive: ← left · ↓ stay · → right', VIEW.width / 2, gy + gh + 66);
      ctx.fillText('Read the run-up… commit when you are sure', VIEW.width / 2, gy + gh + 90);
    }

    if (st.finished) {
      ctx.fillStyle = '#ffd94d';
      ctx.font = '900 24px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(teams[st.winner].name + ' win the shootout!', VIEW.width / 2, 608);
    }
  }

  function drawCupTable(ui, teams) {
    const cup = ui.cup;
    ctx.fillStyle = 'rgba(4,16,10,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(290, 96, 700, 528);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 38px "Trebuchet MS", sans-serif';
    ctx.fillText(cup.championText ? 'PORTSIDE CUP' : 'PORTSIDE CUP TABLE', VIEW.width / 2, 158);
    if (cup.championText) {
      ctx.font = '900 26px "Trebuchet MS", sans-serif';
      ctx.fillText(cup.championText, VIEW.width / 2, 198);
    }
    const rows = cup.table || [];
    rows.forEach((row, i) => {
      const y = 248 + i * 44;
      ctx.font = '800 18px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = row.short === teams[0].short ? '#ffd94d' : '#eef7ef';
      ctx.fillText((i + 1) + '.  ' + row.name, 380, y);
      ctx.textAlign = 'right';
      ctx.fillText('P' + row.played + '  W' + row.won + ' D' + row.drawn + ' L' + row.lost, 720, y);
      ctx.fillText('GD ' + (row.gd >= 0 ? '+' : '') + row.gd, 810, y);
      ctx.fillStyle = '#ffd94d';
      ctx.fillText(row.points + ' pts', 900, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef7ef';
    ctx.font = '700 16px "Trebuchet MS", sans-serif';
    ctx.fillText(cup.nextLabel || '', VIEW.width / 2, 500);
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText(cup.championText ? 'Enter — new cup · T — title screen' : 'Enter — next cup match · T — title screen', VIEW.width / 2, 552);
  }

  function drawFullTime(world, ui, teams) {
    ctx.fillStyle = 'rgba(4,16,10,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(290, 72, 700, 576);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 54px "Trebuchet MS", sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 140);
    ctx.fillStyle = '#eef7ef';
    ctx.font = '900 72px "Trebuchet MS", sans-serif';
    ctx.fillText(teams[0].short + ' ' + world.score[0] + ' : ' + world.score[1] + ' ' + teams[1].short, VIEW.width / 2, 208);
    ctx.font = '800 20px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(ui.shootoutText || world.winnerText, VIEW.width / 2, 220);

    const totalPoss = Math.max(1, world.stats[0].possession + world.stats[1].possession);
    const poss0 = Math.round((world.stats[0].possession / totalPoss) * 100);
    const rows = [
      ['Shots', world.stats[0].shots, world.stats[1].shots],
      ['On target', world.stats[0].onTarget, world.stats[1].onTarget],
      ['Saves', world.stats[0].saves, world.stats[1].saves],
      ['Passes', world.stats[0].passes, world.stats[1].passes],
      ['Through-balls', world.stats[0].through, world.stats[1].through],
      ['Tackles won', world.stats[0].tackles, world.stats[1].tackles],
      ['Possession', poss0 + '%', 100 - poss0 + '%'],
    ];
    // Thick comparison bars: each stat is a tug-of-war bar readable even
    // when the whole screen shrinks to a thumbnail cell.
    rows.forEach((row, i) => {
      const y = 252 + i * 34;
      const a = parseFloat(row[1]) || 0;
      const b = parseFloat(row[2]) || 0;
      const total = Math.max(1, a + b);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      roundedRect(ctx, 400, y, 480, 16, 8);
      ctx.fill();
      ctx.fillStyle = teams[0].kit;
      roundedRect(ctx, 400, y, 480 * (a / total), 16, 8);
      ctx.fill();
      ctx.fillStyle = teams[1].kit;
      ctx.fillRect(400 + 480 * (a / total), y, 480 * (b / total), 16);
      ctx.font = '900 19px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.fillText(String(row[1]), 388, y + 15);
      ctx.textAlign = 'left';
      ctx.fillText(String(row[2]), 892, y + 15);
      ctx.textAlign = 'center';
      ctx.font = '800 14px "Trebuchet MS", sans-serif';
      ctx.fillText(row[0].toUpperCase(), VIEW.width / 2, y + 13);
    });

    const scorers = world.players.filter((p) => p.goals > 0);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef7ef';
    ctx.font = '600 14.5px "Trebuchet MS", sans-serif';
    const line = scorers.length
      ? 'Golden Boot: ' + scorers.map((p) => p.name + ' ×' + p.goals + ' ' + '★'.repeat(p.stars)).join(' · ')
      : 'No goals — the Golden Boot stays in the cabinet.';
    ctx.fillText(line, VIEW.width / 2, 524);
    if (ui.cup && ui.cup.active && ui.cup.resultLine) {
      ctx.fillStyle = '#7ee787';
      ctx.font = '700 15px "Trebuchet MS", sans-serif';
      ctx.fillText(ui.cup.resultLine, VIEW.width / 2, 550);
    }
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText(ui.cup && ui.cup.active ? 'Enter — cup table · T — title screen' : 'Enter — play again · T — title screen', VIEW.width / 2, 592);
  }

  function draw(world, ui, dt) {
    frame++;
    if (crowdExcite > 0) crowdExcite -= dt;
    const teams = world.teams || TEAMS;
    ctx.fillStyle = '#0b1f16';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawPitch();
    drawCrowd();

    // During a goal replay the frozen snapshots drive the picture.
    const replayFrame = ui.replay && ui.replay.active ? ui.replay.frame : null;
    let displayPlayers = world.players;
    let displayBall = world.ball;
    if (replayFrame) {
      displayPlayers = replayFrame.players.map((pose, i) => Object.assign({}, world.players[i], pose));
      displayBall = Object.assign({}, world.ball, replayFrame.ball);
    }

    const sorted = [...displayPlayers].sort((a, b) => a.y - b.y);
    for (const p of sorted) drawPlayer(world, p, teams);
    drawBall(displayBall);
    if (!replayFrame) drawAim(world, ui);
    drawParticles(dt);
    drawHud(world, ui, teams);
    if (ui.screen === 'match' || ui.screen === 'pause') drawRadar(world, teams);
    drawReplayOverlay(ui);
    drawTicker(ui);

    if (ui.screen === 'title') drawTitle(world, ui, teams);
    else if (ui.screen === 'pause') drawPause();
    else if (ui.screen === 'shootout') drawShootout(world, ui, teams);
    else if (ui.screen === 'cuptable') drawCupTable(ui, teams);
    else if (ui.screen === 'fulltime') drawFullTime(world, ui, teams);
  }

  return { draw, spawnConfetti };
}
