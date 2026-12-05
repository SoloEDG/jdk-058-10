import type { Channel, Dive, Reading } from '../../../shared/document';
import { depthAt, phaseGap, pressureAt } from '../../terrain';
import { measure } from '../lib/measure';
import { opticalStatusOf, pressureLabel, readablePhase, scatterAt, zoneLabel, zoneOf } from '../lib/phase';

export const scanCost = (channel: Channel) => channel==='thermal'?2:3;

/**
 * A scan is stamped on the science clock with the phase it actually saw. It
 * reads the pressure gauge as-is and compares it with the true hydrostatic
 * pressure, so a lagging gauge is labelled instead of silently trusted.
 */
export function newReading(dive: Dive, channel: Channel, pressure: number | null): Reading {
  const position = dive.vehicle.position, time = dive.time;
  const { water, range, scatter, optical, bearing } = measure(position, time, channel, dive.phase);
  const depth = depthAt(position, time);
  const actual = pressureAt(position, time);
  const gap = pressure === null ? null : phaseGap(water.temperature, pressure);
  const zone = zoneOf(gap);
  return {
    position, time, channel, range, bearing,
    temperature: water.temperature, chemical: water.chemical,
    depth, pressure, scatter, gap,
    zone, phase: readablePhase(zone, optical, dive.phase),
    pressureStatus: pressure === null ? 'unknown' : Math.abs(actual - pressure) > dive.lagBound ? 'lagging' : 'known',
    opticalStatus: optical,
  };
}

export { zoneLabel, pressureLabel, opticalStatusOf };
