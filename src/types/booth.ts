export type BoothRole = 'host' | 'guest';

export type BoothView =
  | 'start'
  | 'shooting'
  | 'saving'
  | 'ready'
  | 'waiting'
  | 'gstart'
  | 'gsaving'
  | 'loading'
  | 'missing'
  | 'error';

export type BoothPhase =
  | 'idle'
  | 'starting'
  | 'countdown'
  | 'shooting'
  | 'developing'
  | 'saving'
  | 'ready'
  | 'gsaving'
  | 'results';

export type HeartDetectionMode = 'always' | 'hands' | 'off';

export type InputSourceMode = 'camera' | 'upload' | 'demo';

export type StorageBackend = 'api' | 'local';

export interface HeartPosition {
  y: number;
  s: number;
}

export interface BoothRecord {
  id: string;
  host: string[];
  guest: string[] | null;
  heart: HeartPosition | null;
  createdAt: number;
  updatedAt: number;
  captions?: string[];
}

export interface BoothStatus {
  host: boolean;
  guest: boolean;
}

export interface BoothPart {
  shots: readonly number[];
  captions: readonly string[];
  end: number;
}

export interface BoothSettings {
  captions: string[];
  heartMode: HeartDetectionMode;
  heartGuide: boolean;
  heartY: number;
  heartSize: number;
  heartStillAt: number;
  keySoft: [number, number];
  soundEnabled: boolean;
  musicVolume: number;
  selectedDeviceId: string;
  debugHands: boolean;
}

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

export interface HeartDetectionResult {
  heart: HeartPosition | null;
  landmarks: HandLandmarkPoint[][];
  message: string;
}
