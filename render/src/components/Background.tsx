import React from 'react';
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from 'remotion';
import { BrandPalette, hexToRgba } from '../theme';

interface BackgroundProps {
  brand: BrandPalette;
  /** Where the picture sits, 0 to 1 from the top. */
  centerY?: number;
  /** Frame at which the current scene began. A ripple runs out through the dots from there. */
  sceneStart?: number;
  sceneIndex?: number;
}

const STEP = 72;

function isLight(hex: string): boolean {
  const n = parseInt(hex.replace('#', ''), 16);
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 140;
}

/** Slow clouds of the theme's colours, a dot field that ripples on every scene change, and drifting sparks. */
export const Background: React.FC<BackgroundProps> = ({
  brand,
  centerY = 0.42,
  sceneStart = 0,
  sceneIndex = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const light = isLight(brand.bg0);
  const cloud = light ? 0.13 : 0.32;
  const cx = width / 2;
  const cy = height * centerY;
  const rippleR = ((frame - sceneStart) / fps) * 1500;

  const clouds = [brand.cyan, brand.violet, brand.blue].map((color, i) => {
    const a = t * 0.32 + i * 2.1 + sceneIndex * 0.9;
    const x = 50 + 42 * Math.sin(a);
    const y = 45 + 38 * Math.cos(a * 0.8 + i);
    return `radial-gradient(ellipse ${light ? 60 : 68}% ${44 + 5 * Math.sin(a * 1.7)}% at ${x.toFixed(2)}% ${y.toFixed(2)}%, ${hexToRgba(color, cloud)} 0%, transparent 100%)`;
  });

  const dots: React.ReactNode[] = [];
  for (let y = STEP / 2; y < height; y += STEP) {
    for (let x = STEP / 2; x < width; x += STEP) {
      const d = Math.hypot(x - cx, y - cy);
      const swell = 0.5 + 0.5 * Math.sin(d / 130 - t * 1.6);
      const ripple = Math.exp(-(((d - rippleR) / 110) ** 2)) * Math.max(0, 1 - rippleR / 2200);
      dots.push(
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={1.4 + 1.5 * swell + 5 * ripple}
          fill={ripple > 0.15 ? brand.cyan : brand.ink}
          opacity={0.04 + 0.07 * swell + 0.5 * ripple}
        />,
      );
    }
  }

  const sparks = Array.from({ length: 20 }, (_, i) => {
    const speed = 14 + 34 * random(`v${i}`);
    const y = height + 40 - ((random(`y${i}`) * (height + 80) + t * speed) % (height + 80));
    const x = random(`x${i}`) * width + 34 * Math.sin(t * 0.7 + i);
    const twinkle = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.7);
    return (
      <circle
        key={i}
        cx={x}
        cy={y}
        r={2 + 4 * random(`r${i}`)}
        fill={[brand.cyan, brand.violet, brand.amber][i % 3]}
        opacity={(light ? 0.22 : 0.34) * (0.35 + 0.65 * twinkle)}
      />
    );
  });

  return (
    <AbsoluteFill style={{ backgroundColor: brand.bg0, overflow: 'hidden' }}>
      <AbsoluteFill
        style={{
          backgroundImage: [
            ...clouds,
            `radial-gradient(ellipse 80% 60% at 50% ${centerY * 100}%, ${brand.bg1} 0%, transparent 80%)`,
          ].join(', '),
        }}
      />
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        {dots}
        {sparks}
      </svg>
    </AbsoluteFill>
  );
};
