// Golden Boot entry point: the game loop, screen flow (title, match, pause,
// penalty shootout, cup table, full time), the Portside Cup tournament,
// live commentary, goal replays, control mapping for keyboard, mouse and
// touch, sound triggers, deterministic screenshot scenes and the headless
// selftest autopilot.

import { CUP, DIFFICULTY, MATCH_LENGTHS, MODES, OPPONENTS, PITCH, TEAMS } from './config.js';
import { createStaminaSystem } from './stamina.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, screenToWorld } from './render.js';
import { createCommentary } from './commentary.js';
import { createShootout } from './shootout.js';
import { clamp, makeRng } from './random.js';

function bootGoldenBoot() {
  const canvas = document.getElementById('pitch');
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') || 7);
  return {
    canvas,
    fallback: document.getElementById('fallback'),
    seed,
    shotMode: params.get('shot'),
    selftestMode: params.get('selftest') === '1',
    input: createInput(canvas),
    audio: createAudio(),
    renderer: createRenderer(canvas),
    commentary: createCommentary(makeRng(seed * 31 + 5)),
    staminaSystem: createStaminaSystem(),
  };
}

function createMatchFlow() {
  return {
    screen: 'title',
    menuIndex: 3,
    modeIndex: 1,
    difficultyIndex: 1,
    lengthIndex: 1,
  };
}

const boot = bootGoldenBoot();
const canvas = boot.canvas;
const fallback = boot.fallback;
const seed = boot.seed;
const shotMode = boot.shotMode;
const selftestMode = boot.selftestMode;
const input = boot.input;
const audio = boot.audio;
const renderer = boot.renderer;
const commentary = boot.commentary;

const difficultyKeys = Object.keys(DIFFICULTY);
const flow = createMatchFlow();
const ui = {
  screen: flow.screen,
  menuIndex: flow.menuIndex,
  modeIndex: flow.modeIndex,
  difficultyIndex: flow.difficultyIndex,
  lengthIndex: flow.lengthIndex,
  modeLabel: MODES[1].label,
  difficultyLabel: DIFFICULTY.pro.label,
  lengthLabel: MATCH_LENGTHS[1].label,
  aimAngle: null,
  muted: false,
  commentary: [],
  replay: { active: false, frame: null, progress: 0, label: '' },
  shootout: null,
  shootoutText: '',
  cup: { active: false, matchIndex: 0, matchLabel: '', table: [], nextLabel: '', resultLine: '', championText: '' },
  cupBlurb: '',
};

// ---- Portside Cup state ---------------------------------------------------

const cupState = {
  table: [],
  recorded: false,
  rng: makeRng(seed * 77 + 3),
};

function freshCupTable() {
  const row = (name, short) => ({ name, short, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0 });
  return [
    row(TEAMS[0].name, TEAMS[0].short),
    ...OPPONENTS.map((o) => row(o.name, o.short)),
  ];
}

function applyCupResult(table, homeShort, awayShort, homeScore, awayScore, shootoutWinnerShort) {
  const home = table.find((r) => r.short === homeShort);
  const away = table.find((r) => r.short === awayShort);
  if (!home || !away) return;
  home.played++;
  away.played++;
  home.gf += homeScore;
  home.ga += awayScore;
  away.gf += awayScore;
  away.ga += homeScore;
  if (homeScore > awayScore) {
    home.won++;
    away.lost++;
    home.points += CUP.winPoints;
  } else if (awayScore > homeScore) {
    away.won++;
    home.lost++;
    away.points += CUP.winPoints;
  } else {
    home.drawn++;
    away.drawn++;
    home.points += CUP.drawPoints;
    away.points += CUP.drawPoints;
    if (shootoutWinnerShort === homeShort) home.points += CUP.shootoutBonus;
    if (shootoutWinnerShort === awayShort) away.points += CUP.shootoutBonus;
  }
  for (const r of table) r.gd = r.gf - r.ga;
}

function sortedCupTable(table) {
  return [...table].sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name));
}

function simulateOtherFixture(matchIndex) {
  // The two cup sides not facing Portside this round play each other.
  const others = OPPONENTS.filter((_, i) => i !== matchIndex);
  if (others.length < 2) return;
  const goals = () => {
    const r = cupState.rng.next();
    return r < 0.32 ? 0 : r < 0.62 ? 1 : r < 0.84 ? 2 : 3;
  };
  applyCupResult(cupState.table, others[0].short, others[1].short, goals(), goals(), null);
}

function refreshCupUi() {
  ui.cup.table = sortedCupTable(cupState.table);
  ui.cup.matchLabel = 'Match ' + (ui.cup.matchIndex + 1) + ' of ' + CUP.matches;
  const next = OPPONENTS[ui.cup.matchIndex + 1];
  if (ui.cup.matchIndex + 1 >= CUP.matches) {
    const top = ui.cup.table[0];
    ui.cup.championText = top
      ? (top.short === TEAMS[0].short ? '🏆 ' + top.name + ' lift the Portside Cup!' : top.name + ' lift the Portside Cup')
      : '';
    ui.cup.nextLabel = 'Final table — goal difference breaks ties';
  } else {
    ui.cup.championText = '';
    ui.cup.nextLabel = 'Next: ' + TEAMS[0].name + ' vs ' + next.name + ' — ' + next.blurb;
  }
}

// ---- match lifecycle --------------------------------------------------------

let world = newWorld();
let shootoutCtl = null;
let shootoutResolved = false;
let history = [];
let replayCtl = null;
let passCommentaryCount = 0;

function newWorld() {
  const cupMatch = ui.cup.active ? OPPONENTS[ui.cup.matchIndex] : null;
  return createWorld(seed + (ui.cup.active ? ui.cup.matchIndex * 17 : 0), {
    difficulty: DIFFICULTY[difficultyKeys[ui.difficultyIndex]],
    halfSeconds: MATCH_LENGTHS[ui.lengthIndex].halfSeconds,
    opponent: cupMatch || undefined,
    finalLabel: ui.cup.active ? 'win the cup tie' : 'win the Portside Street League',
  });
}

function startMatch() {
  if (MODES[ui.modeIndex].id === 'cup' && !ui.cup.active) {
    ui.cup.active = true;
    ui.cup.matchIndex = 0;
    cupState.table = freshCupTable();
    cupState.rng = makeRng(seed * 77 + 3);
  }
  if (MODES[ui.modeIndex].id !== 'cup') ui.cup.active = false;
  world = newWorld();
  ui.screen = 'match';
  ui.shootoutText = '';
  ui.cup.resultLine = '';
  shootoutCtl = null;
  ui.shootout = null;
  shootoutResolved = false;
  history = [];
  replayCtl = null;
  ui.replay = { active: false, frame: null, progress: 0, label: '' };
  commentary.clear();
  passCommentaryCount = 0;
  commentary.say('kickoff', 1, { home: world.teams[0].name, away: world.teams[1].name });
  if (ui.cup.active) refreshCupUi();
  audio.unlock();
  audio.whistle(false);
}

function scoreText() {
  return world.teams[0].short + ' ' + world.score[0] + ':' + world.score[1] + ' ' + world.teams[1].short;
}

function handleAudioEvents() {
  for (const ev of world.events) {
    const minute = world.matchMinute();
    if (ev.type === 'pass') {
      audio.pass();
      passCommentaryCount++;
      if (passCommentaryCount % 5 === 0) commentary.say('pass', minute, { name: ev.name });
    } else if (ev.type === 'through') {
      audio.through();
      commentary.say('through', minute, { name: ev.name, target: ev.target });
    } else if (ev.type === 'shoot') {
      audio.kick(ev.power || 0.5);
      if (Math.abs(ev.curl || 0) > 2.2) {
        audio.curl();
        commentary.say('curl', minute, { name: ev.name });
      } else {
        commentary.say('shoot', minute, { name: ev.name });
      }
    } else if (ev.type === 'save') {
      if (ev.caught) {
        audio.kick(0.25);
        commentary.say('saveCatch', minute, { keeper: ev.keeper });
      } else {
        audio.parry();
        commentary.say('saveParry', minute, { keeper: ev.keeper });
      }
    } else if (ev.type === 'steal') {
      commentary.say('steal', minute, { name: ev.name });
    } else if (ev.type === 'tackle') {
      audio.tackle();
    } else if (ev.type === 'bounce') {
      audio.bounce();
    } else if (ev.type === 'post') {
      audio.post();
      commentary.say('post', minute, {});
    } else if (ev.type === 'foul') {
      audio.whistle(false);
      commentary.say('foul', minute, { name: ev.name });
    } else if (ev.type === 'restart') {
      audio.whistle(false);
      if (ev.kind === 'corner') commentary.say('restart', minute, { team: world.teams[ev.team].name });
    } else if (ev.type === 'whistle') {
      audio.whistle(false);
    } else if (ev.type === 'halftime') {
      audio.whistle(true);
      commentary.say('halftime', 45, { score: scoreText() });
    } else if (ev.type === 'fulltime') {
      audio.whistle(true);
      commentary.say('fulltime', 90, { score: scoreText() });
    } else if (ev.type === 'goal') {
      audio.goalCheer();
      if (ev.team === 1) audio.groan();
      const colors = [world.teams[ev.team].kit, '#ffd94d', '#ffffff', world.teams[ev.team].kitDark];
      renderer.spawnConfetti(ev.x, ev.y, colors);
      audio.star();
      commentary.say(ev.curl ? 'goalCurl' : 'goal', minute, { name: ev.name, score: scoreText() });
      startReplay(ev);
    } else if (ev.type === 'surge' && ev.team === 0) {
      audio.star();
      commentary.say('surge', minute, { team: world.teams[0].name });
    }
  }
  world.events.length = 0;
  audio.setCrowd(0.04 + Math.max(world.hype[0], world.hype[1]) * 0.0012 + Math.abs(world.momentum) * 0.0006);
  ui.commentary = commentary.recent(3);
}

// ---- goal replay --------------------------------------------------------------

function startReplay(goalEvent) {
  const frames = history.slice(-170);
  if (frames.length < 12) return;
  replayCtl = {
    frames,
    index: 0,
    delay: 1.0,
    active: false,
    label: 'REPLAY — ' + (goalEvent.name || 'Goal') + ' ' + world.matchMinute() + "'" +
      (goalEvent.curl ? ' · bent into the corner' : '') + ' · ' + scoreText(),
  };
  world.phaseT = Math.max(world.phaseT, 8);
}

function updateReplay(dt) {
  if (!replayCtl) return false;
  if (input.anyPressed('Space', 'Enter')) {
    replayCtl = null;
    ui.replay = { active: false, frame: null, progress: 0, label: '' };
    world.phaseT = Math.min(world.phaseT, 0.8);
    return false;
  }
  if (!replayCtl.active) {
    replayCtl.delay -= dt;
    if (replayCtl.delay <= 0) replayCtl.active = true;
    return false; // celebration still runs on the live world
  }
  // Half-speed playback: advance one recorded frame every other tick.
  replayCtl.tick = (replayCtl.tick || 0) + 1;
  if (replayCtl.tick % 2 === 0) replayCtl.index++;
  const done = replayCtl.index >= replayCtl.frames.length;
  ui.replay = {
    active: !done,
    frame: replayCtl.frames[Math.min(replayCtl.index, replayCtl.frames.length - 1)],
    progress: replayCtl.index / replayCtl.frames.length,
    label: replayCtl.label,
  };
  if (done) {
    replayCtl = null;
    ui.replay = { active: false, frame: null, progress: 0, label: '' };
    world.phaseT = Math.min(world.phaseT, 0.8);
    return false;
  }
  return true; // world frozen while the replay plays
}

// ---- penalty shootout -----------------------------------------------------------

function startShootout() {
  const names = {
    takers: [
      world.players.filter((p) => p.team === 0 && p.role !== 'GK').map((p) => p.name),
      world.players.filter((p) => p.team === 1 && p.role !== 'GK').map((p) => p.name),
    ],
    keepers: [world.players[0].name, world.players[5].name],
  };
  const so = createShootout(makeRng(seed * 131 + world.score[0] * 7 + world.score[1]), world.difficulty, names);
  shootoutCtl = {
    so,
    aimX: 0.55,
    aimY: 0.55,
    power: 0,
    charging: false,
    anim: null,
    diveZone: null,
    diveTimer: 2.4,
    pauseT: 0,
  };
  ui.screen = 'shootout';
  audio.tension();
  syncShootoutUi();
}

function syncShootoutUi() {
  if (!shootoutCtl) {
    ui.shootout = null;
    return;
  }
  const st = shootoutCtl.so.state;
  ui.shootout = {
    active: true,
    state: st,
    aimX: shootoutCtl.aimX,
    aimY: shootoutCtl.aimY,
    power: shootoutCtl.power,
    anim: shootoutCtl.anim,
    diveZone: shootoutCtl.diveZone,
    takerName: shootoutCtl.so.takerName(st.turn),
  };
}

function finishShootout() {
  const st = shootoutCtl.so.state;
  shootoutResolved = true;
  ui.shootoutText = world.teams[st.winner].name + ' win on penalties ' + st.score[0] + ':' + st.score[1] +
    ' after a ' + world.score[0] + ':' + world.score[1] + ' draw';
  world.winnerText = ui.shootoutText;
  recordCupResult(st.winner);
  ui.screen = 'fulltime';
}

function recordCupResult(shootoutWinner) {
  if (!ui.cup.active || cupState.recorded) return;
  cupState.recorded = true;
  const winnerShort = shootoutWinner === undefined || shootoutWinner === null || shootoutWinner < 0
    ? null
    : world.teams[shootoutWinner].short;
  applyCupResult(cupState.table, world.teams[0].short, world.teams[1].short, world.score[0], world.score[1], winnerShort);
  simulateOtherFixture(ui.cup.matchIndex);
  refreshCupUi();
  const mine = ui.cup.table.find((r) => r.short === TEAMS[0].short);
  ui.cup.resultLine = 'Cup: ' + scoreText() + ' — Portside ' + (mine ? mine.points : 0) + ' pts after match ' + (ui.cup.matchIndex + 1);
}

function updateShootout(dt) {
  const ctl = shootoutCtl;
  if (!ctl) return;
  const st = ctl.so.state;
  if (input.anyPressed('KeyM')) {
    ui.muted = !ui.muted;
    audio.setMuted(ui.muted);
  }
  if (ctl.anim) {
    ctl.anim.t += dt / 0.85;
    if (ctl.anim.t >= 1.35) {
      ctl.anim = null;
      ctl.power = 0;
      ctl.diveZone = null;
      ctl.diveTimer = 2.4;
      if (st.finished) {
        finishShootout();
        return;
      }
      audio.tension();
    }
    syncShootoutUi();
    return;
  }
  if (st.finished) {
    finishShootout();
    return;
  }
  const state = input.state;
  if (st.turn === 0) {
    // Aim: mouse over the goal mouth, or arrow keys.
    if (state.aimX !== null) {
      ctl.aimX = clamp(((state.aimX - 390) / 500) * 2 - 1, -1.15, 1.15);
      ctl.aimY = clamp(1 - (state.aimY - 252) / 210, -0.1, 1.15);
    }
    if (input.held('ArrowLeft', 'KeyA')) ctl.aimX = clamp(ctl.aimX - dt * 1.6, -1.15, 1.15);
    if (input.held('ArrowRight', 'KeyD')) ctl.aimX = clamp(ctl.aimX + dt * 1.6, -1.15, 1.15);
    if (input.held('ArrowUp', 'KeyW')) ctl.aimY = clamp(ctl.aimY + dt * 1.4, -0.1, 1.15);
    if (input.held('ArrowDown', 'KeyS')) ctl.aimY = clamp(ctl.aimY - dt * 1.4, -0.1, 1.15);
    const holding = input.held('Space') || state.mouseDown || input.touchHeld.shoot;
    if (holding) {
      ctl.charging = true;
      ctl.power = clamp(ctl.power + dt / 0.8, 0, 1);
    } else if (ctl.charging) {
      ctl.charging = false;
      const result = ctl.so.playerShoot(ctl.aimX, ctl.aimY, Math.max(0.2, ctl.power));
      if (result) {
        audio.kick(0.7);
        ctl.anim = { t: 0, outcome: result.outcome, aimX: result.aimX, aimY: result.aimY, diveZone: result.diveZone };
        if (result.outcome === 'goal') {
          audio.goalCheer();
          commentary.say('shootoutGoal', 90, { name: result.taker });
        } else if (result.outcome === 'save') {
          audio.parry();
          commentary.say('shootoutSave', 90, { keeper: result.keeper });
        } else {
          audio.groan();
          commentary.say('shootoutMiss', 90, { name: result.taker });
        }
        ui.commentary = commentary.recent(3);
      }
    }
  } else {
    // Player keeper: commit a dive zone before the run-up ends.
    ctl.diveTimer -= dt;
    let zone = null;
    if (input.anyPressed('ArrowLeft', 'KeyA')) zone = -1;
    else if (input.anyPressed('ArrowDown', 'KeyS')) zone = 0;
    else if (input.anyPressed('ArrowRight', 'KeyD')) zone = 1;
    else if (input.anyPressed('MouseShoot') && state.aimX !== null) {
      zone = state.aimX < 540 ? -1 : state.aimX > 740 ? 1 : 0;
    }
    if (zone !== null) ctl.diveZone = zone;
    if (ctl.diveZone !== null || ctl.diveTimer <= 0) {
      const result = ctl.so.aiShoot(ctl.diveZone === null ? 0 : ctl.diveZone);
      if (result) {
        audio.kick(0.7);
        ctl.anim = { t: 0, outcome: result.outcome, aimX: result.aimX, aimY: result.aimY, diveZone: result.diveZone };
        if (result.outcome === 'goal') {
          audio.groan();
          commentary.say('shootoutGoal', 90, { name: result.taker });
        } else if (result.outcome === 'save') {
          audio.parry();
          audio.goalCheer();
          commentary.say('shootoutSave', 90, { keeper: result.keeper });
        } else {
          commentary.say('shootoutMiss', 90, { name: result.taker });
        }
        ui.commentary = commentary.recent(3);
      }
    }
  }
  syncShootoutUi();
}

// ---- controls and screens -------------------------------------------------------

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
    pressHeld: state.press,
    curve: state.curve,
    aimAngle,
    passPressed: input.anyPressed('KeyX', 'MousePass') || input.touchWasPressed('TouchPass'),
    throughPressed: input.anyPressed('KeyV') || input.touchWasPressed('TouchThrough'),
    shootHeld: input.held('Space') || state.mouseDown || input.touchHeld.shoot,
    shootPressed: input.anyPressed('Space', 'MouseShoot') || input.touchWasPressed('TouchShoot'),
    tacklePressed: input.anyPressed('KeyC', 'KeyZ') || input.touchWasPressed('TouchTackle'),
    switchPressed: input.anyPressed('KeyQ', 'Tab'),
  };
}

function refreshCupBlurb() {
  ui.cupBlurb = MODES[ui.modeIndex].id === 'cup'
    ? 'Portside Cup: Harbor Rovers → Northfield United → Kingsway City'
    : TEAMS[0].name + '  vs  ' + TEAMS[1].name;
}

function updateMenu() {
  if (input.anyPressed('ArrowUp', 'KeyW')) {
    ui.menuIndex = (ui.menuIndex + 3) % 4;
    audio.uiClick();
  }
  if (input.anyPressed('ArrowDown', 'KeyS')) {
    ui.menuIndex = (ui.menuIndex + 1) % 4;
    audio.uiClick();
  }
  if (input.anyPressed('ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD')) {
    const dir = input.anyPressed('ArrowRight', 'KeyD') ? 1 : -1;
    if (ui.menuIndex === 0) {
      ui.modeIndex = (ui.modeIndex + dir + MODES.length) % MODES.length;
      ui.modeLabel = MODES[ui.modeIndex].label;
      refreshCupBlurb();
    } else if (ui.menuIndex === 1) {
      ui.difficultyIndex = (ui.difficultyIndex + dir + difficultyKeys.length) % difficultyKeys.length;
      ui.difficultyLabel = DIFFICULTY[difficultyKeys[ui.difficultyIndex]].label;
    } else if (ui.menuIndex === 2) {
      ui.lengthIndex = (ui.lengthIndex + dir + MATCH_LENGTHS.length) % MATCH_LENGTHS.length;
      ui.lengthLabel = MATCH_LENGTHS[ui.lengthIndex].label;
    }
    audio.uiClick();
  }
  if (input.anyPressed('Enter', 'Space')) {
    if (ui.menuIndex === 3 || input.anyPressed('Enter')) startMatch();
  }
  if (input.anyPressed('MouseShoot')) {
    const state = input.state;
    if (state.aimY !== null && state.aimY > 372 && state.aimY < 430) startMatch();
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
  const frozen = updateReplay(dt);
  if (!frozen) {
    const control = buildControl();
    world.update(dt / 2, control);
    world.update(dt / 2, control);
    handleAudioEvents();
    // Record replay history at half rate: eight seconds of match.
    if (frameCount % 2 === 0) {
      history.push(world.snapshot());
      if (history.length > 300) history.shift();
    }
  }
  if (world.finished) {
    if (world.score[0] === world.score[1] && !shootoutResolved) {
      startShootout();
    } else {
      recordCupResult(-1);
      ui.screen = 'fulltime';
    }
  }
}

function updatePause() {
  if (input.anyPressed('KeyP', 'Escape', 'Enter')) {
    ui.screen = 'match';
    audio.uiClick();
  } else if (input.anyPressed('KeyR')) {
    cupState.recorded = false;
    startMatch();
  } else if (input.anyPressed('KeyT')) {
    ui.cup.active = false;
    world = newWorld();
    ui.screen = 'title';
  }
}

function updateFullTime() {
  if (input.anyPressed('Enter', 'Space')) {
    if (ui.cup.active) {
      refreshCupUi();
      ui.screen = 'cuptable';
    } else {
      startMatch();
    }
  } else if (input.anyPressed('KeyT')) {
    ui.cup.active = false;
    world = newWorld();
    ui.screen = 'title';
  }
}

function updateCupTable() {
  if (input.anyPressed('Enter', 'Space')) {
    if (ui.cup.matchIndex + 1 >= CUP.matches) {
      // New cup.
      ui.cup.matchIndex = 0;
      cupState.table = freshCupTable();
      cupState.rng = makeRng(seed * 77 + 3);
    } else {
      ui.cup.matchIndex++;
    }
    cupState.recorded = false;
    startMatch();
  } else if (input.anyPressed('KeyT')) {
    ui.cup.active = false;
    world = newWorld();
    ui.screen = 'title';
  }
}

let last = performance.now();
let frameCount = 0;
function runGameLoop(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
  last = now;
  frameCount++;
  if (shotMode) {
    // Screenshot scenes hold their staged moment; particles still animate.
    renderer.draw(world, ui, 1 / 60);
    requestAnimationFrame(runGameLoop);
    return;
  }
  if (ui.screen === 'title') updateMenu();
  else if (ui.screen === 'match') updateMatch(dt);
  else if (ui.screen === 'pause') updatePause();
  else if (ui.screen === 'shootout') updateShootout(dt);
  else if (ui.screen === 'cuptable') updateCupTable();
  else if (ui.screen === 'fulltime') updateFullTime();
  renderer.draw(world, ui, dt);
  input.endFrame();
  requestAnimationFrame(runGameLoop);
}

// ---- deterministic screenshot scenes -------------------------------------

function stagePlayScene() {
  ui.cup.active = true;
  ui.cup.matchIndex = 1;
  cupState.table = freshCupTable();
  applyCupResult(cupState.table, 'POR', 'HAR', 2, 1, null);
  cupState.recorded = false;
  startMatch();
  world.phase = 'play';
  world.clock = world.halfSeconds * 0.52;
  const fw = world.players[4];
  const mf = world.players[3];
  const lm = world.players[2];
  fw.x = 70;
  fw.y = 25;
  fw.facing = Math.atan2(PITCH.width / 2 - 25, PITCH.length - 70);
  mf.x = 58;
  mf.y = 43;
  lm.x = 52;
  lm.y = 15;
  world.players[1].x = 36;
  world.players[1].y = 33;
  world.players[0].x = 3;
  world.players[0].y = 31;
  world.players[9].x = 78;
  world.players[9].y = 39;
  world.players[8].x = 66;
  world.players[8].y = 17;
  world.players[7].x = 62;
  world.players[7].y = 47;
  world.players[6].x = 84;
  world.players[6].y = 30;
  world.players[5].x = 97;
  world.players[5].y = 29;
  fw.stars = 1;
  // Cover moment: a shaped attack in motion — Lena has just released the
  // pass, the ball is travelling to Kito, Ivo supports wide, and a defender
  // steps out to press. Stamina and the Move x3 badge tell the system story.
  mf.x = 60;
  mf.y = 40;
  mf.facing = Math.atan2(fw.y - mf.y, fw.x - mf.x);
  fw.x = 74;
  fw.y = 27;
  fw.facing = Math.atan2(PITCH.width / 2 - fw.y, PITCH.length - fw.x);
  lm.x = 64;
  lm.y = 14;
  lm.facing = 0.4;
  world.players[8].x = 68;
  world.players[8].y = 33;
  world.players[8].facing = Math.atan2(mf.y - 33, mf.x - 68);
  world.players[6].x = 84;
  world.players[6].y = 30;
  world.players[5].x = 97;
  world.players[5].y = 30;
  world.giveBall(mf);
  world.controlled = mf;
  mf.stamina = 0.62;
  fw.stamina = 0.78;
  world.staminaSystem.shapedMove = { team: 0, chain: 4, multiplier: 3, timer: 7 };
  world.ball.owner = null;
  world.ball.passTarget = fw;
  world.ball.lastTouch = mf;
  world.ball.x = 67;
  world.ball.y = 33.5;
  world.ball.z = 0.15;
  world.ball.vx = 13;
  world.ball.vy = -6.5;
  world.ball.vz = 0.6;
  world.ball.spin = 1.8;
  ui.aimAngle = Math.atan2(PITCH.width / 2 - 3.5 - fw.y, PITCH.length - fw.x);
  world.hype[0] = 68;
  world.hype[1] = 30;
  world.momentum = 46;
  world.score = [2, 1];
  world.banner('', 0);
  world.bannerT = 0;
  commentary.say('through', 23, { name: 'Lena', target: 'Kito' });
  commentary.say('curl', 24, { name: 'Kito' });
  ui.commentary = commentary.recent(3);
  refreshCupUi();
  for (let i = 0; i < 6; i++) renderer.draw(world, ui, 1 / 60);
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
  world.players[5].x = 97;
  world.players[5].y = 35;
  world.players[5].diveT = 0.3;
  world.players[5].facing = Math.atan2(29 - 35, 101 - 97);
  world.ball.owner = null;
  world.ball.x = PITCH.length + 0.9;
  world.ball.y = PITCH.width / 2 - 2;
  world.ball.z = 1.7;
  world.ball.vx = 7;
  world.ball.vy = -1.5;
  world.ball.vz = 2.2;
  world.ball.spin = 4.5;
  world.staminaSystem.shapedMove = { team: 0, chain: 4, multiplier: 3, timer: 7 };
  world.lastGoal = { team: 0, scorer: fw, minute: 24, curl: true };
  world.hype[0] = 96;
  world.momentum = 72;
  world.banner('GOAL! Portside Athletic — Kito ★★', 99);
  commentary.say('goalCurl', 24, { name: 'Kito', score: scoreText() });
  ui.commentary = commentary.recent(3);
  ui.replay = {
    active: false,
    frame: world.snapshot(),
    progress: 0.55,
    label: "REPLAY — Kito 24' · bent into the far corner · " + scoreText(),
  };
  renderer.spawnConfetti(PITCH.length, PITCH.width / 2, [world.teams[0].kit, '#ffd94d', '#ffffff']);
  for (let i = 0; i < 10; i++) renderer.draw(world, ui, 1 / 60);
}

function stageEndScene() {
  ui.cup.active = true;
  ui.cup.matchIndex = 2;
  cupState.table = freshCupTable();
  applyCupResult(cupState.table, 'POR', 'HAR', 2, 1, null);
  applyCupResult(cupState.table, 'NOR', 'KIN', 1, 1, 'KIN');
  applyCupResult(cupState.table, 'POR', 'NOR', 1, 1, 'POR');
  applyCupResult(cupState.table, 'HAR', 'KIN', 0, 2, null);
  applyCupResult(cupState.table, 'POR', 'KIN', 2, 2, 'POR');
  applyCupResult(cupState.table, 'HAR', 'NOR', 1, 0, null);
  cupState.recorded = true;
  startMatch();
  // startMatch resets the cup when it is not active; restore the staged cup.
  ui.cup.active = true;
  ui.cup.matchIndex = 2;
  world.phase = 'fulltime';
  world.finished = true;
  world.half = 2;
  world.clock = world.halfSeconds;
  world.score = [2, 2];
  world.winnerText = 'Portside Athletic win on penalties 4:3 after a 2:2 draw';
  ui.shootoutText = world.winnerText;
  world.stats[0] = { shots: 11, onTarget: 7, passes: 48, through: 4, tackles: 8, fouls: 2, saves: 3, possession: 132 };
  world.stats[1] = { shots: 9, onTarget: 5, passes: 39, through: 2, tackles: 9, fouls: 3, saves: 5, possession: 108 };
  world.players[4].goals = 2;
  world.players[4].stars = 2;
  world.players[3].goals = 1;
  world.players[3].stars = 1;
  world.players[9].goals = 2;
  world.players[9].stars = 2;
  refreshCupUi();
  ui.cup.resultLine = 'Cup: POR 2:2 KIN — Portside lift the cup on points';
  commentary.say('shootoutGoal', 90, { name: 'Kito' });
  ui.commentary = commentary.recent(3);
  ui.screen = 'fulltime';
}

function stageShootoutScene() {
  startMatch();
  world.score = [2, 2];
  world.phase = 'fulltime';
  world.finished = true;
  startShootout();
  shootoutCtl.so.playerShoot(0.8, 0.7, 0.6);
  shootoutCtl.so.aiShoot(1);
  shootoutCtl.anim = { t: 0.55, outcome: 'goal', aimX: 0.8, aimY: 0.7, diveZone: -1 };
  syncShootoutUi();
}

function stageCupTableScene() {
  ui.cup.active = true;
  ui.cup.matchIndex = 0;
  cupState.table = freshCupTable();
  applyCupResult(cupState.table, 'POR', 'HAR', 2, 1, null);
  applyCupResult(cupState.table, 'NOR', 'KIN', 1, 2, null);
  cupState.recorded = true;
  startMatch();
  ui.cup.active = true;
  ui.cup.matchIndex = 0;
  refreshCupUi();
  ui.screen = 'cuptable';
}

function applyShotScene() {
  if (shotMode === 'play') stagePlayScene();
  else if (shotMode === 'goal') stageGoalScene();
  else if (shotMode === 'end') stageEndScene();
  else if (shotMode === 'shootout') stageShootoutScene();
  else if (shotMode === 'cuptable') stageCupTableScene();
  else if (shotMode === 'title') {
    ui.screen = 'title';
    ui.modeIndex = 1;
    ui.modeLabel = MODES[1].label;
    refreshCupBlurb();
  }
}

// ---- headless selftest ----------------------------------------------------

function idleControl() {
  return { moveX: 0, moveY: 0, sprint: false, curve: 0, aimAngle: 0, passPressed: false, throughPressed: false, shootHeld: false, shootPressed: false, tacklePressed: false, switchPressed: false };
}

function autopilotControl() {
  const b = world.ball;
  const p = world.controlled;
  if (!p) return idleControl();
  const attack = world.attackDir(0);
  const goalX = attack > 0 ? PITCH.length : 0;
  const hasBall = b.owner === p;
  let tx;
  let ty;
  let shootHeld = false;
  let tacklePressed = false;
  let passPressed = false;
  let throughPressed = false;
  let sprinting = false;
  let curve = 0;
  if (hasBall) {
    tx = goalX;
    ty = PITCH.width / 2;
    const goalDist = Math.abs(goalX - p.x);
    if (goalDist < 24) {
      shootHeld = world.charge < 0.55;
      curve = p.y < PITCH.width / 2 ? 0.6 : -0.6;
    } else if (world.rng.chance(0.008)) throughPressed = true;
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
    curve,
    aimAngle: Math.atan2(PITCH.width / 2 - p.y, goalX - p.x),
    passPressed,
    throughPressed,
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
      world.doShoot(fw, cornerAim, 0.82, 0);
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

    // Check 3: curl bends the ball — spinning flight deviates, straight does not.
    function flightDeviation(spin) {
      const w = createWorld(31, { difficulty: DIFFICULTY.pro, halfSeconds: 60 });
      w.phase = 'play';
      for (const p of w.players) {
        p.x = 4 + p.index;
        p.y = 4 + p.team * 54;
      }
      w.ball.owner = null;
      w.ball.x = 40;
      w.ball.y = PITCH.width / 2;
      w.ball.z = 0.6;
      w.ball.vx = 18;
      w.ball.vy = 0;
      w.ball.vz = 2;
      w.ball.spin = spin;
      w.ball.shotBy = w.players[4];
      for (let i = 0; i < 90; i++) w.update(1 / 60, idleControl());
      return Math.abs(w.ball.y - PITCH.width / 2);
    }
    const bentDev = flightDeviation(6);
    const straightDev = flightDeviation(0);
    results.checks.push({ name: 'curl bends ball flight', pass: bentDev > 1.4 && straightDev < 0.6, bentDev, straightDev });

    // Check 4: the through-ball finds the runner in space.
    {
      const w = createWorld(41, { difficulty: DIFFICULTY.pro, halfSeconds: 60 });
      w.phase = 'play';
      const mf = w.players[3];
      const fw = w.players[4];
      mf.x = 55;
      mf.y = 31;
      mf.facing = 0;
      fw.x = 66;
      fw.y = 28;
      fw.vx = 5;
      w.players[6].x = 72;
      w.players[6].y = 38;
      w.players[5].x = 97;
      w.players[5].y = 31;
      w.giveBall(mf);
      w.doThroughBall(mf, Math.atan2(fw.y - mf.y, fw.x - mf.x));
      let advanced = false;
      for (let i = 0; i < 150; i++) {
        w.update(1 / 60, idleControl());
        if (w.ball.owner === fw || w.ball.x > 70) advanced = true;
        if (advanced && w.ball.owner) break;
      }
      results.checks.push({ name: 'through-ball reaches runner', pass: w.stats[0].through === 1 && advanced });
    }

    // Check 5: a staged shot is resolved by the keeper or the net.
    {
      const w = createWorld(53, { difficulty: DIFFICULTY.pro, halfSeconds: 60 });
      w.phase = 'play';
      const fw = w.players[4];
      fw.x = 86;
      fw.y = 31;
      fw.facing = 0;
      w.players[5].x = 97.5;
      w.players[5].y = 31;
      w.giveBall(fw);
      w.doShoot(fw, 0.05, 0.55, 0.4);
      for (let i = 0; i < 240 && w.phase === 'play' && !w.ball.owner; i++) w.update(1 / 60, idleControl());
      const resolved = w.stats[1].saves > 0 || w.score[0] > 0 || w.phase !== 'play' || !!w.ball.owner;
      results.checks.push({ name: 'keeper resolves staged shot', pass: resolved });
    }

    // Check 6: the shootout always produces a winner.
    {
      const so = createShootout(makeRng(99), DIFFICULTY.pro, {
        takers: [['Kito', 'Lena', 'Ivo', 'Tess'], ['Vasko', 'Odile', 'Rune', 'Sana']],
        keepers: ['Maro', 'Bram'],
      });
      const final = so.playOut({
        shot: () => ({ aimX: 0.8, aimY: 0.7, power: 0.6 }),
        dive: () => 1,
      });
      const kicks = final.kicks[0].length + final.kicks[1].length;
      results.checks.push({ name: 'shootout produces a winner', pass: final.finished && final.winner >= 0 && kicks >= 6, score: final.score });
    }

    // Check 7: cup points — a win is 3, a shootout win after a draw is 2.
    {
      const table = freshCupTable();
      applyCupResult(table, 'POR', 'HAR', 2, 0, null);
      applyCupResult(table, 'POR', 'NOR', 1, 1, 'POR');
      const por = table.find((r) => r.short === 'POR');
      results.checks.push({ name: 'cup points and shootout bonus', pass: por.points === 5 && por.played === 2 && por.gd === 2 });
    }

    // Check 8: commentary turns events into named lines; snapshots freeze play.
    {
      const feed = createCommentary(makeRng(7));
      const line = feed.say('goalCurl', 68, { name: 'Kito', score: 'POR 2:1 NOR' });
      const snap = world.snapshot();
      results.checks.push({
        name: 'commentary and replay snapshot',
        pass: !!line && line.text.includes('Kito') && snap.players.length === 10 && typeof snap.ball.x === 'number',
      });
    }

    // Check 9: a full autopilot match reaches full time with AI shots.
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
    results.checks.push({ name: 'saves tracked', pass: typeof world.stats[0].saves === 'number' && typeof world.stats[1].saves === 'number' });

    // Stamina: sprinting drains, holding shape restores.
    world = createWorld(23, { difficulty: DIFFICULTY.pro, halfSeconds: 60 });
    world.phase = 'play';
    const runner = world.controlled;
    runner.stamina = 0.9;
    for (let i = 0; i < 120; i++) world.update(1 / 60, { ...idleControl(), moveX: 1, sprint: true, aimAngle: 0 });
    const drained = runner.stamina < 0.9;
    runner.stamina = 0.4;
    for (let i = 0; i < 120; i++) world.update(1 / 60, idleControl());
    const recovered = runner.stamina > 0.4;
    results.checks.push({ name: 'stamina drains on sprint and recovers in shape', pass: drained && recovered });

    // Shaped move: two completed passes build Move x2.
    const passer = world.players[3];
    const receiver = world.players[4];
    world.giveBall(passer);
    world.ball.passTarget = receiver;
    world.ball.lastTouch = passer;
    world.giveBall(receiver);
    world.ball.passTarget = passer;
    world.ball.lastTouch = receiver;
    world.giveBall(passer);
    results.checks.push({ name: 'shaped move builds from completed passes', pass: world.staminaSystem.shapedMove.multiplier >= 2 });

    // Team press: holding press sends team-mates at the carrier.
    world.giveBall(world.players[9]);
    const mate = world.players[2];
    const mateBefore = Math.hypot(mate.x - world.ball.x, mate.y - world.ball.y);
    for (let i = 0; i < 60; i++) world.update(1 / 60, { ...idleControl(), pressHeld: true });
    const mateAfter = Math.hypot(mate.x - world.ball.x, mate.y - world.ball.y);
    results.checks.push({ name: 'team press closes the carrier down', pass: world.isTeamPressing() && mateAfter < mateBefore + 4 });
    ui.screen = 'fulltime';
  } catch (err) {
    results.errors.push(String(err && err.message ? err.message : err) + ' ' + String(err && err.stack ? err.stack.split('\n')[1] : ''));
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

refreshCupBlurb();
if (fallback) {
  if (selftestMode) {
    fallback.textContent = 'Golden Boot — Portside Street League, Cup Edition. Keyboard, mouse and touch supported.';
  } else {
    fallback.style.display = 'none';
  }
}
if (shotMode) applyShotScene();
if (selftestMode) runSelftest();
requestAnimationFrame(runGameLoop);
