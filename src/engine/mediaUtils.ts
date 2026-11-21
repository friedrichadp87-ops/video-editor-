import type { MediaItem, MediaMetadata } from '../types/editor';

export function iconForMime(type: string): string {
  if (type.startsWith('video/')) return '🎬';
  if (type.startsWith('audio/')) return '♫';
  if (type.startsWith('image/')) return '🖼️';
  return '▣';
}

export function mediaUrl(item: MediaItem | undefined | null): string | null {
  if (!item || item.offline) return null;
  if (!item.url && item.file) {
    item.url = URL.createObjectURL(item.file);
  }
  return item.url || null;
}

export function waitForMediaEvent(
  element: HTMLMediaElement,
  eventName: string,
  action: () => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Dibatalkan', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      finish(new Error('Media tidak merespons. Coba file lain.'));
    }, 15000);
    const onDone = () => finish();
    const onError = () => finish(new Error('Format atau codec media tidak dapat dibaca browser.'));
    const onAbort = () => finish(new DOMException('Dibatalkan', 'AbortError'));

    function finish(err?: Error) {
      clearTimeout(timer);
      element.removeEventListener(eventName, onDone);
      element.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve();
    }

    element.addEventListener(eventName, onDone);
    element.addEventListener('error', onError);
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      action();
    } catch (err) {
      finish(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export async function loadVideoElement(
  element: HTMLVideoElement,
  item: MediaItem,
  signal?: AbortSignal,
): Promise<void> {
  const url = mediaUrl(item);
  if (!url) throw new Error('Media offline');
  if (element.getAttribute('src') === url && element.readyState >= 2) return;
  await waitForMediaEvent(
    element,
    'loadeddata',
    () => {
      element.src = url;
      element.load();
    },
    signal,
  );
}

export async function seekVideoElement(
  element: HTMLVideoElement,
  time: number,
  signal?: AbortSignal,
): Promise<void> {
  const maxDur = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : time + 1;
  const target = Math.max(0, Math.min(time, Math.max(0, maxDur - 0.001)));
  if (!element.seeking && Math.abs(element.currentTime - target) < 0.005) return;
  await waitForMediaEvent(
    element,
    'seeked',
    () => {
      element.currentTime = target;
    },
    signal,
  );
}

export async function generateVideoThumbnail(item: MediaItem): Promise<string | null> {
  const url = mediaUrl(item);
  if (!url || !item.type.startsWith('video/')) return null;
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.src = url;

    const timeout = window.setTimeout(() => resolve(null), 6000);
    const cleanup = () => {
      clearTimeout(timeout);
      v.removeAttribute('src');
      v.load();
    };

    v.onloadedmetadata = () => {
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 1;
      v.currentTime = Math.min(1.5, dur / 3);
    };
    v.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        const aspect = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9;
        canvas.height = 90;
        canvas.width = Math.round(90 * aspect);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          cleanup();
          resolve(dataUrl);
          return;
        }
      } catch {
        // ignore
      }
      cleanup();
      resolve(null);
    };
    v.onerror = () => {
      cleanup();
      resolve(null);
    };
  });
}

export async function readVideoMetadata(item: MediaItem): Promise<MediaMetadata> {
  if (item.metadata) return item.metadata;
  const url = mediaUrl(item);
  if (!url) throw new Error('Media offline');
  const probe = document.createElement('video');
  probe.preload = 'metadata';
  probe.muted = true;
  try {
    await waitForMediaEvent(probe, 'loadedmetadata', () => {
      probe.src = url;
      probe.load();
    });
    let dur = probe.duration;
    // WebM blobs recorded via MediaRecorder can report Infinity duration until seeked
    if (!Number.isFinite(dur) || dur <= 0) {
      probe.currentTime = 1e6;
      await new Promise((r) => setTimeout(r, 120));
      dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 4;
    }
    const thumb = item.thumbnailDataUrl || (await generateVideoThumbnail(item));
    const meta: MediaMetadata = {
      duration: dur,
      width: probe.videoWidth || 1280,
      height: probe.videoHeight || 720,
      thumb,
    };
    item.metadata = meta;
    if (thumb) item.thumbnailDataUrl = thumb;
    return meta;
  } finally {
    probe.removeAttribute('src');
    probe.load();
  }
}

export async function readAudioDuration(item: MediaItem): Promise<number> {
  if (item.audioDuration && Number.isFinite(item.audioDuration)) return item.audioDuration;
  const url = mediaUrl(item);
  if (!url) throw new Error('Audio offline.');
  return new Promise((resolve, reject) => {
    const a = new Audio();
    a.preload = 'metadata';
    const timer = window.setTimeout(() => {
      a.removeAttribute('src');
      reject(new Error('Durasi audio tidak terbaca.'));
    }, 10000);
    a.onloadedmetadata = () => {
      clearTimeout(timer);
      const d = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 5;
      item.audioDuration = d;
      a.removeAttribute('src');
      resolve(d);
    };
    a.onerror = () => {
      clearTimeout(timer);
      a.removeAttribute('src');
      reject(new Error('File audio tidak dapat dibaca browser.'));
    };
    a.src = url;
    a.load();
  });
}

// --- BS.1770 K-Weighted LUFS Loudness Estimator ---
function makeRbjHighShelf(sampleRate: number, frequency = 1681.974, gainDb = 4.0, slope = 1) {
  const f = Math.min(frequency, sampleRate * 0.45);
  const A = Math.pow(10, gainDb / 40);
  const w = (2 * Math.PI * f) / sampleRate;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const alpha = (sw / 2) * Math.sqrt((A + 1 / A) * (1 / slope - 1) + 2);
  const beta = 2 * Math.sqrt(A) * alpha;
  const a0 = A + 1 - (A - 1) * cw + beta;
  return {
    b0: (A * (A + 1 + (A - 1) * cw + beta)) / a0,
    b1: (-2 * A * (A - 1 + (A + 1) * cw)) / a0,
    b2: (A * (A + 1 + (A - 1) * cw - beta)) / a0,
    a1: (2 * (A - 1 - (A + 1) * cw)) / a0,
    a2: (A + 1 - (A - 1) * cw - beta) / a0,
  };
}

function makeRbjHighPass(sampleRate: number, frequency = 38.135, q = 0.500327) {
  const f = Math.min(frequency, sampleRate * 0.2);
  const w = (2 * Math.PI * f) / sampleRate;
  const cw = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: ((1 + cw) / 2) / a0,
    b1: -(1 + cw) / a0,
    b2: ((1 + cw) / 2) / a0,
    a1: (-2 * cw) / a0,
    a2: (1 - alpha) / a0,
  };
}

function applyBiquadInPlace(
  data: Float32Array,
  c: { b0: number; b1: number; b2: number; a1: number; a2: number },
) {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = c.b0 * x + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    data[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
}

export async function estimateNormalizationGainDb(
  item: MediaItem,
  targetLufs = -23,
): Promise<{ gainDb: number; measuredLufs: number }> {
  const url = mediaUrl(item);
  if (!url) throw new Error('File audio offline.');
  const blob = item.file instanceof Blob ? item.file : await (await fetch(url)).blob();
  if (blob.size > 35 * 1024 * 1024) {
    throw new Error('File lebih besar dari 35 MB. Gunakan slider Volume manual untuk file besar.');
  }
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error('Browser tidak mendukung Web Audio API.');
  const ctx = new AudioCtx();
  try {
    const ab = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(ab.slice(0));
    const channels = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const length = audioBuffer.length;
    if (!channels || !length) throw new Error('Audio kosong.');

    const highShelf = makeRbjHighShelf(sampleRate);
    const highPass = makeRbjHighPass(sampleRate);
    const data: Float32Array[] = [];
    for (let ch = 0; ch < channels; ch++) {
      const samples = new Float32Array(audioBuffer.getChannelData(ch));
      applyBiquadInPlace(samples, highShelf);
      applyBiquadInPlace(samples, highPass);
      data.push(samples);
    }

    const blockSize = Math.max(1, Math.round(sampleRate * 0.4));
    const hop = Math.max(1, Math.round(sampleRate * 0.1));
    const blocks: Array<{ energy: number; lufs: number }> = [];
    if (length < blockSize) {
      let energy = 0;
      for (let ch = 0; ch < channels; ch++) {
        let sum = 0;
        for (let i = 0; i < length; i++) sum += data[ch][i] * data[ch][i];
        energy += sum / length;
      }
      blocks.push({ energy, lufs: energy > 0 ? -0.691 + 10 * Math.log10(energy) : -Infinity });
    } else {
      for (let start = 0; start + blockSize <= length; start += hop) {
        let energy = 0;
        for (let ch = 0; ch < channels; ch++) {
          let sum = 0;
          for (let i = start; i < start + blockSize; i++) sum += data[ch][i] * data[ch][i];
          energy += sum / blockSize;
        }
        blocks.push({ energy, lufs: energy > 0 ? -0.691 + 10 * Math.log10(energy) : -Infinity });
      }
    }

    const aboveAbs = blocks.filter((b) => b.lufs >= -70);
    if (!aboveAbs.length) throw new Error('Audio terlalu senyap untuk dinormalisasi.');
    const mean = (arr: typeof blocks) => arr.reduce((s, b) => s + b.energy, 0) / Math.max(1, arr.length);
    const prelim = -0.691 + 10 * Math.log10(Math.max(1e-20, mean(aboveAbs)));
    const gated = blocks.filter((b) => b.lufs >= Math.max(-70, prelim - 10));
    const measuredLufs = -0.691 + 10 * Math.log10(Math.max(1e-20, mean(gated.length ? gated : aboveAbs)));
    return {
      gainDb: Math.max(-24, Math.min(12, targetLufs - measuredLufs)),
      measuredLufs,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

// --- Synthesized real playable Demo Media (Video WebM + WAV Audio + PNG Badge) ---
// Allows testing split, trim, transitions, filters, overlays, auto-split, and export immediately!
export async function generateDemoVideoBlob(
  scene: 'senja' | 'panggung',
  durationSec = 4,
): Promise<{ file: File; thumb: string; duration: number; width: number; height: number }> {
  const width = 960;
  const height = 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const drawScene = (t: number) => {
    const p = t / Math.max(0.1, durationSec);
    if (scene === 'senja') {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.52, '#1e3a5f');
      grad.addColorStop(0.82, '#d97706');
      grad.addColorStop(1, '#111827');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Sun setting behind skyline
      const sunY = height * (0.62 + p * 0.08);
      const sunGrad = ctx.createRadialGradient(width * 0.52, sunY, 10, width * 0.52, sunY, 140);
      sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      sunGrad.addColorStop(0.4, 'rgba(245, 158, 11, 0.5)');
      sunGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(width * 0.52, sunY, 140, 0, Math.PI * 2);
      ctx.fill();

      // Drifting clouds
      ctx.fillStyle = 'rgba(255, 237, 213, 0.14)';
      for (let i = 0; i < 5; i++) {
        const cx = ((i * 220 + t * (16 + i * 3)) % (width + 200)) - 100;
        const cy = 95 + i * 28;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 95, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // City skyline silhouette
      const buildings = [
        [20, 190, 62], [88, 250, 52], [148, 170, 74], [230, 310, 58],
        [296, 220, 68], [372, 340, 60], [442, 260, 76], [530, 355, 56],
        [594, 285, 70], [674, 230, 64], [748, 295, 58], [818, 210, 72], [898, 180, 62],
      ];
      ctx.fillStyle = '#0b1120';
      buildings.forEach(([x, h, w], idx) => {
        const y = height - h + 40;
        ctx.fillRect(x, y, w, h);
        // Subtle window lights
        ctx.fillStyle = idx % 2 === 0 ? 'rgba(253, 224, 71, 0.6)' : 'rgba(56, 189, 248, 0.45)';
        for (let wy = y + 14; wy < height - 60; wy += 20) {
          for (let wx = x + 10; wx < x + w - 12; wx += 14) {
            if ((wx + wy + idx) % 3 !== 0) {
              ctx.fillRect(wx, wy, 5, 7);
            }
          }
        }
        ctx.fillStyle = '#0b1120';
      });

      // Moving highway light streaks at bottom
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, height - 58, width, 58);
      for (let i = 0; i < 8; i++) {
        const lx = ((i * 150 + t * 180) % (width + 120)) - 60;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 191, 36, 0.85)' : 'rgba(45, 212, 191, 0.8)';
        ctx.fillRect(lx, height - 34 + (i % 2) * 10, 44, 3);
      }
    } else {
      // Scene 2: Modern warm studio / stage lighting with smooth light beams
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#091521');
      grad.addColorStop(0.5, '#132a3c');
      grad.addColorStop(1, '#0d1b2a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Sweeping studio light cones
      for (let i = 0; i < 3; i++) {
        const angle = Math.sin(t * 0.9 + i * 1.7) * 0.22;
        const originX = width * (0.22 + i * 0.28);
        ctx.save();
        ctx.translate(originX, 0);
        ctx.rotate(angle);
        const beam = ctx.createLinearGradient(0, 0, 0, height);
        beam.addColorStop(0, i === 1 ? 'rgba(32, 198, 163, 0.34)' : 'rgba(96, 165, 250, 0.24)');
        beam.addColorStop(1, 'rgba(32, 198, 163, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(-24, 0);
        ctx.lineTo(24, 0);
        ctx.lineTo(150, height);
        ctx.lineTo(-150, height);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Floating bokeh circles
      for (let i = 0; i < 14; i++) {
        const bx = ((i * 89 + t * (24 + (i % 4) * 8)) % (width + 80)) - 40;
        const by = 120 + Math.sin(t * 1.1 + i) * 65 + (i % 3) * 110;
        const r = 10 + (i % 5) * 7;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(69, 223, 189, 0.16)' : 'rgba(251, 191, 36, 0.14)';
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle stage horizon reflection
      const floorGrad = ctx.createLinearGradient(0, height * 0.72, 0, height);
      floorGrad.addColorStop(0, 'rgba(32, 198, 163, 0.18)');
      floorGrad.addColorStop(1, 'rgba(9, 13, 22, 0.95)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, height * 0.72, width, height * 0.28);
    }
  };

  // Capture crisp thumbnail immediately
  drawScene(durationSec * 0.35);
  const thumb = canvas.toDataURL('image/jpeg', 0.8);

  const mime =
    ['video/webm;codecs=vp8', 'video/webm'].find(
      (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
    ) || 'video/webm';

  // Record a short real video clip quickly (real-time duration capped to ~2.5s for snappy demo generation, or target duration)
  const recordDurationMs = Math.round(durationSec * 1000);
  const stream = canvas.captureStream(24);
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1800000 });
  recorder.ondataavailable = (ev) => {
    if (ev.data?.size) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });

  recorder.start(200);
  const startWall = performance.now();

  await new Promise<void>((resolve) => {
    const step = (now: number) => {
      const elapsedMs = now - startWall;
      drawScene(Math.min(durationSec, elapsedMs / 1000));
      if (elapsedMs >= recordDurationMs) {
        if (recorder.state !== 'inactive') recorder.stop();
        resolve();
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  const blob = await done;
  stream.getTracks().forEach((tr) => tr.stop());
  const fileName = scene === 'senja' ? 'Clip_Senja_Kota.webm' : 'Clip_Lampu_Studio.webm';
  const file = new File([blob], fileName, { type: 'video/webm' });
  return { file, thumb, duration: durationSec, width, height };
}

export function generateDemoAudioWav(durationSec = 8): File {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Warm ambient chord progression (C major -> A minor -> F major -> G major)
  const chords = [
    [261.63, 329.63, 392.0],
    [220.0, 261.63, 329.63],
    [174.61, 220.0, 261.63],
    [196.0, 246.94, 293.66],
  ];
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const chord = chords[Math.floor(t / 2) % chords.length];
    const env = Math.min(1, t * 2) * Math.min(1, (durationSec - t) * 2);
    const beat = 0.78 + 0.22 * Math.sin(t * Math.PI * 2);
    let sample = 0;
    for (const freq of chord) {
      sample += Math.sin(2 * Math.PI * freq * t) * 0.14;
    }
    const clamped = Math.max(-0.95, Math.min(0.95, sample * env * beat));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return new File([new Blob([buffer], { type: 'audio/wav' })], 'Musik_Ambient_Studio.wav', {
    type: 'audio/wav',
  });
}

export async function generateDemoBadgePng(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(21, 22, 25, 0.85)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 312, 88, 16);
  ctx.fill();
  ctx.strokeStyle = '#20c6a3';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#20c6a3';
  ctx.beginPath();
  ctx.arc(46, 48, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#091512';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('▶', 48, 49);

  ctx.fillStyle = '#f3f4f6';
  ctx.font = '700 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STUDIO LIVE', 84, 40);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '500 14px sans-serif';
  ctx.fillText('Full HD · 30 FPS', 84, 66);

  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
  return new File([blob], 'Badge_Studio_Live.png', { type: 'image/png' });
}
