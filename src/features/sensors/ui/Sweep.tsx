import { useEffect, useRef } from 'react';
import type { OpticalStatus, Phase } from '../../../shared/document';
import { opticalLabel } from '../lib/phase';

export function Sweep({ samples, identified, scatter, phase, optical }: { samples: number[]; identified: boolean; scatter: number; phase: Phase; optical: OpticalStatus }) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=ref.current?.getContext('2d');
    if(!ctx) return;
    ctx.clearRect(0,0,112,112);
    ctx.strokeStyle='#346373';ctx.lineWidth=1;
    for(const r of [17,30,44]) {ctx.beginPath();ctx.arc(56,56,r,0,Math.PI*2);ctx.stroke();}
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      ctx.beginPath();ctx.moveTo(56,56);ctx.lineTo(56+Math.cos(a)*46,56+Math.sin(a)*46);ctx.stroke();
      if(identified) {
        const reach=samples[i]*43*(1-.55*Math.max(0,scatter-.5));
        ctx.strokeStyle= optical==='blocked' ? '#e9a26e' : '#8ef0d0';
        ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(56,56);
        ctx.lineTo(56+Math.cos(a)*reach,56+Math.sin(a)*reach);ctx.stroke();
        ctx.strokeStyle='#346373';ctx.lineWidth=1;
      }
    }
    if (optical==='blocked') {
      ctx.strokeStyle='#e9a26e88';
      for (let i=0;i<9;i++) ctx.fillRect((i*13+3)%108, (i*29+7)%108, 3, 3);
    }
    ctx.fillStyle= phase==='vapor' ? '#f3c184' : '#b3eedf';
    ctx.fillRect(54,54,4,4);
  },[samples,identified,scatter,phase,optical]);
  const text = optical==='blocked' ? `光散射光路遮断 · ${scatter.toFixed(2)}`
    : identified ? `最近扫描方向强度，从东起顺时针，${samples.map(n=>Math.round(n*100)+'%').join('，')}`
    : `等待传感器扫描 · ${opticalLabel[optical]}`;
  return <canvas ref={ref} width="112" height="112" aria-label={text}/>;
}
