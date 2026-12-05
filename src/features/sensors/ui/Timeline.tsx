import { useRef, useEffect } from 'react';
import type { Dive } from '../../../shared/document';
import { clock } from '../../../shared/format';

const W = 640, H = 156, PAD = { l: 34, r: 58, t: 16, b: 24 };
const TEMP_TOP = PAD.t, TEMP_BOTTOM = 86, PRES_TOP = 96, PRES_BOTTOM = H - PAD.b, BAND = 10;

export function Timeline({ dive }: { dive: Dive }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const records = dive.records;

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.font = '10px monospace';

    if (records.length < 2) {
      ctx.fillStyle = '#8fb0b6';
      ctx.fillText('悬停或行驶后开始记录同轴样本', PAD.l, H / 2);
      return;
    }
    const t0 = records[0].time, t1 = Math.max(records.at(-1)!.time, t0 + 1);
    const x0 = PAD.l, x1 = W - PAD.r;
    const tx = (t: number) => x0 + (t - t0) / (t1 - t0) * (x1 - x0);

    // Lane separators.
    ctx.strokeStyle = '#29434c'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, PRES_TOP - 6); ctx.lineTo(x1, PRES_TOP - 6); ctx.stroke();

    // Temperature lane.
    const temps = records.map(r => r.temperature);
    const tempLo = Math.floor(Math.min(...temps) - .5);
    const tempHi = Math.max(tempLo + 1, Math.ceil(Math.max(...temps) + .5));
    const ty = (v: number) => TEMP_BOTTOM - (v - tempLo) / (tempHi - tempLo) * (TEMP_BOTTOM - TEMP_TOP);
    ctx.strokeStyle = '#f2b48855'; ctx.lineWidth = 1;
    for (const v of [tempHi, tempLo]) { ctx.beginPath(); ctx.moveTo(x0, ty(v)); ctx.lineTo(x1, ty(v)); ctx.stroke(); }
    ctx.fillStyle = '#8fb0b6';
    ctx.fillText(`${tempHi}`, 4, ty(tempHi) + 3);
    ctx.fillText(`${tempLo}`, 4, ty(tempLo) + 3);
    ctx.fillStyle = '#f2b488'; ctx.fillText('温度 °C', 4, TEMP_TOP - 4);
    ctx.strokeStyle = '#f2b488'; ctx.lineWidth = 1.4; ctx.beginPath();
    records.forEach((r, i) => { const x = tx(r.time), y = ty(r.temperature); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();

    // Pressure lane, separate scale, only where a value exists.
    const pressures = records.map(r => r.pressure).filter((p): p is number => p !== null);
    ctx.fillStyle = '#7cf3d3'; ctx.fillText('压力 bar', 4, PRES_TOP + 6);
    if (pressures.length > 0) {
      const pLo = Math.floor(Math.min(...pressures) - .4), pHi = Math.ceil(Math.max(...pressures) + .4);
      const span = Math.max(.9, pHi - pLo);
      const py = (v: number) => PRES_BOTTOM - (v - pLo) / span * (PRES_BOTTOM - PRES_TOP);
      ctx.strokeStyle = '#7cf3d355'; ctx.lineWidth = 1;
      for (const v of [pHi, pLo]) { ctx.beginPath(); ctx.moveTo(x0, py(v)); ctx.lineTo(x1, py(v)); ctx.stroke(); }
      ctx.setLineDash([3, 3]); ctx.strokeStyle = '#7cf3d3'; ctx.beginPath();
      let started = false;
      for (const r of records) {
        if (r.pressure === null) { started = false; continue; }
        const x = tx(r.time), y = py(r.pressure);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.setLineDash([]);
      // Lagging spans are shaded so the reader sees when saturation was suspect.
      for (let i = 1; i < records.length; i++) {
        const r = records[i], prev = records[i-1];
        const suspect = r.pressureStatus === 'lagging' || r.pressureStatus === 'unknown';
        if (!suspect) continue;
        ctx.fillStyle = '#7cf3d318'; ctx.fillRect(tx(prev.time), PRES_TOP, Math.max(1, tx(r.time) - tx(prev.time)), PRES_BOTTOM - PRES_TOP);
      }
      ctx.fillStyle = '#7cf3d3'; ctx.fillText(`${pHi.toFixed(1)}`, x1 + 4, py(pHi) + 3);
      ctx.fillText(`${pLo.toFixed(1)}`, x1 + 4, py(pLo) + 3);
    } else {
      ctx.fillStyle = '#8fb0b6'; ctx.fillText('压力未知 · 等待首次接触读数', x0 + 6, PRES_TOP + 18);
    }

    // Phase band under both lanes.
    const bandTop = H - BAND;
    for (let i = 1; i < records.length; i++) {
      const b = records[i];
      const xa = tx(records[i - 1].time), xb = tx(b.time);
      const color = b.zone === 'liquid' ? '#3d8f72' : b.zone === 'vapor' ? '#d8985a' : b.zone === 'hysteresis' ? '#7c86b4' : '#6c7b80';
      ctx.fillStyle = color; ctx.fillRect(xa, bandTop, Math.max(1, xb - xa), BAND);
      if (b.zone === 'hysteresis' || b.zone === 'unknown') {
        ctx.strokeStyle = '#ffffff40';
        for (let x = xa; x < xb; x += 5) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + 3, bandTop); ctx.stroke(); }
      }
      if (b.pressureStatus === 'unknown' || b.pressureStatus === 'lagging') {
        ctx.strokeStyle = '#7cf3d3aa'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(xb, bandTop); ctx.lineTo(xb, bandTop + BAND); ctx.stroke();
      }
      if (b.opticalStatus === 'blocked') {
        ctx.strokeStyle = '#d98a5f'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(xb, bandTop - 3); ctx.lineTo(xb, H); ctx.stroke();
      }
      if (b.transition) {
        ctx.strokeStyle = b.transitionConfirmed ? '#ffe6a8' : '#98a4a6'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(xb, PAD.t - 6); ctx.lineTo(xb, bandTop); ctx.stroke();
      }
    }
    ctx.fillStyle = '#8fb0b6';
    ctx.fillText(clock(t0), x0, H - 2);
    ctx.fillText(clock(t1), x1 - 30, H - 2);
  }, [records]);

  const last = records.at(-1);
  return <section className="panel timeline-panel">
    <header className="panel-head"><div><h2>同轴采样</h2></div><span className="instrument">{last ? `末样本 ${clock(last.time)} · ${records.length} 条` : '尚未采样'}</span></header>
    <div className="timeline-wrap">
      <canvas ref={ref} width={W} height={H} role="img" aria-label="同一时间轴上的温度、压力与光散射采样；底部条带标注液相、回滞带、含汽、压力未知和汽泡遮断"/>
      <div className="timeline-legend">
        <span className="k-liquid">液相</span><span className="k-hyst">回滞带/未决</span><span className="k-vapor">含汽</span>
        <span className="k-block">遮断红线</span><span className="k-pressure">压力虚线</span><span className="k-lag">滞后/未知底纹</span>
        <span className="k-transition">转换黄线（灰＝未确认）</span>
      </div>
    </div>
  </section>;
}
