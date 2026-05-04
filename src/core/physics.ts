import { Vector3 } from "three";
import type { Side } from "./rules";
import type { ShotType } from "./content";

export const COURT = {
  width: 5.18,
  length: 13.4,
  halfWidth: 2.59,
  halfLength: 6.7,
  netHeight: 1.55,
  gravity: 9.35
};

export interface ShotProfile {
  flightTime: number;
  apex: number;
  speedCost: number;
  staminaCost: number;
  risk: number;
}

export const SHOT_PROFILES: Record<ShotType, ShotProfile> = {
  clear: { flightTime: 0.9, apex: 3.45, speedCost: 0.88, staminaCost: 4.2, risk: 0.04 },
  smash: { flightTime: 0.62, apex: 2.6, speedCost: 1.45, staminaCost: 8.8, risk: 0.12 },
  drop: { flightTime: 0.95, apex: 2.9, speedCost: 0.7, staminaCost: 4.8, risk: 0.08 },
  lift: { flightTime: 0.88, apex: 3.2, speedCost: 0.98, staminaCost: 5.3, risk: 0.06 },
  net: { flightTime: 0.78, apex: 1.82, speedCost: 0.45, staminaCost: 3.3, risk: 0.06 },
  drive: { flightTime: 0.74, apex: 2.25, speedCost: 1.1, staminaCost: 6.2, risk: 0.09 }
};

export function sideFromZ(z: number): Side {
  return z >= 0 ? "home" : "away";
}

export function opponentOf(side: Side): Side {
  return side === "home" ? "away" : "home";
}

export function sideSign(side: Side): number {
  return side === "home" ? 1 : -1;
}

export function clampToCourt(point: Vector3, margin = 0): Vector3 {
  point.x = Math.max(-COURT.halfWidth + margin, Math.min(COURT.halfWidth - margin, point.x));
  point.z = Math.max(-COURT.halfLength + margin, Math.min(COURT.halfLength - margin, point.z));
  return point;
}

export function isInsideSingles(point: Vector3, margin = 0): boolean {
  return Math.abs(point.x) <= COURT.halfWidth + margin && Math.abs(point.z) <= COURT.halfLength + margin;
}

export function legalLandingForHitter(point: Vector3, hitter: Side): boolean {
  return isInsideSingles(point) && sideFromZ(point.z) === opponentOf(hitter);
}

export function servicePosition(server: Side, serverScore: number): Vector3 {
  const right = serverScore % 2 === 0;
  const x = right ? -0.95 : 0.95;
  return new Vector3(x, 1.12, sideSign(server) * 4.55);
}

export function serviceReceiverPosition(server: Side, serverScore: number): Vector3 {
  const serverPosition = servicePosition(server, serverScore);
  return new Vector3(-serverPosition.x, 0, sideSign(opponentOf(server)) * 4.35);
}

export function serviceTarget(server: Side, serverScore: number): Vector3 {
  const right = serverScore % 2 === 0;
  const x = right ? 0.95 : -0.95;
  return new Vector3(x, 0.06, sideSign(opponentOf(server)) * 4.35);
}

export function chargedServiceTarget(server: Side, serverScore: number, charge: number, lateralAim = 0): Vector3 {
  return chargedLongServiceTarget(server, serverScore, charge, lateralAim);
}

export function chargedLongServiceTarget(server: Side, serverScore: number, charge: number, lateralAim = 0): Vector3 {
  const right = serverScore % 2 === 0;
  const baseX = right ? 0.95 : -0.95;
  const x = baseX + Math.max(-0.45, Math.min(0.45, lateralAim * 0.45));
  const depth = 4.35 + Math.max(0, Math.min(1, charge)) * 2.68;
  return new Vector3(x, 0.06, sideSign(opponentOf(server)) * depth);
}

export function chargedShortServiceTarget(server: Side, serverScore: number, charge: number, lateralAim = 0): Vector3 {
  const right = serverScore % 2 === 0;
  const baseX = right ? 0.95 : -0.95;
  const x = baseX + Math.max(-0.34, Math.min(0.34, lateralAim * 0.34));
  const normalizedCharge = Math.max(0, Math.min(1, charge));
  const depth = 1.42 + normalizedCharge * 1.58;
  return new Vector3(x, 0.06, sideSign(opponentOf(server)) * depth);
}

export function legalServiceLanding(point: Vector3, server: Side, serverScore: number, margin = 0): boolean {
  const receiverSide = opponentOf(server);
  if (sideFromZ(point.z) !== receiverSide) return false;
  const right = serverScore % 2 === 0;
  const targetIsRightHalf = right;
  if (targetIsRightHalf && point.x < -margin) return false;
  if (!targetIsRightHalf && point.x > margin) return false;
  if (Math.abs(point.x) > COURT.halfWidth + margin) return false;
  const depth = Math.abs(point.z);
  return depth >= 1.98 - margin && depth <= COURT.halfLength + margin;
}

export function shotTarget(type: ShotType, hitter: Side, xBias: number, depthBias: number): Vector3 {
  const attackSide = sideSign(opponentOf(hitter));
  const lateral = Math.max(-1, Math.min(1, xBias));
  const depth = Math.max(-1, Math.min(1, depthBias));
  const x = lateral * (COURT.halfWidth - 0.38);
  let z = attackSide * 4.8;

  if (type === "clear" || type === "lift") z = attackSide * (5.1 + depth * 0.54);
  if (type === "smash" || type === "drive") z = attackSide * (3.25 + depth * 1.1);
  if (type === "drop" || type === "net") z = attackSide * (1.15 + depth * 0.6);

  return clampToCourt(new Vector3(x, 0.06, z), 0.18);
}

export function poweredBackcourtTarget(hitter: Side, xBias: number, charge: number, hitterZ: number, depthAim = 0): Vector3 {
  const attackSide = sideSign(opponentOf(hitter));
  const lateral = Math.max(-1, Math.min(1, xBias));
  const normalizedCharge = Math.max(0, Math.min(1, charge));
  const courtDepth = Math.max(0, Math.min(1, (Math.abs(hitterZ) - 0.42) / (COURT.halfLength - 0.42)));
  const aim = Math.max(-1, Math.min(1, depthAim));
  const x = lateral * (COURT.halfWidth - 0.38);
  const depth = 3.12 + normalizedCharge * 4.85 - courtDepth * 2.02 + aim * 0.48;
  return new Vector3(x, 0.06, attackSide * depth);
}

export function velocityForTarget(from: Vector3, target: Vector3, time: number): Vector3 {
  const velocity = target.clone().sub(from).divideScalar(time);
  velocity.y = (target.y - from.y + 0.5 * COURT.gravity * time * time) / time;
  return velocity;
}

export function heightAtZ(from: Vector3, velocity: Vector3, z: number): number {
  if (Math.abs(velocity.z) < 0.001) return from.y;
  const t = (z - from.z) / velocity.z;
  if (t <= 0) return from.y;
  return from.y + velocity.y * t - 0.5 * COURT.gravity * t * t;
}

export function ensureNetClearance(from: Vector3, velocity: Vector3, clearance = 0.24): Vector3 {
  if (from.z === 0 || Math.abs(velocity.z) < 0.001) return velocity;
  const t = (0 - from.z) / velocity.z;
  if (t <= 0) return velocity;
  const needed = COURT.netHeight + clearance;
  const current = from.y + velocity.y * t - 0.5 * COURT.gravity * t * t;
  if (current < needed) {
    velocity.y += (needed - current) / t;
  }
  return velocity;
}

export function predictLanding(position: Vector3, velocity: Vector3): Vector3 {
  const a = -0.5 * COURT.gravity;
  const b = velocity.y;
  const c = position.y;
  const discriminant = Math.max(0, b * b - 4 * a * c);
  const t = (-b - Math.sqrt(discriminant)) / (2 * a);
  return position.clone().add(velocity.clone().multiplyScalar(Math.max(0, t)));
}

export function timingQuality(distance: number, reaction: number, stamina: number): number {
  const reach = 1.55 + (reaction - 60) * 0.007 + (stamina - 50) * 0.0045;
  const normalized = 1 - Math.max(0, distance - 0.32) / reach;
  return Math.max(0, Math.min(1, normalized));
}
