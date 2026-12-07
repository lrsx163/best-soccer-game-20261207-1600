// Golden Boot renderer: the striped pitch with full markings and goals, kit-wearing
// players with run animation, the ball with height and shadow, crowd stands that
// bounce on a goal, confetti, the scoreboard and clock HUD, and every screen.

import { PITCH, TEAMS, VIEW } from './config.js';
import { clamp } from './random.js';

const HUD_H = 64;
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

  function drawPlayer(world, p) {
    const team = TEAMS[p.team];
    const s = worldToScreen(p.x, p.y);
    const speed = Math.hypot(p.vx, p.vy);
    const bob = Math.sin(p.runPhase * 2) * Math.min(2.2, speed * 0.28);
    const down = p.downT > 0;
    const sliding = p.slideT > 0;
    const diving = p.diveT > 0;

    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(s.x + 3, s.y + 9, down || sliding ? 13 : 8.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(s.x, s.y + bob * 0.4);
    ctx.rotate(p.facing + Math.PI / 2);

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
      // Extended leg slide / keeper dive.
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
        ctx.fillStyle = '#f0b428';
        ctx.beginPath();
        ctx.arc(-8, -12, 3, 0, Math.PI * 2);
        ctx.arc(8, -12, 3, 0, Math.PI * 2);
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
      ctx.font = '700 8px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(p.number), s.x, s.y - 3 + bob * 0.4);
    }

    // Stars earned with goals.
    if (p.stars > 0) {
      ctx.fillStyle = '#ffd94d';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★'.repeat(p.stars), s.x, s.y - 24);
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
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(s.x - 12, s.y + 15, 24, 4);
      ctx.fillStyle = p.stamina > 0.3 ? '#7ee787' : '#ff7b72';
      ctx.fillRect(s.x - 12, s.y + 15, 24 * clamp(p.stamina, 0, 1), 4);
    }

    // Ball carrier ring for the opponent.
    if (world.ball.owner === p && p.team === 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 8, 12, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBall(world) {
    const b = world.ball;
    const s = worldToScreen(b.x, b.y);
    const lift = b.z * SCALE * 0.55;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(s.x + 2, s.y + 3, 5.5 - Math.min(2, b.z * 0.4), 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const r = 4.6 + Math.min(2.4, b.z * 0.5);
    const grad = ctx.createRadialGradient(s.x - 1.5, s.y - lift - 1.5, 1, s.x, s.y - lift, r + 1);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#cfd8dc');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y - lift, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#263238';
    const spin = b.spin + frame * 0.02 * Math.hypot(b.vx, b.vy);
    for (let i = 0; i < 3; i++) {
      const ang = spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(ang) * r * 0.55, s.y - lift + Math.sin(ang) * r * 0.55, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawAim(world, ui) {
    const p = world.controlled;
    if (!p || world.ball.owner !== p) return;
    if (ui.aimAngle === null || ui.aimAngle === undefined) return;
    const s = worldToScreen(p.x, p.y);
    const len = 34 + world.charge * 66;
    const ex = s.x + Math.cos(ui.aimAngle) * len;
    const ey = s.y + Math.sin(ui.aimAngle) * len;
    ctx.strokeStyle = world.charging ? '#ffd94d' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = world.charging ? 3.4 : 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = world.charging ? '#ffd94d' : 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.4, 0, Math.PI * 2);
    ctx.fill();
    if (world.charging) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(s.x - 22, s.y - 38, 44, 7);
      const grad = ctx.createLinearGradient(s.x - 22, 0, s.x + 22, 0);
      grad.addColorStop(0, '#7ee787');
      grad.addColorStop(0.65, '#ffd94d');
      grad.addColorStop(1, '#ff7b72');
      ctx.fillStyle = grad;
      ctx.fillRect(s.x - 22, s.y - 38, 44 * world.charge, 7);
    }
  }

  function drawHud(world, ui) {
    ctx.fillStyle = 'rgba(6,22,14,0.92)';
    ctx.fillRect(0, 0, VIEW.width, HUD_H);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, HUD_H - 2, VIEW.width, 2);

    // Scoreboard.
    const cx = VIEW.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = TEAMS[0].kit;
    roundedRect(ctx, cx - 210, 10, 120, 30, 7);
    ctx.fill();
    ctx.fillStyle = TEAMS[1].kit;
    roundedRect(ctx, cx + 90, 10, 120, 30, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText(TEAMS[0].short, cx - 150, 31);
    ctx.fillText(TEAMS[1].short, cx + 150, 31);
    ctx.font = '900 26px "Trebuchet MS", sans-serif';
    ctx.fillText(world.score[0] + ' : ' + world.score[1], cx, 34);
    ctx.font = '700 15px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(world.clockText() + '  ·  ' + (world.half === 1 ? '1st half' : '2nd half'), cx, 56);

    // Team names.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#eef7ef';
    ctx.font = '700 15px "Trebuchet MS", sans-serif';
    ctx.fillText(TEAMS[0].name, cx - 224, 30);
    ctx.textAlign = 'left';
    ctx.fillText(TEAMS[1].name, cx + 224, 30);

    // Crowd hype meters.
    for (const t of [0, 1]) {
      const x = t === 0 ? 24 : VIEW.width - 224;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      roundedRect(ctx, x, 14, 200, 12, 6);
      ctx.fill();
      ctx.fillStyle = world.surgeT[t] > 0 ? '#ffd94d' : TEAMS[t].kit;
      roundedRect(ctx, x, 14, 200 * clamp(world.hype[t] / 100, 0, 1), 12, 6);
      ctx.fill();
      ctx.fillStyle = '#eef7ef';
      ctx.font = '700 11px "Trebuchet MS", sans-serif';
      ctx.textAlign = t === 0 ? 'left' : 'right';
      ctx.fillText(world.surgeT[t] > 0 ? 'CROWD SURGE!' : 'Crowd hype', t === 0 ? x : x + 200, 40);
    }

    // Controlled player card.
    const p = world.controlled;
    if (p) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#eef7ef';
      ctx.font = '700 13px "Trebuchet MS", sans-serif';
      ctx.fillText('#' + p.number + ' ' + p.name + ' (' + p.role + ')', 24, 56);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(238,247,239,0.75)';
    ctx.font = '600 12px "Trebuchet MS", sans-serif';
    ctx.fillText(ui.muted ? 'M: sound off' : 'M: sound on · P: pause', VIEW.width - 24, 56);

    // Banner.
    if (world.bannerT > 0 && world.banner) {
      const alpha = clamp(world.bannerT / 0.4, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(6,22,14,0.78)';
      roundedRect(ctx, cx - 320, 120, 640, 54, 12);
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.font = '900 26px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(world.banner, cx, 156);
      ctx.globalAlpha = 1;
    }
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
    ctx.fillStyle = 'rgba(6,22,14,0.9)';
    roundedRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,77,0.5)';
    ctx.lineWidth = 2;
    roundedRect(ctx, x, y, w, h, 16);
    ctx.stroke();
  }

  function drawTitle(world, ui) {
    ctx.fillStyle = 'rgba(4,16,10,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(240, 86, 800, 548);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 64px "Trebuchet MS", sans-serif';
    ctx.fillText('GOLDEN BOOT', VIEW.width / 2, 168);
    ctx.fillStyle = '#eef7ef';
    ctx.font = '700 21px "Trebuchet MS", sans-serif';
    ctx.fillText('Portside Street League — five-a-side soccer', VIEW.width / 2, 200);
    ctx.font = '600 15px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(238,247,239,0.85)';
    ctx.fillText('Score goals to earn stars. Three stars and a player is ON FIRE: faster, harder shots.', VIEW.width / 2, 228);
    ctx.fillText('Build crowd hype with passes and shots — a full meter triggers a sprint surge.', VIEW.width / 2, 250);

    // Menu.
    const rows = [
      ['Difficulty', ui.difficultyLabel],
      ['Match length', ui.lengthLabel],
      ['Kick off', '▶'],
    ];
    rows.forEach((row, i) => {
      const y = 302 + i * 52;
      const selected = ui.menuIndex === i;
      if (selected) {
        ctx.fillStyle = 'rgba(255,217,77,0.18)';
        roundedRect(ctx, 440, y - 30, 400, 42, 10);
        ctx.fill();
      }
      ctx.fillStyle = selected ? '#ffd94d' : '#eef7ef';
      ctx.font = '800 20px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row[0], 470, y);
      ctx.textAlign = 'right';
      ctx.fillText(row[1], 810, y);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(238,247,239,0.8)';
    ctx.font = '600 14px "Trebuchet MS", sans-serif';
    ctx.fillText('↑↓ choose · ←→ change · Enter kick off', VIEW.width / 2, 486);
    ctx.fillText('Move WASD / arrows · Mouse aims · Hold Space or mouse to charge a shot · X pass · Shift sprint', VIEW.width / 2, 512);
    ctx.fillText('C tackle · Shift+C slide tackle · Q switch player · P pause · Touch stick and buttons on mobile', VIEW.width / 2, 536);
    ctx.fillStyle = '#0fb5a8';
    ctx.font = '800 16px "Trebuchet MS", sans-serif';
    ctx.fillText(TEAMS[0].name + '  vs  ' + TEAMS[1].name, VIEW.width / 2, 584);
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

  function drawFullTime(world) {
    ctx.fillStyle = 'rgba(4,16,10,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(290, 96, 700, 528);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '900 42px "Trebuchet MS", sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 162);
    ctx.fillStyle = '#eef7ef';
    ctx.font = '900 54px "Trebuchet MS", sans-serif';
    ctx.fillText(TEAMS[0].short + ' ' + world.score[0] + ' : ' + world.score[1] + ' ' + TEAMS[1].short, VIEW.width / 2, 222);
    ctx.font = '700 18px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(world.winnerText, VIEW.width / 2, 254);

    const totalPoss = Math.max(1, world.stats[0].possession + world.stats[1].possession);
    const poss0 = Math.round((world.stats[0].possession / totalPoss) * 100);
    const rows = [
      ['Shots', world.stats[0].shots, world.stats[1].shots],
      ['On target', world.stats[0].onTarget, world.stats[1].onTarget],
      ['Passes', world.stats[0].passes, world.stats[1].passes],
      ['Tackles won', world.stats[0].tackles, world.stats[1].tackles],
      ['Fouls', world.stats[0].fouls, world.stats[1].fouls],
      ['Possession', poss0 + '%', 100 - poss0 + '%'],
    ];
    rows.forEach((row, i) => {
      const y = 306 + i * 34;
      ctx.font = '800 18px "Trebuchet MS", sans-serif';
      ctx.fillStyle = TEAMS[0].kit;
      ctx.textAlign = 'right';
      ctx.fillText(String(row[1]), 520, y);
      ctx.fillStyle = '#eef7ef';
      ctx.textAlign = 'center';
      ctx.font = '600 16px "Trebuchet MS", sans-serif';
      ctx.fillText(row[0], VIEW.width / 2, y);
      ctx.fillStyle = TEAMS[1].kit;
      ctx.textAlign = 'left';
      ctx.font = '800 18px "Trebuchet MS", sans-serif';
      ctx.fillText(String(row[2]), 760, y);
    });

    // Possession bar.
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillRect(440, 522, 400 * (poss0 / 100), 12);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillRect(440 + 400 * (poss0 / 100), 522, 400 * (1 - poss0 / 100), 12);

    const scorers = world.players.filter((p) => p.goals > 0);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef7ef';
    ctx.font = '600 15px "Trebuchet MS", sans-serif';
    const line = scorers.length
      ? 'Golden Boot: ' + scorers.map((p) => p.name + ' ×' + p.goals + ' ' + '★'.repeat(p.stars)).join(' · ')
      : 'No goals — the Golden Boot stays in the cabinet.';
    ctx.fillText(line, VIEW.width / 2, 566);
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText('Enter — play again · T — title screen', VIEW.width / 2, 600);
  }

  function draw(world, ui, dt) {
    frame++;
    if (crowdExcite > 0) crowdExcite -= dt;
    ctx.fillStyle = '#0b1f16';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawPitch();
    drawCrowd();

    const sorted = [...world.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) drawPlayer(world, p);
    drawBall(world);
    drawAim(world, ui);
    drawParticles(dt);
    drawHud(world, ui);

    if (ui.screen === 'title') drawTitle(world, ui);
    else if (ui.screen === 'pause') drawPause();
    else if (ui.screen === 'fulltime') drawFullTime(world);
  }

  return { draw, spawnConfetti };
}
