import type { Dive, Sample } from '../../../shared/document';
import { depthAt, pressureAt, waterAt } from '../../terrain';
import { opticalStatusOf, scatterAt } from '../../sensors/lib/phase';
import { assay, evaluateBottle } from '../lib/assay';

export const bottleCount = 4;

export function collect(dive: Dive): Sample {
  const position = dive.vehicle.position;
  const water = waterAt(position, dive.time);
  const scatter = scatterAt(water.turbidity, dive.phase, dive.time);
  const optical = opticalStatusOf(scatter);
  const pressureStatus = dive.gauge === null
    ? 'unknown'
    : Math.abs(pressureAt(position, dive.time) - dive.gauge) > dive.lagBound ? 'lagging' : 'known';
  const judged = evaluateBottle(dive, {
    temperature: water.temperature, chemical: water.chemical, scatter,
    optical, pressure: pressureStatus, depth: depthAt(position, dive.time),
  });
  return {
    position, time: dive.time, id: dive.samples.length + 1,
    temperature: water.temperature, chemical: water.chemical, verdict: assay(water),
    usable: judged.usable,
    quality: judged.quality,
    immersion: dive.immersion,
    phase: judged.phase, zone: judged.zone, gap: judged.gap,
    pressureStatus, opticalStatus: optical, scatter,
  };
}
