import type { Dive, Survey, SurveyStop } from '../../../shared/document';
import { distance, DOCK, WORLD, type Point } from '../../../shared/geometry';
import { blocked, phaseGap, pressureAt, ventSites, waterAt } from '../../terrain';
import { OPTIC_ATTENUATED, OPTIC_BLOCKED, scatterAt } from '../../sensors/lib/phase';

const SAMPLE_DT = .25;
const ROUTE_STEP = 22;
const HOVER_POWER = .42;

type Probe = { confirmable: number; blocked: number; undecided: number };
type Candidate = Point & { value: number; need: number; reading: Probe; dwell: number };

/** How often a hover at this point would give a decidable phase reading. */
function probe(p: Point, dwell: number, startTime: number): Probe {
  let confirmable = 0, blocked = 0, undecided = 0, samples = 0;
  for (let t = 0; t < dwell; t += SAMPLE_DT) {
    const time = startTime + t;
    const water = waterAt(p, time);
    const pressure = pressureAt(p, time);
    const gap = phaseGap(water.temperature, pressure);
    const scatter = scatterAt(water.turbidity, gap >= 0 ? 'vapor' : 'liquid', time);
    const optical = scatter >= OPTIC_BLOCKED ? 'blocked' : scatter >= OPTIC_ATTENUATED ? 'attenuated' : 'clear';
    if (optical === 'blocked') blocked++;
    else if (Math.abs(gap) <= 1.2) undecided++;
    else confirmable++;
    samples++;
  }
  return { confirmable: confirmable / samples, blocked: blocked / samples, undecided: undecided / samples };
}

/**
 * Evidence need: how much of the existing record near a point is still
 * undecided (hysteresis), pressure-unknown, or optically blocked. A re-survey
 * only earns value where it would actually shrink one of those gaps.
 */
function nearestEvidence(p: Point, dive: Dive) {
  let best = Infinity;
  for (const record of dive.records) best = Math.min(best, distance(record.position, p));
  for (const reading of dive.readings) best = Math.min(best, distance(reading.position, p));
  return best;
}

function tensionNear(p: Point, dive: Dive) {
  let need = 0;
  for (const record of dive.records) {
    const d = distance(record.position, p);
    if (d > 130) continue;
    const weight = Math.max(0, 1 - d / 130);
    if (record.opticalStatus === 'blocked') need += .9 * weight;
    else if (record.zone === 'hysteresis' || record.zone === 'unknown') need += .8 * weight;
    else if (record.pressureStatus === 'unknown' || record.pressureStatus === 'lagging') need += .5 * weight;
  }
  for (const reading of dive.readings) {
    if (distance(reading.position, p) > 130) continue;
    if (reading.opticalStatus === 'blocked' || reading.zone === 'hysteresis' || reading.zone === 'unknown') need += .4;
  }
  return Math.min(1, need / 2.2);
}

function steer(a: Point, b: Point) {
  const length = distance(a, b);
  if (length < 1) return 0;
  for (let k = 1; k <= 6; k++) {
    if (blocked({ x: a.x + (b.x - a.x) * k / 6, y: a.y + (b.y - a.y) * k / 6 })) return Infinity;
  }
  return length;
}

/** A route whose stops turn existing undecided evidence into confirmable readings. */
export function planSurvey(dive: Dive): Survey | null {
  const start = dive.vehicle.position;
  const time = dive.time;
  const candidates: Candidate[] = [];

  // Two rings: a close one around the vehicle's evidence, plus the vent cores
  // where the saturation margin changes fastest and the hysteresis band lives.
  const seeds: Point[] = [{ x: start.x, y: start.y }, ...ventSites.map(v => ({ x: v.x, y: v.y }))];
  for (const seed of seeds) {
    for (let y = seed.y - 190; y <= seed.y + 190; y += ROUTE_STEP) {
      for (let x = seed.x - 190; x <= seed.x + 190; x += ROUTE_STEP) {
        const p = { x, y };
        if (x < 30 || y < 30 || x > WORLD.width - 30 || y > WORLD.height - 30) continue;
        if (blocked(p)) continue;
        const away = distance(p, start);
        if (away > 250 || away < 18) continue;
        const dwell = 8;
        const reading = probe(p, dwell, time);
        if (reading.blocked > .35 || reading.undecided > .55) continue;
        const need = tensionNear(p, dive);
        // Unmeasured frontier near the vent also counts: it is where a boundary
        // would otherwise stay unsupported.
        const anchor = nearestEvidence(p, dive);
        const frontier = anchor < 60 ? .4 : 0;
        const value = .9 * need + .8 * frontier + .7 * reading.confirmable
          - .85 * reading.blocked - .6 * reading.undecided
          - .0008 * distance(p, DOCK) - .0024 * away;
        if (value < .55) continue;
        candidates.push({ ...p, value, need: Math.max(need, frontier), reading, dwell });
      }
    }
  }
  candidates.sort((a, b) => b.value - a.value);

  const stops: Candidate[] = [];
  for (const candidate of candidates) {
    if (stops.some(s => distance(s, candidate) < 70)) continue;
    stops.push(candidate);
    if (stops.length >= 3) break;
  }
  if (!stops.length) return null;

  const ordered: Candidate[] = [];
  let cursor = start;
  const pool = [...stops];
  while (pool.length) {
    let pick = 0, best = Infinity;
    pool.forEach((s, i) => {
      const cost = steer(cursor, s) / Math.max(.18, s.value);
      if (cost < best) { best = cost; pick = i; }
    });
    const next = pool.splice(pick, 1)[0];
    ordered.push(next);
    cursor = next;
  }

  const points: Point[] = [start, ...ordered];
  let legs = 0;
  for (let i = 1; i < points.length; i++) legs += distance(points[i - 1], points[i]);
  const dwell = ordered.reduce((sum, stop) => sum + stop.dwell, 0);
  legs += distance(points.at(-1)!, DOCK);
  const estimate = legs / (30 + 15 * 3) * (1.55 + .55 * 3) + dwell * HOVER_POWER;
  const resolved = ordered.filter(s => s.reading.confirmable >= .55).length;

  const surveyStops: SurveyStop[] = ordered.map(stop => ({
    position: { x: stop.x, y: stop.y },
    dwell: stop.dwell,
    score: stop.value,
    resolved: stop.reading.confirmable >= .55 && stop.reading.blocked < .35,
    confirmable: stop.reading.confirmable,
    blocked: stop.reading.blocked,
    undecided: stop.reading.undecided,
    samples: Math.round(stop.dwell / SAMPLE_DT),
    note: stop.reading.confirmable >= .55
      ? `可决证据 ${Math.round(stop.reading.confirmable * 100)}% · 未决余量 ${Math.round(stop.reading.undecided * 100)}%`
      : `仅部分可决 · 遮断 ${Math.round(stop.reading.blocked * 100)}%`,
  }));

  return {
    points: [start, ...ordered],
    stops: surveyStops,
    estimate,
    dwell,
    reason: resolved
      ? `按现有未决区的证据缺口选点；${ordered.length} 处悬停共 ${dwell.toFixed(0)} 秒`
      : `未决区边缘仍有遮断与回滞带，仅 ${ordered.length} 处可部分确认`,
  };
}
