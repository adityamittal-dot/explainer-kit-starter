import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { C } from '../active';
import { BrandPalette, hexToRgba } from '../theme';

const MATCHERS = [
  // The first match wins, so the specific names come first. Both the node's id and its label are searched.
  ['gear', /engine|motor|gear|containerd|shim|\brunc\b|worker|process\b|daemon|scheduler|\bcron\b|factory/],
  ['pos', /card (terminal|machine|reader)|\bpos\b/],
  ['terminal', /\bterminal|\bshell|\bcli\b|console|command/],
  ['resolver', /resolver|\bdns\b|network|internet|globe|world/],
  ['root', /\broot/],
  ['com', /\btld\b|\.com\b|^com\b/],
  ['ns', /\bns\b|nameserver|authoritative/],
  ['bank', /\bbank|issuer|acquirer/],
  ['card', /\bcard\b|credit|\bvisa\b|mastercard/],
  ['money', /money|\bcash|dollar|\bprice|payment|wallet|\bcoin/],
  ['shop', /\bshop|\bstore\b|\bcart\b|merchant|retail/],
  ['headphones', /headphone|earbud/],
  ['mic', /\bmic\b|microphone/],
  ['speaker', /speaker/],
  ['ear', /\bears?\b|listener/],
  ['phone', /phone|mobile|\bapp\b/],
  ['db', /db\b|database|sql|postgres|mongo|storage|\bdisk/],
  ['cache', /cache|redis|\bcdn\b/],
  ['chip', /\bchip|\bcpu|\bgpu|processor|memory|\bram\b|kernel/],
  ['lb', /\blb\b|balancer|proxy|gateway|router/],
  ['key', /\bauth|login|token|\bkeys?\b|password|certificate/],
  ['shield', /shield|firewall|secur|guard/],
  ['mail', /mail|inbox|\bletter/],
  ['queue', /queue|kafka|\btopic|\bstack\b|buffer/],
  ['search', /search|index|lookup/],
  ['brain', /brain|\bai\b|\bmodel\b|\bllm\b|neural/],
  ['clock', /clock|timer|\btime\b|\bdelay/],
  ['box', /container|docker|\bimage\b|registry|package|\bpod\b|\bbox/],
  ['cloud', /cloud|\baws\b|azure/],
  ['wave', /sound|noise|\bwave|signal|\bhum\b|radio/],
  ['server', /\bserver|backend|\bhost\b|\borigin/],
  ['browser', /browser|client|\bweb|\bsite\b|laptop|computer/],
  ['file', /\bfiles?\b|document|\bpage\b|script|config|\blogs?\b|report/],
  ['user', /user|person|\byou\b|people|customer|buyer|attacker|hacker|developer|\balice\b|\bbob\b/],
] as const;

export type NodeIconKind = (typeof MATCHERS)[number][0];

export function resolveIconKind(id: string, label = ''): NodeIconKind {
  const text = `${id} ${label}`.toLowerCase();
  return MATCHERS.find(([, re]) => re.test(text))?.[0] ?? 'server';
}

const ACCENTS: Partial<Record<NodeIconKind, 'cyan' | 'violet' | 'amber'>> = {
  browser: 'cyan', user: 'cyan', phone: 'cyan', ear: 'cyan', card: 'cyan', terminal: 'cyan', headphones: 'cyan',
  root: 'violet', com: 'violet', ns: 'violet', db: 'violet', bank: 'violet', chip: 'violet', brain: 'violet', key: 'violet', box: 'violet',
  cache: 'amber', gear: 'amber', money: 'amber', shop: 'amber', wave: 'amber', clock: 'amber', speaker: 'amber', mail: 'amber',
};

export function resolveNodeAccent(id: string, brand: BrandPalette, label = ''): string {
  return brand[ACCENTS[resolveIconKind(id, label)] ?? 'blue'];
}

interface IconProps {
  kind: NodeIconKind;
  color: string;
  size?: number;
}

/** Two-tone icons drawn on a 36x36 grid. Each one has a small movement of its own. */
export const NodeIcon: React.FC<IconProps> = ({ kind, color, size = 38 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const soft = hexToRgba(color, 0.22);
  const blink = (i: number, speed = 5) => 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * speed - i * 1.4));
  const loop = (seconds: number, offset = 0) => (t / seconds + offset) % 1;
  const dot = (x: number, y: number, r: number, i: number) => (
    <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={color} stroke="none" opacity={blink(i)} />
  );
  const racks = (last: React.ReactNode) => (
    <>
      <rect x="5" y="6" width="26" height="10.5" rx="3" fill={soft} />
      <rect x="5" y="19.5" width="26" height="10.5" rx="3" fill={soft} />
      {dot(10.5, 11.2, 1.5, 0)}
      {dot(10.5, 24.7, 1.5, 1)}
      <line x1="17" y1="24.7" x2="26" y2="24.7" />
      {last}
    </>
  );
  const arcs = (cx: number, dir: 1 | -1) =>
    [0, 1, 2].map((i) => {
      const p = loop(1.2, i / 3);
      const r = 4 + 9 * p;
      return (
        <path
          key={i}
          d={`M ${cx + dir * r * 0.7} ${18 - r * 0.8} Q ${cx + dir * r * 1.25} 18 ${cx + dir * r * 0.7} ${18 + r * 0.8}`}
          opacity={Math.sin(p * Math.PI)}
        />
      );
    });

  const draw = (): React.ReactNode => {
    switch (kind) {
      case 'browser': {
        const p = loop(2.4);
        return (
          <>
            <rect x="3" y="5" width="30" height="26" rx="4" fill={soft} />
            <line x1="3" y1="12" x2="33" y2="12" />
            {[7.5, 11.5, 15.5].map((x, i) => dot(x, 8.5, 1.1, i))}
            <line x1="8" y1="18" x2={8 + 20 * Math.min(1, p * 2)} y2="18" />
            <line x1="8" y1="24.5" x2={8 + 13 * Math.min(1, Math.max(0, p * 2 - 0.6))} y2="24.5" />
          </>
        );
      }
      case 'resolver': {
        const rx = 13 * Math.abs(Math.cos(t * 1.3));
        return (
          <>
            <circle cx="18" cy="18" r="13.5" fill={soft} />
            <ellipse cx="18" cy="18" rx={rx} ry="13.5" />
            <ellipse cx="18" cy="18" rx={13 * Math.abs(Math.sin(t * 1.3))} ry="13.5" />
            <line x1="4.5" y1="18" x2="31.5" y2="18" />
          </>
        );
      }
      case 'root':
        return racks(<circle cx="24" cy="11.2" r="2.6" fill={color} stroke="none" opacity={blink(2)} />);
      case 'com':
        return racks(<polyline points="19,8.6 24.5,11.2 19,13.8" />);
      case 'ns':
        return racks(<path d="M20 8.4l6 2.8-6 2.8z" fill={color} stroke="none" />);
      case 'bank':
        return (
          <>
            <path d="M4 13L18 4.5 32 13z" fill={soft} />
            {[9, 15, 21, 27].map((x, i) => (
              <line key={x} x1={x} y1="16.5" x2={x} y2="26" opacity={blink(i, 3.4)} />
            ))}
            <line x1="4" y1="30.5" x2="32" y2="30.5" />
          </>
        );
      case 'card':
        return (
          <g transform={`rotate(${4 * Math.sin(t * 2)} 18 18)`}>
            <rect x="3" y="8" width="30" height="20.5" rx="3.5" fill={soft} />
            <rect x="3" y="12.5" width="30" height="4.4" fill={color} stroke="none" />
            <line x1="8" y1="23.5" x2="16" y2="23.5" />
            <circle cx="26.5" cy="23" r="2.2" fill={color} stroke="none" opacity={blink(0)} />
          </g>
        );
      case 'pos':
        return (
          <>
            <rect x="8" y="3.5" width="20" height="29" rx="4" fill={soft} />
            <rect x="12" y="8" width="12" height="6.5" rx="1.5" />
            {[0, 1, 2, 3, 4, 5].map((i) => dot(13 + (i % 3) * 5, 20 + Math.floor(i / 3) * 5.5, 1.5, i))}
          </>
        );
      case 'money':
        return (
          <g transform={`translate(18 18) scale(${Math.cos(t * 2.2).toFixed(3)} 1) translate(-18 -18)`}>
            <circle cx="18" cy="18" r="13.5" fill={soft} />
            <path d="M22.5 13.5c-1-1.6-2.6-2.2-4.5-2.2-2.6 0-4.5 1.2-4.5 3.2 0 4.6 9 2.2 9 6.9 0 2-2 3.3-4.5 3.3-2.2 0-3.9-.8-4.8-2.5M18 8.6v18.8" />
          </g>
        );
      case 'shop':
        return (
          <>
            <path d="M5 13L8 5h20l3 8z" fill={soft} />
            <path d={`M5 13q3.2 ${4 + Math.sin(t * 3)} 6.5 0 3.2 ${4 - Math.sin(t * 3)} 6.5 0 3.2 ${4 + Math.sin(t * 3)} 6.5 0 3.2 ${4 - Math.sin(t * 3)} 6.5 0`} />
            <path d="M7.5 18.5V31h21V18.5" />
            <rect x="15" y="21.5" width="6.5" height="9.5" />
          </>
        );
      case 'terminal':
        return (
          <>
            <rect x="3" y="5.5" width="30" height="25" rx="4" fill={soft} />
            <polyline points="9,13 14,18 9,23" />
            <line x1="17" y1="23" x2="25" y2="23" opacity={Math.floor(t * 2.5) % 2 ? 0.1 : 1} />
          </>
        );
      case 'phone':
        return (
          <g transform={`rotate(${3 * Math.sin(t * 9) * Math.max(0, Math.sin(t * 1.6))} 18 18)`}>
            <rect x="10" y="3" width="16" height="30" rx="4" fill={soft} />
            <line x1="15.5" y1="28.5" x2="20.5" y2="28.5" />
            <line x1="14" y1="11" x2="22" y2="11" opacity={blink(0, 3)} />
            <line x1="14" y1="16" x2="19.5" y2="16" opacity={blink(1, 3)} />
          </g>
        );
      case 'headphones':
        return (
          <>
            <path d="M6 22v-4a12 12 0 0 1 24 0v4" />
            <rect x="4" y="20" width="7" height="11" rx="3" fill={soft} />
            <rect x="25" y="20" width="7" height="11" rx="3" fill={soft} />
            {[15, 18, 21].map((x, i) => {
              const h = 2 + 4 * blink(i, 9);
              return <line key={x} x1={x} y1={25 - h} x2={x} y2={25 + h} />;
            })}
          </>
        );
      case 'mic':
        return (
          <>
            <rect x="13" y="3.5" width="10" height="17" rx="5" fill={soft} />
            <path d="M8 16.5a10 10 0 0 0 20 0M18 26.5V32M12.5 32h11" />
            {[8.5, 12, 15.5].map((y, i) => (
              <line key={y} x1="16" y1={y} x2="20" y2={y} opacity={blink(i, 9)} />
            ))}
          </>
        );
      case 'speaker':
        return (
          <>
            <path d="M4 13.5h6L18 6v24l-8-7.5H4z" fill={soft} />
            {arcs(18, 1)}
          </>
        );
      case 'ear':
        return (
          <>
            <path d="M13 14a7.5 7.5 0 1 1 15 0c0 6-6 7-6 12a5 5 0 0 1-9 3" fill={soft} />
            <path d="M17 14.5a3.6 3.6 0 1 1 6 2.6c-1.6 1.4-3.6 2-3.6 4.6" />
            {arcs(12, -1)}
          </>
        );
      case 'wave':
        return (
          <>
            {[1, 0.45].map((amp, k) => (
              <polyline
                key={amp}
                opacity={k ? 0.45 : 1}
                points={Array.from({ length: 31 }, (_, i) => `${3 + i},${(18 + 11 * amp * Math.sin(i * 0.52 - t * 6 + k) * Math.sin((i / 30) * Math.PI)).toFixed(1)}`).join(' ')}
              />
            ))}
          </>
        );
      case 'db':
        return (
          <>
            <path d="M6 9v18c0 2.6 5.4 4.7 12 4.7S30 29.6 30 27V9" fill={soft} />
            <ellipse cx="18" cy="9" rx="12" ry="4.7" fill={soft} />
            <path d="M6 15c0 2.6 5.4 4.7 12 4.700S30 17.6 30 15" opacity={blink(0, 3)} />
            <path d="M6 21c0 2.6 5.4 4.7 12 4.700S30 23.6 30 21" opacity={blink(1, 3)} />
          </>
        );
      case 'cache':
        return <path d="M20 3.500L7 20.500h9.500l-1.5 12 14-17.500h-9.500z" fill={hexToRgba(color, 0.15 + 0.5 * blink(0, 7))} />;
      case 'chip':
        return (
          <>
            <rect x="8" y="8" width="20" height="20" rx="3" fill={soft} />
            <rect x="13.5" y="13.5" width="9" height="9" rx="1.5" fill={hexToRgba(color, 0.2 + 0.7 * blink(0, 6))} />
            {[13, 18, 23].map((v, i) => (
              <g key={v} opacity={blink(i, 6)}>
                <path d={`M${v} 8V3.500M${v} 28v4.500M8 ${v}H3.500M28 ${v}h4.5`} />
              </g>
            ))}
          </>
        );
      case 'lb': {
        const p = loop(1.1);
        const up = Math.floor(t / 1.1) % 2 === 0 ? -1 : 1;
        return (
          <>
            <path d="M3 18h11M14 18l9-9h7M14 18l9 9h7M14 18h16" />
            <circle cx={14 + 16 * p} cy={18 + up * 9 * Math.min(1, p * 1.8)} r="2.8" fill={color} stroke="none" opacity={Math.sin(p * Math.PI)} />
          </>
        );
      }
      case 'key':
        return (
          <g transform={`rotate(${9 * Math.sin(t * 2.4)} 11 18)`}>
            <circle cx="11" cy="18" r="6.5" fill={soft} />
            <path d="M17.5 18H32v5.500M26 18v4" />
          </g>
        );
      case 'shield':
        return (
          <>
            <path d="M18 3.500l12 4.500v9c0 8-5 13-12 15.500C11 30 6 25 6 17V8z" fill={hexToRgba(color, 0.1 + 0.25 * blink(0, 3))} />
            <polyline points="12.5,18 16.5,22 24,13.5" />
          </>
        );
      case 'mail':
        return (
          <g transform={`translate(0 ${1.5 * Math.sin(t * 3)})`}>
            <rect x="4" y="8" width="28" height="20.5" rx="3" fill={soft} />
            <polyline points="5,10 18,20 31,10" />
          </g>
        );
      case 'queue':
        return (
          <>
            {[0, 1, 2, 3].map((i) => {
              const x = 2 + ((i / 4 + loop(3)) % 1) * 30;
              return <rect key={i} x={x} y="11" width="5" height="14" rx="1.5" fill={soft} opacity={Math.min(1, (32 - x) / 5, (x - 1) / 4)} />;
            })}
            <path d="M3 6.500h30M3 29.500h30" />
          </>
        );
      case 'search':
        return (
          <g transform={`translate(${2 * Math.cos(t * 2.2)} ${2 * Math.sin(t * 2.2)})`}>
            <circle cx="15.5" cy="15.5" r="9.5" fill={soft} />
            <line x1="22.5" y1="22.5" x2="31" y2="31" />
          </g>
        );
      case 'brain': {
        const pts: [number, number][] = [[18, 6], [7, 13], [29, 13], [18, 18], [9, 26], [27, 26]];
        const links: [number, number][] = [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [3, 4], [3, 5], [1, 4], [2, 5]];
        return (
          <>
            {links.map(([a, b], i) => (
              <line key={i} x1={pts[a]![0]} y1={pts[a]![1]} x2={pts[b]![0]} y2={pts[b]![1]} opacity={0.7 * blink(i, 4)} />
            ))}
            {pts.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={2.4 + 1.2 * blink(i, 4)} fill={color} stroke="none" />
            ))}
          </>
        );
      }
      case 'clock':
        return (
          <>
            <circle cx="18" cy="18" r="13.5" fill={soft} />
            <line x1="18" y1="18" x2="18" y2="9.5" transform={`rotate(${t * 180} 18 18)`} />
            <line x1="18" y1="18" x2="23.5" y2="18" transform={`rotate(${t * 15} 18 18)`} />
          </>
        );
      case 'gear':
        return (
          <g transform={`rotate(${t * 70} 18 18)`}>
            {[0, 45, 90, 135].map((a) => (
              <line key={a} x1="18" y1="3.5" x2="18" y2="32.5" strokeWidth="5" transform={`rotate(${a} 18 18)`} />
            ))}
            <circle cx="18" cy="18" r="9.5" fill={color} stroke="none" />
            <circle cx="18" cy="18" r="4" fill={C.surface} stroke="none" />
          </g>
        );
      case 'box': {
        const y = 1.5 * Math.sin(t * 2.6);
        return (
          <g transform={`translate(0 ${y})`}>
            <path d="M18 4l13 6.500v15L18 32 5 25.500v-15z" fill={soft} />
            <path d="M5 10.500L18 17l13-6.500M18 17v15M11.5 7.300l13 6.5" />
          </g>
        );
      }
      case 'cloud':
        return (
          <g transform={`translate(${1.6 * Math.sin(t * 1.5)} 0)`}>
            <path d="M10 28a6.5 6.5 0 0 1-.5-13A9.5 9.5 0 0 1 27 13.5 7.3 7.3 0 0 1 26.5 28z" fill={soft} />
          </g>
        );
      case 'file':
        return (
          <>
            <path d="M8 3.500h13l7 7V32.500H8z" fill={soft} />
            <path d="M21 3.500v7h7" />
            {[16, 21, 26].map((y, i) => (
              <line key={y} x1="12.5" y1={y} x2={12.5 + 11 * Math.min(1, Math.max(0, loop(2.6) * 3 - i * 0.5))} y2={y} />
            ))}
          </>
        );
      case 'user':
        return (
          <g transform={`translate(0 ${0.9 * Math.sin(t * 2.5)})`}>
            <circle cx="18" cy="11.5" r="6" fill={soft} />
            <path d="M6 31.500c0-6.5 5.3-10.5 12-10.500s12 4 12 10.500z" fill={soft} />
          </g>
        );
      case 'server':
      default:
        return (
          <>
            {[4, 13.5, 23].map((y, i) => (
              <g key={y}>
                <rect x="5" y={y} width="26" height="8" rx="2.5" fill={soft} />
                {dot(10, y + 4, 1.4, i)}
                {dot(14.5, y + 4, 1.4, i + 2)}
                <line x1="20" y1={y + 4} x2="26.5" y2={y + 4} opacity={0.6} />
              </g>
            ))}
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ overflow: 'visible', flexShrink: 0 }}
    >
      {draw()}
    </svg>
  );
};

export const LockIcon: React.FC<{ color: string; size?: number }> = ({
  color,
  size = 20,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2.3}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="4" y="11" width="16" height="10" rx="3" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    <circle cx="12" cy="16" r="1.2" fill={color} stroke="none" />
  </svg>
);
