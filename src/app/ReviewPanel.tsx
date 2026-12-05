import { useState } from 'react';
import { BookOpen, ShieldAlert, Waves } from 'lucide-react';
import type { Dive } from '../shared/document';
import { clock } from '../shared/format';
import { filterRecords, countRecords } from '../features/samples';
import { readBack } from '../features/samples';

export function ReviewPanel({dive,index,setIndex}:{dive:Dive;index:number;setIndex:(n:number)=>void}) {
  const [filter, setFilter] = useState<'all'|'unknown'|'blocked'|'confirmed'>('all');
  const visible = filterRecords(dive, filter);
  const summary = countRecords(dive);
  const shown = Math.min(index, Math.max(0, visible.length - 1));
  const chosen = visible[shown];
  const labels = { all:'全部', unknown:'压力未知/滞后', blocked:'汽泡遮断', confirmed:'可确认转换' } as const;

  return <section className="panel review">
    <header className="panel-head"><div><BookOpen size={17}/><h2>回看</h2></div><span className="instrument">{visible.length} 条 / {dive.records.length} 样本</span></header>
    <div className="panel-body">
      <div className="review-filters" role="tablist" aria-label="回看筛选">
        {(Object.keys(labels) as (keyof typeof labels)[]).map(key =>
          <button key={key} type="button" role="tab" aria-selected={filter===key} onClick={()=>{setFilter(key);setIndex(0);}}>{labels[key]} <b>{summary[key]}</b></button>)}
      </div>
      {!visible.length && <p className="empty">该筛选下没有样本。压力未知需要扫描校准；遮断需要离开强散射区；可确认转换需要压力与光路同时可用。</p>}
      {chosen && <div className="review-detail">
        <div className="review-main">
          <span className="stamp">{clock(chosen.time)} · {Math.round(chosen.position.x)} / {Math.round(560-chosen.position.y)}</span>
          <dl>
            <dt>温度</dt><dd>{chosen.temperature.toFixed(1)} °C</dd>
            <dt>压力</dt><dd>{chosen.pressure===null?'未知':chosen.pressure.toFixed(2)+' bar'}</dd>
            <dt>散射</dt><dd>{chosen.scatter.toFixed(2)}</dd>
            <dt>饱和余量</dt><dd>{chosen.gap===null?'—':(chosen.gap>=0?'+':'')+chosen.gap.toFixed(1)+' °C'}</dd>
            <dt>浸润</dt><dd>{chosen.immersion.toFixed(1)} s</dd>
          </dl>
          <span className={`badge z-${chosen.zone}`}>{chosen.pressureStatus==='unknown'?'压力未知':chosen.pressureStatus==='lagging'?'压力滞后':'压力已稳'} · {chosen.opticalStatus==='blocked'?'汽泡遮断':chosen.opticalStatus==='attenuated'?'光弱':'光路清晰'}</span>
          <span className={`badge p-${chosen.phase}`}>相态 {chosen.phase==='liquid'?'液相':chosen.phase==='vapor'?'含汽':'未决'}{chosen.transition?` · ${chosen.transition==='nucleation'?'成核':'坍缩'} ${chosen.transitionConfirmed?'可确认':'未确认'}`:''}</span>
        </div>
        <ol className="review-nav" aria-label="逐条回看">{visible.map((record,i)=><li key={record.time}><button type="button" aria-current={i===shown} onClick={()=>setIndex(i)}><span>{clock(record.time)}</span><i className={`dot z-${record.zone}`}/></button></li>)}</ol>
      </div>}
      {dive.samples.length>0 && <div className="bottle-readback">
        {dive.samples.map(sample=>{
          const back = readBack(dive, sample);
          return <article key={sample.id} className={sample.usable?'ok':'bad'}>
            <header><strong>S0{sample.id} {back.verdict.value}</strong><small>{back.fingerprint}</small></header>
            <p><Waves size={12}/> {back.phaseLine.label}：{back.phaseLine.value}</p>
            <p><ShieldAlert size={12}/> {back.pressure.label}：{back.pressure.value}</p>
            <p>光：{back.optical.value} · {back.soak.value}</p>
            <ul>{back.transitions.map((line,i)=><li key={i}>{line}</li>)}</ul>
          </article>;
        })}
      </div>}
    </div>
  </section>;
}
