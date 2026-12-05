import { useEffect, useMemo, useRef } from 'react';
import { Compass, Radar, Info } from 'lucide-react';
import type { Dive } from '../../../shared/document';
import { WORLD, type Point } from '../../../shared/geometry';
import { location } from '../../../shared/format';
import { relief } from '../lib/drawRelief';
import { paintChart } from '../lib/drawChart';
import { phaseField, fieldCoverage } from '../lib/phaseMap';
import { seabed, visibility, waterAt } from '../model/field';
import { opticalLabel, scatterAt, zoneLabel } from '../../sensors/lib/phase';
import { useState } from 'react';

export function Chart({ dive, navigate }: { dive: Dive; navigate: (p: Point) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLCanvasElement>(null);
  const [showOverlay, setShowOverlay] = useState(true);
  const field = useMemo(() => phaseField(dive), [dive]);
  const coverage = useMemo(() => fieldCoverage(field), [field]);
  useEffect(() => {
    const ctx=canvas.current?.getContext('2d');
    if (!ctx) return;
    base.current ??= relief();
    paintChart(ctx,base.current,dive, showOverlay ? field : null);
  },[dive,field,showOverlay]);
  const p=dive.vehicle.position;
  const fog=visibility(waterAt(p,dive.time));
  const record=dive.records.at(-1);
  const optical=record?.opticalStatus??'clear';
  const scatter=record?.scatter??scatterAt(.2,'liquid',dive.time);
  return <section className="panel chart">
    <header className="panel-head"><div><Radar size={18}/><h2>海底测绘</h2></div>
      <span className="instrument"><Compass size={15}/> 正北朝上</span></header>
    <div className="chart-screen">
      <canvas ref={canvas} width={WORLD.width} height={WORLD.height} aria-label="海底地形、温压相区分界与潜航器位置"
        onPointerDown={event => {
          const r=event.currentTarget.getBoundingClientRect();
          navigate({ x:(event.clientX-r.left)*WORLD.width/r.width, y:(event.clientY-r.top)*WORLD.height/r.height });
        }}/>
      <div className="chart-label"><strong>北沟热泉区</strong><small>深度 {Math.round(seabed(p))} m</small></div>
      <div className="fog-label">目视 {Math.round(fog*(1-.5*Math.max(0,scatter-.5)))} m</div>
      <div className="phase-key">
        <span className="k-liquid">液相</span><span className="k-hyst">回滞带 / 未决</span><span className="k-vapor">含汽</span>
        <span className="k-unsup">无证据</span><span className="k-sat">饱和线（推算）</span>
        <button className="key-toggle" onClick={()=>setShowOverlay(v=>!v)} aria-pressed={showOverlay}>{showOverlay?'隐藏分界':'显示分界'}</button>
      </div>
      {optical==='blocked' && <div className="occlusion">汽泡遮断 · {opticalLabel[optical]} · 相区暂不可见</div>}
    </div>
    <div className="coverage"><Info size={12}/> 证据覆盖 {Math.round(100*coverage.supported/coverage.total)}% · 液 {coverage.liquid} / 汽 {coverage.vapor} / 未决 {coverage.hyst} 格 · 空白为无证据区</div>
    <footer className="chart-footer"><span>{location(p.x,p.y)} · 深度 {Math.round(seabed(p))} m · {record?zoneLabel[record.zone]:'未决'}</span><span>点击海图航行 · 方向键或面板微调</span></footer>
  </section>;
}
