import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Background } from './components/Background';
import { Camera, computeCameraState } from './components/Camera';
import { Overlays } from './components/Captions';
import {
  StageOverlays,
  StrikeLayer,
  computeActiveOverlayBounds,
  computeCardDimFactor,
} from './components/StageOverlays';
import { EASE, resolveBrand } from './theme';
import {
  ParsedDirective,
  SceneSegment,
  Timeline,
  buildSceneSegments,
  checkTimelinePacing,
  clamp01,
  evaluateDirectivesAt,
} from './timeline';
import { BrowserScene } from './scenes/BrowserScene';
import { ChartScene } from './scenes/ChartScene';
import { CodeScene } from './scenes/CodeScene';
import { NetworkScene } from './scenes/NetworkScene';
import { SceneRenderProps } from './scenes/SceneTypes';
import { SequenceScene } from './scenes/SequenceScene';
import { StepsScene } from './scenes/StepsScene';
import { TableScene } from './scenes/TableScene';
import { TerminalScene } from './scenes/TerminalScene';
import { TitleScene } from './scenes/TitleScene';
import { UnknownScene } from './scenes/UnknownScene';
import { WaveScene } from './scenes/WaveScene';

export type TimelineProps = Timeline & Record<string, unknown>;

const TRANSITION_FRAMES = 16;

export const RenderSceneKind: React.FC<SceneRenderProps> = (props) => {
  const kind = props.scene?.kind?.toLowerCase();
  switch (kind) {
    case 'browser':
      return <BrowserScene {...props} />;
    case 'network':
      return <NetworkScene {...props} />;
    case 'sequence':
      return <SequenceScene {...props} />;
    case 'code':
      return <CodeScene {...props} />;
    case 'table':
      return <TableScene {...props} />;
    case 'chart':
      return <ChartScene {...props} />;
    case 'wave':
      return <WaveScene {...props} />;
    case 'terminal':
      return <TerminalScene {...props} />;
    case 'steps':
      return <StepsScene {...props} />;
    case 'title':
      return <TitleScene {...props} />;
    default:
      return <UnknownScene {...props} />;
  }
};

const SegmentLayer: React.FC<{
  segment: SceneSegment;
  timeS: number;
  frame: number;
  fps: number;
  areaLeft: number;
  areaTop: number;
  areaWidth: number;
  areaHeight: number;
  frameHeight: number;
  brand: ReturnType<typeof resolveBrand>;
  isVertical: boolean;
  opacity: number;
  transform?: string;
  clipPath?: string;
}> = ({
  segment,
  timeS,
  frame,
  fps,
  areaLeft,
  areaTop,
  areaWidth,
  areaHeight,
  frameHeight,
  brand,
  isVertical,
  opacity,
  transform,
  clipPath,
}) => {
  const { active, clearedOpacity, clearedItems, stageCleared } =
    evaluateDirectivesAt(segment, timeS, fps);

  const cardDim = computeCardDimFactor(active, frame, fps, segment.endS);

  const renderCameraScene = (
    directives: ParsedDirective[],
    layerAlpha: number,
  ) => {
    const safeBounds = computeActiveOverlayBounds(
      segment,
      segment.scene,
      directives,
      frame,
      fps,
      areaWidth,
      areaHeight,
      isVertical,
    );
    const camera = computeCameraState(
      segment,
      segment.scene,
      directives,
      frame,
      fps,
      areaWidth,
      areaHeight,
      isVertical,
      safeBounds,
    );
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: layerAlpha,
        }}
      >
        <Camera width={areaWidth} height={areaHeight} camera={camera}>
          <RenderSceneKind
            segment={segment}
            scene={segment.scene}
            activeDirectives={directives}
            timeS={timeS}
            frame={frame}
            fps={fps}
            width={areaWidth}
            height={areaHeight}
            brand={brand}
            isVertical={isVertical}
            zoomFocusTarget={camera.zoomTarget}
            camera={camera}
            safeBounds={safeBounds}
          />
          <StrikeLayer
            segment={segment}
            scene={segment.scene}
            directives={directives}
            frame={frame}
            fps={fps}
            width={areaWidth}
            height={areaHeight}
            brand={brand}
            isVertical={isVertical}
          />
        </Camera>
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'absolute',
        left: areaLeft,
        top: areaTop,
        width: areaWidth,
        height: areaHeight,
        opacity,
        transform,
        clipPath,
      }}
    >
      {clearedOpacity > 0.01 &&
        renderCameraScene(clearedItems, clearedOpacity * cardDim)}

      {!stageCleared && renderCameraScene(active, cardDim)}

      <StageOverlays
        segment={segment}
        scene={segment.scene}
        activeDirectives={active}
        frame={frame}
        fps={fps}
        width={areaWidth}
        height={areaHeight}
        frameHeight={frameHeight}
        brand={brand}
        isVertical={isVertical}
        cardDimFactor={cardDim}
      />
    </div>
  );
};

export const Main: React.FC<TimelineProps> = (timeline) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeS = frame / fps;
  const brand = resolveBrand(timeline.brand);
  const isVertical = height > width;

  const segments = React.useMemo(() => {
    checkTimelinePacing(timeline);
    return buildSceneSegments(timeline);
  }, [timeline]);

  const firstSeg = segments[0];
  const hasInitialTitle = React.useMemo(() => {
    if (!firstSeg) return false;
    const isSteps = firstSeg.scene?.kind?.toLowerCase() === 'steps';
    const hasDirTitle = firstSeg.directives.some(
      (d) =>
        (d.payload.type === 'title' && !d.payload.isOff) ||
        (!isSteps && d.payload.type === 'step'),
    );
    const hasChapter = (timeline.chapters ?? []).some(
      (ch) => ch.start <= firstSeg.startS + 0.05,
    );
    return hasDirTitle || hasChapter;
  }, [firstSeg, timeline.chapters]);

  // 9:16 Safe zones:
  //   y = 0..176: Wordmark + TitleBar (plus HookHeadline at y=148..252 for first 2.6s)
  //   y = 180..1280: Diagram area (smoothly eases from 258->180 as HookHeadline exits)
  //   y = 1280..1498: ShortCaptions band (72% = 1382)
  //   y = 1525..1610: EndPill (last 3s)
  //   y > 1632: Bottom 15% strictly empty for YouTube Shorts UI
  const hasHook = Boolean(isVertical && timeline.hook_text);
  const hookExitStart = Math.round(2.3 * fps);
  const hookExitFrames = 14;
  const hookPad = hasHook
    ? Math.round(
        (hasInitialTitle ? 92 : 52) *
          (1 - EASE.inOut(clamp01((frame - hookExitStart) / hookExitFrames))),
      )
    : 0;

  const areaLeft = isVertical ? 48 : 84;
  const areaTop = isVertical ? 178 + hookPad : 124;
  const areaWidth = width - areaLeft * 2;
  const areaBottom = isVertical ? 1278 : height - 48;
  const areaHeight = areaBottom - areaTop;

  const centerY = isVertical ? (areaTop + areaHeight / 2) / height : 0.5;

  let currentIdx = segments.findIndex(
    (s) => timeS >= s.startS && timeS < s.endS,
  );
  if (currentIdx === -1 && segments.length > 0) {
    currentIdx = timeS < segments[0]!.startS ? 0 : segments.length - 1;
  }

  const currentSeg = currentIdx >= 0 ? segments[currentIdx] : undefined;
  const prevSeg = currentIdx > 0 ? segments[currentIdx - 1] : undefined;

  // Scene changes take turns: slide behind sweeping bands, open like an iris, fly through.
  const cut = currentSeg && prevSeg ? clamp01((frame - currentSeg.startS * fps) / TRANSITION_FRAMES) : 1;
  const style = currentIdx % 3;
  const e = EASE.inOut(cut);
  const settle = EASE.out(cut);
  let incoming: { opacity: number; transform?: string; clipPath?: string } = { opacity: 1 };
  let outgoing: { opacity: number; transform?: string } = { opacity: 0 };
  if (cut < 1) {
    if (style === 1) {
      incoming = { opacity: clamp01((cut - 0.2) * 4), transform: `translateX(${(1 - settle) * 240}px)` };
      outgoing = { opacity: clamp01(1 - cut * 3.6), transform: `translateX(${-240 * e}px)` };
    } else if (style === 2) {
      incoming = { opacity: 1, clipPath: `circle(${(e * 80).toFixed(1)}% at 50% 50%)`, transform: `scale(${0.86 + 0.14 * settle})` };
      outgoing = { opacity: clamp01(1 - cut * 3.6), transform: `scale(${1 - 0.1 * e})` };
    } else {
      incoming = { opacity: clamp01((cut - 0.2) * 2.5), transform: `scale(${0.6 + 0.4 * settle}) rotate(${(1 - settle) * 4}deg)` };
      outgoing = { opacity: clamp01(1 - cut * 3.6), transform: `scale(${1 + 0.7 * e})` };
    }
  }

  return (
    <AbsoluteFill style={{ backgroundColor: brand.bg0, overflow: 'hidden' }}>
      <Background
        brand={brand}
        centerY={centerY}
        sceneStart={Math.round((currentSeg?.startS ?? 0) * fps)}
        sceneIndex={Math.max(0, currentIdx)}
      />

      {prevSeg && outgoing.opacity > 0.01 && (
        <SegmentLayer
          key={`out-${prevSeg.index}`}
          segment={prevSeg}
          timeS={prevSeg.endS}
          frame={Math.round(prevSeg.endS * fps)}
          fps={fps}
          areaLeft={areaLeft}
          areaTop={areaTop}
          areaWidth={areaWidth}
          areaHeight={areaHeight}
          frameHeight={height}
          brand={brand}
          isVertical={isVertical}
          {...outgoing}
        />
      )}

      {currentSeg && (
        <SegmentLayer
          key={`in-${currentSeg.index}`}
          segment={currentSeg}
          timeS={timeS}
          frame={frame}
          fps={fps}
          areaLeft={areaLeft}
          areaTop={areaTop}
          areaWidth={areaWidth}
          areaHeight={areaHeight}
          frameHeight={height}
          brand={brand}
          isVertical={isVertical}
          {...incoming}
        />
      )}

      {cut < 1 && style === 1 &&
        [brand.cyan, brand.violet, brand.amber].map((color, i) => (
          <div
            key={color}
            style={{
              position: 'absolute',
              top: areaTop - 40,
              height: areaHeight + 80,
              width: width * (0.22 - i * 0.05),
              left: width * (1.15 - 1.75 * EASE.inOut(clamp01(cut * 1.15 - i * 0.07))),
              transform: 'skewX(-14deg)',
              background: `linear-gradient(90deg, ${color}, transparent)`,
              opacity: 0.75,
            }}
          />
        ))}

      <Overlays
        timeline={timeline}
        brand={brand}
        hasInitialTitle={hasInitialTitle}
      />
    </AbsoluteFill>
  );
};
