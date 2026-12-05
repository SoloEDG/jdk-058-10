export { SensorPanel } from './ui/SensorPanel';
export { Timeline } from './ui/Timeline';
export { newReading, scanCost } from './model/readings';
export { advanceScience } from './model/science';
export {
  DEFAULT_LAG_BOUND, GAUGE_TAU, HOVER_POWER, MAX_LAG_BOUND, MIN_LAG_BOUND,
  OPTIC_ATTENUATED, OPTIC_BLOCKED, PHASE_HIGH, PHASE_LOW, REQUIRED_DWELL,
  opticalLabel, opticalStatusOf, pressureLabel, scatterAt, transitionLabel,
  zoneLabel, zoneOf,
} from './lib/phase';
export type { PhaseState } from './lib/phase';
