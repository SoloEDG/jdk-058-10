import type { Dive } from '../../../shared/document';
import { WORLD } from '../../../shared/geometry';
import { PHASE_HIGH, PHASE_LOW } from '../../sensors/lib/phase';

export const CELL = 6;
export const COLS = Math.floor(WORLD.width / CELL);
export const ROWS = Math.floor(WORLD.height / CELL);
/** Radius over which measured evidence may influence a cell. */
const NEAR = 62;
/** Smoothing length: how far a single reading can confidently be carried. */
const FALL = 26;
/** Below this accumulated support a cell is simply not charted. */
const SUPPORT_MIN = .3;
/** Uncertainty above this never resolves a zone. */
const UNCERTAIN_MAX = 3.2;

export type CellClass = 'liquid' | 'hysteresis' | 'vapor' | 'unsupported';
export type PhaseField = {
  klass: CellClass[];
  uncertainty: number[];
  support: number[];
  gap: number[];
};

type Evidence = { x: number; y: number; gap: number; unc: number; blocked: boolean };

function evidenceOf(dive: Dive): Evidence[] {
  const seen = new Map<string, Evidence>();
  const put = (x: number, y: number, gap: number | null, unc: number, blocked: boolean) => {
    if (gap === null) return;
    const key = `${Math.round(x / 14)}:${Math.round(y / 14)}`;
    const prior = seen.get(key);
    if (prior && prior.gap !== gap) {
      // Two readings inside the same evidence cell disagree: keep both uncertainty.
      prior.unc = Math.max(prior.unc, Math.abs(prior.gap - gap) + unc);
    }
    seen.set(key, { x, y, gap, unc: prior ? Math.max(prior.unc, unc) : unc, blocked });
  };
  for (const record of dive.records) {
    const unc = record.pressureStatus === 'lagging' ? Math.min(4, record.lagBound * .35) : 0;
    put(record.position.x, record.position.y, record.gap, unc, record.opticalStatus === 'blocked');
  }
  for (const reading of dive.readings) {
    put(reading.position.x, reading.position.y, reading.gap, reading.pressureStatus === 'lagging' ? .3 : 0, reading.opticalStatus === 'blocked');
  }
  return [...seen.values()];
}

/**
 * Interpolate a phase field strictly from measured evidence. The uncertainty
 * grows where evidence is sparse, where the gauge was still lagging, and where
 * optical blockage hid the bubbles; a boundary is only drawn where the signed
 * margin over saturation stays outside the uncertainty.
 */
export function phaseField(dive: Dive): PhaseField {
  const n = COLS * ROWS;
  const w = new Float32Array(n);
  const wg = new Float32Array(n);
  const wu = new Float32Array(n);
  let blockedCell = new Uint8Array(n);

  for (const point of evidenceOf(dive)) {
    const cx = Math.floor(point.x / CELL), cy = Math.floor(point.y / CELL);
    const reach = Math.ceil(NEAR / CELL);
    for (let gy = Math.max(0, cy - reach); gy <= Math.min(ROWS - 1, cy + reach); gy++) {
      for (let gx = Math.max(0, cx - reach); gx <= Math.min(COLS - 1, gx + reach); gx++) {
        const dx = (gx + .5) * CELL - point.x, dy = (gy + .5) * CELL - point.y;
        const d = Math.hypot(dx, dy);
        if (d > NEAR) continue;
        const k = Math.exp(-((d / FALL) ** 2));
        const i = gy * COLS + gx;
        w[i] += k; wg[i] += k * point.gap; wu[i] += k * point.unc;
        if (point.blocked) blockedCell[i] = 1;
      }
    }
  }

  const klass: CellClass[] = new Array(n).fill('unsupported');
  const uncertainty: number[] = new Array(n).fill(99);
  const support: number[] = new Array(n).fill(0);
  const gap: number[] = new Array(n).fill(0);

  for (let i = 0; i < n; i++) {
    if (w[i] < SUPPORT_MIN) continue;
    const mean = wg[i] / w[i];
    // Interpolation uncertainty + measurement uncertainty + a stipple for blockage.
    let unc = .7 / Math.sqrt(Math.max(.2, w[i])) + wu[i] / w[i];
    if (blockedCell[i]) unc += .6;
    unc = Math.min(9, unc);
    gap[i] = mean; support[i] = w[i]; uncertainty[i] = unc;
    if (unc > UNCERTAIN_MAX) continue;
    if (mean - unc >= PHASE_HIGH) klass[i] = 'vapor';
    else if (mean + unc <= PHASE_LOW) klass[i] = 'liquid';
    else klass[i] = 'hysteresis';
  }
  return { klass, uncertainty, support, gap };
}

export function fieldCoverage(field: PhaseField) {
  let supported = 0, liquid = 0, vapor = 0, hyst = 0;
  for (const c of field.klass) {
    if (c === 'unsupported') continue;
    supported++;
    if (c === 'liquid') liquid++;
    else if (c === 'vapor') vapor++;
    else hyst++;
  }
  return { supported, liquid, vapor, hyst, total: field.klass.length };
}
