import { FlaskConical } from 'lucide-react';
import type { Dive } from '../../../shared/document';
import { location } from '../../../shared/format';
import { opticalLabel, pressureLabel, zoneLabel } from '../../sensors/lib/phase';
import { bottleCount } from '../model/bottles';

const REQUIRED = 5;

export function SamplePanel({dive,sample,hover}:{dive:Dive;sample:()=>void;hover:()=>void}) {
  const soak = dive.immersion;
  return <section className="panel bottles"><header className="panel-head"><div><FlaskConical size={17}/><h2>样本采集</h2></div><span className="instrument">{dive.samples.filter(s=>s.usable).length} 可用 / {dive.samples.length} 已封存（{bottleCount} 瓶）</span></header>
    <div className="panel-body">
      <div className="soak" data-ready={soak>=REQUIRED}>
        <span>连续浸润 <strong>{soak.toFixed(1)} s</strong>{dive.hoverLeft>0?<em> · 悬停中 {dive.hoverLeft.toFixed(0)} s</em>:null}</span>
        <meter min="0" max={REQUIRED} value={Math.min(REQUIRED, soak)} aria-label="连续浸润时长"/>
        <small>{soak>=REQUIRED?'达可用阈值':`还需 ${(REQUIRED-soak).toFixed(1)} s · 移动会清零`}</small>
      </div>
      <div className="bottle-grid">{Array.from({length:bottleCount},(_,i)=>{
        const item=dive.samples[i];
        return <div className={item?(item.usable?'sealed':'spoiled'):''} key={i}>
          <span>S0{i+1}</span>
          <strong>{item?item.verdict:'空瓶'}</strong>
          <small>{item?item.temperature.toFixed(1)+' °C · '+item.chemical.toFixed(2)+' a.u.':'等待采样'}</small>
          {item&&<small>{zoneLabel[item.zone]} · {pressureLabel[item.pressureStatus]} · {opticalLabel[item.opticalStatus]}</small>}
          {item&&<small>{item.usable?'可用 · 证据完整':item.quality}</small>}
          {item&&<small>{location(item.position.x,item.position.y)} · {item.immersion.toFixed(1)} s</small>}
        </div>;
      })}</div>
      <div className="sample-actions">
        <button className="action" onClick={hover} disabled={dive.outcome!=='active'}>原地悬停</button>
        <button className="action full" onClick={sample} disabled={dive.outcome!=='active'||dive.samples.length>=bottleCount||dive.vehicle.charge<=2}>封存当前位置样本 <span>−2% 电量</span></button>
      </div>
      <small className="hint">瓶子按实际连续浸润评价：移动即清零；压力未知、汽泡遮断或含汽时不可用。</small>
    </div>
  </section>;
}
