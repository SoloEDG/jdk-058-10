import { useCallback, useEffect, useState } from 'react';
import { distance, DOCK, type Point } from '../shared/geometry';
import type { Channel, Dive, Event } from '../shared/document';
import { event, initialDive, planRoute, planSurvey } from '../features/mission';
import { maneuver } from '../features/pilot';
import { bottleCount, collect } from '../features/samples';
import { advanceScience, newReading, scanCost } from '../features/sensors';
import { blocked } from '../features/terrain';

const TICK_MS = 145;
const IDLE_DT = .9;
const HOVER_SECONDS = 7;

type Notice = { type: Event['type']; text: string };

function logAll(dive: Dive, notices: Notice[]): Dive {
  let next = dive;
  for (const notice of notices) next = event(next, notice.type, notice.text);
  return next;
}

function afterMotion(current: Dive, from: Point, to: Point, dt: number): Dive {
  const science = advanceScience(current, from, to, dt, true);
  let next = logAll(science.dive, science.notices);
  next = { ...next, trail: [...next.trail, to] };
  if (!next.vehicle.charge || !next.vehicle.hull) {
    return event({ ...next, outcome: 'lost' }, 'lost', '潜航任务中止 · 能源或艇体耗尽');
  }
  if (distance(next.vehicle.position, DOCK) < 24 && next.trail.some(p => distance(p, DOCK) > 55)) {
    return event({ ...next, outcome: 'returned', route: null, survey: null }, 'dock',
      `已返回母船 · ${next.samples.filter(s => s.usable).length} 瓶可用 / 共 ${next.samples.length} 瓶`);
  }
  return next;
}

function idle(current: Dive): Dive {
  const dt = current.hoverLeft > 0 ? Math.min(IDLE_DT, current.hoverLeft) : IDLE_DT;
  const science = advanceScience(current, current.vehicle.position, current.vehicle.position, dt, false);
  return logAll({
    ...science.dive,
    time: current.time + dt,
    hoverLeft: Math.max(0, current.hoverLeft - dt),
  }, science.notices);
}

export function useDive() {
  const [dive, setDive] = useState<Dive>(initialDive);
  const [throttle, setThrottle] = useState(3);
  const [channel, setChannel] = useState<Channel>('thermal');
  const [course, setCourse] = useState<Point[]>([]);
  const active = dive.outcome === 'active';

  const idleTick = useCallback(() => {
    setDive(current => {
      if (current.outcome !== 'active') return current;
      return idle(current);
    });
  }, []);

  // The science clock runs even when the vehicle is parked, so pressure settles.
  useEffect(() => {
    if (!active || course.length > 0) return;
    const timer = setTimeout(idleTick, dive.hoverLeft > 0 ? TICK_MS : 900);
    return () => clearTimeout(timer);
  }, [active, course.length, dive.time, dive.hoverLeft, idleTick]);

  useEffect(() => {
    if (!active || course.length === 0) return;
    const timer = setTimeout(() => {
      const destination = course[0];
      const result = maneuver(dive.vehicle, destination, dive.time, throttle, true);
      if (result.vehicle === dive.vehicle) return;
      const moved = afterMotion({ ...dive, vehicle: result.vehicle, time: result.time, hoverLeft: 0 }, dive.vehicle.position, result.vehicle.position, result.dt);
      const next = result.collision ? event(moved, 'dive', '航道受阻 · 艇体受损 · 航向已中止') : moved;
      setDive(next);
      if (result.collision || next.outcome !== 'active' || next.time - dive.time < 1e-6) { setCourse([]); return; }
      if (distance(next.vehicle.position, destination) < 1.01) {
        const stop = next.survey?.stops.find(s => distance(s.position, destination) < 2);
        setCourse(course.slice(1));
        if (stop) {
          setDive(current => event({ ...current, hoverLeft: stop.dwell, soakTransition: null },
            'hover', `抵达复测点 · 悬停 ${stop.dwell.toFixed(0)} 秒 · ${stop.note}`));
        }
      }
    }, TICK_MS);
    return () => clearTimeout(timer);
  }, [active, course, dive, throttle]);

  const advanceTo = useCallback((p: Point) => {
    setCourse([]);
    setDive(current => {
      if (current.outcome !== 'active') return current;
      const result = maneuver(current.vehicle, p, current.time, throttle);
      if (result.vehicle === current.vehicle) return current;
      const moved = afterMotion({ ...current, vehicle: result.vehicle, time: result.time, hoverLeft: 0, soakTransition: null }, current.vehicle.position, result.vehicle.position, result.dt);
      return result.collision ? event(moved, 'dive', '航道受阻 · 艇体受损') : moved;
    });
  }, [throttle]);

  const move = useCallback((p: Point) => {
    const from = dive.vehicle.position;
    advanceTo({ x: from.x + p.x * 100, y: from.y + p.y * 100 });
  }, [advanceTo, dive.vehicle.position]);

  const navigate = useCallback((p: Point) => {
    if (!blocked(p)) setCourse([p]);
  }, []);

  const scan = useCallback(() => {
    setCourse([]);
    setDive(current => {
      if (current.outcome !== 'active' || current.vehicle.charge <= scanCost(channel)) return current;
      const reading = newReading(current, channel, current.gauge);
      const sync = current.gauge === null ? '压力未知 · 需悬停让压力仪沉降' : `压力 ${current.gauge.toFixed(2)} bar`;
      return event({
        ...current,
        readings: [...current.readings, reading],
        vehicle: { ...current.vehicle, charge: current.vehicle.charge - scanCost(channel) },
      }, 'scan', `${channel === 'thermal' ? '温度' : '化学'}扫描 · ${reading.temperature.toFixed(1)} °C / ${reading.chemical.toFixed(2)} a.u. · ${sync}`);
    });
  }, [channel]);

  const sample = useCallback(() => {
    setCourse([]);
    setDive(current => {
      if (current.outcome !== 'active' || current.samples.length >= bottleCount || current.vehicle.charge <= 2) return current;
      const bottle = collect(current);
      const withBottle = event({ ...current, route: null, samples: [...current.samples, bottle], vehicle: { ...current.vehicle, charge: current.vehicle.charge - 2 } },
        'sample', `S0${bottle.id} 封存 · ${bottle.verdict} · ${bottle.usable ? '可用' : '不可用'}（${bottle.immersion.toFixed(1)} s 连续浸润）`);
      return event(withBottle, 'bubble', `S0${bottle.id} 判读 · ${bottle.quality}`);
    });
  }, []);

  const hover = useCallback(() => {
    setCourse([]);
    setDive(current => current.outcome === 'active'
      ? event({ ...current, hoverLeft: HOVER_SECONDS, soakTransition: null }, 'hover', `原地悬停 ${HOVER_SECONDS} 秒 · 压力计开始沉降`)
      : current);
  }, []);

  const route = useCallback(() => {
    setCourse([]);
    setDive(current => {
      if (current.outcome !== 'active') return current;
      const planned = planRoute(current.vehicle.position, current.samples, throttle);
      return event({ ...current, route: planned }, 'route', planned
        ? (planned.hasEvidence ? '重绘返航线路 · 已纳入样本风险' : '描绘初步返航线路 · 仅依据地形')
        : '此处暂未找到连通路线');
    });
  }, [throttle]);

  const survey = useCallback(() => {
    setCourse([]);
    setDive(current => {
      if (current.outcome !== 'active') return current;
      const planned = planSurvey(current);
      return event({ ...current, survey: planned }, 'survey', planned
        ? `规划复测 · ${planned.stops.length} 处悬停 · ${planned.reason}`
        : '近场找不到能显著降低不确定性的悬停点');
    });
  }, []);

  const follow = useCallback(() => {
    if (dive.route && distance(dive.vehicle.position, DOCK) > 24) {
      const current = planRoute(dive.vehicle.position, dive.samples, throttle);
      if (current) setCourse(current.points.slice(1));
    }
  }, [dive.route, dive.samples, dive.vehicle.position, throttle]);

  const followSurvey = useCallback(() => {
    if (!dive.survey) return;
    setCourse(dive.survey.points.slice(1));
  }, [dive.survey]);

  const stop = useCallback(() => setCourse([]), []);
  const setLagBound = useCallback((value: number) => {
    setDive(current => event({ ...current, lagBound: value }, 'dive', `压力滞后容差设为 ${value.toFixed(2)} bar`));
  }, []);
  const reset = useCallback(() => {
    setCourse([]); setChannel('thermal'); setThrottle(3); setDive(initialDive());
  }, []);

  return {
    dive, throttle, setThrottle, channel, setChannel,
    navigate, move, scan, sample, hover, route, follow, survey, followSurvey,
    reset, setLagBound, stop, following: course.length > 0,
  };
}
