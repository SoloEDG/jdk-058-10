import type { Dive, OpticalStatus, PressureStatus, Sample } from '../../../shared/document';
import type { Phase, Zone } from '../../../shared/document';
import { phaseGap } from '../../terrain';
import { PHASE_HIGH, PHASE_LOW, REQUIRED_DWELL } from '../../sensors/lib/phase';

export function assay(water: { temperature: number; chemical: number }) {
  if (water.temperature >= 14 && water.chemical >= 2.1) return '活跃喷口';
  if (water.chemical >= 1.25) return '热泉羽流';
  return '背景海水';
}

export type BottleInput = {
  temperature: number; chemical: number; scatter: number;
  optical: OpticalStatus; pressure: PressureStatus; depth: number;
};

/**
 * Judge a bottle on the actual continuous immersion it had, not merely "did a
 * sample command fire". Temperature alone cannot decide the phase: inside the
 * hysteresis band, or with the light path blocked, we look back at the timeline.
 */
export function evaluateBottle(dive: Dive, input: BottleInput): {
  usable: boolean; quality: string; phase: Phase; zone: Zone; gap: number | null; confirmed: boolean;
} {
  const dwell = dive.immersion;
  const gap = dive.gauge === null ? null : phaseGap(input.temperature, dive.gauge);
  const zone: Zone = gap === null ? 'unknown' : gap >= PHASE_HIGH ? 'vapor' : gap <= PHASE_LOW ? 'liquid' : 'hysteresis';

  // Direct evidence first, then the recorded soak history.
  let phase: Phase = 'unknown';
  let confirmed = false;
  if (zone === 'liquid' || zone === 'vapor') {
    phase = zone === 'vapor' ? 'vapor' : 'liquid';
    confirmed = input.optical !== 'blocked' && input.pressure !== 'unknown';
  }
  const soakStart = dive.time - dwell;
  const inSoak = dive.records.filter(record => record.time >= soakStart - 1e-6 && record.immersion > 0);
  const vaporAt = inSoak.filter(record => record.phase === 'vapor').length;
  const liquidAt = inSoak.filter(record => record.phase === 'liquid').length;
  if (phase === 'unknown') {
    if (vaporAt && !liquidAt) { phase = 'vapor'; confirmed = true; }
    else if (liquidAt && !vaporAt) { phase = 'liquid'; confirmed = true; }
    else if (inSoak.length === 0 && dive.soakTransition?.kind) {
      phase = dive.soakTransition.kind === 'nucleation' ? 'vapor' : 'liquid';
      confirmed = dive.soakTransition.confirmed;
    }
  }

  const notes: string[] = [];
  let usable = true;
  if (dwell <= 0) { notes.push('未持续浸润'); usable = false; }
  else if (dwell < REQUIRED_DWELL) {
    notes.push(`连续浸润不足（${dwell.toFixed(1)} / ${REQUIRED_DWELL} s）`);
    usable = false;
  }
  if (input.optical === 'blocked') { notes.push('光散射被汽泡遮断'); usable = false; }
  else if (input.optical === 'attenuated') notes.push('散射过强，光路受阻');
  if (input.pressure === 'unknown') { notes.push('压力未知'); usable = false; }
  else if (input.pressure === 'lagging') notes.push('压力滞后');
  if (phase === 'vapor') { notes.push('含汽 · 汽泡占位'); usable = false; }
  else if (phase === 'unknown') { notes.push('相态未定'); usable = false; }

  const quality = usable
    ? (notes.length ? '可用（有保留）· ' + notes.join(' · ') : '可用 · 证据完整')
    : '不可用 · ' + notes.join(' · ');
  return { usable, quality, phase, zone, gap, confirmed };
}
