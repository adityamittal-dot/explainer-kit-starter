import React from 'react';
import { MarkedText, getActiveMarks } from '../components/StageOverlays';
import { EASE, FONT_MONO, FONT_SANS, cyanGlow, hexToRgba } from '../theme';
import { clamp01, popIn } from '../timeline';
import { SceneRenderProps } from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

export const TitleScene: React.FC<SceneRenderProps> = ({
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
  const titleText =
    typeof scene?.text === 'string' && scene.text
      ? scene.text
      : (segment.lines[0]?.text ?? '');
  const subText = typeof scene?.sub === 'string' ? scene.sub : '';
  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);
  const isShort = isVertical && !heroMode;
  const start = Math.round(segment.startS * fps);
  const t = frame / fps;
  const words = titleText.split(/\s+/).filter(Boolean);
  const rise = (i: number) => (heroMode ? 1 : popIn(frame, start + i * 3, fps));
  const drawn = heroMode ? 1 : EASE.out(clamp01((frame - start - words.length * 3) / 16));
  const ringR = (isVertical ? width : height) * 0.4;

  const titleSize = isShort ? 70 : heroMode ? 34 : 76;
  const subSize = isShort ? 40 : heroMode ? 22 : 36;

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isShort ? '0 20px' : heroMode ? '0 24px' : '0 48px',
        paddingTop: clearance.topReserve,
        paddingBottom: clearance.bottomReserve,
        boxSizing: 'border-box',
        textAlign: 'center',
      }}
    >
      {!heroMode && (
        <svg width={width} height={height} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
          {[0, 1, 2].map((i) => {
            const p = popIn(frame, start + i * 4, fps);
            const r = ringR * (0.72 + i * 0.2) * p;
            const color = [brand.cyan, brand.violet, brand.amber][i]!;
            const a = t * (0.7 - i * 0.18) * (i % 2 ? -1 : 1) + i * 2;
            return (
              <g key={i} opacity={clamp01(p)}>
                <circle cx={width / 2} cy={height / 2} r={r} fill="none" stroke={hexToRgba(color, 0.4)} strokeWidth={4} strokeDasharray={`${40 + i * 50} ${26 + i * 14}`} strokeDashoffset={-t * 46 * (i % 2 ? -1 : 1)} strokeLinecap="round" />
                <circle cx={width / 2 + Math.cos(a) * r} cy={height / 2 + Math.sin(a) * r} r={15 - i * 2} fill={color} />
                <circle cx={width / 2 + Math.cos(a) * r} cy={height / 2 + Math.sin(a) * r} r={30 - i * 3} fill={hexToRgba(color, 0.22)} />
              </g>
            );
          })}
        </svg>
      )}
      <div
        style={{
          position: 'relative',
          width: (isShort ? 220 : heroMode ? 52 : 180) * drawn,
          height: isShort ? 6 : 5,
          borderRadius: 999,
          backgroundColor: brand.cyan,
          boxShadow: cyanGlow(0.8),
          marginBottom: isShort ? 34 : 28,
        }}
      />

      <div
        style={{
          position: 'relative',
          fontFamily: FONT_MONO,
          fontWeight: 800,
          fontSize: titleSize,
          lineHeight: 1.16,
          color: brand.ink,
          textWrap: 'balance',
          maxWidth: isShort ? 940 : heroMode ? width - 48 : 1360,
        }}
      >
        {marks.length > 0 ? (
          <MarkedText text={titleText} marks={marks} brand={brand} defaultColor={brand.ink} />
        ) : (
          words.map((w, i) => (
            <React.Fragment key={i}>
              {i > 0 && ' '}
              <span
                style={{
                  display: 'inline-block',
                  opacity: clamp01(rise(i) * 2),
                  transform: `translateY(${(1 - rise(i)) * 90}px) rotate(${(1 - rise(i)) * (i % 2 ? 14 : -14)}deg) scale(${0.6 + 0.4 * rise(i)})`,
                }}
              >
                {w}
              </span>
            </React.Fragment>
          ))
        )}
      </div>

      {subText && (
        <div
          style={{
            position: 'relative',
            opacity: drawn,
            transform: `translateY(${(1 - drawn) * 24}px)`,
            marginTop: isShort ? 26 : 22,
            fontFamily: FONT_SANS,
            fontWeight: 500,
            fontSize: subSize,
            lineHeight: 1.4,
            color: brand.mute,
            textWrap: 'balance',
            maxWidth: isShort ? 900 : heroMode ? width - 64 : 1080,
          }}
        >
          {subText}
        </div>
      )}
    </div>
  );
};
