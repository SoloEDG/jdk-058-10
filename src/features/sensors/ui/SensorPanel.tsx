import { Radio, Gauge } from 'lucide-react';
import type { Channel, Dive } from '../../../shared/document';
import { phaseGap } from '../../terrain';
import { zoneLabel, pressureLabel, opticalLabel } from '../lib/phase';
import { scanCost } from '../model/readings';
import { Sweep } from './Sweep';

export function SensorPanel({dive,channel,setChannel,scan}:{dive:Dive;channel:Channel;setChannel:(v:Channel)=>void;scan:()=>void}) {
  const last=dive.readings.at(-1);
  const now=dive.records.at(-1);
  const gap=now?.gap;
  const zone=now?.zone??'unknown';
  const readable=last && last.time===dive.time;
  return <section className="panel side-panel"><header className="panel-head"><div><Radio size={17}/><h2>传感器扫描</h2></div><span className="instrument">{dive.readings.length} 次</span></header>
    <div className="panel-body">
      <div className="segmented">
        <button type="button" aria-pressed={channel==='thermal'} onClick={()=>setChannel('thermal')}>温度</button>
        <button type="button" aria-pressed={channel==='chemical'} onClick={()=>setChannel('chemical')}>化学</button>
      </div>
      {readable
        ? <div className="sensor-data"><Sweep samples={last.bearing??[]} identified scatter={last.scatter} phase={last.phase} optical={last.opticalStatus}/>
            <div><dl>
              <dt>水温</dt><dd>{last.temperature.toFixed(1)} °C</dd>
              <dt>溶质信号</dt><dd>{last.chemical.toFixed(2)} a.u.</dd>
            </dl><small>上次 {last.channel==='thermal'?'温度':'化学'}扫描 · {Math.round(last.range)} m</small></div></div>
        : <div className="sensor-data"><Sweep samples={[]} identified scatter={now?.scatter??.2} phase={now?.phase??'liquid'} optical={now?.opticalStatus??'clear'}/>
            <div><dl>
              <dt>水温</dt><dd>{now?now.temperature.toFixed(1)+' °C':'—'}</dd>
          <dt>汽泡散射</dt><dd>{now?now.scatter.toFixed(2):'—'}</dd>
            </dl><small>发射扫描以读取波束方向</small></div></div>}
      <div className="phase-strip" data-zone={zone}>
        <span><Gauge size={13}/>{pressureLabel[now?.pressureStatus??(dive.gauge===null?'unknown':'known')]}</span>
        <span>{zoneLabel[zone]}</span>
      </div>
      <button className="action full" onClick={scan} disabled={dive.outcome!=='active'||dive.vehicle.charge<=scanCost(channel)}>发射扫描 <span>−{scanCost(channel)}% 电量</span></button>
    </div>
  </section>;
}
