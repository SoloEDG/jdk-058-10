import type { Dive, Event, SensorRecord } from '../../../shared/document';
import type { Point } from '../../../shared/geometry';
import { depthAt, phaseGap, pressureAt, saturationTemperature, waterAt } from '../../terrain';
import {
  CALIBRATE_DWELL, GAUGE_TAU, advancePhase, opticalStatusOf, readablePhase,
  scatterAt, zoneOf,
} from '../lib/phase';

export const TEMP_STEP = .35;
export const SCATTER_STEP = .45;
const MAX_SUBSTEP = .45;
const LERP_EPS = 8;

type Notice = { type: Event['type']; text: string };
type ScienceResult = {
  dive: Dive;
  notices: Notice[];
  transition: 'nucleation' | 'collapse' | null;
  lastOptical: Dive['records'][number]['opticalStatus'] | null;
};

function clone(p: Point): Point { return { x: p.x, y: p.y }; }
const lerp = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

function step(dive: Dive, position: Point, time: number, dt: number, moving: boolean): Dive {
  const actual = pressureAt(position, time);
  // Soak is only broken by actually translating; a hover that ends keeps the
  // accumulated immersion until the next move. Movement itself restarts at 0.
  const immersion = moving ? 0 : dive.immersion + dt;

  let gauge = dive.gauge;
  if (gauge === null) {
    // First contact: the sensor wakes with its first value. Every later tick
    // follows the true pressure through a first-order lag.
    gauge = actual;
  } else {
    const tau = immersion >= CALIBRATE_DWELL ? GAUGE_TAU : GAUGE_TAU * 1.6;
    gauge += (actual - gauge) * (1 - Math.exp(-dt / tau));
    if (Math.abs(actual - gauge) < .003) gauge = actual;
  }

  const water = waterAt(position, time);
  const trueGap = phaseGap(water.temperature, actual);
  const phaseStep = advancePhase(dive, trueGap, dt);

  const scatter = scatterAt(water.turbidity, phaseStep.phase, time);
  const optical = opticalStatusOf(scatter);
  const pressureStatus = gauge === null
    ? 'unknown'
    : Math.abs(actual - gauge) > dive.lagBound ? 'lagging' : 'known';
  const gap = gauge === null ? null : phaseGap(water.temperature, gauge);
  const zone = zoneOf(gap);
  const phase = readablePhase(zone, optical, phaseStep.phase);

  const reference = dive.records.at(-1);
  const moved = reference ? Math.hypot(reference.position.x - position.x, reference.position.y - position.y) : Infinity;
  const drift = reference ? Math.abs(reference.temperature - water.temperature) : Infinity;
  const turb = reference ? Math.abs(reference.scatter - scatter) : Infinity;
  const hold = reference ? time - reference.time : Infinity;
  const keep = !reference
    || moved >= LERP_EPS
    || drift >= TEMP_STEP
    || turb >= SCATTER_STEP
    || reference.phase !== phase
    || reference.zone !== zone
    || reference.opticalStatus !== optical
    || reference.pressureStatus !== pressureStatus
    || hold >= 1.25
    || phaseStep.transition !== null;

  const record: SensorRecord = {
    time,
    position: clone(position),
    depth: depthAt(position, time),
    temperature: water.temperature,
    pressure: gauge,
    scatter,
    pressureStatus,
    opticalStatus: optical,
    zone,
    phase,
    gap,
    lagBound: dive.lagBound,
    transition: phaseStep.transition,
    transitionConfirmed: phaseStep.transition !== null
      && pressureStatus === 'known'
      && optical !== 'blocked',
    immersion,
  };

  const next: Dive = {
    ...dive,
    gauge,
    phase: phaseStep.phase,
    nucleate: phaseStep.nucleate,
    condense: phaseStep.condense,
    immersion: moving ? 0 : immersion,
    soakTransition: phaseStep.transition
      ? {
          kind: phaseStep.transition,
          confirmed: record.transitionConfirmed,
          at: time,
        }
      : (moving ? null : dive.soakTransition),
  };
  return keep ? { ...next, records: [...next.records, record] } : next;
}

/**
 * Advance the shared science clock along a movement segment (or in place while
 * hovering). Temperature, pressure and scatter are stamped at the same instants.
 */
export function advanceScience(start: Dive, from: Point, to: Point, dt: number, moving: boolean): ScienceResult {
  const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
  const h = dt / steps;
  let dive = start;
  let transition: 'nucleation' | 'collapse' | null = null;
  const notices: Notice[] = [];
  let blockedSeen = start.records.at(-1)?.opticalStatus === 'blocked';
  const startTime = start.time;

  for (let i = 1; i <= steps; i++) {
    const time = startTime + h * i;
    const position = i === steps ? to : lerp(from, to, i / steps);
    dive = step(dive, position, time, h, moving);
    const record = dive.records.at(-1);
    const fresh = record && record.time === time;
    if (fresh && record.transition) {
      transition = record.transition;
      const verb = record.transition === 'nucleation' ? '成核，汽泡出现' : '汽泡坍缩，恢复液相';
      notices.push({
        type: record.transitionConfirmed ? 'phase' : 'bubble',
        text: record.transitionConfirmed
          ? `相态转换 · ${verb} · T ${record.temperature.toFixed(1)} °C / P ${record.pressure!.toFixed(2)} bar`
          : `疑示${record.transition === 'nucleation' ? '成核' : '坍缩'} · ${record.pressureStatus === 'unknown' ? '压力未知' : '压力滞后'}或光路遮断，未能确认`,
      });
    }
    if (record && record.opticalStatus === 'blocked' && !blockedSeen) {
      notices.push({ type: 'bubble', text: '光散射被汽泡遮断 · 相态暂时不可见' });
    }
    blockedSeen = record?.opticalStatus === 'blocked';
  }

  return { dive, notices, transition, lastOptical: dive.records.at(-1)?.opticalStatus ?? null };
}

export { saturationTemperature };
