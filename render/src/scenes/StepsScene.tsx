import React from 'react';
import {
  MarkedText,
  getActiveMarks,
  getStruckOpacity,
} from '../components/StageOverlays';
import {
  FONT_MONO,
  FONT_SANS,
  RADII,
  focusGlow,
  hexToRgba,
} from '../theme';
import { clamp01, enterSpringFast, popIn } from '../timeline';
import {
  SceneRenderProps,
  evaluateFocusState,
  getLatestHighlight,
} from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

export const StepsScene: React.FC<SceneRenderProps> = ({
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
  zoomFocusTarget = null,
}) => {
  const title = typeof scene?.title === 'string' ? scene.title : '';
  const staticSteps = Array.isArray(scene?.steps)
    ? scene.steps.map((text, idx) => ({
        id: `static-step-${idx}`,
        text: String(text),
        startS: segment.startS,
      }))
    : [];
  const dynamicSteps = activeDirectives
    .filter(
      (d): d is typeof d & { payload: { type: 'step'; text: string } } =>
        d.payload.type === 'step',
    )
    .map((d) => ({
      id: d.id,
      text: d.payload.text,
      startS: d.startS,
    }));

  const steps = [...staticSteps, ...dynamicSteps];

  const hl = getLatestHighlight(activeDirectives)?.toLowerCase() ?? null;
  let hlIdx: number | null = null;
  if (hl) {
    const m = hl.match(/(?:step|s)?(\d+)/);
    if (m && m[1]) {
      const n = Number(m[1]);
      hlIdx = n > 0 ? n - 1 : 0;
    } else {
      const found = steps.findIndex((s) => s.text.toLowerCase().includes(hl));
      if (found >= 0) hlIdx = found;
    }
  }

  const focusEval = evaluateFocusState(
    activeDirectives,
    frame,
    fps,
    zoomFocusTarget,
  );
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);

  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const isShort = isVertical && !heroMode;
  const enterP = enterSpringFast(frame, Math.round(segment.startS * fps), fps);

  const cardW = isShort
    ? Math.min(980, width)
    : heroMode
      ? width - 36
      : Math.min(1340, width - 120);
  const dense = isShort && steps.length >= 5;
  const titleFontSize = isShort ? (dense ? 46 : 52) : heroMode ? 24 : 44;
  const numBoxSize = isShort ? (dense ? 66 : 78) : heroMode ? 42 : 62;
  const numFontSize = isShort ? 36 : heroMode ? 18 : 28;
  const stepFontSize = isShort ? (dense ? 36 : 42) : heroMode ? 20 : 32;
  const cardPad = isShort
    ? dense
      ? '18px 22px'
      : '24px 26px'
    : heroMode
      ? '12px 16px'
      : '22px 28px';
  const listGap = isShort ? (dense ? 14 : 22) : heroMode ? 12 : 18;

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
        paddingTop: clearance.topReserve,
        paddingBottom: clearance.bottomReserve,
        boxSizing: 'border-box',
        opacity: enterP,
      }}
    >
      <div
        style={{
          width: cardW,
          display: 'flex',
          flexDirection: 'column',
          gap: listGap,
        }}
      >
        {(title || steps.length === 0) && (
          <div
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 800,
              fontSize: titleFontSize,
              color: brand.ink,
              marginBottom: isShort ? 10 : 8,
              textAlign: 'left',
              textWrap: 'balance',
            }}
          >
            {title || 'Steps'}
          </div>
        )}

        {steps.map((st, idx) => {
          const start = Math.round(st.startS * fps) + (st.id.startsWith('static') ? idx * 3 : 0);
          const pop = heroMode ? 1 : popIn(frame, start, fps);
          const numPop = heroMode ? 1 : popIn(frame, start + 4, fps);
          const p = clamp01(pop * 1.8);
          const isNewest = idx === steps.length - 1;
          const beat = isNewest ? 0.5 + 0.5 * Math.sin(((frame - start) / fps) * 4.5) : 0;
          const color = [brand.cyan, brand.violet, brand.amber, brand.blue][idx % 4]!;
          const isHl = hlIdx === idx;
          const dimOp =
            hlIdx !== null
              ? isHl
                ? 1
                : focusEval.opacityFor('__other__')
              : 1;
          const ringP = isHl ? Math.max(0.5, focusEval.ringFor(`step${idx + 1}`)) : 0;
          const struckOp = getStruckOpacity(activeDirectives, `step${idx + 1}`, frame, fps);

          return (
            <div
              key={st.id}
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: isShort ? 22 : 20,
                padding: cardPad,
                borderRadius: RADII.card,
                background: `linear-gradient(100deg, ${hexToRgba(color, isNewest ? 0.26 : 0.12)}, transparent 60%), ${brand.surface}`,
                border: `2.5px solid ${isHl ? brand.cyan : hexToRgba(color, isNewest ? 0.95 : 0.45)}`,
                boxShadow: isHl ? focusGlow(ringP) : isNewest ? `0 0 ${22 + 20 * beat}px ${hexToRgba(color, 0.35)}` : undefined,
                opacity: p * dimOp * struckOp,
                transform: `translateX(${(1 - pop) * (idx % 2 ? 180 : -180)}px) rotate(${(1 - pop) * (idx % 2 ? 4 : -4)}deg) scale(${isHl ? 1.03 : 1})`,
              }}
            >
              {idx > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    left: (isShort ? 26 : 28) + numBoxSize / 2 - 3,
                    top: -listGap - 3,
                    width: 6,
                    height: listGap * clamp01(numPop),
                    borderRadius: 3,
                    backgroundColor: color,
                  }}
                />
              )}
              <div
                style={{
                  width: numBoxSize,
                  height: numBoxSize,
                  borderRadius: isShort ? 18 : 14,
                  backgroundColor: isHl ? brand.cyan : color,
                  transform: `scale(${numPop * (1 + 0.05 * beat)}) rotate(${(1 - numPop) * -120}deg)`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: FONT_MONO,
                  fontWeight: 800,
                  fontSize: numFontSize,
                  color: brand.bg0,
                  flexShrink: 0,
                }}
              >
                {String(idx + 1).padStart(2, '0')}
              </div>

              <div
                style={{
                  fontFamily: FONT_SANS,
                  fontWeight: 600,
                  fontSize: stepFontSize,
                  lineHeight: 1.3,
                  color: brand.ink,
                }}
              >
                <MarkedText
                  text={st.text}
                  marks={marks}
                  brand={brand}
                  defaultColor={brand.ink}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
