import type { Dive, Sample } from '../../../shared/document';
import { opticalLabel, pressureLabel, zoneLabel } from '../../sensors/lib/phase';

export type ReadbackLine = { label: string; value: string; tone: 'ok' | 'warn' | 'bad' };
export type Readback = {
  sample: Sample;
  verdict: ReadbackLine;
  phaseLine: ReadbackLine;
  pressure: ReadbackLine;
  optical: ReadbackLine;
  soak: ReadbackLine;
  transitions: string[];
  fingerprint: string;
};

/**
 * Reviewing and downloading must keep three things apart:
 *   1. pressure unknown (no saturation reference at all),
 *   2. bubbles blocking the light-scatter path (phase invisible),
 *   3. a phase change that can actually be confirmed.
 */
export function readBack(dive: Dive, sample: Sample): Readback {
  const soak: ReadbackLine = sample.immersion > 0
    ? sample.immersion >= 5
      ? { label: '连续浸润', value: `${sample.immersion.toFixed(1)} s · 充足`, tone: 'ok' }
      : { label: '连续浸润', value: `${sample.immersion.toFixed(1)} s · 偏短`, tone: 'warn' }
    : { label: '连续浸润', value: '0 s · 瞬时取样', tone: 'bad' };

  const pressure: ReadbackLine = sample.pressureStatus === 'unknown'
    ? { label: '压力', value: '未知 · 无饱和线可比', tone: 'bad' }
    : sample.pressureStatus === 'lagging'
      ? { label: '压力', value: `滞后 · 未落回 ${dive.lagBound.toFixed(2)} bar 容差`, tone: 'warn' }
      : { label: '压力', value: '已稳 · 可算饱和余量', tone: 'ok' };

  const optical: ReadbackLine = sample.opticalStatus === 'blocked'
    ? { label: '光散射', value: '被汽泡遮断 · 相态不可见', tone: 'bad' }
    : sample.opticalStatus === 'attenuated'
      ? { label: '光散射', value: '信号衰减', tone: 'warn' }
      : { label: '光散射', value: '光路清晰', tone: 'ok' };

  const phaseLine: ReadbackLine = sample.phase === 'liquid'
    ? { label: '相态', value: `液相 · ${zoneLabel[sample.zone]}`, tone: 'ok' }
    : sample.phase === 'vapor'
      ? { label: '相态', value: `含汽 · ${zoneLabel[sample.zone]}`, tone: 'bad' }
      : { label: '相态', value: '未决 · 同温可液可汽', tone: 'warn' };

  const verdict: ReadbackLine = sample.usable
    ? { label: '判读', value: '可用', tone: 'ok' }
    : { label: '判读', value: '不可用 · ' + sample.quality.replace('不可用 · ', ''), tone: 'bad' };

  const transitions: string[] = [];
  const start = sample.time - Math.max(sample.immersion, 0);
  type Item = { t: number; kind: 'nuc' | 'col' | 'blocked' | 'unknown' | 'lagging'; confirmed?: boolean };
  const items: Item[] = [];
  for (const record of dive.records) {
    if (record.time < start - .01 || record.time > sample.time + .01) continue;
    if (record.transition) items.push({ t: record.time, kind: record.transition === 'nucleation' ? 'nuc' : 'col', confirmed: record.transitionConfirmed });
    else if (record.opticalStatus === 'blocked') items.push({ t: record.time, kind: 'blocked' });
    else if (record.pressure === null) items.push({ t: record.time, kind: 'unknown' });
    else if (record.pressureStatus === 'lagging') items.push({ t: record.time, kind: 'lagging' });
  }
  // Collapse repeated statuses into spans so the review stays readable.
  const labels: Record<Item['kind'], (confirmed?: boolean) => string> = {
    nuc: c => c ? '可确认 成核 → 含汽' : '未决 成核 → 含汽',
    col: c => c ? '可确认 坍缩 → 液相' : '未决 坍缩 → 液相',
    blocked: () => '汽泡遮断 · 无相态读数',
    unknown: () => '压力未知 · 无饱和参考',
    lagging: () => '压力滞后 · 余量可疑',
  };
  let span: { from: number; to: number; kind: Item['kind']; confirmed?: boolean } | null = null;
  const flush = () => {
    if (!span) return;
    const label = labels[span.kind](span.confirmed);
    const time = span.from === span.to ? `${span.from.toFixed(1)}s` : `${span.from.toFixed(1)}–${span.to.toFixed(1)}s`;
    transitions.push(`${time} ${label}`);
    span = null;
  };
  for (const item of items) {
    if (span && span.kind === item.kind && span.confirmed === item.confirmed && item.t - span.to <= 1.6) {
      span.to = item.t;
    } else {
      flush();
      span = { from: item.t, to: item.t, kind: item.kind, confirmed: item.confirmed };
    }
  }
  flush();
  if (!transitions.length) transitions.push('窗口内无相态转换记录 · 相态沿用悬浮态');

  return {
    sample, verdict, phaseLine, pressure, optical, soak, transitions,
    fingerprint: `${zoneLabel[sample.zone]} / ${pressureLabel[sample.pressureStatus]} / ${opticalLabel[sample.opticalStatus]}`,
  };
}

export type ReviewFilter = 'all' | 'unknown' | 'blocked' | 'confirmed';

export function filterRecords(dive: Dive, filter: ReviewFilter) {
  const records = dive.records;
  if (filter === 'unknown') return records.filter(r => r.pressureStatus === 'unknown' || r.pressureStatus === 'lagging');
  if (filter === 'blocked') return records.filter(r => r.opticalStatus === 'blocked');
  if (filter === 'confirmed') return records.filter(r => r.transitionConfirmed);
  return records;
}

export function countRecords(dive: Dive) {
  const count = (f: ReviewFilter) => filterRecords(dive, f).length;
  return { all: dive.records.length, unknown: count('unknown'), blocked: count('blocked'), confirmed: count('confirmed') };
}
