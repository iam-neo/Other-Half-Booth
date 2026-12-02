import {
  BRAND,
  FULL_WIDTH,
  HALF_HEIGHT,
  HALF_WIDTH,
  HEART_FRAME,
  HEART_PATH_D,
  STRIP_BORDER,
  STRIP_GAP,
  STRIP_HEIGHT,
  STRIP_PER,
  STRIP_WIDTH,
} from '../constants/booth';
import type { HeartPosition } from '../types/booth';

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export const clamp = (v: number, a: number, b: number): number =>
  v < a ? a : v > b ? b : v;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Grabs a mirrored 720x720 center-cropped square from a live video or image source.
 */
export function grabFrame(
  source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement,
  mirror = true,
): HTMLCanvasElement {
  let vw = 1280;
  let vh = 720;
  if (source instanceof HTMLVideoElement) {
    vw = source.videoWidth || 1280;
    vh = source.videoHeight || 720;
  } else if (source instanceof HTMLImageElement) {
    vw = source.naturalWidth || source.width || 720;
    vh = source.naturalHeight || source.height || 720;
  } else {
    vw = source.width || 720;
    vh = source.height || 720;
  }

  const ar = HALF_WIDTH / HALF_HEIGHT;
  let sw = vh * ar;
  let sh = vh;
  if (sw > vw) {
    sw = vw;
    sh = vw / ar;
  }

  const c = makeCanvas(HALF_WIDTH, HALF_HEIGHT);
  const x = c.getContext('2d');
  if (!x) return c;

  if (mirror) {
    x.translate(HALF_WIDTH, 0);
    x.scale(-1, 1);
  }
  x.drawImage(
    source,
    (vw - sw) / 2,
    (vh - sh) / 2,
    sw,
    sh,
    0,
    0,
    HALF_WIDTH,
    HALF_HEIGHT,
  );
  return c;
}

const TONE: ReadonlyArray<readonly [number, readonly [number, number, number]]> = [
  [0, [13, 13, 13]],
  [0.28, [50, 50, 50]],
  [0.55, [122, 122, 121]],
  [0.8, [192, 191, 189]],
  [1, [240, 239, 236]],
];

function tone(L: number): [number, number, number] {
  for (let k = 1; k < TONE.length; k++) {
    if (L <= TONE[k][0]) {
      const [a, ca] = TONE[k - 1];
      const [b, cb] = TONE[k];
      const t = (L - a) / (b - a);
      return [
        ca[0] + (cb[0] - ca[0]) * t,
        ca[1] + (cb[1] - ca[1]) * t,
        ca[2] + (cb[2] - ca[2]) * t,
      ];
    }
  }
  const last = TONE[TONE.length - 1][1];
  return [last[0], last[1], last[2]];
}

/**
 * Silver-halide black-and-white photo booth developing pipeline:
 * subtle softness, highlight bloom, percentile auto-levels, S-curve contrast,
 * elliptical vignette, film grain, and warm-neutral split-tone LUT.
 */
export function develop(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const o = makeCanvas(w, h);
  const x = o.getContext('2d', { willReadFrequently: true });
  if (!x) return o;

  x.filter = 'blur(0.6px)';
  x.drawImage(src, 0, 0);
  x.filter = 'none';

  const gl = makeCanvas(w, h);
  const gc = gl.getContext('2d', { willReadFrequently: true });
  if (!gc) return o;
  gc.filter = 'blur(10px)';
  gc.drawImage(src, 0, 0);

  const im = x.getImageData(0, 0, w, h);
  const d = im.data;
  const gd = gc.getImageData(0, 0, w, h).data;
  const hist = new Uint32Array(256);
  const Np = w * h;

  for (let i = 0; i < d.length; i += 4) {
    hist[(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0]++;
  }

  let acc = 0;
  let lo = 0;
  let hi = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc < Np * 0.01) lo = v;
    if (acc < Np * 0.997) hi = v;
  }
  if (hi - lo < 50) {
    lo = Math.max(0, lo - 25);
    hi = Math.min(255, hi + 25);
  }
  const span = Math.max(1, hi - lo);

  const cx = w / 2;
  const cy = h * 0.42;

  for (let y = 0, i = 0; y < h; y++) {
    for (let xx = 0; xx < w; xx++, i += 4) {
      let L = clamp(((d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) - lo) / span, 0, 1);
      L = Math.pow(L, 1.18);
      L = L + (L * L * (3 - 2 * L) - L) * 0.5;
      const G = clamp(
        ((gd[i] * 0.299 + gd[i + 1] * 0.587 + gd[i + 2] * 0.114) - lo) / span,
        0,
        1,
      );
      L = 1 - (1 - L) * (1 - 0.12 * G * G * G);
      const dx = (xx - cx) / (w * 0.5);
      const dy = (y - cy) / (h * 0.5);
      const dist = dx * dx * 0.8 + dy * dy;
      L *= 1 - 0.3 * Math.pow(Math.min(dist, 1.6), 1.5);
      L = clamp(L + (Math.random() + Math.random() - 1) * 0.035, 0, 1);
      const c = tone(L);
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
    }
  }

  x.putImageData(im, 0, 0);
  for (let k = 0; k < 8; k++) {
    x.fillStyle = `rgba(240,230,210,${rand(0.2, 0.5)})`;
    x.beginPath();
    x.arc(rand(0, w), rand(0, h), rand(0.4, 1.1), 0, Math.PI * 2);
    x.fill();
  }
  return o;
}

export const toJpeg = (c: HTMLCanvasElement): string => c.toDataURL('image/jpeg', 0.86);

export const toCanvas = (src: string): Promise<HTMLCanvasElement> =>
  new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => {
      const c = makeCanvas(HALF_WIDTH, HALF_HEIGHT);
      c.getContext('2d')?.drawImage(im, 0, 0, HALF_WIDTH, HALF_HEIGHT);
      resolve(c);
    };
    im.onerror = reject;
    im.src = src;
  });

export function heartPath(R: number): Path2D {
  const p = new Path2D();
  p.moveTo(0, R * 0.9);
  p.bezierCurveTo(-R * 0.3, R * 0.55, -R * 1.05, R * 0.1, -R, -R * 0.35);
  p.bezierCurveTo(-R * 0.95, -R * 0.85, -R * 0.3, -R, 0, -R * 0.55);
  p.bezierCurveTo(R * 0.3, -R, R * 0.95, -R * 0.85, R, -R * 0.35);
  p.bezierCurveTo(R * 1.05, R * 0.1, R * 0.3, R * 0.55, 0, R * 0.9);
  p.closePath();
  return p;
}

export function paperHeart(
  x: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  rot: number,
): void {
  x.save();
  x.translate(cx, cy);
  x.rotate(rot);
  const p = heartPath(R);

  x.shadowColor = 'rgba(30,10,10,.45)';
  x.shadowBlur = R * 0.25;
  x.shadowOffsetY = R * 0.1;
  x.fillStyle = '#B8232B';
  x.fill(p);
  x.shadowColor = 'transparent';

  x.save();
  x.clip(p);
  let g = x.createLinearGradient(-R, -R, 0, R);
  g.addColorStop(0, '#C02A30');
  g.addColorStop(1, '#8E161E');
  x.fillStyle = g;
  x.fillRect(-R * 1.2, -R * 1.2, R * 1.2, R * 2.4);

  g = x.createLinearGradient(0, -R, R, R);
  g.addColorStop(0, '#E5463F');
  g.addColorStop(1, '#BC2229');
  x.fillStyle = g;
  x.fillRect(0, -R * 1.2, R * 1.2, R * 2.4);

  for (let k = 0; k < 160; k++) {
    x.fillStyle = `rgba(255,235,225,${rand(0.03, 0.09)})`;
    x.fillRect(rand(-R, R), rand(-R, R), 1.4, 1.4);
  }
  x.restore();

  x.beginPath();
  x.moveTo(0, -R * 0.55);
  x.lineTo(0, R * 0.9);
  x.strokeStyle = 'rgba(70,8,12,.38)';
  x.lineWidth = Math.max(1, R * 0.025);
  x.stroke();

  x.beginPath();
  x.moveTo(R * 0.03, -R * 0.5);
  x.lineTo(R * 0.03, R * 0.82);
  x.strokeStyle = 'rgba(255,220,210,.25)';
  x.lineWidth = Math.max(1, R * 0.02);
  x.stroke();

  x.restore();
}

export function heartSticker(
  x: CanvasRenderingContext2D,
  cx: number,
  top: number,
  H: number,
  heartPos: HeartPosition | null,
  stillCanvas: HTMLCanvasElement | null,
): void {
  if (!heartPos) return;
  const box = H * heartPos.s;
  const cy = top + H * heartPos.y;
  if (stillCanvas) {
    x.save();
    x.shadowColor = 'rgba(30,10,10,.4)';
    x.shadowBlur = box * 0.05;
    x.shadowOffsetY = box * 0.025;
    x.drawImage(stillCanvas, cx - box / 2, cy - box / 2, box, box);
    x.restore();
  } else {
    paperHeart(x, cx, cy, box * 0.4, 0);
  }
}

function drawChromeStar(
  x: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  rot: number,
): void {
  x.save();
  x.translate(cx, cy);
  x.rotate(rot);
  const p = new Path2D();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? R * 0.46 : R;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    if (k) p.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else p.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  p.closePath();

  const gr = x.createLinearGradient(-R, -R, R, R);
  const stops: Array<[number, string]> = [
    [0, '#FDFEFE'],
    [0.22, '#B4BBC2'],
    [0.42, '#F4F6F8'],
    [0.58, '#959DA5'],
    [0.78, '#E8EBEE'],
    [1, '#88909A'],
  ];
  for (const [offset, color] of stops) gr.addColorStop(offset, color);

  x.shadowColor = 'rgba(0,0,0,.4)';
  x.shadowBlur = R * 0.3;
  x.shadowOffsetY = R * 0.1;
  x.lineJoin = 'round';
  x.lineWidth = R * 0.2;
  x.fillStyle = gr;
  x.strokeStyle = gr;
  x.fill(p);
  x.stroke(p);

  x.shadowColor = 'transparent';
  x.save();
  x.scale(0.7, 0.7);
  x.strokeStyle = 'rgba(255,255,255,.65)';
  x.lineWidth = R * 0.05;
  x.stroke(p);
  x.restore();

  x.save();
  x.clip(p);
  x.rotate(-0.6);
  x.fillStyle = 'rgba(255,255,255,.55)';
  x.fillRect(-R * 0.2, -R * 1.4, R * 0.18, R * 2.8);
  x.fillStyle = 'rgba(255,255,255,.3)';
  x.fillRect(R * 0.12, -R * 1.4, R * 0.07, R * 2.8);
  x.restore();
  x.restore();
}

function raggedPath(x: CanvasRenderingContext2D, W: number, H: number, A: number): void {
  const j = () => rand(0, A) + (Math.random() < 0.1 ? rand(1, A) : 0);
  x.beginPath();
  x.moveTo(0, j());
  for (let px = 0; px <= W; px += 6) x.lineTo(Math.min(px, W), j());
  for (let py = 0; py <= H; py += 6) x.lineTo(W - j(), Math.min(py, H));
  for (let px = W; px >= 0; px -= 6) x.lineTo(Math.max(px, 0), H - j());
  for (let py = H; py >= 0; py -= 6) x.lineTo(j(), Math.max(py, 0));
  x.closePath();
}

export function buildStrip(
  hostDev: ReadonlyArray<HTMLCanvasElement | null | undefined>,
  guestDev: ReadonlyArray<HTMLCanvasElement | null | undefined>,
  heartPos: HeartPosition | null,
  heartStill: HTMLCanvasElement | null,
  which = 0,
): HTMLCanvasElement {
  const c = makeCanvas(STRIP_WIDTH, STRIP_HEIGHT);
  const x = c.getContext('2d');
  if (!x) return c;

  const first = which * STRIP_PER;
  raggedPath(x, STRIP_WIDTH, STRIP_HEIGHT, 7);
  x.fillStyle = '#F6F4EF';
  x.fill();

  x.save();
  x.clip();
  for (let k = 0; k < 1400; k++) {
    x.fillStyle = `rgba(110,100,90,${rand(0.03, 0.07)})`;
    x.fillRect(rand(0, STRIP_WIDTH), rand(0, STRIP_HEIGHT), 1, 1);
  }

  for (let k = 0; k < STRIP_PER; k++) {
    const f = first + k;
    const y = STRIP_BORDER + k * (HALF_HEIGHT + STRIP_GAP);
    x.save();
    x.translate(
      STRIP_BORDER + FULL_WIDTH / 2 + rand(-1.2, 1.2),
      y + HALF_HEIGHT / 2 + rand(-1, 1),
    );
    x.rotate(rand(-0.003, 0.003));
    const hImg = hostDev[f];
    const gImg = guestDev[f];
    if (hImg) x.drawImage(hImg, -FULL_WIDTH / 2, -HALF_HEIGHT / 2, HALF_WIDTH, HALF_HEIGHT);
    if (gImg) x.drawImage(gImg, 0, -HALF_HEIGHT / 2, HALF_WIDTH, HALF_HEIGHT);
    x.fillStyle = 'rgba(246,242,234,.4)';
    x.fillRect(-1, -HALF_HEIGHT / 2, 2, HALF_HEIGHT);
    x.strokeStyle = 'rgba(20,18,16,.35)';
    x.lineWidth = 1;
    x.strokeRect(-FULL_WIDTH / 2 + 0.5, -HALF_HEIGHT / 2 + 0.5, FULL_WIDTH - 1, HALF_HEIGHT - 1);
    x.restore();
  }
  x.restore();

  x.strokeStyle = 'rgba(150,140,128,.35)';
  x.lineWidth = 1;
  x.stroke();

  if (Math.floor(HEART_FRAME / STRIP_PER) === which) {
    heartSticker(
      x,
      STRIP_BORDER + FULL_WIDTH / 2,
      STRIP_BORDER + (HEART_FRAME % STRIP_PER) * (HALF_HEIGHT + STRIP_GAP),
      HALF_HEIGHT,
      heartPos,
      heartStill,
    );
  }

  drawChromeStar(
    x,
    STRIP_BORDER + FULL_WIDTH - 40,
    STRIP_BORDER + 3 * (HALF_HEIGHT + STRIP_GAP) + 40,
    54,
    0.32,
  );
  return c;
}

export function formatPosterDate(d = new Date()): string {
  return d
    .toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    .toLowerCase();
}

export function compositePoster(
  stripCanvas: HTMLCanvasElement,
  brand = BRAND,
): HTMLCanvasElement {
  const c = makeCanvas(1080, 1920);
  const x = c.getContext('2d');
  if (!x) return c;

  x.fillStyle = '#EDE8E0';
  x.fillRect(0, 0, 1080, 1920);
  for (let k = 0; k < 7000; k++) {
    x.fillStyle = `rgba(120,105,85,${rand(0.02, 0.06)})`;
    x.fillRect(rand(0, 1080), rand(0, 1920), 1.4, 1.4);
  }

  x.fillStyle = '#161412';
  x.save();
  x.translate(84 + 30, 150);
  x.scale(30, 30);
  x.fill(new Path2D(HEART_PATH_D));
  x.restore();

  x.font = '800 92px Archivo, "Archivo Variable", system-ui, sans-serif';
  if ('fontStretch' in x) {
    (x as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = 'condensed';
  }
  x.textAlign = 'left';
  x.fillText('OUR', 84, 262);
  x.fillText('STRIP', 84, 346);
  if ('fontStretch' in x) {
    (x as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = 'normal';
  }

  const k = 1330 / STRIP_HEIGHT;
  const w = STRIP_WIDTH * k;
  const h = STRIP_HEIGHT * k;

  x.save();
  x.translate(560, 1085);
  x.rotate(-0.035);
  x.shadowColor = 'rgba(40,30,20,.28)';
  x.shadowBlur = 30;
  x.shadowOffsetY = 14;
  x.drawImage(stripCanvas, -w / 2, -h / 2, w, h);
  x.restore();

  x.fillStyle = '#5a534c';
  x.font = '400 34px Archivo, "Archivo Variable", system-ui, sans-serif';
  x.fillText(`${brand} · ${formatPosterDate()}`, 84, 1840);
  return c;
}

export function buildTearClipPath(el: HTMLElement): string {
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  if (!w || !h) return '';
  const pts: Array<[number, number]> = [];
  const A = 5;
  const step = 5;
  const jag = () => rand(0, A) + (Math.random() < 0.12 ? rand(1, 3) : 0);

  for (let x = 0; x <= w; x += step) pts.push([Math.min(x, w), jag()]);
  for (let y = 0; y <= h; y += step) pts.push([w - jag() * 0.6, Math.min(y, h)]);
  for (let x = w; x >= 0; x -= step) pts.push([Math.max(x, 0), h - jag()]);
  for (let y = h; y >= 0; y -= step) pts.push([jag() * 0.6, Math.max(y, 0)]);

  return `polygon(${pts
    .map(([x, y]) => `${((x / w) * 100).toFixed(2)}% ${((y / h) * 100).toFixed(2)}%`)
    .join(',')})`;
}

/**
 * Generates a realistic studio-lit silhouette/portrait fallback frame when no camera is attached,
 * so offline users can preview and test both sides cleanly without hardware.
 */
export function generateSyntheticPose(
  side: 'l' | 'r',
  poseIndex: number,
  seed = 1,
): HTMLCanvasElement {
  const c = makeCanvas(HALF_WIDTH, HALF_HEIGHT);
  const x = c.getContext('2d');
  if (!x) return c;

  const bg = x.createRadialGradient(
    HALF_WIDTH * (side === 'l' ? 0.35 : 0.65),
    HALF_HEIGHT * 0.32,
    40,
    HALF_WIDTH * 0.5,
    HALF_HEIGHT * 0.5,
    HALF_WIDTH * 0.85,
  );
  bg.addColorStop(0, '#c8c3ba');
  bg.addColorStop(0.55, '#8a847b');
  bg.addColorStop(1, '#262320');
  x.fillStyle = bg;
  x.fillRect(0, 0, HALF_WIDTH, HALF_HEIGHT);

  const dir = side === 'l' ? 1 : -1;
  const cx = side === 'l' ? HALF_WIDTH * 0.48 : HALF_WIDTH * 0.52;
  const headY = 230 + (poseIndex % 2) * 14 + Math.sin(seed + poseIndex) * 8;

  // Shoulders / coat
  x.fillStyle = '#1b1917';
  x.beginPath();
  x.ellipse(cx - dir * 18, HALF_HEIGHT + 30, 210, 320, dir * 0.08, 0, Math.PI * 2);
  x.fill();

  // Head
  x.fillStyle = '#d7d1c7';
  x.beginPath();
  x.ellipse(cx - dir * 12, headY, 82, 102, dir * (poseIndex === 1 ? -0.14 : 0.06), 0, Math.PI * 2);
  x.fill();

  // Hair / shadow
  x.fillStyle = '#24211e';
  x.beginPath();
  x.ellipse(cx - dir * 24, headY - 38, 86, 68, dir * 0.1, Math.PI * 0.9, Math.PI * 2.15);
  x.fill();

  // Reaching arm/hand toward the center seam (especially on pose 0 for the heart)
  const handTargetX = side === 'l' ? HALF_WIDTH - 24 : 24;
  const handTargetY = poseIndex === 0 ? HALF_HEIGHT * 0.58 : HALF_HEIGHT * (0.45 + poseIndex * 0.08);
  x.strokeStyle = '#24211e';
  x.lineWidth = 42;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(cx - dir * 70, HALF_HEIGHT * 0.72);
  x.quadraticCurveTo(
    cx + dir * 80,
    handTargetY + 60,
    handTargetX - dir * 28,
    handTargetY,
  );
  x.stroke();

  x.fillStyle = '#d7d1c7';
  x.beginPath();
  x.arc(handTargetX - dir * 16, handTargetY, 26, 0, Math.PI * 2);
  x.fill();

  return c;
}
