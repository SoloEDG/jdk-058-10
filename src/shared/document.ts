import type { Point } from './geometry';

export type Vehicle = {
  position: Point; charge: number; hull: number; heading: number; speed: number;
};
export type Water = { temperature: number; chemical: number; turbidity: number; wear: number; flow: Point };
export type Channel = 'thermal' | 'chemical';
export type Phase = 'liquid' | 'vapor' | 'unknown';
export type Zone = 'liquid' | 'hysteresis' | 'vapor' | 'unknown';
export type PressureStatus = 'known' | 'lagging' | 'unknown';
export type OpticalStatus = 'clear' | 'attenuated' | 'blocked';
export type TransitionKind = 'nucleation' | 'collapse';

/** One sample on the science timeline: temperature, pressure and scatter share a clock. */
export type SensorRecord = {
  time: number; position: Point; depth: number;
  temperature: number;
  pressure: number | null;
  scatter: number;
  pressureStatus: PressureStatus; opticalStatus: OpticalStatus;
  zone: Zone; phase: Phase;
  gap: number | null;
  lagBound: number;
  transition: TransitionKind | null; transitionConfirmed: boolean;
  immersion: number;
};
export type Reading = {
  position: Point; temperature: number; chemical: number; time: number; channel: Channel; range: number; bearing: number[];
  depth: number; pressure: number | null; scatter: number; gap: number | null;
  zone: Zone; phase: Phase; pressureStatus: PressureStatus; opticalStatus: OpticalStatus;
};
export type Sample = {
  position: Point; temperature: number; chemical: number; time: number; id: number; verdict: string;
  usable: boolean; quality: string; immersion: number; scatter: number;
  phase: Phase; zone: Zone; gap: number | null;
  pressureStatus: PressureStatus; opticalStatus: OpticalStatus;
};
export type Route = { points: Point[]; estimate: number; hasEvidence: boolean };
export type SurveyStop = {
  position: Point; dwell: number; score: number;
  resolved: boolean; confirmable: number; blocked: number; undecided: number;
  note: string; samples: number;
};
export type Survey = {
  points: Point[]; stops: SurveyStop[]; estimate: number; reason: string; dwell: number;
};
export type Event = {
  time: number;
  type: 'dive' | 'scan' | 'sample' | 'route' | 'dock' | 'lost' | 'phase' | 'bubble' | 'survey' | 'hover';
  text: string; position: Point;
};
export type Dive = {
  vehicle: Vehicle; time: number;
  /** Gauge pressure (bar); null until calibrated by a scan or a settled hover. */
  gauge: number | null;
  /** Player-entered tolerated gauge lag, in bar. */
  lagBound: number;
  phase: Phase;
  nucleate: number; condense: number;
  immersion: number;
  soakTransition: { kind: TransitionKind; confirmed: boolean; at: number } | null;
  /** Remaining planned hover, in mission seconds. */
  hoverLeft: number;
  readings: Reading[]; samples: Sample[]; records: SensorRecord[];
  events: Event[]; trail: Point[]; route: Route | null; survey: Survey | null;
  outcome: 'active' | 'returned' | 'lost';
};
