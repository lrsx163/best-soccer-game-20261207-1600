// Golden Boot stamina and shaped-move system: sprinting and pressing drain
// legs, holding shape and passing restore them, and a run of completed passes
// builds a shaped-move multiplier that sharpens the next shot. Chasing the
// ball alone tires a side out; moving it together makes the finish count.

import { clamp } from './random.js';

export const STAMINA_TUNING = {
  sprintDrainPerSecond: 0.17,
  pressDrainPerSecond: 0.13,
  shapeRecoveryPerSecond: 0.075,
  passRecovery: 0.05,
  tackleCost: 0.06,
  tiredThreshold: 0.32,
  shapedMoveWindowSeconds: 7,
  shapedMoveMaxChain: 5,
};

export function createStaminaSystem() {
  return {
    shapedMove: { team: -1, chain: 0, multiplier: 1, timer: 0 },
    teamPress: { team: -1, active: false, timer: 0 },
  };
}

export function drainSprintStamina(player, dt, surging) {
  if (surging) return player.stamina;
  player.stamina = clamp(player.stamina - STAMINA_TUNING.sprintDrainPerSecond * dt, 0, 1);
  return player.stamina;
}

export function drainPressStamina(player, dt) {
  player.stamina = clamp(player.stamina - STAMINA_TUNING.pressDrainPerSecond * dt, 0, 1);
  return player.stamina;
}

export function recoverStaminaWhileShaped(player, dt, hype) {
  const rate = hype >= 100 ? STAMINA_TUNING.shapeRecoveryPerSecond * 1.5 : STAMINA_TUNING.shapeRecoveryPerSecond;
  player.stamina = clamp(player.stamina + rate * dt, 0, 1);
  return player.stamina;
}

export function staminaSpeedFactor(player) {
  // Fresh legs run at full pace; tired legs lose a quarter of their speed.
  return 0.72 + clamp(player.stamina, 0, 1) * 0.28;
}

export function staminaShotFactor(player, multiplier) {
  // Tired legs spray the ball, while a shaped move steadies the strike:
  // the multiplier divides the spread instead of adding raw power.
  const fatigue = (1 - clamp(player.stamina, 0, 1)) * 0.026;
  return fatigue / Math.max(1, multiplier || 1);
}

export function rewardShapedMove(system, team, receiver) {
  const move = system.shapedMove;
  if (move.team !== team) {
    move.team = team;
    move.chain = 0;
    move.multiplier = 1;
  }
  move.chain = Math.min(STAMINA_TUNING.shapedMoveMaxChain, move.chain + 1);
  move.timer = STAMINA_TUNING.shapedMoveWindowSeconds;
  move.multiplier = shapedMoveMultiplier(move.chain);
  if (receiver) receiver.stamina = clamp(receiver.stamina + STAMINA_TUNING.passRecovery, 0, 1);
  return move;
}

export function shapedMoveMultiplier(chain) {
  if (chain >= 4) return 3;
  if (chain >= 2) return 2;
  return 1;
}

export function shapedMoveLabel(system, team) {
  const move = system.shapedMove;
  if (!move || move.team !== team || move.multiplier < 2) return '';
  return 'MOVE x' + move.multiplier;
}

export function breakShapedMove(system, team) {
  const move = system.shapedMove;
  if (move.team === team) {
    move.chain = 0;
    move.multiplier = 1;
    move.timer = 0;
  }
}

export function pressAsTeam(system, team, held) {
  const press = system.teamPress;
  press.team = held ? team : -1;
  press.active = Boolean(held);
  press.timer = held ? 0.25 : 0;
  return press;
}

export function isTeamPressing(system, team) {
  return Boolean(system.teamPress.active && system.teamPress.team === team);
}

export function tickStaminaSystem(system, dt) {
  const move = system.shapedMove;
  if (move.timer > 0) {
    move.timer -= dt;
    if (move.timer <= 0) {
      move.chain = 0;
      move.multiplier = 1;
      move.team = -1;
    }
  }
  if (system.teamPress.timer > 0) system.teamPress.timer -= dt;
}
