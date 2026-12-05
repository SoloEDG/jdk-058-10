import { clamp } from '../../../shared/geometry';
import type { OpticalStatus, Phase, Zone } from '../../../shared/document';

/** Above this margin over saturation, nucleation may start after a delay. */
export const PHASE_HIGH = 3.0;
/** Below this margin, bubbles collapse quickly. */
export const PHASE_LOW = -1.0;
/** Seconds above PHASE_HIGH before bubbles appear (nucleation delay). */
export const NUCLEATION_DELAY = 2.2;
/** Seconds below PHASE_LOW before bubbles disappear. */
export const COLLAPSE_DELAY = .3;

export const OPTIC_ATTENUATED = .5;
export const OPTIC_BLOCKED = .72;

/** Continuous soak required before a bottle is considered usable. */
export const REQUIRED_DWELL = 5;
/** Seconds at one spot before the pressure gauge may calibrate. */
export const CALIBRATE_DWELL = 3;

export const GAUGE_TAU = 1.1;
export const DEFAULT_LAG_BOUND = .35;
export const MIN_LAG_BOUND = .05;
export const MAX_LAG_BOUND = 1.2;
export const HOVER_POWER = .42;

export type PhaseState = { phase: Phase; nucleate: number; condense: number };
export type PhaseStep = PhaseState & { transition: 'nucleation' | 'collapse' | null };

/**
 * Bubble collapse is fast; nucleation is not. Cruising through a cold margin
 * while bubbles are already present therefore gets a short collapse timer, and
 * the very first margin sample cannot flip a state with no elapsed time.
 */
export function advancePhase(state: PhaseState, gap: number, dt: number): PhaseStep {
  let { phase, nucleate, condense } = state;
  let transition: 'nucleation' | 'collapse' | null = null;
  if (phase === 'unknown') phase = 'liquid';
  if (gap >= PHASE_HIGH && phase === 'liquid') {
    nucleate += dt / NUCLEATION_DELAY;
    condense = 0;
    if (nucleate >= 1) { phase = 'vapor'; nucleate = 0; transition = 'nucleation'; }
  } else if (gap <= PHASE_LOW && phase === 'vapor') {
    condense += dt / COLLAPSE_DELAY;
    nucleate = 0;
    if (condense >= 1) { phase = 'liquid'; condense = 0; transition = 'collapse'; }
  } else if (gap < PHASE_HIGH && gap > PHASE_LOW) {
    nucleate = Math.max(0, nucleate - dt / NUCLEATION_DELAY);
    condense = Math.max(0, condense - dt / COLLAPSE_DELAY);
  }
  return { phase, nucleate, condense, transition };
}

export function zoneOf(gap: number | null): Zone {
  if (gap === null) return 'unknown';
  if (gap >= PHASE_HIGH) return 'vapor';
  if (gap <= PHASE_LOW) return 'liquid';
  return 'hysteresis';
}

/** Same temperature can be liquid or vapour inside the hysteresis band. */
export function readablePhase(zone: Zone, optical: OpticalStatus, truth: Phase): Phase {
  if (zone === 'unknown' || zone === 'hysteresis') return 'unknown';
  if (optical === 'blocked') return 'unknown';
  return truth;
}

export function scatterAt(turbidity: number, phase: Phase, time: number) {
  const bubbles = phase === 'vapor'
    ? .2 + .055 * Math.sin(time * 3.4) + .03 * Math.sin(time * 7.7)
    : 0;
  return clamp(turbidity + bubbles + .02 * Math.sin(time * 2.1), 0, .97);
}

export function opticalStatusOf(scatter: number): OpticalStatus {
  if (scatter >= OPTIC_BLOCKED) return 'blocked';
  if (scatter >= OPTIC_ATTENUATED) return 'attenuated';
  return 'clear';
}

export const zoneLabel: Record<Zone, string> = {
  liquid: '液相', hysteresis: '回滞带', vapor: '含汽', unknown: '未定',
};
export const pressureLabel: Record<string, string> = {
  known: '压力已稳', lagging: '压力滞后', unknown: '压力未知',
};
export const opticalLabel: Record<OpticalStatus, string> = {
  clear: '光路清晰', attenuated: '光弱', blocked: '汽泡遮断',
};
export const transitionLabel: Record<'nucleation' | 'collapse', string> = {
  nucleation: '成核 → 含汽', collapse: '坍缩 → 液相',
};
