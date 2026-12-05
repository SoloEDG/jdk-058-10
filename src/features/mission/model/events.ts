import type { Dive, Event } from '../../../shared/document';
import { DOCK } from '../../../shared/geometry';
import { DEFAULT_LAG_BOUND } from '../../sensors/lib/phase';
import { pressureLabel, zoneLabel } from '../../sensors/lib/phase';

export function event(dive: Dive, type: Event['type'], text: string): Dive {
  return { ...dive, events: [{ time:dive.time, type, text, position:dive.vehicle.position }, ...dive.events] };
}
export function initialDive(): Dive {
  return event({
    vehicle:{ position:DOCK, charge:100, hull:100, heading:-.16, speed:0 },
    time:0, gauge:null, lagBound:DEFAULT_LAG_BOUND, phase:'liquid', nucleate:0, condense:0,
    immersion:0, soakTransition:null, hoverLeft:0,
    readings:[], samples:[], records:[], events:[], trail:[{...DOCK}], route:null, survey:null, outcome:'active',
  },'dive','潜航器在母船锚点待命');
}

/** The shared clock is the truth here: every record carries all three channels. */
export function buildReport(dive: Dive) {
  return {
    mission: {
      clock: dive.time.toFixed(2),
      outcome: dive.outcome,
      lagBoundBar: dive.lagBound,
      notes: [
        '温度、压力与光散射共用同一采样时间轴。',
        '相同温度可对应两种相态；回滞带内相态保持上次转换结果。',
        '升温和降温的成核延迟不同，跨过饱和线不等于立即成核。',
      ],
    },
    records: dive.records.map(record => ({
      time: +record.time.toFixed(2),
      east: Math.round(record.position.x), north: Math.round(560 - record.position.y),
      depth: +record.depth.toFixed(1),
      temperature: +record.temperature.toFixed(2),
      pressureBar: record.pressure === null ? null : +record.pressure.toFixed(2),
      pressureStatus: pressureLabel[record.pressureStatus],
      scatter: +record.scatter.toFixed(3),
      opticalStatus: record.opticalStatus,
      zone: zoneLabel[record.zone],
      phase: record.phase,
      saturationMargin: record.gap === null ? null : +record.gap.toFixed(2),
      transition: record.transition,
      transitionConfirmed: record.transitionConfirmed,
      immersion: +record.immersion.toFixed(2),
    })),
    samples: dive.samples.map(sample => ({
      id: `S0${sample.id}`, verdict: sample.verdict, usable: sample.usable, quality: sample.quality,
      immersion: +sample.immersion.toFixed(2), phase: sample.phase, zone: zoneLabel[sample.zone],
      pressureStatus: pressureLabel[sample.pressureStatus], opticalStatus: sample.opticalStatus,
    })),
    survey: dive.survey,
    events: dive.events.map(item => ({ time: +item.time.toFixed(2), type: item.type, text: item.text })),
  };
}

export function downloadDive(dive: Dive) {
  const blob=new Blob([JSON.stringify(buildReport(dive),null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download='tide-mark-mission.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

/** CSV keeps unknown pressure and blocked optics as empty/labelled cells, not zero. */
export function exportCsv(dive: Dive) {
  const header = ['time','east','north','depth_m','temperature_C','pressure_bar','pressure_status','scatter','optical_status','zone','phase','saturation_margin_C','transition','transition_confirmed','immersion_s'];
  const rows = dive.records.map(record => [
    record.time.toFixed(2), Math.round(record.position.x), Math.round(560 - record.position.y),
    record.depth.toFixed(1), record.temperature.toFixed(2),
    record.pressure === null ? '' : record.pressure.toFixed(2), pressureLabel[record.pressureStatus],
    record.scatter.toFixed(3), record.opticalStatus, zoneLabel[record.zone], record.phase,
    record.gap === null ? '' : record.gap.toFixed(2),
    record.transition ?? '', record.transition ? (record.transitionConfirmed ? 'confirmed' : 'unconfirmed') : '',
    record.immersion.toFixed(2),
  ].join(','));
  const text = [header.join(','), ...rows].join('\n');
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download='tide-mark-records.csv'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
