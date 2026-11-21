import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAutoSplitParts,
  buildCombinedCssFilter,
  clipAudioGainAtTime,
  computeTimelineDuration,
  computeTransitionState,
  deleteVideoClipAndTransitions,
  fmtTimecode,
  makeStoreZip,
  snapTimelineStart,
  splitVideoClipAtTime,
  trimSimpleItemEdge,
  trimVideoClipEdge,
  videoClipEnd,
} from './editorLogic';
import type { VideoClip } from '../types/editor';

function sampleClip(overrides: Partial<VideoClip> = {}): VideoClip {
  return {
    id: 'clip-1',
    mediaId: 'media-1',
    start: 0,
    end: 10,
    sourceDuration: 10,
    timelineStart: 0,
    track: 'video',
    layoutX: 50,
    layoutY: 50,
    layoutWidth: 100,
    layoutHeight: 100,
    ...overrides,
  };
}

test('fmtTimecode formats hours, minutes, seconds, and frames accurately', () => {
  assert.equal(fmtTimecode(0, 30), '00:00:00:00');
  assert.equal(fmtTimecode(65.5, 30), '00:01:05:15');
  assert.equal(fmtTimecode(3661, 24), '01:01:01:00');
  assert.equal(fmtTimecode(-5, 30), '00:00:00:00');
});

test('buildAutoSplitParts keeps trailing remainder without dropping seconds', () => {
  const parts = buildAutoSplitParts(749, 300); // 12:29 split into 5:00 chunks
  assert.equal(parts.length, 3);
  assert.equal(parts[0].start, 0);
  assert.equal(parts[0].end, 300);
  assert.equal(parts[1].start, 300);
  assert.equal(parts[1].end, 600);
  assert.equal(parts[2].start, 600);
  assert.equal(parts[2].end, 749);
  assert.equal(parts[2].duration, 149);
});

test('splitVideoClipAtTime preserves source offsets and splices transitions cleanly', () => {
  const clips = [sampleClip({ id: 'c1', start: 2, end: 12, timelineStart: 0 }), sampleClip({ id: 'c2', start: 0, end: 5, timelineStart: 10 })];
  const res = splitVideoClipAtTime(clips, [{ type: 'fade', duration: 400 }], 'c1', 4, 'c1-b');
  assert.ok(res);
  assert.equal(res.clips.length, 3);
  assert.equal(res.clips[0].start, 2);
  assert.equal(res.clips[0].end, 6);
  assert.equal(res.clips[1].id, 'c1-b');
  assert.equal(res.clips[1].start, 6);
  assert.equal(res.clips[1].end, 12);
  assert.equal(res.clips[1].timelineStart, 4);
  // Original transition shifted to junction between c1-b and c2
  assert.equal(res.transitions[0], null);
  assert.equal(res.transitions[1]?.type, 'fade');
});

test('trimVideoClipEdge clamps left and right edges safely', () => {
  const c = sampleClip({ start: 2, end: 8, sourceDuration: 10, timelineStart: 4 });
  const trimmedLeft = trimVideoClipEdge(c, 'left', 2);
  assert.equal(trimmedLeft.timelineStart, 6);
  assert.equal(trimmedLeft.start, 4);

  const trimmedRight = trimVideoClipEdge(c, 'right', 5); // clamped by sourceDuration=10
  assert.equal(trimmedRight.end, 10);

  const trimmedTooShort = trimVideoClipEdge(c, 'right', -99);
  assert.ok(videoClipEnd(trimmedTooShort) - trimmedTooShort.timelineStart >= 0.149);
});

test('trimSimpleItemEdge preserves audio sourceStart offset when trimming left edge', () => {
  const audio = { start: 2, end: 10, sourceStart: 1, sourceDuration: 12 };
  const trimmed = trimSimpleItemEdge(audio, 'left', 1.5);
  assert.equal(trimmed.start, 3.5);
  assert.equal(trimmed.sourceStart, 2.5);
});

test('deleteVideoClipAndTransitions closes gap when magnet enabled and cleans orphan transitions', () => {
  const clips = [
    sampleClip({ id: 'c1', start: 0, end: 5, timelineStart: 0 }),
    sampleClip({ id: 'c2', start: 0, end: 4, timelineStart: 5 }),
    sampleClip({ id: 'c3', start: 0, end: 6, timelineStart: 9 }),
  ];
  const transitions = [{ type: 'fade' as const, duration: 400 }, { type: 'zoom' as const, duration: 500 }];
  const res = deleteVideoClipAndTransitions(clips, transitions, 'c2', true);
  assert.equal(res.clips.length, 2);
  assert.equal(res.clips[1].id, 'c3');
  assert.equal(res.clips[1].timelineStart, 5); // shifted left by 4s
  assert.equal(res.transitions.length, 1);
  assert.equal(res.transitions[0], null); // neither old boundary survives
});

test('computeTransitionState evaluates fade window across adjacent clips', () => {
  const clips = [
    sampleClip({ id: 'c1', start: 0, end: 5, timelineStart: 0 }),
    sampleClip({ id: 'c2', start: 0, end: 5, timelineStart: 5 }),
  ];
  const transitions = [{ type: 'flash' as const, duration: 600 }];
  assert.equal(computeTransitionState(clips, transitions, 4.0), null);
  const inOut = computeTransitionState(clips, transitions, 4.85);
  assert.ok(inOut);
  assert.equal(inOut.type, 'flash');
  assert.equal(inOut.phase, 'out');
  const inSecond = computeTransitionState(clips, transitions, 5.15);
  assert.ok(inSecond);
  assert.equal(inSecond.phase, 'in');
});

test('clipAudioGainAtTime computes fade in, fade out, and dB gain correctly', () => {
  const gainMid = clipAudioGainAtTime({ volumeDb: 0, fadeIn: 2, fadeOut: 2 }, 5, 0, 10, true);
  assert.ok(Math.abs(gainMid - 1) < 0.001);

  const gainFadeIn = clipAudioGainAtTime({ volumeDb: 0, fadeIn: 2, fadeOut: 0 }, 1, 0, 10, true);
  assert.ok(Math.abs(gainFadeIn - 0.5) < 0.001);

  const gainFadeOut = clipAudioGainAtTime({ volumeDb: 0, fadeIn: 0, fadeOut: 2 }, 9, 0, 10, true);
  assert.ok(Math.abs(gainFadeOut - 0.5) < 0.001);

  const gainBoost = clipAudioGainAtTime({ volumeDb: 6, fadeIn: 0, fadeOut: 0 }, 5, 0, 10, true);
  assert.ok(gainBoost > 1.9 && gainBoost < 2.1);
});

test('snapTimelineStart snaps clip start or end to nearby anchor within pixel threshold', () => {
  const snapped = snapTimelineStart(4.85, 3, [0, 5, 10], 20, 10); // threshold 0.5s
  assert.equal(snapped, 5);
  const unsnapped = snapTimelineStart(3.5, 3, [0, 5, 10], 20, 10);
  assert.equal(unsnapped, 3.5);
});

test('buildCombinedCssFilter merges presets and color adjustments cleanly', () => {
  assert.equal(buildCombinedCssFilter('none', 'none', { brightness: 100, contrast: 100, saturate: 100 }), 'none');
  const combined = buildCombinedCssFilter('warm', 'soft', { brightness: 115, contrast: 100, saturate: 120 });
  assert.ok(combined.includes('sepia(0.2)'));
  assert.ok(combined.includes('blur(1.4px)'));
  assert.ok(combined.includes('brightness(1.15)'));
  assert.ok(combined.includes('saturate(1.20)'));
});

test('computeTimelineDuration considers video, layers, and audio', () => {
  const total = computeTimelineDuration(
    [sampleClip({ timelineStart: 0, start: 0, end: 4 })],
    [{ id: 't1', type: 'text', track: 'text', name: 'T', start: 2, end: 8, x: 50, y: 50 }],
    [{ id: 'a1', mediaId: 'm1', start: 0, end: 12, sourceStart: 0, track: 'audio', volumeDb: 0, fadeIn: 0, fadeOut: 0, normalizeLoudness: false, normalizationGainDb: 0 }],
  );
  assert.equal(total, 12);
});

test('makeStoreZip creates valid ZIP archive binary with PK headers', async () => {
  const blob = await makeStoreZip([{ name: 'part-01.txt', blob: new Blob(['hello world']) }]);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.equal(bytes[0], 0x50); // P
  assert.equal(bytes[1], 0x4b); // K
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  // End of central directory signature at end - 22
  const eocdOffset = bytes.length - 22;
  assert.equal(bytes[eocdOffset], 0x50);
  assert.equal(bytes[eocdOffset + 1], 0x4b);
  assert.equal(bytes[eocdOffset + 2], 0x05);
  assert.equal(bytes[eocdOffset + 3], 0x06);
});
