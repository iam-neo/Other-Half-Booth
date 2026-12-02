import React, { useEffect, useImperativeHandle, useRef } from 'react';
import {
  HALF_HEIGHT,
  HALF_WIDTH,
  HEART_FRAME,
  HEART_PATH_D,
  SHOT_COUNT,
} from '../constants/booth';
import type {
  BoothPhase,
  BoothSettings,
  HandLandmarkPoint,
  HeartPosition,
  InputSourceMode,
} from '../types/booth';
import { buildTearClipPath, generateSyntheticPose, paperHeart } from '../utils/filmDevelop';

export interface PhotoBoothStripHandle {
  updateSlotThumb: (index: number, fresh?: boolean) => void;
  clearAllThumbs: () => void;
  triggerSlotFlash: () => void;
  triggerCountdownPop: (digit: number) => void;
  clearCountdownPop: () => void;
  drawHandDebug: (landmarks: HandLandmarkPoint[][]) => void;
  refreshTear: () => void;
}

interface PhotoBoothStripProps {
  hostCanvases: ReadonlyArray<HTMLCanvasElement | null>;
  guestCanvases: ReadonlyArray<HTMLCanvasElement | null>;
  activeSlot: number | null;
  liveSide: 'l' | 'r' | null;
  stillLeft: HTMLCanvasElement | null;
  stillRight: HTMLCanvasElement | null;
  emptyRightLabel: string;
  isWaiting: boolean;
  isLiveFrame: boolean;
  phase: BoothPhase;
  shotIndex: number;
  barPercent: number;
  settings: BoothSettings;
  sourceMode: InputSourceMode;
  uploadedPreviews: string[];
  attachVideoRef: (el: HTMLVideoElement | null) => void;
  heartActiveSlot: number | null;
  heartPlayPos: HeartPosition | null;
  heartUsingVideo: boolean;
  heartCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  heartStickerPos: HeartPosition | null;
  heartStillCanvas: HTMLCanvasElement | null;
  heartBusy: boolean;
  idleText?: string;
}

export const PhotoBoothStrip = React.forwardRef<PhotoBoothStripHandle, PhotoBoothStripProps>(
  (
    {
      hostCanvases,
      guestCanvases,
      activeSlot,
      liveSide,
      stillLeft,
      stillRight,
      emptyRightLabel,
      isWaiting,
      isLiveFrame,
      phase,
      shotIndex,
      barPercent,
      settings,
      sourceMode,
      uploadedPreviews,
      attachVideoRef,
      heartActiveSlot,
      heartPlayPos,
      heartUsingVideo,
      heartCanvasRef,
      heartStickerPos,
      heartStillCanvas,
      heartBusy,
      idleText = '',
    },
    ref,
  ) => {
    const bstripRef = useRef<HTMLDivElement | null>(null);
    const thumbCanvasRefs = useRef<Array<HTMLCanvasElement | null>>([null, null, null, null]);
    const stillLeftRef = useRef<HTMLCanvasElement | null>(null);
    const stillRightRef = useRef<HTMLCanvasElement | null>(null);
    const grainCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const debugCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const demoPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const sflashRef = useRef<HTMLDivElement | null>(null);
    const bigRef = useRef<HTMLDivElement | null>(null);

    const drawThumb = (i: number, fresh = true) => {
      const c = thumbCanvasRefs.current[i];
      if (!c) return;
      const x = c.getContext('2d');
      if (!x) return;
      const w = c.width;
      const h = c.height;
      x.fillStyle = '#141210';
      x.fillRect(0, 0, w, h);
      const hc = hostCanvases[i];
      const gc = guestCanvases[i];
      if (hc) x.drawImage(hc, 0, 0, w / 2, h);
      if (gc) x.drawImage(gc, w / 2, 0, w / 2, h);
      x.fillStyle = 'rgba(246,242,234,.35)';
      x.fillRect(w / 2 - 0.5, 0, 1, h);

      if (i === HEART_FRAME && hc && gc && heartStickerPos && !heartBusy) {
        const box = h * heartStickerPos.s;
        const cy = h * heartStickerPos.y;
        if (heartStillCanvas) {
          x.save();
          x.shadowColor = 'rgba(30,10,10,.4)';
          x.shadowBlur = box * 0.05;
          x.shadowOffsetY = box * 0.025;
          x.drawImage(heartStillCanvas, w / 2 - box / 2, cy - box / 2, box, box);
          x.restore();
        } else {
          paperHeart(x, w / 2, cy, box * 0.4, 0);
        }
      }

      if (fresh) {
        c.classList.add('fresh');
        requestAnimationFrame(() =>
          requestAnimationFrame(() => c.classList.remove('fresh')),
        );
      }
    };

    const refreshTear = () => {
      const el = bstripRef.current;
      if (!el) return;
      const clip = buildTearClipPath(el);
      if (clip) el.style.clipPath = clip;
    };

    useImperativeHandle(ref, () => ({
      updateSlotThumb: (index: number, fresh = true) => drawThumb(index, fresh),
      clearAllThumbs: () => {
        for (let i = 0; i < SHOT_COUNT; i++) drawThumb(i, false);
      },
      triggerSlotFlash: () => {
        const el = sflashRef.current;
        if (!el) return;
        el.classList.remove('go');
        void el.offsetWidth;
        el.classList.add('go');
      },
      triggerCountdownPop: (digit: number) => {
        const el = bigRef.current;
        if (!el) return;
        el.textContent = String(digit);
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
      },
      clearCountdownPop: () => {
        const el = bigRef.current;
        if (!el) return;
        el.textContent = '';
        el.classList.remove('pop');
      },
      drawHandDebug: (landmarks: HandLandmarkPoint[][]) => {
        const c = debugCanvasRef.current;
        if (!c) return;
        const x = c.getContext('2d');
        if (!x) return;
        x.clearRect(0, 0, c.width, c.height);
        for (const p of landmarks) {
          p.forEach((q, k) => {
            x.fillStyle =
              k === 8
                ? '#ff3b30'
                : k === 4
                  ? '#34c759'
                  : k === 0
                    ? '#0a84ff'
                    : 'rgba(255,255,255,.7)';
            x.beginPath();
            x.arc(
              q.x * c.width,
              q.y * c.height,
              k === 4 || k === 8 || k === 0 ? 9 : 4,
              0,
              Math.PI * 2,
            );
            x.fill();
          });
        }
        setTimeout(() => x.clearRect(0, 0, c.width, c.height), 6000);
      },
      refreshTear,
    }));

    // Sync still canvases
    useEffect(() => {
      const c = stillLeftRef.current;
      if (!c) return;
      const x = c.getContext('2d');
      if (!x) return;
      x.clearRect(0, 0, HALF_WIDTH, HALF_HEIGHT);
      if (stillLeft) x.drawImage(stillLeft, 0, 0, HALF_WIDTH, HALF_HEIGHT);
    }, [stillLeft]);

    useEffect(() => {
      const c = stillRightRef.current;
      if (!c) return;
      const x = c.getContext('2d');
      if (!x) return;
      x.clearRect(0, 0, HALF_WIDTH, HALF_HEIGHT);
      if (stillRight) x.drawImage(stillRight, 0, 0, HALF_WIDTH, HALF_HEIGHT);
    }, [stillRight]);

    // Sync thumbs whenever arrays change
    useEffect(() => {
      for (let i = 0; i < SHOT_COUNT; i++) {
        drawThumb(i, false);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hostCanvases, guestCanvases, heartStickerPos, heartStillCanvas, heartBusy]);

    // Draw demo pose preview canvas when sourceMode === 'demo'
    useEffect(() => {
      if (sourceMode !== 'demo' || !demoPreviewCanvasRef.current || !liveSide) return;
      const pose = generateSyntheticPose(liveSide, Math.min(shotIndex, SHOT_COUNT - 1));
      const c = demoPreviewCanvasRef.current;
      const x = c.getContext('2d');
      x?.drawImage(pose, 0, 0, c.width, c.height);
    }, [sourceMode, liveSide, shotIndex]);

    // Torn paper edge on mount, font load, and resize
    useEffect(() => {
      refreshTear();
      document.fonts?.ready?.then(refreshTear).catch(() => {});
      let timer: number | undefined;
      const onResize = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(refreshTear, 120);
      };
      window.addEventListener('resize', onResize);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('resize', onResize);
      };
    }, []);

    // Live film grain animation loop
    useEffect(() => {
      let raf = 0;
      const activeGrain =
        isLiveFrame || phase === 'countdown' || phase === 'shooting' || liveSide !== null;
      if (!activeGrain) return;

      const tick = () => {
        const gc = grainCanvasRef.current;
        if (gc) {
          const gx = gc.getContext('2d');
          if (gx) {
            const im = gx.createImageData(200, 150);
            const d = im.data;
            for (let i = 0; i < d.length; i += 4) {
              const v = Math.random() * 255;
              d[i] = d[i + 1] = d[i + 2] = v;
              d[i + 3] = 255;
            }
            gx.putImageData(im, 0, 0);
          }
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }, [isLiveFrame, phase, liveSide]);

    const currentSlotIdx = activeSlot ?? 0;
    const frameVisible = activeSlot !== null && activeSlot < SHOT_COUNT;

    const renderLiveMedia = (side: 'l' | 'r') => {
      if (liveSide !== side) return null;
      if (sourceMode === 'camera') {
        return <video id="cam" ref={attachVideoRef} playsInline muted autoPlay />;
      }
      if (sourceMode === 'upload' && uploadedPreviews.length > 0) {
        const src = uploadedPreviews[Math.min(shotIndex, SHOT_COUNT - 1) % uploadedPreviews.length];
        return (
          <img
            src={src}
            alt="Uploaded pose preview"
            className="fallback-preview"
          />
        );
      }
      if (sourceMode === 'demo') {
        return (
          <canvas
            ref={demoPreviewCanvasRef}
            width={HALF_WIDTH}
            height={HALF_HEIGHT}
            className="fallback-preview"
          />
        );
      }
      return null;
    };

    const currentHeartPos = heartPlayPos ?? {
      y: settings.heartY,
      s: settings.heartSize,
    };

    return (
      <section className="booth">
        <div className="stripwrap">
          <div className="bstrip torn relative" id="bstrip" ref={bstripRef}>
            {Array.from({ length: SHOT_COUNT }, (_, idx) => (
              <div className="slot" key={idx}>
                <canvas
                  width={480}
                  height={240}
                  ref={(el) => {
                    thumbCanvasRefs.current[idx] = el;
                  }}
                />
                {heartActiveSlot === idx && (
                  <div
                    id="heartWrap"
                    className={`on${heartUsingVideo ? ' vid' : ''}`}
                    style={
                      {
                        '--hy': currentHeartPos.y,
                        '--hs': currentHeartPos.s,
                      } as React.CSSProperties
                    }
                    aria-hidden="true"
                  >
                    <canvas id="heartC" ref={heartCanvasRef} width={360} height={360} />
                    <div className="ph">
                      <svg className="hl" viewBox="-1.15 -1.1 2.3 2.2">
                        <defs>
                          <clipPath id="cl">
                            <rect x="-1.2" y="-1.2" width="1.2" height="2.4" />
                          </clipPath>
                          <linearGradient id="pgL" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0" stopColor="#B8232B" />
                            <stop offset="1" stopColor="#8C151D" />
                          </linearGradient>
                        </defs>
                        <path d={HEART_PATH_D} fill="url(#pgL)" clipPath="url(#cl)" />
                      </svg>
                      <svg className="hr" viewBox="-1.15 -1.1 2.3 2.2">
                        <defs>
                          <clipPath id="cr">
                            <rect x="0" y="-1.2" width="1.2" height="2.4" />
                          </clipPath>
                          <linearGradient id="pgR" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0" stopColor="#E2433F" />
                            <stop offset="1" stopColor="#B92128" />
                          </linearGradient>
                        </defs>
                        <path d={HEART_PATH_D} fill="url(#pgR)" clipPath="url(#cr)" />
                        <line
                          x1="0"
                          y1="-.55"
                          x2="0"
                          y2=".9"
                          stroke="rgba(80,8,12,.35)"
                          strokeWidth=".025"
                        />
                      </svg>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Camera frame positioned smoothly over active slot without remounting the <video> stream */}
            <div
              className={`frame${isLiveFrame ? ' live' : ''}${isWaiting ? ' waiting' : ''}`}
              id="frame"
              hidden={!frameVisible}
              style={
                {
                  '--gy': settings.heartY,
                  '--gs': settings.heartSize,
                  inset: 'auto',
                  left: 'calc(var(--sw) * .055)',
                  width: 'calc(var(--sw) * .89)',
                  height: 'calc(var(--sw) * .445)',
                  top: `calc(var(--sw) * ${0.055 + currentSlotIdx * 0.48})`,
                } as React.CSSProperties
              }
            >
              <div
                className={`half l${stillLeft ? ' has-still' : ''}${
                  liveSide === 'l' && !stillLeft ? ' live' : ''
                }`}
                id="halfL"
              >
                <canvas
                  className="still"
                  ref={stillLeftRef}
                  width={HALF_WIDTH}
                  height={HALF_HEIGHT}
                />
                <div className="empty">your half</div>
                {renderLiveMedia('l')}
              </div>

              <div
                className={`half r${stillRight ? ' has-still' : ''}${
                  liveSide === 'r' && !stillRight ? ' live' : ''
                }`}
                id="halfR"
              >
                <canvas
                  className="still"
                  ref={stillRightRef}
                  width={HALF_WIDTH}
                  height={HALF_HEIGHT}
                />
                <div className="empty">{emptyRightLabel}</div>
                {renderLiveMedia('r')}
              </div>

              <div className="seam" />
              <canvas id="grain" ref={grainCanvasRef} width={200} height={150} />
              <div className="vig" />

              <div
                id="heartGuide"
                className={
                  settings.heartGuide &&
                  settings.heartMode !== 'off' &&
                  currentSlotIdx === HEART_FRAME
                    ? 'on'
                    : undefined
                }
                aria-hidden="true"
              >
                <svg viewBox="-1.15 -1.1 2.3 2.2">
                  <path
                    d={HEART_PATH_D}
                    fill="none"
                    stroke="#fff"
                    strokeOpacity=".8"
                    strokeWidth="2.5"
                    strokeDasharray="7 6"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>

              {settings.debugHands && (
                <canvas
                  id="dbg"
                  ref={debugCanvasRef}
                  width={HALF_WIDTH * 2}
                  height={HALF_HEIGHT}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    zIndex: 9,
                    pointerEvents: 'none',
                  }}
                />
              )}

              <div id="idle">{idleText}</div>
              <div id="count">
                {Math.min(currentSlotIdx + 1, SHOT_COUNT)}/{SHOT_COUNT}
              </div>
              <div id="big" ref={bigRef} />
              <div id="bar" style={{ width: `${barPercent}%` }} />
              <div
                id="sflash"
                ref={sflashRef}
                onAnimationEnd={(e) => e.currentTarget.classList.remove('go')}
              />
            </div>
          </div>
        </div>
      </section>
    );
  },
);

PhotoBoothStrip.displayName = 'PhotoBoothStrip';
