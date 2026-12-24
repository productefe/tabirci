/**
 * Pure rules and geometry behind the capture flow: recording, the page drop and
 * the falling pearl. No imports, so `node --test` can load it directly.
 */

type Point = { x: number; y: number };
type Size = { width: number; height: number };

export type VoiceStatus =
  | 'idle'
  | 'starting'
  | 'recording'
  /** Stopped by the system (call, background); only the user resumes it. */
  | 'paused'
  | 'processing'
  /** Transcription failed; the audio is still on the device. */
  | 'failed'
  | 'done';

export const DISCARD_CONFIRM_SECONDS = 3;

/** Whether leaving now would lose something worth asking about. */
export function needsDiscardConfirm(status: VoiceStatus, seconds: number): boolean {
  if (status === 'processing' || status === 'failed') return true;
  return (status === 'recording' || status === 'paused') && seconds >= DISCARD_CONFIRM_SECONDS;
}

/** Longest recording. Reaching it finishes the take exactly like "Bitir". */
export const MAX_RECORDING_SECONDS = 10 * 60;

/** `millis` is recorded time only; pauses are not in it. */
export function reachedRecordingLimit(millis: number): boolean {
  return millis >= MAX_RECORDING_SECONDS * 1000;
}

/** Whether to say that the last minute has begun. */
export function inLastMinute(status: VoiceStatus, seconds: number): boolean {
  return (status === 'recording' || status === 'paused') && seconds >= MAX_RECORDING_SECONDS - 60;
}

const METERING_FLOOR_DB = -50;

/** Microphone level as 0–1. An unknown level is silence, never an invented wave. */
export function normalizeMetering(db: number | undefined): number {
  if (db === undefined || !Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db - METERING_FLOOR_DB) / -METERING_FLOOR_DB));
}

export function formatDuration(totalSeconds: number): string {
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(Math.floor(totalSeconds % 60)).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

/** Page drop timeline, in ms. */
export const DROP = { cover: 240, reveal: 300, total: 550 } as const;

/** Distance from the touch to the farthest screen corner. */
export function coverRadius(origin: Point, screen: Size): number {
  return Math.hypot(
    Math.max(origin.x, screen.width - origin.x),
    Math.max(origin.y, screen.height - origin.y),
  );
}

/** Every point of `blobPath` lies at least this far from its centre. */
export const BLOB_MIN_RADIUS = 0.85;
const BLOB_POINTS = 14;

function blobPoints(seed: number): Point[] {
  return Array.from({ length: BLOB_POINTS }, (_, i) => {
    const angle = (i / BLOB_POINTS) * Math.PI * 2;
    const r = 0.95 + 0.03 * Math.sin(angle * 3 + seed) + 0.02 * Math.sin(angle * 5 - seed * 2);
    return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
  });
}

/** Uneven unit-radius drop outline around 0,0, as an SVG path. */
export function blobPath(seed: number): string {
  const points = blobPoints(seed);
  const mid = (i: number) => {
    const a = points[i % BLOB_POINTS];
    const b = points[(i + 1) % BLOB_POINTS];
    return `${((a.x + b.x) / 2).toFixed(4)} ${((a.y + b.y) / 2).toFixed(4)}`;
  };
  const curves = points.map((_, i) => {
    const p = points[(i + 1) % BLOB_POINTS];
    return `Q${p.x.toFixed(4)} ${p.y.toFixed(4)} ${mid(i + 1)}`;
  });
  return `M${mid(0)} ${curves.join(' ')} Z`;
}

/** Blend of two #RRGGBB colours; `amount` is the share of `b`. */
export function mixHex(a: string, b: string, amount: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(channel(a, i) * (1 - amount) + channel(b, i) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Falling pearl timeline, in ms since the tap. */
export const PEARL = {
  textOut: 180,
  shrinkFrom: 150,
  shrinkTo: 400,
  land: 750,
  total: 1100,
} as const;

/** 0–1 progress of `t` between two moments. */
export function span(t: number, from: number, to: number): number {
  'worklet';
  return Math.min(1, Math.max(0, (t - from) / (to - from)));
}

/** Position on the arc from 0,0 to `to`, rising `lift` above the higher end midway. */
export function arcPoint(p: number, to: Point, lift: number): Point {
  'worklet';
  const controlY = Math.min(0, to.y) - lift;
  return {
    x: 2 * (1 - p) * p * (to.x * 0.7) + p * p * to.x,
    y: 2 * (1 - p) * p * controlY + p * p * to.y,
  };
}

/** Height of everything on the home screen except the scene above the lake's lower edge. */
export const HOME_FIXED_HEIGHT = 400;
const SCENE_MIN_SCALE = 0.88;

/**
 * Scene width that keeps the last buttons above the tab bar, never below 88%.
 * Shorter phones scroll instead.
 */
export function homeSceneWidth(input: {
  /** Full scene width. */
  width: number;
  /** Height between the status bar and the tab bar. */
  height: number;
  source: { width: number; lakeEdge: number };
}): number {
  const free = input.height - HOME_FIXED_HEIGHT;
  const fitting = (free / input.source.lakeEdge) * input.source.width;
  return Math.min(input.width, Math.max(input.width * SCENE_MIN_SCALE, fitting));
}
