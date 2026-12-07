// Golden Boot penalty shootout: the decider when a match finishes level.
// Pure logic, no drawing — main.js drives the timing and the renderer paints
// the goal-mouth duel. Best of five each, then sudden death. A shot is an
// aim point inside the goal frame plus a power charge; the keeper commits to
// a dive zone, reading the taker's aim with a probability set by difficulty,
// and a well-placed, well-struck penalty beats even a correct guess.

import { clamp } from './random.js';

export const SHOOTOUT_ROUNDS = 5;

// Zones across the goal mouth: -1 left, 0 centre, 1 right.
export function zoneOf(aimX) {
  if (aimX < -0.34) return -1;
  if (aimX > 0.34) return 1;
  return 0;
}

export function createShootout(rng, difficulty, names) {
  const state = {
    round: 1,            // 1-based kick number per side
    turn: 0,             // 0 = Portside kick next, 1 = opponent kick next
    score: [0, 0],
    kicks: [[], []],     // 'goal' | 'save' | 'miss' per kick taken
    finished: false,
    winner: -1,
    suddenDeath: false,
    last: null,          // { team, outcome, aimX, aimY, diveZone, taker, keeper }
    names: names || { takers: [[], []], keepers: ['Keeper', 'Keeper'] },
  };

  function takerName(team) {
    const list = state.names.takers[team] || [];
    const idx = state.kicks[team].length % Math.max(1, list.length);
    return list[idx] || 'Taker';
  }

  function keeperName(team) {
    return state.names.keepers[team] || 'Keeper';
  }

  // The keeper's dive: reads the aim with probability gkRead, otherwise
  // guesses a zone weighted toward the taker's favourite side so far.
  function keeperDive(aimX, readScale) {
    const read = clamp(difficulty.gkRead * (readScale === undefined ? 1 : readScale), 0, 0.92);
    if (rng.chance(read)) return zoneOf(aimX);
    const guess = rng.next();
    if (guess < 0.42) return -1;
    if (guess < 0.58) return 0;
    return 1;
  }

  function settle(team, outcome, aimX, aimY, diveZone) {
    state.kicks[team].push(outcome);
    if (outcome === 'goal') state.score[team]++;
    state.last = {
      team,
      outcome,
      aimX,
      aimY,
      diveZone,
      taker: takerName(team),
      keeper: keeperName(1 - team),
      round: state.round,
    };
    checkFinished();
    if (!state.finished) {
      if (team === 0) {
        state.turn = 1;
      } else {
        state.turn = 0;
        state.round++;
        if (state.round > SHOOTOUT_ROUNDS) state.suddenDeath = true;
      }
    }
    return state.last;
  }

  function checkFinished() {
    const [a, b] = state.score;
    const takenA = state.kicks[0].length;
    const takenB = state.kicks[1].length;
    if (!state.suddenDeath && state.round <= SHOOTOUT_ROUNDS) {
      const leftA = SHOOTOUT_ROUNDS - takenA;
      const leftB = SHOOTOUT_ROUNDS - takenB;
      if (a > b + leftB) return finish(0);
      if (b > a + leftA) return finish(1);
      if (takenA === SHOOTOUT_ROUNDS && takenB === SHOOTOUT_ROUNDS && a !== b) {
        return finish(a > b ? 0 : 1);
      }
      return;
    }
    // Sudden death: decided when both have kicked in a round and scores differ.
    if (takenA === takenB && a !== b) finish(a > b ? 0 : 1);
  }

  function finish(winner) {
    state.finished = true;
    state.winner = winner;
  }

  // The human taker: aimX -1..1 across the frame, aimY 0..1 height, power 0..1.
  // Power scatters the aim; placement into a corner beats a correct dive.
  function playerShoot(aimX, aimY, power) {
    if (state.finished || state.turn !== 0) return null;
    const scatter = Math.max(0, power - 0.72) * 0.55;
    const finalX = clamp(aimX + rng.range(-scatter, scatter), -1.25, 1.25);
    const finalY = clamp(aimY + rng.range(-scatter * 0.7, scatter * 0.7), -0.2, 1.25);
    const diveZone = keeperDive(finalX, 1);
    let outcome;
    if (Math.abs(finalX) > 1 || finalY > 1 || finalY < 0) {
      outcome = 'miss';
    } else if (diveZone === zoneOf(finalX)) {
      const corner = Math.abs(finalX) > 0.78 && finalY > 0.62;
      const beatsKeeper = corner && power > 0.45 && rng.chance(0.72);
      outcome = beatsKeeper ? 'goal' : 'save';
    } else {
      outcome = 'goal';
    }
    return settle(0, outcome, finalX, finalY, diveZone);
  }

  // The AI taker picks a corner; the human keeper commits a dive zone.
  function aiShoot(playerDiveZone) {
    if (state.finished || state.turn !== 1) return null;
    const side = rng.chance(0.5) ? -1 : 1;
    const aimX = side * rng.range(0.45, 0.92);
    const aimY = rng.range(0.15, 0.9);
    const power = rng.range(0.5, 0.95);
    const error = difficulty.aiShotError * 1.4;
    const finalX = clamp(aimX + rng.range(-error, error), -1.2, 1.2);
    const finalY = clamp(aimY + rng.range(-error * 0.6, error * 0.6), -0.15, 1.2);
    let outcome;
    if (Math.abs(finalX) > 1 || finalY > 1 || finalY < 0) {
      outcome = 'miss';
    } else if (playerDiveZone === zoneOf(finalX)) {
      const corner = Math.abs(finalX) > 0.8 && finalY > 0.65;
      outcome = corner && power > 0.7 && rng.chance(0.55) ? 'goal' : 'save';
    } else {
      outcome = 'goal';
    }
    return settle(1, outcome, finalX, finalY, playerDiveZone);
  }

  // Headless helper: play the whole shootout with scripted aim and dives so
  // the selftest can prove a winner always emerges.
  function playOut(script) {
    let guard = 0;
    while (!state.finished && guard < 60) {
      guard++;
      if (state.turn === 0) {
        const s = script && script.shot ? script.shot(state) : { aimX: 0.8, aimY: 0.7, power: 0.6 };
        playerShoot(s.aimX, s.aimY, s.power);
      } else {
        const zone = script && script.dive ? script.dive(state) : 0;
        aiShoot(zone);
      }
    }
    return state;
  }

  return { state, playerShoot, aiShoot, playOut, takerName, keeperName };
}
