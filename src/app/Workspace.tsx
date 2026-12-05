import { Anchor, Circle, Waves, Gauge } from 'lucide-react';
import { Chart } from '../features/terrain';
import { Helm } from '../features/pilot';
import { SensorPanel, Timeline, MIN_LAG_BOUND, MAX_LAG_BOUND } from '../features/sensors';
import { SamplePanel, readBack } from '../features/samples';
import { MissionPanel } from '../features/mission';
import { clock } from '../shared/format';
import { useDive } from './useDive';
import { useState } from 'react';
import { ReviewPanel } from './ReviewPanel';

export function Workspace() {
  const m=useDive();
  const {dive}=m;
  const [review, setReview] = useState(0);
  return <main className="workspace">
    <header className="masthead">
      <div className="mast-id"><div className="brand-mark"><Waves size={26}/></div><div><span>TIDE MARK / SUBSEA EXPLORATION</span><h1>潮痕 <small>海底热泉探测</small></h1></div></div>
      <div className="operation"><span><Circle size={8} fill="currentColor"/> {dive.outcome==='active'?'潜航进行中':dive.outcome==='returned'?'完成航次':'航次中止'}</span><strong>{clock(dive.time)} <small>任务时钟</small></strong></div>
    </header>
    <div className="deck">
      <Chart dive={dive} navigate={m.navigate}/>
      <aside className="controls">
        <Helm dive={dive} throttle={m.throttle} setThrottle={m.setThrottle} move={m.move} hover={m.hover}/>
        <SensorPanel dive={dive} channel={m.channel} setChannel={m.setChannel} scan={m.scan}/>
        <div className="panel lag-panel"><header className="panel-head"><div><Gauge size={15}/><h2>压力仪滞后容差</h2></div><span className="instrument">{dive.lagBound.toFixed(2)} bar</span></header>
          <div className="panel-body"><label className="range">容差 <strong>{dive.lagBound.toFixed(2)} bar</strong>
            <input type="range" min={MIN_LAG_BOUND} max={MAX_LAG_BOUND} step=".05" value={dive.lagBound} onChange={e=>m.setLagBound(+e.target.value)}/>
          </label><small className="hint">读数与静水压差超过此值时记为「压力滞后」。悬停越久越易落回容差。</small></div>
        </div>
      </aside>
      <Timeline dive={dive}/>
      <div className="bottom-row">
        <SamplePanel dive={dive} sample={m.sample} hover={m.hover}/>
        <MissionPanel dive={dive} route={m.route} survey={m.survey} followSurvey={m.followSurvey} reset={m.reset}/>
        <ReviewPanel dive={dive} index={review} setIndex={setReview}/>
      </div>
    </div>
    <footer className="ship"><span><Anchor size={15}/> ROV－07 · 北沟调查航次</span>
      {m.following?<button onClick={m.stop}>停止航行</button>:dive.survey?<button onClick={m.followSurvey}>沿复测路线</button>:dive.route&&dive.outcome==='active'?<button onClick={m.follow}>沿规划线路返航</button>:null}
      <span>等深线间隔 26 m · 温度/压力/散射同轴采样</span></footer>
  </main>;
}
