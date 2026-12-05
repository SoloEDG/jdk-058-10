import { clamp, type Point } from '../../../shared/geometry';
import type { Channel, Water } from '../../../shared/document';
import { waterAt, visibility } from '../../terrain';
import { opticalStatusOf, scatterAt } from './phase';

export function measure(position: Point, time: number, channel: Channel, phase: 'liquid' | 'vapor' | 'unknown' = 'liquid') {
  const water = waterAt(position, time);
  const scatter = scatterAt(water.turbidity, phase === 'unknown' ? 'liquid' : phase, time);
  const range = visibility(water) * (channel === 'thermal' ? .78 : 1) * (1 - .55 * Math.max(0, scatter - .5));
  const bearing = [];
  for (let i = 0; i < 8; i++) {
    const theta = i * Math.PI / 4;
    const sample = waterAt({ x: position.x + range * .65 * Math.cos(theta), y: position.y + range * .65 * Math.sin(theta) }, time);
    const path = scatterAt(sample.turbidity, 'liquid', time);
    const dim = 1 - .6 * Math.max(0, path - .55);
    bearing.push(clamp(strength(sample, channel) * dim, 0, 1));
  }
  return { water, range, bearing, scatter, optical: opticalStatusOf(scatter) };
}
function strength(water: Water, channel: Channel) {
  return clamp(channel==='thermal'?(water.temperature-2)/35:water.chemical/8,0,1);
}
