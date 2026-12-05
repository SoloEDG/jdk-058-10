import { clamp, distance, type Point } from '../../../shared/geometry';
import type { Water } from '../../../shared/document';

export const ventSites = [{ x: 700, y: 229, flux: 1 }, { x: 621, y: 406, flux: 0.47 }];
const vents = ventSites;
export const rock = [{ x: 430, y: 266, rx: 94, ry: 115 }, { x: 790, y: 430, rx: 95, ry: 53 }];

export function seabed(p: Point) {
  const { x, y } = p;
  return 1370 + 0.35 * x + 0.16 * y + 29 * Math.sin(x * .011 + y * .007)
    + 18 * Math.sin(y * .017 - x * .003) + 12 * Math.cos(x * .027 + y * .018);
}
export function blocked(p: Point) {
  return rock.some(r => ((p.x-r.x)/r.rx)**2 + ((p.y-r.y)/r.ry)**2 < 1);
}
/** Tide/elevation heave of the vehicle relative to the seabed, in metres (±1 m). */
export function heave(time: number) { return .55 * Math.sin(time * .42) + .45 * Math.sin(time * 1.13); }
/** Vehicle depth below the surface: seabed + 4 m flight height + heave. */
export function depthAt(p: Point, time: number) { return seabed(p) + 4 * heave(time) + 4; }
/** Hydrostatic pressure in bar (1 bar per 10 m); the gauge uses this range. */
export function pressureAt(p: Point, time: number) { return depthAt(p, time) / 10; }
/** Site gas-saturation reference: higher pressure suppresses exsolution. */
export function saturationTemperature(pressure: number) { return 30 + .35 * (pressure - 169); }
export function phaseGap(temperature: number, pressure: number) { return temperature - saturationTemperature(pressure); }

/** Minute-scale temperature pulse around the vents; the same spot is not isothermal. */
function pulseAt(p: Point, time: number) {
  let pulse = 0;
  vents.forEach((vent, index) => {
    const near = Math.exp(-distance(p, vent) / 70);
    pulse += vent.flux * near * (
      1.3 * Math.sin(time * .95 + index * 2.1)
      + .7 * Math.sin(time * .17 + index * 1.3)
    );
  });
  return pulse;
}

export function waterAt(p: Point, time: number): Water {
  const flow = { x: -4.4 + 1.6 * Math.sin(p.y * .014 + time * .09), y: 2.4 * Math.cos(p.x * .008 - time * .12) };
  let temperature = 2.4, chemical = .1, cloud = 0, wear = 0;
  for (const vent of vents) {
    const range = distance(p, vent);
    const core = Math.exp(-((range / 60)**2));
    const plume = Math.exp(-(((p.x-vent.x+69)/121)**2 + ((p.y-vent.y+flow.y*9)/47)**2));
    temperature += vent.flux * (35 * core + 8 * plume);
    chemical += vent.flux * (4 * core + 6 * plume);
    cloud += vent.flux * (.3 * core + .52 * plume);
    wear += vent.flux * Math.max(0, 1 - range/74)**1.15;
  }
  temperature += pulseAt(p, time);
  return { temperature, chemical, turbidity: clamp(.18 + .55 * cloud + .05 * Math.sin(p.y*.017 + time*.12), .08, .94), wear, flow };
}
export function visibility(water: Water) { return 190 - 158 * water.turbidity; }
