import type {
  ActiveTransitionState,
  AspectRatioValue,
  AudioClip,
  AutoSplitPart,
  ClipTransition,
  ColorAdjustments,
  EditorLayer,
  EffectPresetId,
  FilterPresetId,
  VideoClip,
} from '../types/editor';

export const TIMELINE_EDIT_EPSILON = 0.025;
export const MIN_CLIP_DURATION = 0.15;

export const FILTER_CSS_MAP: Record<FilterPresetId, string> = {
  none: 'none',
  bright: 'brightness(1.16) contrast(1.05)',
  warm: 'sepia(0.2) saturate(1.18) hue-rotate(-6deg)',
  vintage: 'sepia(0.42) contrast(0.92) saturate(0.84)',
  bw: 'grayscale(1)',
  cool: 'saturate(0.9) hue-rotate(12deg) contrast(1.04)',
  vivid: 'saturate(1.55) contrast(1.08)',
};

export const EFFECT_CSS_MAP: Record<EffectPresetId, string> = {
  none: 'none',
  soft: 'blur(1.4px)',
  dream: 'contrast(1.08) saturate(1.16) brightness(1.08)',
  mono: 'grayscale(1) contrast(1.12)',
  warm: 'sepia(0.22) saturate(1.18)',
  vintage: 'sepia(0.32) contrast(0.92) saturate(0.8)',
};

export function buildCombinedCssFilter(
  filterId: FilterPresetId,
  effectId: EffectPresetId,
  adjustments?: ColorAdjustments,
): string {
  const parts: string[] = [];
  const f = FILTER_CSS_MAP[filterId];
  const e = EFFECT_CSS_MAP[effectId];
  if (f && f !== 'none') parts.push(f);
  if (e && e !== 'none') parts.push(e);
  if (adjustments) {
    if (adjustments.brightness !== 100) {
      parts.push(`brightness(${(adjustments.brightness / 100).toFixed(2)})`);
    }
    if (adjustments.contrast !== 100) {
      parts.push(`contrast(${(adjustments.contrast / 100).toFixed(2)})`);
    }
    if (adjustments.saturate !== 100) {
      parts.push(`saturate(${(adjustments.saturate / 100).toFixed(2)})`);
    }
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function fmtTimecode(seconds: number, fps = 30): string {
  if (!Number.isFinite(seconds)) return '00:00:00:00';
  const clamped = Math.max(0, seconds);
  const safeFps = Math.max(1, Math.min(120, Math.round(fps) || 30));
  const wholeSeconds = Math.floor(clamped);
  const frames = Math.min(safeFps - 1, Math.floor((clamped - wholeSeconds) * safeFps));
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const secs = wholeSeconds % 60;
  return [hours, minutes, secs, frames].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatSplitClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(Number(seconds) + 1e-4));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function sizeFmt(bytes: number | string | undefined): string {
  if (bytes === undefined || bytes === null || bytes === '-' || bytes === '') return '-';
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return String(bytes);
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = num;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value.toFixed(idx >= 3 ? 2 : 1)} ${units[idx]}`;
}

export function videoClipDuration(clip: VideoClip): number {
  const rate = Math.max(0.25, Math.min(4, Number(clip.playbackRate) || 1));
  return Math.max(0, (Number(clip.end) - Number(clip.start)) / rate);
}

export function videoClipEnd(clip: VideoClip): number {
  return Math.max(0, Number(clip.timelineStart) || 0) + videoClipDuration(clip);
}

export function computeTimelineDuration(
  clips: VideoClip[],
  layers: EditorLayer[],
  audioClips: AudioClip[],
): number {
  let maxEnd = 0;
  for (const clip of clips) {
    maxEnd = Math.max(maxEnd, videoClipEnd(clip));
  }
  for (const layer of layers) {
    maxEnd = Math.max(maxEnd, Number(layer.end) || 0);
  }
  for (const audio of audioClips) {
    maxEnd = Math.max(maxEnd, Number(audio.end) || 0);
  }
  return maxEnd;
}

export function defaultVideoLayout(track: string): {
  layoutX: number;
  layoutY: number;
  layoutWidth: number;
  layoutHeight: number;
} {
  if (track === 'video') return { layoutX: 50, layoutY: 50, layoutWidth: 100, layoutHeight: 100 };
  if (track === 'video2') return { layoutX: 69, layoutY: 61, layoutWidth: 34, layoutHeight: 34 };
  if (track === 'video3') return { layoutX: 31, layoutY: 61, layoutWidth: 34, layoutHeight: 34 };
  return { layoutX: 50, layoutY: 29, layoutWidth: 32, layoutHeight: 32 };
}

export function videoTrackNumber(track: string): number {
  if (track === 'video') return 1;
  const match = /^video([2-9]|[1-9]\d+)$/.exec(String(track || ''));
  return match ? Number(match[1]) : 0;
}

export function overlayTrackNumber(track: string): number {
  if (track === 'overlay') return 1;
  const match = /^overlay([2-9]|[1-9]\d+)$/.exec(String(track || ''));
  return match ? Number(match[1]) : 0;
}

export function trackDisplayName(track: string): string {
  if (track === 'video') return 'Video Background';
  const vn = videoTrackNumber(track);
  if (vn > 1) return `Video ${vn}`;
  if (track === 'overlay') return 'Gambar Background';
  if (track === 'overlay2') return 'Foto / Logo';
  const on = overlayTrackNumber(track);
  if (on > 2) return `Gambar / Overlay ${on}`;
  const labels: Record<string, string> = {
    text: 'Teks Nama Pelayanan',
    audio: 'Audio Background',
    audio2: 'Audio Nama Pelayanan',
  };
  return labels[track] || track;
}

export function activeVideoClipsAt(
  clips: VideoClip[],
  time: number,
  videoTrackOrder: string[],
): VideoClip[] {
  return clips
    .filter((clip) => time >= clip.timelineStart - 0.0001 && time < videoClipEnd(clip) - 0.0001)
    .sort((a, b) => {
      const pa = Math.max(0, videoTrackOrder.indexOf(a.track));
      const pb = Math.max(0, videoTrackOrder.indexOf(b.track));
      if (pa !== pb) return pa - pb;
      return clips.indexOf(a) - clips.indexOf(b);
    });
}

export function splitVideoClipAtTime(
  clips: VideoClip[],
  transitions: (ClipTransition | null)[],
  clipId: string,
  time: number,
  nextId: string,
): { clips: VideoClip[]; transitions: (ClipTransition | null)[]; newSelectedId: string } | null {
  const index = clips.findIndex((c) => c.id === clipId);
  if (index < 0) return null;
  const target = clips[index];
  const clipStart = target.timelineStart;
  const clipEnd = videoClipEnd(target);
  if (time <= clipStart + TIMELINE_EDIT_EPSILON || time >= clipEnd - TIMELINE_EDIT_EPSILON) {
    return null;
  }

  const rate = Math.max(0.25, Math.min(4, Number(target.playbackRate) || 1));
  const splitSourcePoint = target.start + (time - clipStart) * rate;
  if (splitSourcePoint <= target.start + 0.01 || splitSourcePoint >= target.end - 0.01) {
    return null;
  }

  const left: VideoClip = { ...target, end: splitSourcePoint };
  const right: VideoClip = {
    ...target,
    id: nextId,
    start: splitSourcePoint,
    timelineStart: time,
  };

  const nextClips = clips.slice();
  nextClips.splice(index, 1, left, right);

  const nextTransitions = transitions.slice();
  while (nextTransitions.length < Math.max(0, clips.length - 1)) nextTransitions.push(null);
  nextTransitions.splice(index, 0, null);

  return {
    clips: nextClips,
    transitions: nextTransitions.slice(0, Math.max(0, nextClips.length - 1)),
    newSelectedId: right.id,
  };
}

export function trimVideoClipEdge(
  clip: VideoClip,
  edge: 'left' | 'right',
  deltaTimelineSec: number,
  maxSourceDuration?: number,
): VideoClip {
  const rate = Math.max(0.25, Math.min(4, Number(clip.playbackRate) || 1));
  const sourceLimit = Number.isFinite(maxSourceDuration)
    ? (maxSourceDuration as number)
    : Number.isFinite(clip.sourceDuration)
      ? (clip.sourceDuration as number)
      : clip.end + 600;

  if (edge === 'left') {
    const maxShiftRight = videoClipDuration(clip) - MIN_CLIP_DURATION;
    const maxShiftLeft = -Math.min(clip.timelineStart, clip.start / rate);
    const clampedDelta = Math.max(maxShiftLeft, Math.min(maxShiftRight, deltaTimelineSec));
    return {
      ...clip,
      timelineStart: Math.max(0, clip.timelineStart + clampedDelta),
      start: Math.max(0, clip.start + clampedDelta * rate),
    };
  }

  const minDelta = -(videoClipDuration(clip) - MIN_CLIP_DURATION);
  const maxDelta = Math.max(0, (sourceLimit - clip.end) / rate);
  const clampedDelta = Math.max(minDelta, Math.min(maxDelta, deltaTimelineSec));
  return {
    ...clip,
    end: Math.min(sourceLimit, Math.max(clip.start + MIN_CLIP_DURATION * rate, clip.end + clampedDelta * rate)),
  };
}

export function trimSimpleItemEdge<T extends { start: number; end: number; sourceStart?: number; sourceDuration?: number }>(
  item: T,
  edge: 'left' | 'right',
  deltaSec: number,
): T {
  const currentDuration = Math.max(MIN_CLIP_DURATION, item.end - item.start);
  if (edge === 'left') {
    const maxRight = currentDuration - MIN_CLIP_DURATION;
    const minLeft = -Math.min(item.start, item.sourceStart ?? item.start);
    const clamped = Math.max(minLeft, Math.min(maxRight, deltaSec));
    const next: T = { ...item, start: Math.max(0, item.start + clamped) };
    if (typeof item.sourceStart === 'number') {
      next.sourceStart = Math.max(0, item.sourceStart + clamped);
    }
    return next;
  }

  const minDelta = -(currentDuration - MIN_CLIP_DURATION);
  const maxEnd =
    typeof item.sourceDuration === 'number' && typeof item.sourceStart === 'number'
      ? item.start + (item.sourceDuration - item.sourceStart)
      : Infinity;
  const proposedEnd = item.end + Math.max(minDelta, deltaSec);
  return {
    ...item,
    end: Math.max(item.start + MIN_CLIP_DURATION, Math.min(maxEnd, proposedEnd)),
  };
}

export function deleteVideoClipAndTransitions(
  clips: VideoClip[],
  transitions: (ClipTransition | null)[],
  clipId: string,
  magnetCloseGap: boolean,
): { clips: VideoClip[]; transitions: (ClipTransition | null)[] } {
  const index = clips.findIndex((c) => c.id === clipId);
  if (index < 0) return { clips, transitions };
  const removed = clips[index];
  const removedEnd = videoClipEnd(removed);
  const removedDuration = videoClipDuration(removed);

  let nextClips = clips.filter((_, i) => i !== index).map((c) => ({ ...c }));
  if (magnetCloseGap && removed.track === 'video') {
    nextClips = nextClips.map((c) => {
      if (c.track === 'video' && c.timelineStart >= removedEnd - 0.001) {
        return { ...c, timelineStart: Math.max(0, c.timelineStart - removedDuration) };
      }
      return c;
    });
  }

  // Re-map transitions cleanly so they only survive on unchanged adjacent pairs
  const nextTransitions: (ClipTransition | null)[] = [];
  for (let i = 0; i < nextClips.length - 1; i++) {
    const origLeftIndex = i >= index ? i + 1 : i;
    const origRightIndex = i + 1 >= index ? i + 2 : i + 1;
    if (origRightIndex === origLeftIndex + 1 && transitions[origLeftIndex]) {
      nextTransitions.push({ ...transitions[origLeftIndex]! });
    } else {
      nextTransitions.push(null);
    }
  }

  return { clips: nextClips, transitions: nextTransitions };
}

export function computeTransitionState(
  clips: VideoClip[],
  transitions: (ClipTransition | null)[],
  time: number,
): ActiveTransitionState | null {
  for (let i = 0; i < clips.length - 1; i++) {
    const tr = transitions[i];
    if (!tr) continue;
    const left = clips[i];
    const right = clips[i + 1];
    if (!left || !right) continue;
    const junction = videoClipEnd(left);
    // Only apply if clips are near-adjacent on timeline (within 0.25s)
    if (Math.abs(right.timelineStart - junction) > 0.25) continue;
    const halfDur = Math.max(0.075, (Number(tr.duration) || 400) / 2000);
    const windowStart = junction - halfDur;
    const windowEnd = junction + halfDur;
    if (time >= windowStart && time <= windowEnd) {
      const progress = Math.max(0, Math.min(1, (time - windowStart) / (2 * halfDur)));
      return {
        type: tr.type,
        progress,
        phase: progress < 0.5 ? 'out' : 'in',
        boundaryIndex: i,
      };
    }
  }
  return null;
}

export function clipAudioGainAtTime(
  clip: {
    volumeDb?: number;
    fadeIn?: number;
    fadeOut?: number;
    normalizeLoudness?: boolean;
    normalizationGainDb?: number;
  },
  time: number,
  absoluteStart: number,
  absoluteEnd: number,
  includeNormalization = true,
): number {
  const duration = Math.max(0.001, absoluteEnd - absoluteStart);
  const local = Math.max(0, Math.min(duration, time - absoluteStart));
  let db = Number.isFinite(Number(clip.volumeDb)) ? Number(clip.volumeDb) : 0;
  if (includeNormalization && clip.normalizeLoudness) {
    db += Number.isFinite(Number(clip.normalizationGainDb)) ? Number(clip.normalizationGainDb) : 0;
  }
  const linear = Math.pow(10, Math.max(-60, Math.min(24, db)) / 20);
  const fadeIn = Math.max(0, Math.min(duration, Number(clip.fadeIn) || 0));
  const fadeOut = Math.max(0, Math.min(duration, Number(clip.fadeOut) || 0));
  let envelope = 1;
  if (fadeIn > 0) envelope = Math.min(envelope, local / fadeIn);
  if (fadeOut > 0) envelope = Math.min(envelope, (duration - local) / fadeOut);
  return Math.max(0, Math.min(8, linear * Math.max(0, Math.min(1, envelope))));
}

export function snapTimelineStart(
  requestedStart: number,
  length: number,
  snapPoints: number[],
  pxPerSec: number,
  snapTolerancePx = 10,
): number {
  const threshold = snapTolerancePx / Math.max(0.001, pxPerSec);
  let bestStart = requestedStart;
  let bestDistance = threshold + Number.EPSILON;

  for (const point of snapPoints) {
    for (const candidate of [point, point - length]) {
      const dist = Math.abs(candidate - requestedStart);
      if (dist <= threshold && dist < bestDistance) {
        bestDistance = dist;
        bestStart = candidate;
      }
    }
  }
  return Math.max(0, bestStart);
}

export function buildAutoSplitParts(totalDuration: number, targetDuration: number): AutoSplitPart[] {
  if (!Number.isFinite(totalDuration) || totalDuration <= 0 || !Number.isFinite(targetDuration) || targetDuration <= 0) {
    return [];
  }
  const parts: AutoSplitPart[] = [];
  const epsilon = 0.0005;
  let start = 0;
  while (start < totalDuration - epsilon) {
    const end = Math.min(totalDuration, start + targetDuration);
    if (!(end > start)) break;
    parts.push({ index: parts.length + 1, start, end, duration: end - start });
    start = end;
  }
  if (parts.length > 0) {
    parts[parts.length - 1].end = totalDuration;
    parts[parts.length - 1].duration = totalDuration - parts[parts.length - 1].start;
  }
  return parts;
}

export function aspectRatioNumeric(ratio: AspectRatioValue, sourceWidth = 16, sourceHeight = 9): number {
  const map: Record<string, number> = {
    '16:9': 16 / 9,
    '9:16': 9 / 16,
    '1:1': 1,
    '4:5': 4 / 5,
    '3:4': 3 / 4,
  };
  if (ratio === 'original') {
    const s = sourceWidth > 0 && sourceHeight > 0 ? sourceWidth / sourceHeight : 16 / 9;
    return Number.isFinite(s) && s > 0 ? s : 16 / 9;
  }
  return map[ratio] || 16 / 9;
}

const CRC32_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

export function crc32Bytes(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function makeStoreZip(entries: Array<{ name: string; blob: Blob }>): Promise<Blob> {
  const localParts: BlobPart[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  let centralSize = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  for (const entry of entries) {
    const nameBytes = new TextEncoder().encode(entry.name);
    const dataBytes = new Uint8Array(await entry.blob.arrayBuffer());
    const crc = crc32Bytes(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);
    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    centralSize += centralHeader.length;
    offset += localHeader.length + size;
  }

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...(centralParts as unknown as BlobPart[]), end as unknown as BlobPart], {
    type: 'application/zip',
  });
}
