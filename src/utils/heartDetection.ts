import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  DEFAULT_HEART_SIZE,
  DEFAULT_HEART_Y,
  HALF_HEIGHT,
  HALF_WIDTH,
} from '../constants/booth';
import type {
  HandLandmarkPoint,
  HeartDetectionResult,
  HeartPosition,
} from '../types/booth';
import { clamp, makeCanvas } from './filmDevelop';

let handLandmarkerPromise: Promise<HandLandmarker | null> | null = null;

function canLoadLocalWasm(): boolean {
  return window.location.protocol !== 'file:';
}

export function preloadHandLandmarker(): Promise<HandLandmarker | null> {
  if (!canLoadLocalWasm()) {
    return Promise.resolve(null);
  }
  if (!handLandmarkerPromise) {
    handLandmarkerPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
        return await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: './mediapipe/hand_landmarker.task',
          },
          runningMode: 'IMAGE',
          numHands: 4,
          minHandDetectionConfidence: 0.3,
          minHandPresenceConfidence: 0.3,
        });
      } catch (err) {
        console.warn('[other half] offline hand detector unavailable:', err);
        return null;
      }
    })();
  }
  return handLandmarkerPromise;
}

const NEAR = 0.12;
const PAST = 0.12;
const TIPS = [4, 8, 12, 16, 20];

export interface HeartFromResult {
  heart: HeartPosition | null;
  why: string;
}

/**
 * Checks whether detected hands from both left and right halves meet near the center seam
 * at roughly the same vertical height to form a split hand-heart.
 */
export function heartFromLandmarks(
  found: HandLandmarkPoint[][],
  heartY = DEFAULT_HEART_Y,
  heartSize = DEFAULT_HEART_SIZE,
): HeartFromResult {
  const reach = (p: HandLandmarkPoint[], side: 'l' | 'r') => {
    const near = TIPS.map((k) => p[k]).filter((q) =>
      side === 'l'
        ? q.x > 0.5 - NEAR && q.x < 0.5 + PAST
        : q.x < 0.5 + NEAR && q.x > 0.5 - PAST,
    );
    const wristFar =
      Math.abs(p[0].x - 0.5) > Math.min(...TIPS.map((k) => Math.abs(p[k].x - 0.5)));
    return near.length && wristFar ? near : null;
  };

  const L = found.filter((p) => p[0] && p[0].x < 0.5);
  const R = found.filter((p) => p[0] && p[0].x >= 0.5);

  let why =
    !L.length && !R.length
      ? 'no hands found'
      : !L.length
        ? 'no hand found in your half'
        : !R.length
          ? 'no hand found in their half'
          : '';

  let ok = false;
  for (const a of L) {
    for (const b of R) {
      const na = reach(a, 'l');
      const nb = reach(b, 'r');
      if (!na || !nb) {
        why = 'fingertips not at the middle line';
        continue;
      }
      const ys = (pts: HandLandmarkPoint[]): [number, number] => [
        Math.min(...pts.map((t) => t.y)),
        Math.max(...pts.map((t) => t.y)),
      ];
      const [a0, a1] = ys(na);
      const [b0, b1] = ys(nb);
      if (a0 - 0.2 > b1 || b0 - 0.2 > a1) {
        why = 'your hands are at different heights';
        continue;
      }
      ok = true;
    }
  }

  return {
    heart: ok ? { y: heartY, s: heartSize } : null,
    why: ok ? '' : why,
  };
}

export async function detectHeart(
  left: HTMLCanvasElement,
  right: HTMLCanvasElement,
  options: {
    mode: 'always' | 'hands' | 'off';
    heartY: number;
    heartSize: number;
  },
): Promise<HeartDetectionResult> {
  if (options.mode === 'off') {
    return { heart: null, landmarks: [], message: 'heart sticker disabled' };
  }
  if (options.mode === 'always') {
    return {
      heart: { y: options.heartY, s: options.heartSize },
      landmarks: [],
      message: 'heart placed automatically',
    };
  }

  const lm = await Promise.race([
    preloadHandLandmarker(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
  ]);

  if (!lm) {
    return {
      heart: { y: options.heartY, s: options.heartSize },
      landmarks: [],
      message: 'hand check unavailable, showing the heart anyway',
    };
  }

  try {
    const found: HandLandmarkPoint[][] = [];
    const sides: Array<[HTMLCanvasElement, 'l' | 'r']> = [
      [left, 'l'],
      [right, 'r'],
    ];
    for (const [img, side] of sides) {
      for (const pad of [0.3, 0]) {
        for (const boost of [false, true]) {
          const PAD = Math.round(HALF_WIDTH * pad);
          const W = HALF_WIDTH + PAD;
          const c = makeCanvas(W, HALF_HEIGHT);
          const x = c.getContext('2d');
          if (!x) continue;
          x.fillStyle = '#808080';
          x.fillRect(0, 0, W, HALF_HEIGHT);
          if (boost) x.filter = 'contrast(1.5) brightness(1.08)';
          x.drawImage(img, side === 'l' ? 0 : PAD, 0, HALF_WIDTH, HALF_HEIGHT);
          x.filter = 'none';

          const detected = lm.detect(c);
          for (const p of detected.landmarks || []) {
            found.push(
              p.map((q) => {
                const px = q.x * W - (side === 'l' ? 0 : PAD);
                return {
                  x: side === 'l' ? px / (HALF_WIDTH * 2) : 0.5 + px / (HALF_WIDTH * 2),
                  y: q.y,
                };
              }),
            );
          }
        }
      }
    }

    const res = heartFromLandmarks(found, options.heartY, options.heartSize);
    const msg = `${found.length} hand${found.length === 1 ? '' : 's'} found · heart: ${
      res.heart ? 'yes' : `no (${res.why})`
    }`;
    return { heart: res.heart, landmarks: found, message: msg };
  } catch (err) {
    console.warn('[other half] hand detection failed:', err);
    return {
      heart: { y: options.heartY, s: options.heartSize },
      landmarks: [],
      message: 'hand check failed, showing the heart anyway',
    };
  }
}

export function sampleVideoCornerKey(
  d: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  dw: number,
  dh: number,
): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  const pts: Array<[number, number]> = [
    [x0 + 3, y0 + 3],
    [x0 + dw - 4, y0 + 3],
    [x0 + 3, y0 + dh - 4],
    [x0 + dw - 4, y0 + dh - 4],
  ];
  for (const [px, py] of pts) {
    for (let oy = 0; oy < 3; oy++) {
      for (let ox = 0; ox < 3; ox++) {
        const i = ((py + oy) * w + px + ox) * 4;
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        n++;
      }
    }
  }
  return n ? [r / n, g / n, b / n] : [255, 255, 255];
}

export function keyVideoFrame(
  video: HTMLVideoElement,
  dst: HTMLCanvasElement,
  cachedKey: [number, number, number] | null,
  keySoft: [number, number],
): [number, number, number] | null {
  const w = dst.width;
  const h = dst.height;
  const x = dst.getContext('2d', { willReadFrequently: true });
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!x || !vw || !vh) return cachedKey;

  const s = Math.min(w / vw, h / vh);
  const dw = Math.floor(vw * s);
  const dh = Math.floor(vh * s);
  const ox = (w - dw) >> 1;
  const oy = (h - dh) >> 1;

  x.clearRect(0, 0, w, h);
  x.drawImage(video, ox, oy, dw, dh);

  const im = x.getImageData(0, 0, w, h);
  const d = im.data;
  const key = cachedKey ?? sampleVideoCornerKey(d, w, ox, oy, dw, dh);
  const [kr, kg, kb] = key;
  const [t0, t1] = keySoft;
  const span = Math.max(1, t1 - t0);

  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const dist = Math.abs(d[i] - kr) + Math.abs(d[i + 1] - kg) + Math.abs(d[i + 2] - kb);
    d[i + 3] = clamp((dist - t0) / span, 0, 1) * 255;
  }
  x.putImageData(im, 0, 0);
  return key;
}

export function cleanHeart(h: unknown): HeartPosition | null {
  if (!h || typeof h !== 'object') return null;
  const obj = h as Record<string, unknown>;
  const y = Number(obj.y);
  const s = Number(obj.s);
  return Number.isFinite(y) && y > 0 && y < 1 && Number.isFinite(s) && s > 0 && s < 1
    ? { y, s }
    : null;
}
