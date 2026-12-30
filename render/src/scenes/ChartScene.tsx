import React from 'react';
import { EASE, FONT_MONO, FONT_SANS, hexToRgba } from '../theme';
import { ParsedDirective, clamp01, popIn } from '../timeline';
import { SceneRenderProps, getLatestHighlight } from './SceneTypes';
import { TableRowItem, resolveHighlightedRowIdx } from './TableScene';
import { computeStageClearance } from './sceneLayout';

const NUM = /-?\d[\d,]*(?:\.\d+)?/;
const UNIT: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };

/** "$14,974" -> 14974, "2.5M" -> 2500000 */
function valueOf(cell: string): number {
  const m = cell.match(NUM);
  if (!m) return 0;
  const suffix = cell.slice((m.index ?? 0) + m[0].length).match(/^([kmb])\b/i)?.[1]?.toLowerCase();
  return Math.max(0, Number(m[0].replace(/,/g, '')) * (suffix ? UNIT[suffix]! : 1));
}

/** The cell's own text with its number counting up. */
function countUp(cell: string, p: number): string {
  if (p >= 1) return cell;
  return cell.replace(NUM, (raw) => {
    const decimals = raw.split('.')[1]?.length ?? 0;
    const n = (Number(raw.replace(/,/g, '')) * p).toFixed(decimals);
    return raw.includes(',') ? n.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : n;
  });
}

function rowsFrom(directives: ParsedDirective[]): TableRowItem[] {
  return directives.flatMap((d) =>
    d.payload.type === 'row' ? [{ id: d.id, cells: d.payload.cells, startS: d.startS }] : [],
  );
}

/** `row: label | number` adds a bar, or a point when the scene has "style": "line". The scale adjusts as bigger numbers arrive. */
export const ChartScene: React.FC<SceneRenderProps> = ({
  segment,
  scene,
  activeDirectives,
  frame,
  fps,
  width,
  height,
  brand,
  isVertical,
  heroMode = false,
}) => {
  const fixed: TableRowItem[] = (Array.isArray(scene?.rows) ? scene.rows : []).map((cells, i) => ({
    id: `static-${i}`,
    cells: cells.map(String),
    startS: segment.startS + i * 0.12,
  }));
  const rows = [...fixed, ...rowsFrom(activeDirectives)];
  const slots = Math.max(2, rows.length, fixed.length + rowsFrom(segment.directives).length);
  const isLine = scene?.style === 'line';
  const isShort = isVertical && !heroMode;
  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const hl = resolveHighlightedRowIdx(getLatestHighlight(activeDirectives), segment.directives, rows);

  const grow = rows.map((r) => (heroMode ? 1 : EASE.inOut(clamp01((frame - r.startS * fps) / (0.75 * fps)))));
  const pops = rows.map((r) => (heroMode ? 1 : popIn(frame, Math.round(r.startS * fps), fps)));
  const values = rows.map((r) => valueOf(r.cells[1] ?? ''));
  const top = Math.max(1e-9, ...values.map((v, i) => v * grow[i]!));

  const labelSize = isShort ? 38 : heroMode ? 18 : 30;
  const padX = isShort ? 20 : heroMode ? 16 : 70;
  const slotW = (width - padX * 2) / slots;
  const longest = Math.max(4, ...rows.map((r) => (r.cells[1] ?? '').length));
  const valueSize = Math.min(isShort ? 46 : heroMode ? 22 : 38, (slotW * 0.98) / (longest * 0.61));
  const plotTop = clearance.topReserve + valueSize * 2;
  const axisY = height - clearance.bottomReserve - labelSize * (scene?.columns ? 3.6 : 2.2);
  const plotH = Math.max(120, Math.min(axisY - plotTop, isShort ? 820 : 640));
  const xOf = (i: number) => padX + slotW * (i + 0.5);
  const yOf = (v: number) => axisY - (v / top) * plotH;

  const step = (() => {
    const raw = top / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    return mag * (raw / mag > 5 ? 10 : raw / mag > 2 ? 5 : raw / mag > 1 ? 2 : 1);
  })();
  const guides = Array.from({ length: Math.floor(top / step) }, (_, i) => (i + 1) * step);

  const points = rows.map((_, i) => {
    const y = yOf(values[i]!);
    if (i === 0 || grow[i]! >= 1) return { x: xOf(i), y };
    const fromY = yOf(values[i - 1]!);
    return { x: xOf(i - 1) + slotW * grow[i]!, y: fromY + (yOf(values[i]! * grow[i]!) - fromY) * grow[i]! };
  });
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const last = points[points.length - 1];

  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
      <defs>
        <linearGradient id="chart-bar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={brand.cyan} />
          <stop offset="1" stopColor={brand.violet} />
        </linearGradient>
        <linearGradient id="chart-hot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={brand.amber} />
          <stop offset="1" stopColor={hexToRgba(brand.amber, 0.45)} />
        </linearGradient>
        <linearGradient id="chart-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={hexToRgba(brand.cyan, 0.45)} />
          <stop offset="1" stopColor={hexToRgba(brand.cyan, 0.02)} />
        </linearGradient>
      </defs>

      {guides.map((g) => (
        <line key={g} x1={padX} x2={width - padX} y1={yOf(g)} y2={yOf(g)} stroke={brand.border} strokeWidth={2} strokeDasharray="3 12" strokeLinecap="round" />
      ))}
      <line x1={padX} x2={width - padX} y1={axisY} y2={axisY} stroke={brand.border} strokeWidth={4} strokeLinecap="round" />

      {isLine && last && points.length > 1 && (
        <>
          <path d={`${path} L${last.x.toFixed(1)} ${axisY} L${points[0]!.x.toFixed(1)} ${axisY} Z`} fill="url(#chart-area)" />
          <path d={path} fill="none" stroke={hexToRgba(brand.cyan, 0.25)} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" />
          <path d={path} fill="none" stroke={brand.cyan} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {rows.map((r, i) => {
        const hot = hl === i;
        const dim = hl !== null && !hot && i < rows.length - 1 ? 0.5 : 1;
        const x = isLine ? points[i]!.x : xOf(i);
        const y = isLine ? points[i]!.y : yOf(values[i]! * grow[i]!);
        const barW = Math.min(slotW * 0.66, isShort ? 190 : 170);
        const h = Math.max(6, axisY - y);
        const shine = ((frame / fps) * 0.5 + i * 0.13) % 1.6;
        const newest = i === rows.length - 1;
        const beat = newest || hot ? 0.5 + 0.5 * Math.sin((frame / fps) * 5) : 0;
        return (
          <g key={r.id} opacity={dim}>
            {isLine ? (
              <>
                <circle cx={x} cy={y} r={20 + 12 * beat} fill={hexToRgba(hot ? brand.amber : brand.cyan, 0.22)} />
                <circle cx={x} cy={y} r={12} fill={hot ? brand.amber : brand.surface} stroke={hot ? brand.amber : brand.cyan} strokeWidth={6} />
              </>
            ) : (
              <>
                {(newest || hot) && (
                  <rect x={x - barW / 2 - 12} y={axisY - h - 12} width={barW + 24} height={h + 12} rx={24} fill={hexToRgba(hot ? brand.amber : brand.cyan, 0.1 + 0.12 * beat)} />
                )}
                <clipPath id={`bar-${i}`}>
                  <rect x={x - barW / 2} y={axisY - h} width={barW} height={h} rx={Math.min(16, h / 2)} />
                </clipPath>
                <g clipPath={`url(#bar-${i})`}>
                  <rect x={x - barW / 2} y={axisY - h} width={barW} height={h} fill={hot ? 'url(#chart-hot)' : 'url(#chart-bar)'} />
                  <rect x={x - barW / 2} y={axisY - h * shine} width={barW} height={Math.max(20, h * 0.16)} fill="#fff" opacity={0.16} />
                </g>
              </>
            )}
            <text
              x={x}
              y={y - valueSize * 0.75}
              textAnchor="middle"
              fontFamily={FONT_MONO}
              fontWeight={800}
              fontSize={valueSize * (hot ? 1.06 : 1)}
              fill={hot ? brand.amber : brand.ink}
              stroke={brand.bg0}
              strokeWidth={8}
              paintOrder="stroke"
              opacity={clamp01(pops[i]! * 2)}
            >
              {countUp(r.cells[1] ?? '', grow[i]!)}
            </text>
            <text
              x={xOf(i)}
              y={axisY + labelSize * 1.4}
              textAnchor="middle"
              fontFamily={FONT_SANS}
              fontWeight={700}
              fontSize={Math.min(labelSize, (slotW * 0.96) / (Math.max(3, (r.cells[0] ?? '').length) * 0.56))}
              fill={hot ? brand.amber : brand.ink}
              opacity={clamp01(pops[i]! * 2)}
            >
              {r.cells[0]}
            </text>
          </g>
        );
      })}

      {scene?.columns?.[0] && (
        <text x={width / 2} y={axisY + labelSize * 2.8} textAnchor="middle" fontFamily={FONT_MONO} fontWeight={600} fontSize={labelSize * 0.9} fill={brand.mute}>
          {scene.columns.filter(Boolean).slice(0, 2).join(' · ')}
        </text>
      )}
    </svg>
  );
};
