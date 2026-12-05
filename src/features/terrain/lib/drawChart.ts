import type { Dive, Zone } from '../../../shared/document';
import { DOCK, WORLD, type Point } from '../../../shared/geometry';
import { phaseGap, saturationTemperature, waterAt, visibility } from '../model/field';
import { CELL, COLS, ROWS, type PhaseField } from './phaseMap';

function dot(ctx: CanvasRenderingContext2D, p: Point, r: number, color: string) {
  ctx.beginPath(); ctx.arc(p.x,p.y,r,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
}

const SAMPLE_OF: Record<string, [number, number, number, number]> = {
  liquid: [47, 143, 120, 78],
  vapor: [216, 152, 90, 96],
  hysteresis: [124, 134, 180, 92],
};

const ZONE_RGB: Record<string, [number, number, number]> = {
  liquid: [70, 190, 145],
  vapor: [222, 148, 78],
  hysteresis: [140, 148, 200],
};
const ZONE_STROKE: Record<string, string> = {
  liquid: '#7ce7bd',
  vapor: '#f0b06a',
  hysteresis: '#b7bdf0',
};

/**
 * Draw the measured-only phase field. Unsupported cells stay blank on purpose,
 * and the boundary is traced between neighbouring supported cells of different
 * class so the reader sees where the interpolation changes its answer.
 */
function paintField(ctx: CanvasRenderingContext2D, field: PhaseField) {
  const stamp = document.createElement('canvas');
  stamp.width = WORLD.width; stamp.height = WORLD.height;
  const paint = stamp.getContext('2d')!;
  const image = paint.createImageData(WORLD.width, WORLD.height);

  for (let gy = 0; gy < ROWS; gy++) {
    for (let gx = 0; gx < COLS; gx++) {
      const i = gy * COLS + gx;
      const kind = field.klass[i];
      const rgb = ZONE_RGB[kind];
      if (!rgb) continue;
      const alpha = kind === 'hysteresis' ? .38 : kind === 'vapor' ? .5 : .34;
      for (let y = gy * CELL; y < Math.min(WORLD.height, (gy + 1) * CELL); y++) {
        for (let x = gx * CELL; x < Math.min(WORLD.width, (gx + 1) * CELL); x++) {
          const at = (y * WORLD.width + x) * 4;
          image.data[at] = rgb[0];
          image.data[at + 1] = rgb[1];
          image.data[at + 2] = rgb[2];
          image.data[at + 3] = Math.round(255 * alpha);
        }
      }
    }
  }
  paint.putImageData(image, 0, 0);
  ctx.save();
  ctx.globalAlpha = .5;
  ctx.filter = 'blur(1px)';
  ctx.drawImage(stamp, 0, 0);
  ctx.filter = 'none';
  ctx.globalAlpha = 1;

  // Boundary trace between classes (only where both cells carry evidence).
  const at = (gx: number, gy: number) => (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS ? 'unsupported' : field.klass[gy * COLS + gx]);
  const line = (x0: number, y0: number, x1: number, y1: number, color: string) => {
    ctx.strokeStyle = color; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };
  for (let gy = 0; gy < ROWS; gy++) {
    for (let gx = 0; gx < COLS; gx++) {
      const here = field.klass[gy * COLS + gx];
      if (here === 'unsupported') continue;
      const right = at(gx + 1, gy), below = at(gx, gy + 1);
      const x = (gx + 1) * CELL, y = (gy + 1) * CELL;
      if (right !== 'unsupported' && right !== here) {
        const color = ZONE_STROKE[here === 'hysteresis' ? right : here] ?? '#ffffff88';
        line(x, gy * CELL, x, y, color);
      }
      if (below !== 'unsupported' && below !== here) {
        const color = ZONE_STROKE[here === 'hysteresis' ? below : here] ?? '#ffffff88';
        line(gx * CELL, y, x, y, color);
      }
    }
  }
  ctx.restore();
}

/**
 * Draw the phase chart on top of the relief at the current science clock.
 * The contour is interpolated from evidence only; inside the hysteresis band it
 * is deliberately left as an undecided strip instead of a guessed line.
 */
export function paintChart(ctx: CanvasRenderingContext2D, base: HTMLCanvasElement, dive: Dive, field: PhaseField | null) {
  const { x,y }=dive.vehicle.position;
  ctx.drawImage(base,0,0);
  if (field) paintField(ctx, field);
  const fade=ctx.createRadialGradient(x,y,20,x,y,visibility(waterAt({x,y},dive.time)));
  fade.addColorStop(0,'#06131b00'); fade.addColorStop(.8,'#07131d28'); fade.addColorStop(1,'#050f19ae');
  ctx.fillStyle=fade; ctx.fillRect(0,0,WORLD.width,WORLD.height);
  ctx.strokeStyle='#8db9cc30'; ctx.lineWidth=1; ctx.beginPath();
  for(let i=0;i<WORLD.width;i+=80){ctx.moveTo(i,0);ctx.lineTo(i,WORLD.height);}
  for(let i=0;i<WORLD.height;i+=80){ctx.moveTo(0,i);ctx.lineTo(WORLD.width,i);}
  ctx.stroke();
  ctx.font='12px monospace'; ctx.fillStyle='#b1ced1';
  for(let i=80;i<WORLD.width;i+=160) ctx.fillText(String(i).padStart(3,'0'),i+5,18);
  for(let i=80;i<WORLD.height;i+=160) ctx.fillText(String(560-i).padStart(3,'0'),8,i-5);
  const scaleY=WORLD.height-27; ctx.fillText('100 m',WORLD.width-125,scaleY);
  ctx.strokeStyle='#b1ced1'; ctx.strokeRect(WORLD.width-125,scaleY+7,100,2);

  ctx.strokeStyle='#94c7cd5c'; ctx.lineWidth=2;
  if (dive.trail.length > 1) {
    ctx.beginPath(); ctx.moveTo(dive.trail[0].x,dive.trail[0].y);
    for (const p of dive.trail.slice(1)) ctx.lineTo(p.x,p.y);
    ctx.stroke();
  }
  if(dive.route) {
    ctx.beginPath(); ctx.moveTo(dive.route.points[0].x,dive.route.points[0].y);
    for (const p of dive.route.points.slice(1)) ctx.lineTo(p.x,p.y);
    ctx.strokeStyle='#f5c584'; ctx.setLineDash([7,6]); ctx.stroke(); ctx.setLineDash([]);
  }
  if(dive.survey) {
    ctx.beginPath(); ctx.moveTo(dive.survey.points[0].x,dive.survey.points[0].y);
    for (const p of dive.survey.points.slice(1)) ctx.lineTo(p.x,p.y);
    ctx.strokeStyle='#9fd8ff'; ctx.lineWidth=1.6; ctx.setLineDash([5,5]); ctx.stroke(); ctx.setLineDash([]);
    for(const stop of dive.survey.stops) {
      dot(ctx,stop.position,stop.resolved?3.4:4.6,stop.resolved?'#9fd8ff':'#d4c7ff');
      if(!stop.resolved) {
        ctx.strokeStyle='#d4c7ff88'; ctx.lineWidth=1;
        ctx.beginPath(); ctx.arc(stop.position.x,stop.position.y,8,0,Math.PI*2); ctx.stroke();
      }
    }
  }

  // Saturation line implied by the latest calibrated pressure: a guide, not evidence.
  const anchor = dive.records.filter(r => r.pressure !== null).at(-1);
  if (anchor && anchor.pressure !== null) {
    ctx.setLineDash([6,7]); ctx.strokeStyle='#c9b6ff55'; ctx.lineWidth=1;
    ctx.beginPath();
    for (let i = 0; i < WORLD.width; i += 8) {
      const T = waterAt({ x:i, y:anchor.position.y }, dive.time).temperature;
      const sat = saturationTemperature(anchor.pressure);
      const yy = anchor.position.y + (T - sat) * .35;
      i === 0 ? ctx.moveTo(i, yy) : ctx.lineTo(i, yy);
    }
    ctx.stroke(); ctx.setLineDash([]);
  }

  for(const point of dive.readings) {
    const gap=point.pressure===null?null:phaseGap(point.temperature,point.pressure);
    const zone: Zone = gap===null?'unknown':gap>=3?'vapor':gap<=-1?'liquid':'hysteresis';
    ctx.beginPath(); ctx.arc(point.position.x,point.position.y,point.range,0,Math.PI*2);
    ctx.strokeStyle=point.opticalStatus==='blocked'?'#d68a5c50':zone==='vapor'?'#e2a45c44':zone==='liquid'?'#6ce6c344':'#9099c044'; ctx.stroke();
    dot(ctx,point.position,3,point.opticalStatus==='blocked'?'#d98a5f':'#95e9d3');
  }

  for(const sample of dive.samples) {
    const {x:sx,y:sy}=sample.position;
    ctx.fillStyle= sample.usable ? '#ffc785' : sample.phase==='vapor' ? '#c68a5b' : '#8f7660';
    ctx.fillRect(sx-4,sy-4,8,8); ctx.fillText(`S${sample.id}`,sx+7,sy-7);
  }

  dot(ctx,DOCK,10,'#86dddb38'); dot(ctx,DOCK,5,'#86dddb'); ctx.fillStyle='#b5e1df'; ctx.fillText('母船锚点',DOCK.x+14,DOCK.y+5);
  ctx.beginPath(); ctx.arc(x,y,20,0,Math.PI*2); ctx.strokeStyle='#8dffda85'; ctx.stroke();
  ctx.save(); ctx.translate(x,y); ctx.rotate(dive.vehicle.heading); ctx.beginPath(); ctx.moveTo(12,0);
  ctx.lineTo(-8,-6);ctx.lineTo(-4,0);ctx.lineTo(-8,6);ctx.closePath();
  ctx.fillStyle='#b4ffe4'; ctx.fill(); ctx.restore();
}
