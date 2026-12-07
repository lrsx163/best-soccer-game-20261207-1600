// Golden Boot entry point: the game loop, screen flow (title, match, pause,
// full time), control mapping for keyboard, mouse and touch, sound triggers,
// deterministic screenshot scenes and the headless selftest autopilot.

import { DIFFICULTY, MATCH_LENGTHS, PITCH, TEAMS } from './config.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, screenToWorld, worldToScreen } from './render.js';

const canvas = document.getElementById('pitch');
const fallback = document.getElementById('fallback');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotMode = params.get('shot');
const selftestMode = params.get('selftest') === '1';

const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);

const difficultyKeys = Object.keys(DIFFICULTY);
const ui = {
  screen: 'title',
  menuIndex: 2,
  difficultyIndex: 1,
  lengthIndex: 1,
  difficultyLabel: DIFFICULTY.pro.label,
  lengthLabel: MATCH_LENGTHS[1].label,
  aimAngle: null,
  muted: false,
};

let world = newWorld();

function newWorld() {
  return createWorld(seed, {
    difficulty: DIFFICULTY[difficultyKeys[ui.difficultyIndex]],
    halfSeconds: MATCH_LENGTHS[ui.lengthIndex].halfSeconds,
  });
}

function startMatch() {
  world = newWorld();
  ui.screen = 'match';
  audio.unlock();
  audio.whistle(false);
}

function handleAudioEvents() {
  for (const ev of world.events) {
    if (ev.type === 'pass') audio.pass();
    else if (ev.type === 'shoot') audio.kick(ev.power || 0.5);
    else if (ev.type === 'tackle') audio.tackle();
    else if (ev.type === 'bounce') audio.bounce();
    else if (ev.type === 'post') audio.post();
    else if (ev.type === 'foul' || ev.type === 'restart') audio.whistle(false);
    else if (ev.type === 'whistle') audio.whistle(false);
    else if (ev.type === 'halftime') audio.whistle(true);
    else if (ev.type === 'fulltime') audio.whistle(true);
    else if (ev.type === 'goal') {
      audio.goalCheer();
      if (ev.team === 1) audio.groan();
      const colors = [TEAMS[ev.team].kit, '#ffd94d', '#ffffff', TEAMS[ev.team].kitDark];
      renderer.spawnConfetti(ev.x, ev.y, colors);
      audio.star();
    } else if (ev.type === 'save') {
      audio.kick(0.25);
    } else if (ev.type === 'surge' && ev.team === 0) {
      audio.star();
    }
  }
  world.events.length = 0;
  audio.setCrowd(0.04 + Math.max(world.hype[0], world.hype[1]) * 0.0012);
}

function buildControl() {
  const state = input.poll();
  const p = world.controlled;
  let aimAngle = null;
  if (p && state.aimX !== null) {
    const mouse = screenToWorld(state.aimX, state.aimY);
    aimAngle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
  } else if (Math.hypot(state.moveX, state.moveY) > 0.12) {
    aimAngle = Math.atan2(state.moveY, state.moveX);
  } else if (p) {
    aimAngle = p.facing;
  }
  ui.aimAngle = aimAngle;
  return {
    moveX: state.moveX,
    moveY: state.moveY,
    sprint: state.sprint,
    aimAngle,
    passPressed: input.anyPressed('KeyX', 'MousePass') || input.touchWasPressed('TouchPass'),
    shootHeld: input.held('Space') || state.mouseDown || input.touchHeld.shoot,
    shootPressed: input.anyPressed('Space', 'MouseShoot') || input.touchWasPressed('TouchShoot'),
    tacklePressed: input.anyPressed('KeyC', 'KeyZ') || input.touchWasPressed('TouchTackle'),
    switchPressed: input.anyPressed('KeyQ', 'Tab'),
  };
}

function updateMenu() {
  if (input.anyPressed('ArrowUp', 'KeyW')) {
    ui.menuIndex = (ui.menuIndex + 2) % 3;
    audio.uiClick();
  }
  if (input.anyPressed('ArrowDown', 'KeyS')) {
    ui.menuIndex = (ui.menuIndex + 1) % 3;
    audio.uiClick();
  }
  if (input.anyPressed('ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD')) {
    const dir = input.anyPressed('ArrowRight', 'KeyD') ? 1 : -1;
    if (ui.menuIndex === 0) {
      ui.difficultyIndex = (ui.difficultyIndex + dir + difficultyKeys.length) % difficultyKeys.length;
      ui.difficultyLabel = DIFFICULTY[difficultyKeys[ui.difficultyIndex]].label;
    } else if (ui.menuIndex === 1) {
      ui.lengthIndex = (ui.lengthIndex + dir + MATCH_LENGTHS.length) % MATCH_LENGTHS.length;
      ui.lengthLabel = MATCH_LENGTHS[ui.lengthIndex].label;
    }
    audio.uiClick();
  }
  if (input.anyPressed('Enter', 'Space')) {
    if (ui.menuIndex === 2 || input.anyPressed('Enter')) startMatch();
  }
  if (input.anyPressed('MouseShoot')) {
    const state = input.state;
    if (state.aimY !== null && state.aimY > 340 && state.aimY < 430) startMatch();
  }
}

function updateMatch(dt) {
  if (input.anyPressed('KeyP', 'Escape')) {
    ui.screen = 'pause';
    audio.uiClick();
    return;
  }
  if (input.anyPressed('KeyM')) {
    ui.muted = !ui.muted;
    audio.setMuted(ui.muted);
  }
  const control = buildControl();
  world.update(dt / 2, control);
  world.update(dt / 2, control);
  handleAudioEvents();
  if (world.finished) ui.screen = 'fulltime';
}

function updatePause() {
  if (input.anyPressed('KeyP', 'Escape', 'Enter')) {
    ui.screen = 'match';
    audio.uiClick();
  } else if (input.anyPressed('KeyR')) {
    startMatch();
  } else if (input.anyPressed('KeyT')) {
    world = newWorld();
    ui.screen = 'title';
  }
}

function updateFullTime() {
  if (input.anyPressed('Enter', 'Space')) startMatch();
  else if (input.anyPressed('KeyT')) {
    world = newWorld();
    ui.screen = 'title';
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
  last = now;
  if (shotMode) {
    // Screenshot scenes hold their staged moment; particles still animate.
    renderer.draw(world, ui, 1 / 60);
    requestAnimationFrame(frame);
    return;
  }
  if (ui.screen === 'title') updateMenu();
  else if (ui.screen === 'match') updateMatch(dt);
  else if (ui.screen === 'pause') updatePause();
  else if (ui.screen === 'fulltime') updateFullTime();
  renderer.draw(world, ui, dt);
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- deterministic screenshot scenes -------------------------------------

function stagePlayScene() {
  startMatch();
  world.phase = 'play';
  world.clock = world.halfSeconds * 0.52;
  const fw = world.players[4];
  const mf = world.players[3];
  const lm = world.players[2];
  fw.x = 79;
  fw.y = 25;
  fw.facing = Math.atan2(PITCH.width / 2 - 25, PITCH.length - 79);
  mf.x = 66;
  mf.y = 43;
  lm.x = 60;
  lm.y = 15;
  world.players[1].x = 36;
  world.players[1].y = 33;
  world.players[0].x = 3;
  world.players[0].y = 31;
  world.players[9].x = 86;
  world.players[9].y = 39;
  world.players[8].x = 73;
  world.players[8].y = 17;
  world.players[7].x = 68;
  world.players[7].y = 47;
  world.players[6].x = 88;
  world.players[6].y = 30;
  world.players[5].x = 97;
  world.players[5].y = 29;
  fw.stars = 1;
  world.giveBall(fw);
  world.controlled = fw;
  world.charging = true;
  world.charge = 0.7;
  ui.aimAngle = Math.atan2(PITCH.width / 2 - 3.5 - fw.y, PITCH.length - fw.x);
  world.hype[0] = 68;
  world.hype[1] = 30;
  world.score = [1, 1];
  world.banner('Kito drives at goal — hold to charge the shot!', 99);
  for (let i = 0; i < 16; i++) {
    world.update(1 / 60, {
      moveX: 0.75,
      moveY: 0.2,
      sprint: false,
      aimAngle: ui.aimAngle,
      passPressed: false,
      shootHeld: true,
      shootPressed: false,
      tacklePressed: false,
      switchPressed: false,
    });
  }
  world.charge = 0.7;
  world.charging = true;
}

function stageGoalScene() {
  startMatch();
  world.phase = 'goal';
  world.phaseT = 2.2;
  world.clock = world.halfSeconds * 0.52;
  world.score = [2, 1];
  const fw = world.players[4];
  fw.x = 88;
  fw.y = 28;
  fw.goals = 2;
  fw.stars = 2;
  fw.celebrateT = 2;
  fw.facing = Math.PI;
  world.players[3].x = 82;
  world.players[3].y = 36;
  world.players[2].x = 76;
  world.players[2].y = 20;
  world.players[9].x = 90;
  world.players[9].y = 38;
  world.players[6].x = 86;
  world.players[6].y = 30;
  world.players[5].x = 96;
  world.players[5].y = 36;
  world.players[5].diveT = 0.3;
  world.ball.owner = null;
  world.ball.x = PITCH.length + 1.2;
  world.ball.y = PITCH.width / 2 - 2;
  world.ball.z = 0.4;
  world.ball.vx = 2;
  world.ball.vy = 0;
  world.lastGoal = { team: 0, scorer: fw, minute: 68 };
  world.hype[0] = 96;
  world.banner('GOAL! Portside Athletic — Kito ★★', 99);
  renderer.spawnConfetti(PITCH.length, PITCH.width / 2, [TEAMS[0].kit, '#ffd94d', '#ffffff']);
  for (let i = 0; i < 10; i++) renderer.draw(world, ui, 1 / 60);
}

function stageEndScene() {
  startMatch();
  world.phase = 'fulltime';
  world.finished = true;
  world.half = 2;
  world.clock = world.halfSeconds;
  world.score = [3, 2];
  world.winnerText = 'Portside Athletic win the Portside Street League';
  world.stats[0] = { shots: 9, onTarget: 6, passes: 41, tackles: 7, fouls: 2, possession: 132 };
  world.stats[1] = { shots: 7, onTarget: 4, passes: 33, tackles: 9, fouls: 3, possession: 108 };
  world.players[4].goals = 2;
  world.players[4].stars = 2;
  world.players[3].goals = 1;
  world.players[3].stars = 1;
  world.players[9].goals = 2;
  world.players[9].stars = 2;
  ui.screen = 'fulltime';
}

function applyShotScene() {
  if (shotMode === 'play') stagePlayScene();
  else if (shotMode === 'goal') stageGoalScene();
  else if (shotMode === 'end') stageEndScene();
  else if (shotMode === 'title') {
    ui.screen = 'title';
  }
}

// ---- headless selftest ----------------------------------------------------

function autopilotControl() {
  const b = world.ball;
  const p = world.controlled;
  if (!p) return { moveX: 0, moveY: 0, sprint: false, aimAngle: 0, passPressed: false, shootHeld: false, shootPressed: false, tacklePressed: false, switchPressed: false };
  const attack = world.attackDir(0);
  const goalX = attack > 0 ? PITCH.length : 0;
  const hasBall = b.owner === p;
  let tx;
  let ty;
  let shootHeld = false;
  let tacklePressed = false;
  let passPressed = false;
  let sprinting = false;
  if (hasBall) {
    tx = goalX;
    ty = PITCH.width / 2;
    const goalDist = Math.abs(goalX - p.x);
    if (goalDist < 24) shootHeld = world.charge < 0.55;
    else if (world.rng.chance(0.01)) passPressed = true;
  } else if (b.owner && b.owner.team === 0) {
    tx = b.x + attack * 8;
    ty = b.y;
  } else {
    tx = b.x;
    ty = b.y;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < 2.2) tacklePressed = true;
    sprinting = d > 7;
  }
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    moveX: dx / len,
    moveY: dy / len,
    sprint: sprinting,
    aimAngle: Math.atan2(PITCH.width / 2 - p.y, goalX - p.x),
    passPressed,
    shootHeld,
    shootPressed: false,
    tacklePressed,
    switchPressed: false,
  };
}

function runSelftest() {
  const results = { checks: [], goals: 0, phases: [], fulltime: false, errors: [] };
  try {
    ui.lengthIndex = 0;
    world = createWorld(11, { difficulty: DIFFICULTY.pro, halfSeconds: 14 });
    ui.screen = 'match';

    // Check 1: a close-range shot at the far corner scores and kickoff resets.
    let sawGoal = false;
    let sawKickoffAfterGoal = false;
    for (let attempt = 0; attempt < 6 && !sawGoal; attempt++) {
      world.phase = 'play';
      const fw = world.players[4];
      fw.x = 90;
      fw.y = PITCH.width / 2 + 3;
      fw.facing = 0;
      world.players[5].x = 97.5;
      world.players[5].y = PITCH.width / 2 + 2;
      world.giveBall(fw);
      const cornerAim = Math.atan2(PITCH.width / 2 - 4.2 - fw.y, PITCH.length - fw.x);
      world.doShoot(fw, cornerAim, 0.82);
      for (let i = 0; i < 400; i++) {
        world.update(1 / 60, autopilotControl());
        if (world.phase === 'goal') sawGoal = true;
        if (sawGoal && world.phase === 'kickoff') sawKickoffAfterGoal = true;
        if (sawKickoffAfterGoal) break;
        if (!sawGoal && world.phase === 'play' && world.ball.owner) break;
      }
    }
    results.checks.push({ name: 'goal scored', pass: sawGoal && world.score[0] >= 1 });
    results.checks.push({ name: 'kickoff resets after goal', pass: sawKickoffAfterGoal });

    // Check 2: out of bounds produces a restart, not a stuck ball.
    world.phase = 'play';
    world.ball.owner = null;
    world.ball.x = 50;
    world.ball.y = -1;
    world.ball.vx = 0;
    world.ball.vy = -3;
    world.ball.lastTouch = world.players[9];
    let sawRestart = false;
    for (let i = 0; i < 300; i++) {
      world.update(1 / 60, autopilotControl());
      if (world.phase === 'restart') sawRestart = true;
      if (sawRestart && world.phase === 'play') break;
    }
    results.checks.push({ name: 'throw-in restart resumes play', pass: sawRestart });

    // Check 3: a full autopilot match reaches full time with AI shots.
    world = createWorld(23, { difficulty: DIFFICULTY.pro, halfSeconds: 45 });
    const seen = new Set();
    for (let i = 0; i < 60 * 160 && !world.finished; i++) {
      world.update(1 / 60, autopilotControl());
      seen.add(world.phase);
    }
    results.phases = [...seen];
    results.goals = world.score[0] + world.score[1];
    results.fulltime = world.finished;
    results.score = world.score;
    results.stats = world.stats;
    results.checks.push({ name: 'full-time screen reachable', pass: world.finished });
    results.checks.push({ name: 'AI shoots', pass: world.stats[1].shots > 0 });
    results.checks.push({ name: 'passes happen', pass: world.stats[0].passes + world.stats[1].passes > 0 });
    ui.screen = 'fulltime';
  } catch (err) {
    results.errors.push(String(err && err.message ? err.message : err));
  }
  results.pass = results.checks.every((c) => c.pass) && results.errors.length === 0;
  window.__selftest = results;
  document.title = 'SELFTEST ' + (results.pass ? 'PASS' : 'FAIL');
  if (fallback) {
    fallback.textContent = 'SELFTEST ' + JSON.stringify(results);
    fallback.style.fontSize = '11px';
    fallback.style.maxWidth = '90vw';
  }
}

window.addEventListener('error', (event) => {
  if (window.__selftest) window.__selftest.errors.push(String(event.message));
});

if (fallback) {
  if (selftestMode) {
    fallback.textContent = 'Golden Boot — Portside Street League. Keyboard, mouse and touch supported.';
  } else {
    fallback.style.display = 'none';
  }
}
if (shotMode) applyShotScene();
if (selftestMode) runSelftest();
requestAnimationFrame(frame);
