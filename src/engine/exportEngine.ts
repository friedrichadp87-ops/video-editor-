import type {
  AspectRatioValue,
  AudioClip,
  AutoSplitPart,
  ClipTransition,
  ColorAdjustments,
  EditorLayer,
  EffectPresetId,
  ExportSettings,
  FilterPresetId,
  MediaItem,
  VideoClip,
} from '../types/editor';
import {
  aspectRatioNumeric,
  buildCombinedCssFilter,
  clipAudioGainAtTime,
  computeTimelineDuration,
  computeTransitionState,
  videoClipDuration,
  videoClipEnd,
} from './editorLogic';
import { loadVideoElement, mediaUrl, readVideoMetadata, seekVideoElement } from './mediaUtils';

export function pickSupportedMime(format: 'MP4' | 'WebM', codec: 'H.264' | 'VP9' | 'VP8'): string | null {
  if (typeof window === 'undefined' || !window.MediaRecorder) return null;
  const preferred: string[] = [];
  if (format === 'MP4') {
    preferred.push('video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4');
  }
  if (codec === 'VP9') {
    preferred.push('video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9');
  } else if (codec === 'VP8') {
    preferred.push('video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8');
  }
  preferred.push(
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  );
  return preferred.find((m) => MediaRecorder.isTypeSupported(m)) || null;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 90000);
}

export function sanitizeFilename(name: string): string {
  return (
    String(name || 'video')
      .replace(/\.[^.]+$/, '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
      .trim() || 'video'
  ).slice(0, 120);
}

function drawEditorLayersToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  layers: EditorLayer[],
  mediaItems: MediaItem[],
  imageCache: Map<string, HTMLImageElement>,
  showPreviewLayers: boolean,
  overlayTrackOrder: string[],
  refPreviewHeight: number,
) {
  if (!showPreviewLayers) return;
  const ordered = [...layers].sort((a, b) => {
    const pa = a.type === 'text' ? overlayTrackOrder.length + 1 : Math.max(0, overlayTrackOrder.indexOf(a.track));
    const pb = b.type === 'text' ? overlayTrackOrder.length + 1 : Math.max(0, overlayTrackOrder.indexOf(b.track));
    return pa - pb;
  });

  for (const layer of ordered) {
    if (time < layer.start || time >= layer.end) continue;
    const x = ((layer.x ?? 50) / 100) * width;
    const y = ((layer.y ?? 50) / 100) * height;

    if (layer.type === 'text') {
      const fontSize = ((layer.fontSize || 36) * height) / Math.max(240, refPreviewHeight || 420);
      ctx.save();
      ctx.font = `${layer.bold ? '700 ' : '500 '}${Math.max(10, fontSize)}px "Plus Jakarta Sans", Arial, sans-serif`;
      ctx.textAlign = layer.align || 'center';
      ctx.textBaseline = 'middle';
      const lines = String(layer.text || '').split('\n');
      const lineHeight = Math.max(12, fontSize * 1.2);
      const boxW = width * 0.88;
      if (layer.preset === 'lower-third' || layer.preset === 'subtitle' || layer.preset === 'caption') {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        const boxH = lines.length * lineHeight + 14;
        ctx.fillRect(Math.max(0, x - boxW / 2), y - boxH / 2, boxW, boxH);
        if (layer.preset === 'lower-third') {
          ctx.fillStyle = '#20c6a3';
          ctx.fillRect(Math.max(0, x - boxW / 2), y - boxH / 2, Math.max(4, width * 0.005), boxH);
        }
      }
      ctx.fillStyle = layer.color || '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 5;
      lines.forEach((line, idx) => {
        ctx.fillText(line, Math.max(8, Math.min(width - 8, x)), y + (idx - (lines.length - 1) / 2) * lineHeight, boxW);
      });
      ctx.restore();
    } else if (layer.type === 'shape') {
      ctx.save();
      ctx.globalAlpha = Math.max(0.1, Math.min(1, (layer.opacity ?? 85) / 100));
      ctx.strokeStyle = layer.color || '#20c6a3';
      ctx.fillStyle = layer.color || '#20c6a3';
      ctx.lineWidth = Math.max(2, width * 0.004);
      const w = (width * (layer.width || 22)) / 100;
      const h = (height * (layer.height || 16)) / 100;
      if (layer.shape === 'circle') {
        ctx.beginPath();
        ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (layer.shape === 'line') {
        ctx.beginPath();
        ctx.moveTo(x - w / 2, y);
        ctx.lineTo(x + w / 2, y);
        ctx.stroke();
      } else if (layer.shape === 'arrow') {
        ctx.font = `bold ${Math.max(28, h)}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('➜', x, y);
      } else {
        ctx.fillRect(x - w / 2, y - h / 2, w, h);
        ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      }
      ctx.restore();
    } else if (layer.type === 'image') {
      const item = mediaItems.find((m) => m.id === layer.mediaId);
      if (!item || item.offline) continue;
      const img = imageCache.get(layer.id);
      if (img && img.complete && img.naturalWidth) {
        const w = (width * (layer.width || 28)) / 100;
        const h = (w * img.naturalHeight) / img.naturalWidth;
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(1, (layer.opacity ?? 100) / 100));
        ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
        ctx.restore();
      }
    }
  }
}

export interface ExportTimelineParams {
  projectName: string;
  settings: ExportSettings;
  ratio: AspectRatioValue;
  posX: number;
  posY: number;
  zoom: number;
  camera: string;
  filterId: FilterPresetId;
  effectId: EffectPresetId;
  colorAdjustments: ColorAdjustments;
  showPreviewLayers: boolean;
  audioVolume: number;
  clips: VideoClip[];
  layers: EditorLayer[];
  audioClips: AudioClip[];
  clipTransitions: (ClipTransition | null)[];
  mediaItems: MediaItem[];
  videoTrackOrder: string[];
  overlayTrackOrder: string[];
  refPreviewHeight: number;
  signal: AbortSignal;
  onProgress: (percent: number, message: string) => void;
}

export async function exportTimelineVideo(params: ExportTimelineParams): Promise<{ filename: string; mime: string }> {
  const {
    projectName,
    settings,
    ratio,
    posX,
    posY,
    zoom,
    camera,
    filterId,
    effectId,
    colorAdjustments,
    showPreviewLayers,
    audioVolume,
    clips,
    layers,
    audioClips,
    clipTransitions,
    mediaItems,
    videoTrackOrder,
    overlayTrackOrder,
    refPreviewHeight,
    signal,
    onProgress,
  } = params;

  const total = computeTimelineDuration(clips, layers, audioClips);
  if (total <= 0.05) throw new Error('Timeline masih kosong. Tambahkan video, gambar, atau teks sebelum ekspor.');

  const mime = pickSupportedMime(settings.format, settings.codec);
  if (!mime || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('Browser tidak mendukung perekaman ekspor video lokal (MediaRecorder/captureStream).');
  }

  const resolvedClips = clips.map((c) => ({
    clip: c,
    item: mediaItems.find((m) => m.id === c.mediaId) || null,
  }));
  if (resolvedClips.some((r) => !r.item || r.item.offline)) {
    throw new Error('Ada klip video offline. Tautkan ulang file media sebelum ekspor.');
  }

  const resHeight =
    {
      '720p': 720,
      '1080p (Full HD)': 1080,
      '1440p': 1440,
      '4K': 2160,
    }[settings.resolution] || 1080;

  let firstWidth = 1280;
  let firstHeight = 720;
  if (resolvedClips[0]?.item) {
    const meta = await readVideoMetadata(resolvedClips[0].item);
    firstWidth = meta.width;
    firstHeight = meta.height;
  }

  const aspect = aspectRatioNumeric(ratio, firstWidth, firstHeight);
  const canvas = document.createElement('canvas');
  if (aspect >= 1) {
    canvas.height = resHeight;
    canvas.width = Math.max(2, Math.round((resHeight * aspect) / 2) * 2);
  } else {
    canvas.width = resHeight;
    canvas.height = Math.max(2, Math.round((resHeight / aspect) / 2) * 2);
  }
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const cssFilter = buildCombinedCssFilter(filterId, effectId, colorAdjustments);

  const exportPlayers: Array<{
    clip: VideoClip;
    player: HTMLVideoElement;
    timelineStart: number;
    timelineEnd: number;
    wasActive: boolean;
    gainNode?: GainNode;
  }> = [];

  const exportAudioPlayers: Array<{
    clip: AudioClip;
    element: HTMLAudioElement;
    wasActive: boolean;
    gainNode?: GainNode;
  }> = [];

  const imageCache = new Map<string, HTMLImageElement>();
  let audioCtx: AudioContext | null = null;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let rafId = 0;

  try {
    onProgress(2, 'Menyiapkan aset media dan decoder...');
    for (const r of resolvedClips) {
      if (signal.aborted) throw new DOMException('Ekspor dibatalkan', 'AbortError');
      const player = document.createElement('video');
      player.preload = 'auto';
      player.playsInline = true;
      player.crossOrigin = 'anonymous';
      player.muted = false;
      player.playbackRate = Math.max(0.25, Math.min(4, Number(r.clip.playbackRate) || 1));
      await loadVideoElement(player, r.item!, signal);
      await seekVideoElement(player, r.clip.start, signal);
      exportPlayers.push({
        clip: r.clip,
        player,
        timelineStart: r.clip.timelineStart,
        timelineEnd: videoClipEnd(r.clip),
        wasActive: false,
      });
    }

    for (const layer of layers.filter((l) => l.type === 'image')) {
      const item = mediaItems.find((m) => m.id === layer.mediaId);
      const url = mediaUrl(item);
      if (!url) continue;
      const img = new Image();
      img.src = url;
      imageCache.set(layer.id, img);
      try {
        if (img.decode) await img.decode();
      } catch {
        // ignore decode fallback
      }
    }

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    let audioDest: MediaStreamAudioDestinationNode | null = null;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      await audioCtx.resume().catch(() => {});
      audioDest = audioCtx.createMediaStreamDestination();
      for (const entry of exportPlayers) {
        try {
          const srcNode = audioCtx.createMediaElementSource(entry.player);
          const gain = audioCtx.createGain();
          srcNode.connect(gain);
          gain.connect(audioDest);
          entry.gainNode = gain;
        } catch {
          // ignore if video has no audio track
        }
      }
      for (const aClip of audioClips) {
        const item = mediaItems.find((m) => m.id === aClip.mediaId);
        const url = mediaUrl(item);
        if (!url) continue;
        const el = new Audio(url);
        el.preload = 'auto';
        el.crossOrigin = 'anonymous';
        try {
          const srcNode = audioCtx.createMediaElementSource(el);
          const gain = audioCtx.createGain();
          srcNode.connect(gain);
          gain.connect(audioDest);
          exportAudioPlayers.push({ clip: aClip, element: el, wasActive: false, gainNode: gain });
        } catch {
          // ignore
        }
      }
    }

    stream = canvas.captureStream(settings.fps);
    if (audioDest) {
      audioDest.stream.getAudioTracks().forEach((tr) => stream!.addTrack(tr));
    }

    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4500000 });
    const recDone = new Promise<void>((resolve, reject) => {
      recorder!.ondataavailable = (ev) => {
        if (ev.data?.size) chunks.push(ev.data);
      };
      recorder!.onerror = () => reject(new Error('Perekaman MediaRecorder gagal.'));
      recorder!.onstop = () => resolve();
    });

    const focusX = camera === 'Center' ? 0.5 : Math.max(0, Math.min(1, posX / 100));
    const focusY = camera === 'Center' ? 0.5 : Math.max(0, Math.min(1, posY / 100));
    const zoomScale = Math.max(1, zoom / 100);

    const drawFrameAt = (time: number) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const active = exportPlayers
        .filter((e) => time >= e.timelineStart && time < e.timelineEnd)
        .sort((a, b) => {
          const pa = Math.max(0, videoTrackOrder.indexOf(a.clip.track));
          const pb = Math.max(0, videoTrackOrder.indexOf(b.clip.track));
          return pa - pb;
        });

      const activeIds = new Set(active.map((a) => a.clip.id));
      for (const entry of exportPlayers) {
        const inside = activeIds.has(entry.clip.id);
        if (entry.gainNode) {
          entry.gainNode.gain.value = inside
            ? clipAudioGainAtTime(entry.clip, time, entry.timelineStart, entry.timelineEnd, false)
            : 0;
        }
        if (!inside) {
          if (!entry.player.paused) entry.player.pause();
          entry.wasActive = false;
          continue;
        }
        const rate = Math.max(0.25, Math.min(4, Number(entry.clip.playbackRate) || 1));
        const desired = Math.min(
          (entry.player.duration || entry.clip.end) - 0.015,
          entry.clip.start + (time - entry.timelineStart) * rate,
        );
        if (!entry.wasActive || (!entry.player.seeking && Math.abs(entry.player.currentTime - desired) > 0.25)) {
          try {
            entry.player.currentTime = Math.max(0, desired);
          } catch {
            // ignore
          }
        }
        if (entry.player.paused) entry.player.play().catch(() => {});
        entry.wasActive = true;
      }

      const masterVol = Math.max(0, Math.min(1, audioVolume / 100));
      for (const ae of exportAudioPlayers) {
        const inside = time >= ae.clip.start && time < ae.clip.end;
        if (ae.gainNode) {
          ae.gainNode.gain.value = inside
            ? masterVol * clipAudioGainAtTime(ae.clip, time, ae.clip.start, ae.clip.end, true)
            : 0;
        }
        if (!inside) {
          if (!ae.element.paused) ae.element.pause();
          ae.wasActive = false;
          continue;
        }
        const wanted = Math.max(0, (ae.clip.sourceStart || 0) + (time - ae.clip.start));
        if (!ae.wasActive || (!ae.element.seeking && Math.abs(ae.element.currentTime - wanted) > 0.3)) {
          try {
            ae.element.currentTime = wanted;
          } catch {
            // ignore
          }
        }
        if (ae.element.paused) ae.element.play().catch(() => {});
        ae.wasActive = true;
      }

      // Evaluate active transition
      const trState = computeTransitionState(clips, clipTransitions, time);

      ctx.save();
      if (trState) {
        const k = trState.phase === 'out' ? 1 - trState.progress * 2 : (trState.progress - 0.5) * 2;
        if (trState.type === 'fade') {
          ctx.globalAlpha = Math.max(0.05, k);
        } else if (trState.type === 'zoom') {
          const z = trState.phase === 'out' ? 1 + (1 - k) * 0.14 : 0.88 + k * 0.12;
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.scale(z, z);
          ctx.translate(-canvas.width / 2, -canvas.height / 2);
          ctx.globalAlpha = Math.max(0.15, k);
        } else if (trState.type === 'slide') {
          const offset = trState.phase === 'out' ? -(1 - k) * canvas.width * 0.18 : (1 - k) * canvas.width * 0.18;
          ctx.translate(offset, 0);
          ctx.globalAlpha = Math.max(0.2, k);
        }
      }

      for (const entry of active) {
        const el = entry.player;
        if (el.readyState < 2 || !el.videoWidth || !el.videoHeight) continue;
        const dw = (canvas.width * entry.clip.layoutWidth) / 100;
        const dh = (canvas.height * entry.clip.layoutHeight) / 100;
        const dx = (canvas.width * entry.clip.layoutX) / 100 - dw / 2;
        const dy = (canvas.height * entry.clip.layoutY) / 100 - dh / 2;
        const isMain = entry.clip.track === 'video';
        const effZoom = isMain ? zoomScale : 1;
        const scale = Math.max(dw / el.videoWidth, dh / el.videoHeight) * effZoom;
        const sw = dw / scale;
        const sh = dh / scale;
        const sx = (el.videoWidth - sw) * (isMain ? focusX : 0.5);
        const sy = (el.videoHeight - sh) * (isMain ? focusY : 0.5);

        ctx.save();
        ctx.globalAlpha *= Math.max(0.05, Math.min(1, (entry.clip.opacity ?? 100) / 100));
        try {
          ctx.filter = cssFilter;
        } catch {
          ctx.filter = 'none';
        }
        ctx.drawImage(el, sx, sy, sw, sh, dx, dy, dw, dh);
        ctx.restore();
      }

      if (trState && trState.type === 'flash') {
        const flashIntensity = 1 - Math.abs(trState.progress - 0.5) * 2;
        ctx.fillStyle = `rgba(255,255,255,${(flashIntensity * 0.85).toFixed(2)})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.restore();

      drawEditorLayersToCanvas(
        ctx,
        canvas.width,
        canvas.height,
        time,
        layers,
        mediaItems,
        imageCache,
        showPreviewLayers,
        overlayTrackOrder,
        refPreviewHeight,
      );
    };

    recorder.start(500);
    const startWall = performance.now();

    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        cancelAnimationFrame(rafId);
        reject(new DOMException('Ekspor dibatalkan oleh pengguna.', 'AbortError'));
      };
      signal.addEventListener('abort', onAbort, { once: true });

      const tick = (now: number) => {
        if (signal.aborted) return;
        const t = Math.min(total, Math.max(0, (now - startWall) / 1000));
        drawFrameAt(t);
        const pct = Math.min(99, Math.round((t / total) * 100));
        onProgress(pct, `Mengekspor ${pct}% (${t.toFixed(1)}s / ${total.toFixed(1)}s)`);
        if (t >= total - 0.01) {
          signal.removeEventListener('abort', onAbort);
          resolve();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    });

    drawFrameAt(total);
    await new Promise((r) => setTimeout(r, 140));
    if (recorder.state !== 'inactive') recorder.stop();
    await recDone;

    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    if (!blob.size) throw new Error('File hasil ekspor kosong.');

    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const filename = `${sanitizeFilename(projectName)}-studio.${ext}`;
    triggerBlobDownload(blob, filename);
    onProgress(100, `Selesai! File ${filename} berhasil diunduh.`);
    return { filename, mime };
  } finally {
    cancelAnimationFrame(rafId);
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    exportPlayers.forEach((e) => {
      e.player.pause();
      e.player.removeAttribute('src');
      e.player.load();
    });
    exportAudioPlayers.forEach((e) => {
      e.element.pause();
      e.element.removeAttribute('src');
      e.element.load();
    });
    stream?.getTracks().forEach((tr) => tr.stop());
    if (audioCtx) await audioCtx.close().catch(() => {});
  }
}

export async function renderAutoSplitPartBlob(params: {
  item: MediaItem;
  part: AutoSplitPart;
  ratio: AspectRatioValue;
  posX: number;
  posY: number;
  zoom: number;
  camera: string;
  cssFilter: string;
  resolutionHeight?: number;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}): Promise<{ blob: Blob; ext: string }> {
  const { item, part, ratio, posX, posY, zoom, camera, cssFilter, resolutionHeight = 720, signal, onProgress } = params;
  const mime = pickSupportedMime('MP4', 'VP9');
  if (!mime || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('Browser tidak mendukung ekspor video lokal.');
  }

  const source = document.createElement('video');
  source.preload = 'auto';
  source.playsInline = true;
  source.muted = false;
  source.volume = 1;

  let audioCtx: AudioContext | null = null;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let rafId = 0;

  try {
    await loadVideoElement(source, item, signal);
    await seekVideoElement(source, part.start, signal);

    const aspect = aspectRatioNumeric(ratio, source.videoWidth || 16, source.videoHeight || 9);
    const canvas = document.createElement('canvas');
    if (aspect >= 1) {
      canvas.height = resolutionHeight;
      canvas.width = Math.max(2, Math.round((resolutionHeight * aspect) / 2) * 2);
    } else {
      canvas.width = resolutionHeight;
      canvas.height = Math.max(2, Math.round((resolutionHeight / aspect) / 2) * 2);
    }
    const ctx = canvas.getContext('2d', { alpha: false })!;
    stream = canvas.captureStream(30);

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      await audioCtx.resume().catch(() => {});
      try {
        const srcNode = audioCtx.createMediaElementSource(source);
        const dest = audioCtx.createMediaStreamDestination();
        srcNode.connect(dest);
        dest.stream.getAudioTracks().forEach((tr) => stream!.addTrack(tr));
      } catch {
        // ignore if source has no audio
      }
    }

    const focusX = camera === 'Center' ? 0.5 : Math.max(0, Math.min(1, posX / 100));
    const focusY = camera === 'Center' ? 0.5 : Math.max(0, Math.min(1, posY / 100));
    const zoomScale = Math.max(1, zoom / 100);

    const drawFrame = () => {
      if (source.readyState < 2 || !source.videoWidth || !source.videoHeight) return;
      const scale = Math.max(canvas.width / source.videoWidth, canvas.height / source.videoHeight) * zoomScale;
      const sw = canvas.width / scale;
      const sh = canvas.height / scale;
      const sx = (source.videoWidth - sw) * focusX;
      const sy = (source.videoHeight - sh) * focusY;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      try {
        ctx.filter = cssFilter;
      } catch {
        ctx.filter = 'none';
      }
      ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      ctx.filter = 'none';
    };

    drawFrame();
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3000000 });
    const recDone = new Promise<Blob>((resolve, reject) => {
      recorder!.ondataavailable = (ev) => {
        if (ev.data?.size) chunks.push(ev.data);
      };
      recorder!.onerror = () => reject(new Error('Perekaman potongan gagal.'));
      recorder!.onstop = () => resolve(new Blob(chunks, { type: mime.split(';')[0] }));
    });

    recorder.start(500);
    await source.play();

    const expectedDur = Math.max(0.05, part.end - part.start);
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        cancelAnimationFrame(rafId);
        reject(new DOMException('Dibatalkan', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      const tick = () => {
        if (signal?.aborted) return;
        drawFrame();
        const elapsed = Math.max(0, Math.min(expectedDur, source.currentTime - part.start));
        onProgress?.(elapsed / expectedDur);
        if (source.ended || source.currentTime >= part.end - 0.015) {
          signal?.removeEventListener('abort', onAbort);
          resolve();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    });

    source.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    const blob = await recDone;
    return { blob, ext: mime.includes('mp4') ? 'mp4' : 'webm' };
  } finally {
    cancelAnimationFrame(rafId);
    source.pause();
    source.removeAttribute('src');
    source.load();
    stream?.getTracks().forEach((tr) => tr.stop());
    if (audioCtx) await audioCtx.close().catch(() => {});
  }
}

export { videoClipDuration };
