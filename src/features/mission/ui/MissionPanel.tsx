import { useState } from 'react';
import { ClipboardList, Download, FileSpreadsheet, RotateCcw, Route as RouteIcon, ScanSearch, ChevronRight } from 'lucide-react';
import type { Dive } from '../../../shared/document';
import { clock } from '../../../shared/format';
import { downloadDive, exportCsv } from '../model/events';

export function MissionPanel({dive,route,survey,followSurvey,reset}:{dive:Dive;route:()=>void;survey:()=>void;followSurvey:()=>void;reset:()=>void}) {
  const [opens, setOpens] = useState<number|null>(null);
  return <section className="panel mission">
    <header className="panel-head"><div><ClipboardList size={17}/><h2>任务日志</h2></div>
      <div className="head-actions">
        <button className="icon" title="下载完整日志（JSON）" aria-label="下载完整日志" onClick={()=>downloadDive(dive)}><Download size={16}/></button>
        <button className="icon" title="导出同轴采样表（CSV）" aria-label="导出同轴采样表" onClick={()=>exportCsv(dive)}><FileSpreadsheet size={16}/></button>
      </div>
    </header>
    <div className="panel-body">
      <div className="mission-actions">
        <button className="action" disabled={dive.outcome!=='active'} onClick={route}><RouteIcon size={16}/> 规划返航</button>
        <button className="action" disabled={dive.outcome!=='active'} onClick={survey}><ScanSearch size={16}/> 规划复测</button>
        <button className="icon" aria-label="开始新任务" title="开始新任务" onClick={reset}><RotateCcw size={17}/></button>
      </div>
      <p className="return-status" role="status">{dive.outcome==='returned'?'已安全返回':dive.outcome==='lost'?'任务中止 · 能源或艇体耗尽':dive.route?`${dive.route.hasEvidence?'已纳入样本风险':'仅依据地形'} · 预估 ${Math.ceil(dive.route.estimate)}% 电量${dive.route.estimate>dive.vehicle.charge?' · 电量不足':''}`:'寻找羽流，悬停浸润后封存样本并规划返航。'}</p>
      {dive.survey && <div className="survey-card">
        <strong>复测路线 · {dive.survey.stops.length} 处悬停</strong>
        <small>{dive.survey.reason}。校验点按可确认读数排序，未决与遮断较高的点不排入。</small>
        <ul>{dive.survey.stops.map((stop,i)=><li key={i} className={stop.resolved?'ok':''}><span>P{i+1} {stop.resolved?'可决':'部分未决'}</span><small>{stop.confirmable*100|0}% 可确认 · {stop.blocked*100|0}% 遮断 · {stop.undecided*100|0}% 回滞 · {stop.dwell}s</small></li>)}</ul>
        <button className="action full" onClick={followSurvey} disabled={dive.outcome!=='active'}>按复测路线走 <span>{Math.ceil(dive.survey.estimate)}% 电量</span></button>
      </div>}
      <ol className="event-list">{dive.events.map((item,index)=><li key={dive.events.length-index} onClick={()=>setOpens(opens===index?null:index)}>
        <time>{clock(item.time)}</time>
        <span className={`t-${item.type}`}>{item.text}</span>
        {opens===index && item.position && <small className="event-xy">{Math.round(item.position.x)} / {Math.round(560-item.position.y)}</small>}
        <ChevronRight size={12} className="chev"/>
      </li>)}</ol>
    </div>
  </section>;
}
