import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import {
  BrandPalette,
  FONT_MONO,
  FONT_SANS,
  RADII,
  cyanGlow,
  focusGlow,
  hexToRgba,
} from '../theme';
import { LockIcon, NodeIcon, resolveIconKind, resolveNodeAccent } from './Icons';
import { clamp01 } from '../timeline';
import { MarkState, MarkedText } from './StageOverlays';

interface NodeBoxProps {
  id: string;
  label: string;
  subLabel?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  brand: BrandPalette;
  highlighted?: boolean;
  dimmed?: boolean;
  focusProgress?: number; // 0..1
  opacityOverride?: number;
  scaleOverride?: number;
  desaturate?: number; // 0..1
  locked?: boolean;
  enterProgress?: number;
  pulseProgress?: number;
  /** 0..1 after a message arrives: rings and sparks fly out of the box. */
  burstProgress?: number;
  fontSize?: number;
  subFontSize?: number;
  iconSize?: number;
  lockBadgeSize?: number;
  marks?: MarkState[];
}

export const NodeBox: React.FC<NodeBoxProps> = ({
  id,
  label,
  subLabel,
  x,
  y,
  width,
  height,
  brand,
  highlighted = false,
  dimmed = false,
  focusProgress,
  opacityOverride,
  scaleOverride,
  desaturate = 0,
  locked = false,
  enterProgress = 1,
  pulseProgress = 0,
  burstProgress = 0,
  fontSize,
  subFontSize = 26,
  iconSize,
  lockBadgeSize,
  marks = [],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const phase = id.length * 1.3 + x * 0.01;
  const floatY = 3 * Math.sin((frame / fps) * 1.9 + phase);
  const iconKind = resolveIconKind(id, label);
  const baseAccent = resolveNodeAccent(id, brand, label);
  const ringP = focusProgress ?? (highlighted ? 1 : 0);
  const isFocused = ringP > 0.05;
  const accent = isFocused ? brand.cyan : baseAccent;
  const focusScale = scaleOverride ?? (highlighted ? 1.04 : 1);
  const scale = (0.5 + 0.5 * enterProgress) * focusScale * (1 + 0.06 * pulseProgress);
  const targetOpacity = opacityOverride ?? (dimmed ? 0.35 : 1);
  const opacity = clamp01(enterProgress * 1.8) * targetOpacity;
  const shine = burstProgress > 0 ? burstProgress : enterProgress < 1 ? clamp01(enterProgress) : 0;
  const resolvedFontSize =
    fontSize ?? Math.min(48, Math.max(18, Math.round(width * 0.14)));
  const resolvedIconSize =
    iconSize ?? Math.min(76, Math.max(30, Math.round(height * 0.35)));
  const resolvedLockSize =
    lockBadgeSize ?? Math.min(52, Math.max(32, Math.round(height * 0.27)));
  // Wide, short boxes put a big icon beside the name instead of a small one above it.
  const wide = width / height > 2;
  const bigIcon = wide ? Math.round(height * 0.6) : Math.round(resolvedIconSize * 1.2);
  const longestWord = Math.max(...label.split(/[\s-]+/).map((w) => w.length), 1);
  const labelSize = Math.min(resolvedFontSize, (wide ? width - bigIcon - 62 : width - 28) / (longestWord * 0.62));
  const canWrap = label.includes(' ') || label.includes('-');
  const borderWidth = width >= 280 ? 2.5 : 2;
  const satAmount = desaturate > 0.05 ? Math.max(0.15, 1 - 0.85 * desaturate) : 1;

  return (
    <div
      style={{
        position: 'absolute',
        left: x - width / 2,
        top: y - height / 2,
        width,
        height,
        transform: `translateY(${floatY.toFixed(2)}px) scale(${scale})`,
        transformOrigin: 'center center',
        opacity,
        filter: satAmount < 0.99 ? `saturate(${satAmount.toFixed(2)})` : undefined,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          borderRadius: RADII.card,
          background: `radial-gradient(ellipse 90% 80% at 50% 0%, ${hexToRgba(accent, 0.3)}, transparent 75%), ${brand.surface}`,
          border: `${borderWidth}px solid ${isFocused ? brand.cyan : hexToRgba(accent, 0.78)}`,
          flexDirection: wide ? 'row' : 'column',
          boxShadow: isFocused
            ? focusGlow(ringP)
            : pulseProgress > 0.02
              ? cyanGlow(pulseProgress * 0.8)
              : `0 0 34px ${hexToRgba(accent, 0.16)}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: wide ? 20 : Math.max(8, Math.round(height * 0.07)),
          padding: width < 260 ? '10px 10px' : '12px 16px',
          boxSizing: 'border-box',
        }}
      >
        {burstProgress > 0 && burstProgress < 1 && (
          <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
            {[0, 0.25].map((delay) => {
              const p = clamp01((burstProgress - delay) / (1 - delay));
              const grow = 46 * (1 - (1 - p) ** 2);
              return (
                <rect
                  key={delay}
                  x={-grow}
                  y={-grow}
                  width={width + grow * 2}
                  height={height + grow * 2}
                  rx={RADII.card + grow}
                  fill="none"
                  stroke={accent}
                  strokeWidth={6 * (1 - p)}
                  opacity={p > 0 ? 1 - p : 0}
                />
              );
            })}
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2 + 0.3;
              const far = 1 + 0.55 * (1 - (1 - burstProgress) ** 3);
              return (
                <circle
                  key={i}
                  cx={width / 2 + Math.cos(a) * (width / 2) * far}
                  cy={height / 2 + Math.sin(a) * (height / 2) * far}
                  r={7 * (1 - burstProgress)}
                  fill={i % 2 ? brand.amber : accent}
                />
              );
            })}
          </svg>
        )}
        {shine > 0 && shine < 1 && (
          <div style={{ position: 'absolute', inset: 0, borderRadius: RADII.card, overflow: 'hidden' }}>
            <div
              style={{
                position: 'absolute',
                top: '-20%',
                bottom: '-20%',
                width: '34%',
                left: `${-45 + 160 * shine}%`,
                transform: 'skewX(-18deg)',
                background: `linear-gradient(90deg, transparent, ${hexToRgba(brand.ink, 0.22)}, transparent)`,
              }}
            />
          </div>
        )}
        <NodeIcon kind={iconKind} color={accent} size={bigIcon} />
        <div
          style={{
            fontFamily: FONT_MONO,
            fontWeight: 700,
            fontSize: labelSize,
            color: brand.ink,
            letterSpacing: label.length > 8 ? '-0.02em' : '0.01em',
            textAlign: 'center',
            lineHeight: 1.12,
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: canWrap ? undefined : 'ellipsis',
            whiteSpace: canWrap ? 'normal' : 'nowrap',
            wordBreak: 'break-word',
          }}
        >
          <MarkedText
            text={label}
            marks={marks}
            brand={brand}
            defaultColor={brand.ink}
          />
        </div>
        {locked && (
          <div
            style={{
              position: 'absolute',
              top: -Math.round(resolvedLockSize * 0.34),
              right: -Math.round(resolvedLockSize * 0.34),
              width: resolvedLockSize,
              height: resolvedLockSize,
              borderRadius: 999,
              backgroundColor: brand.surface,
              border: `2.5px solid ${brand.cyan}`,
              boxShadow: cyanGlow(0.75),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <LockIcon color={brand.cyan} size={Math.round(resolvedLockSize * 0.54)} />
          </div>
        )}
      </div>

      {subLabel && (
        <div
          style={{
            position: 'absolute',
            top: height + 10,
            padding: subFontSize >= 32 ? '6px 18px' : '4px 14px',
            borderRadius: 999,
            backgroundColor: brand.surfaceAlt,
            border: `2px solid ${brand.border}`,
            fontFamily: FONT_SANS,
            fontWeight: 600,
            fontSize: subFontSize,
            color: brand.ink,
            whiteSpace: 'nowrap',
          }}
        >
          {subLabel}
        </div>
      )}
    </div>
  );
};
