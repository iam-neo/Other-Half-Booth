import type { BoothPart, BoothSettings, BoothView } from '../types/booth';

export const BRAND = 'other half';

export const DEFAULT_CAPTIONS: readonly string[] = [
  'last christmas i gave u my heart',
  'but the very nxt day u gave it away',
  'this year to save me from tears',
  'ill give it to someone special',
];

export const PARTS: readonly BoothPart[] = [
  {
    shots: [3.35, 7.8, 13.1, 16.7],
    captions: DEFAULT_CAPTIONS,
    end: 16.9,
  },
];

export const SHOT_COUNT = 4;
export const HALF_WIDTH = 720;
export const HALF_HEIGHT = 720;
export const FULL_WIDTH = HALF_WIDTH * 2;
export const FULL_HEIGHT = HALF_HEIGHT;

export const HEART_FRAME = 0;
export const DEFAULT_HEART_Y = 0.6;
export const DEFAULT_HEART_SIZE = 0.3;
export const DEFAULT_HEART_STILL_AT = 0;
export const DEFAULT_KEY_SOFT: [number, number] = [12, 45];

export const HEART_PATH_D =
  'M0 .9C-.3 .55 -1.05 .1 -1 -.35C-.95 -.85 -.3 -1 0 -.55C.3 -1 .95 -.85 1 -.35C1.05 .1 .3 .55 0 .9Z';

export const STRIP_PER = 4;
export const STRIP_BORDER = 22;
export const STRIP_GAP = 14;
export const STRIP_WIDTH = FULL_WIDTH + 2 * STRIP_BORDER; // 1484
export const STRIP_HEIGHT =
  2 * STRIP_BORDER + STRIP_PER * FULL_HEIGHT + (STRIP_PER - 1) * STRIP_GAP; // 2964

export const DEFAULT_SETTINGS: BoothSettings = {
  captions: [...DEFAULT_CAPTIONS],
  heartMode: 'always',
  heartGuide: true,
  heartY: DEFAULT_HEART_Y,
  heartSize: DEFAULT_HEART_SIZE,
  heartStillAt: DEFAULT_HEART_STILL_AT,
  keySoft: [...DEFAULT_KEY_SOFT],
  soundEnabled: true,
  musicVolume: 1,
  selectedDeviceId: '',
  debugHands: false,
};

export interface ViewConfig {
  title?: string[];
  sub?: string;
  buttons: Array<'start' | 'send' | 'retake' | 'new'>;
  showLink?: boolean;
}

export const VIEW_CONFIGS: Record<BoothView, ViewConfig> = {
  start: {
    title: ['4 poses', '1 song', '2 cities'],
    sub: 'Take your half of every photo to the song, then send the link. Your friend finishes each pose on the same beat, from wherever they are.',
    buttons: ['start'],
  },
  shooting: {
    sub: '',
    buttons: [],
  },
  saving: {
    title: ['developing', 'your half'],
    sub: '',
    buttons: [],
  },
  ready: {
    title: ['your half', 'is ready'],
    sub: 'Send this link to your friend. They’ll see the pose you left them and finish each photo from their room.',
    buttons: ['send', 'retake'],
    showLink: true,
  },
  waiting: {
    title: ['waiting', 'for them'],
    sub: 'Your strip prints here as soon as they finish. You can close this and open the same link later.',
    buttons: ['send'],
    showLink: true,
  },
  gstart: {
    title: ['your half', 'is waiting'],
    sub: 'Your friend already took their side of every photo. Each one shows up on the beat: line up with them and finish the pose.',
    buttons: ['start'],
  },
  gsaving: {
    title: ['printing', 'your strip'],
    sub: '',
    buttons: [],
  },
  loading: {
    title: ['one', 'sec'],
    sub: '',
    buttons: [],
  },
  missing: {
    title: ['nothing', 'here yet'],
    sub: 'This link doesn’t have any photos in it. Ask your friend to send it again, or start your own booth.',
    buttons: ['new'],
  },
  error: {
    title: ['that didn’t', 'send'],
    sub: '',
    buttons: ['retake'],
  },
};
