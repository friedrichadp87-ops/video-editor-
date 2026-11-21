import React, { useMemo, useRef, useState } from 'react';
import {
  Clipboard,
  Copy,
  Files,
  Keyboard,
  Link2,
  Magnet,
  MousePointer2,
  Plus,
  Scissors,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioClip,
  ClipTransition,
  EditorLayer,
  MediaItem,
  SelectedTimelineTarget,
  VideoClip,
} from '../types/editor';
import {
  fmtTimecode,
  snapTimelineStart,
  trackDisplayName,
  videoClipDuration,
  videoClipEnd,
} from '../engine/editorLogic';
import { MEDIA_DRAG_TYPE } from './LeftToolPanel';

interface TimelinePanelProps {
  projectName: string;
  fps: number;
  currentTime: number;
  totalDuration: number;
  timelineZoom: number;
  showTimelineGrid: boolean;
  clips: VideoClip[];
  editorLayers: EditorLayer[];
  audioClips: AudioClip[];
  clipTransitions: (ClipTransition | null)[];
  mediaItems: MediaItem[];
  videoTrackOrder: string[];
  overlayTrackOrder: string[];
  visibleEmptyTrackIds: string[];
  selectedTarget: SelectedTimelineTarget | null;
  hasClipboard: boolean;
  mainTrackMagnetEnabled: boolean;
  timelineSnapEnabled: boolean;
  clipLinkageEnabled: boolean;
  previewAudioMuted: boolean;
  targetTrackForAdd: string;
  exporting: boolean;
  onSeek: (time: number) => void;
  onSetTimelineZoom: (z: number) => void;
  onFitZoom: () => void;
  onSelectTarget: (target: SelectedTimelineTarget | null) => void;
  onSplit: () => void;
  onCutBackward: () => void;
  onCutForward: () => void;
  onOpenAutoSplit: () => void;
  onDeleteSelected: () => void;
  onDeleteById: (id: string) => void;
  onDuplicate: () => void;
  onCopyLayer: () => void;
  onPasteLayer: () => void;
  onOpenShortcuts: () => void;
  onToggleMagnet: () => void;
  onToggleSnap: () => void;
  onToggleLinkage: () => void;
  onToggleMute: () => void;
  onSetTargetTrackForAdd: (track: string) => void;
  onAddTrack: (type: 'video' | 'overlay') => void;
  onDropMediaOnTrack: (mediaId: string, trackId: string, dropTime: number) => void;
  onMoveVideoClip: (id: string, newStart: number, newTrack: string) => void;
  onTrimVideoClip: (id: string, edge: 'left' | 'right', deltaSec: number) => void;
  onMoveLayerOrAudio: (kind: 'layer' | 'audio', id: string, newStart: number, newTrack: string) => void;
  onTrimLayerOrAudio: (kind: 'layer' | 'audio', id: string, edge: 'left' | 'right', deltaSec: number) => void;
}

const TRACK_LABEL_WIDTH = 138;

export const TimelinePanel: React.FC<TimelinePanelProps> = (props) => {
  const {
    projectName,
    fps,
    currentTime,
    totalDuration,
    timelineZoom,
    showTimelineGrid,
    clips,
    editorLayers,
    audioClips,
    clipTransitions,
    mediaItems,
    videoTrackOrder,
    overlayTrackOrder,
    visibleEmptyTrackIds,
    selectedTarget,
    hasClipboard,
    mainTrackMagnetEnabled,
    timelineSnapEnabled,
    clipLinkageEnabled,
    previewAudioMuted,
    targetTrackForAdd,
    exporting,
    onSeek,
    onSetTimelineZoom,
    onFitZoom,
    onSelectTarget,
    onSplit,
    onCutBackward,
    onCutForward,
    onOpenAutoSplit,
    onDeleteSelected,
    onDeleteById,
    onDuplicate,
    onCopyLayer,
    onPasteLayer,
    onOpenShortcuts,
    onToggleMagnet,
    onToggleSnap,
    onToggleLinkage,
    onToggleMute,
    onSetTargetTrackForAdd,
    onAddTrack,
    onDropMediaOnTrack,
    onMoveVideoClip,
    onTrimVideoClip,
    onMoveLayerOrAudio,
    onTrimLayerOrAudio,
  } = props;

  const [newTrackType, setNewTrackType] = useState<'video' | 'overlay'>('video');
  const [dropHoverTrack, setDropHoverTrack] = useState<string | null>(null);
  const [hoverTime, setHoverTime] = useState<{ x: number; text: string } | null>(null);
  const tracksScrollRef = useRef<HTMLDivElement>(null);
  const rulerScrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Logarithmic px/sec scale matching user's CapCut timeline
  const pxPerSec = useMemo(() => Math.pow(10, timelineZoom / 100), [timelineZoom]);
  const displayDuration = Math.max(totalDuration > 0 ? totalDuration + 5 : 60, 20);
  const contentWidth = Math.max(900, Math.ceil(displayDuration * pxPerSec));

  // Smart ruler ticks
  const rulerTicks = useMemo(() => {
    const targetTickSec = 90 / pxPerSec;
    const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
    let tickSec = steps[steps.length - 1];
    for (const s of steps) {
      if (s >= targetTickSec) {
        tickSec = s;
        break;
      }
    }
    const count = Math.ceil(contentWidth / pxPerSec / tickSec);
    return {
      tickSec,
      ticks: Array.from({ length: Math.min(count, 400) }, (_, idx) => {
        const sec = idx * tickSec;
        const raw = fmtTimecode(sec, fps).substring(0, 8);
        return { sec, label: raw.startsWith('00:') ? raw.substring(3) : raw };
      }),
    };
  }, [contentWidth, pxPerSec, fps]);

  // Build ordered visible tracks (always show main tracks so drop targets are always reachable)
  const trackRows = useMemo(() => {
    const used = new Set<string>(['video', 'text', 'overlay', 'audio', ...visibleEmptyTrackIds]);
    clips.forEach((c) => used.add(c.track));
    editorLayers.forEach((l) => used.add(l.type === 'text' ? 'text' : l.track));
    audioClips.forEach((a) => used.add(a.track));

    const rows: Array<{ id: string; kind: 'text' | 'overlay' | 'video' | 'audio'; borderColor: string }> = [];
    rows.push({ id: 'text', kind: 'text', borderColor: '#ca9bf6' });
    [...overlayTrackOrder].reverse().forEach((id) => {
      if (used.has(id)) {
        rows.push({ id, kind: 'overlay', borderColor: id === 'overlay2' ? '#9e8df4' : '#e7e9ed' });
      }
    });
    [...videoTrackOrder].reverse().forEach((id) => {
      if (used.has(id)) {
        rows.push({ id, kind: 'video', borderColor: id === 'video' ? '#20c6a3' : '#58c6e8' });
      }
    });
    rows.push({ id: 'audio', kind: 'audio', borderColor: '#d7aa58' });
    if (used.has('audio2')) {
      rows.push({ id: 'audio2', kind: 'audio', borderColor: '#e5b869' });
    }
    return rows;
  }, [clips, editorLayers, audioClips, videoTrackOrder, overlayTrackOrder, visibleEmptyTrackIds]);

  const timeFromClientX = (clientX: number): number => {
    const el = tracksScrollRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const xInContent = clientX - rect.left + el.scrollLeft - TRACK_LABEL_WIDTH;
    const raw = xInContent / Math.max(0.001, pxPerSec);
    return Math.max(0, Math.min(Math.max(totalDuration, 0), raw));
  };

  // Smooth scrub on ruler OR playhead drag
  const startScrub = (e: React.PointerEvent) => {
    if (e.button !== 0 || exporting) return;
    e.preventDefault();
    onSeek(timeFromClientX(e.clientX));
    const onMove = (ev: PointerEvent) => {
      ev.preventDefault();
      onSeek(timeFromClientX(ev.clientX));
    };
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    };
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
  };

  // Collect snap anchor points
  const collectSnapPoints = (excludeId: string): number[] => {
    const pts = [0, currentTime];
    clips.forEach((c) => {
      if (c.id !== excludeId) pts.push(c.timelineStart, videoClipEnd(c));
    });
    editorLayers.forEach((l) => {
      if (l.id !== excludeId) pts.push(l.start, l.end);
    });
    audioClips.forEach((a) => {
      if (a.id !== excludeId) pts.push(a.start, a.end);
    });
    return pts;
  };

  const beginClipMove = (
    e: React.PointerEvent,
    kind: 'video' | 'layer' | 'audio',
    id: string,
    origStart: number,
    length: number,
    origTrack: string,
  ) => {
    if (e.button !== 0 || exporting) return;
    e.preventDefault();
    e.stopPropagation();
    onSelectTarget({ type: kind, id });
    const startX = e.clientX;
    let moved = false;
    let lastStart = origStart;
    let lastTrack = origTrack;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (!moved && Math.abs(dx) < 4) return;
      moved = true;
      let candidate = Math.max(0, origStart + dx / Math.max(0.001, pxPerSec));
      if (timelineSnapEnabled) {
        candidate = snapTimelineStart(candidate, length, collectSnapPoints(id), pxPerSec, 10);
      }
      candidate = Math.round(candidate * fps) / fps;
      lastStart = candidate;

      const hitTrackEl = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-track-id]') as HTMLElement | null;
      const hitId = hitTrackEl?.dataset.trackId;
      if (hitId) {
        if (kind === 'video' && videoTrackOrder.includes(hitId)) lastTrack = hitId;
        if (kind === 'audio' && (hitId === 'audio' || hitId === 'audio2')) lastTrack = hitId;
        if (kind === 'layer' && origTrack !== 'text' && overlayTrackOrder.includes(hitId)) lastTrack = hitId;
      }
    };

    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      if (moved) {
        if (kind === 'video') onMoveVideoClip(id, lastStart, lastTrack);
        else onMoveLayerOrAudio(kind, id, lastStart, lastTrack);
      }
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  };

  const beginEdgeTrim = (
    e: React.PointerEvent,
    kind: 'video' | 'layer' | 'audio',
    id: string,
    edge: 'left' | 'right',
  ) => {
    if (e.button !== 0 || exporting) return;
    e.preventDefault();
    e.stopPropagation();
    onSelectTarget({ type: kind, id });
    const startX = e.clientX;
    let lastDelta = 0;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      lastDelta = dx / Math.max(0.001, pxPerSec);
    };

    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      if (Math.abs(lastDelta) > 0.01) {
        if (kind === 'video') onTrimVideoClip(id, edge, lastDelta);
        else onTrimLayerOrAudio(kind, id, edge, lastDelta);
      }
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  };

  const playheadLeft = TRACK_LABEL_WIDTH + currentTime * pxPerSec;

  return (
    <section
      ref={containerRef}
      aria-label="Timeline multi-track"
      onMouseMove={(e) => {
        if (!tracksScrollRef.current || !containerRef.current || totalDuration <= 0) {
          setHoverTime(null);
          return;
        }
        const tRect = tracksScrollRef.current.getBoundingClientRect();
        const cRect = containerRef.current.getBoundingClientRect();
        const xTrack = e.clientX - tRect.left + tracksScrollRef.current.scrollLeft - TRACK_LABEL_WIDTH;
        if (xTrack >= 0 && e.clientY >= tRect.top - 32 && e.clientY <= tRect.bottom) {
          const sec = Math.max(0, Math.min(totalDuration, xTrack / pxPerSec));
          setHoverTime({ x: e.clientX - cRect.left, text: fmtTimecode(sec, fps) });
        } else {
          setHoverTime(null);
        }
      }}
      onMouseLeave={() => setHoverTime(null)}
      className="relative flex-1 min-h-[250px] bg-[#1b1c20] border border-[#303238] rounded-md flex flex-col overflow-hidden select-none"
    >
      {/* Hover Time Tooltip */}
      {hoverTime && (
        <div
          style={{ left: `${hoverTime.x}px` }}
          className="absolute top-10 -translate-x-1/2 z-40 pointer-events-none px-1.5 py-0.5 rounded bg-[#20c6a3] text-[#071713] font-mono text-[10px] font-bold tabular-nums shadow"
        >
          {hoverTime.text}
        </div>
      )}

      {/* Timeline Editing Toolbar */}
      <div className="h-10 flex-none px-2.5 bg-[#202125] border-b border-[#34363c] flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => onSelectTarget(null)}
          title="Mode Pilih / Bersihkan Seleksi"
          aria-label="Mode pilih"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#42454d] text-[#d0d2d8] hover:bg-[#35383e] cursor-pointer shrink-0"
        >
          <MousePointer2 className="w-3.5 h-3.5" />
        </button>

        {/* NOW VISIBLE & CLICKABLE SPLIT BUTTON! */}
        <button
          type="button"
          onClick={onSplit}
          title="Split klip terpilih pada playhead (Ctrl+B)"
          className="h-7 px-2.5 rounded bg-[#183834] border border-[#248772] text-[#8ef0d8] hover:bg-[#1f4944] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
        >
          <Scissors className="w-3.5 h-3.5" />
          Split
        </button>

        <button
          type="button"
          onClick={onCutBackward}
          title="Cut ke belakang: pangkas bagian sebelum playhead"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#3e5a58] text-[#d8f7f2] hover:bg-[#24403d] text-[10px] font-semibold whitespace-nowrap cursor-pointer shrink-0"
        >
          ← Cut ke belakang
        </button>

        <button
          type="button"
          onClick={onCutForward}
          title="Cut ke depan: pangkas bagian setelah playhead"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#3e5a58] text-[#d8f7f2] hover:bg-[#24403d] text-[10px] font-semibold whitespace-nowrap cursor-pointer shrink-0"
        >
          Cut ke depan →
        </button>

        <button
          type="button"
          onClick={onOpenAutoSplit}
          title="Potong otomatis menjadi beberapa bagian dengan durasi target"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#3e5a58] text-[#d8f7f2] hover:bg-[#24403d] text-[10px] font-semibold whitespace-nowrap cursor-pointer shrink-0"
        >
          ✂ Potong Otomatis
        </button>

        <button
          type="button"
          onClick={onDeleteSelected}
          title="Hapus klip atau layer terpilih (Delete)"
          aria-label="Hapus klip terpilih"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#42454d] text-[#ffb0ba] hover:bg-[#3f2027] cursor-pointer shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onDuplicate}
          title="Duplikat klip/layer terpilih (Ctrl+D)"
          aria-label="Duplikat klip terpilih"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#42454d] text-[#d0d2d8] hover:bg-[#35383e] cursor-pointer shrink-0"
        >
          <Files className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onCopyLayer}
          title="Salin layer visual (Ctrl+C)"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#42454d] text-[#d0d2d8] hover:bg-[#35383e] text-[10px] flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
        >
          <Copy className="w-3 h-3" />
          Salin
        </button>

        <button
          type="button"
          disabled={!hasClipboard}
          onClick={onPasteLayer}
          title="Tempel layer di playhead (Ctrl+V)"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#42454d] text-[#d0d2d8] hover:bg-[#35383e] disabled:opacity-40 text-[10px] flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
        >
          <Clipboard className="w-3 h-3" />
          Tempel
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Lihat daftar shortcut keyboard"
          aria-label="Shortcut keyboard"
          className="h-7 px-2 rounded bg-[#2a2c31] border border-[#42454d] text-[#d0d2d8] hover:bg-[#35383e] cursor-pointer shrink-0"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        {/* Feature Toggles */}
        <div className="flex items-center gap-1 pl-1.5 border-l border-[#42454d] shrink-0">
          <button
            type="button"
            aria-pressed={mainTrackMagnetEnabled}
            onClick={onToggleMagnet}
            title="Magnet track utama"
            aria-label="Magnet track utama"
            className={`h-7 w-7 rounded border grid place-items-center cursor-pointer ${
              mainTrackMagnetEnabled
                ? 'bg-[#123b36] border-[#168f78] text-[#51e2c1]'
                : 'bg-[#2a2c31] border-[#42454d] text-[#a5a9b2]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-pressed={timelineSnapEnabled}
            onClick={onToggleSnap}
            title="Snap otomatis ke tepi klip & playhead"
            aria-label="Snap otomatis"
            className={`h-7 w-7 rounded border grid place-items-center text-xs cursor-pointer ${
              timelineSnapEnabled
                ? 'bg-[#123b36] border-[#168f78] text-[#51e2c1]'
                : 'bg-[#2a2c31] border-[#42454d] text-[#a5a9b2]'
            }`}
          >
            ⌖
          </button>

          <button
            type="button"
            aria-pressed={clipLinkageEnabled}
            onClick={onToggleLinkage}
            title="Linkage: layer & audio ikut bergeser bersama klip video"
            aria-label="Linkage klip"
            className={`h-7 w-7 rounded border grid place-items-center cursor-pointer ${
              clipLinkageEnabled
                ? 'bg-[#123b36] border-[#168f78] text-[#51e2c1]'
                : 'bg-[#2a2c31] border-[#42454d] text-[#a5a9b2]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-pressed={previewAudioMuted}
            onClick={onToggleMute}
            title={previewAudioMuted ? 'Aktifkan suara preview' : 'Bisukan suara preview'}
            aria-label="Bisukan suara preview"
            className={`h-7 w-7 rounded border grid place-items-center cursor-pointer ${
              previewAudioMuted
                ? 'bg-[#3d1f26] border-[#933b49] text-[#ffb0ba]'
                : 'bg-[#2a2c31] border-[#42454d] text-[#a5a9b2]'
            }`}
          >
            {previewAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="flex-1 min-w-2" />

        {/* Add Track & Target Selector */}
        <div className="hidden xl:flex items-center gap-1.5 shrink-0 text-[10px] text-[#9ca1a9]">
          <select
            aria-label="Track tujuan media"
            value={targetTrackForAdd}
            onChange={(e) => onSetTargetTrackForAdd(e.target.value)}
            className="h-7 bg-[#26282d] border border-[#42454d] rounded px-1.5 text-[10px] text-[#e5e7eb]"
          >
            <optgroup label="Video">
              {videoTrackOrder.map((id) => (
                <option key={id} value={id}>{trackDisplayName(id)}</option>
              ))}
            </optgroup>
            <optgroup label="Gambar / Overlay">
              {overlayTrackOrder.map((id) => (
                <option key={id} value={id}>{trackDisplayName(id)}</option>
              ))}
            </optgroup>
          </select>

          <select
            aria-label="Jenis track baru"
            value={newTrackType}
            onChange={(e) => setNewTrackType(e.target.value as 'video' | 'overlay')}
            className="h-7 bg-[#26282d] border border-[#42454d] rounded px-1.5 text-[10px] text-[#e5e7eb]"
          >
            <option value="video">Video</option>
            <option value="overlay">Gambar</option>
          </select>

          <button
            type="button"
            onClick={() => onAddTrack(newTrackType)}
            className="h-7 px-2 rounded bg-[#2a2c31] border border-[#42454d] text-[#e5e7eb] hover:bg-[#35383e] flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Track
          </button>
        </div>

        {/* Zoom Slider + Fit */}
        <div className="flex items-center gap-1.5 shrink-0 pl-1.5 border-l border-[#42454d]">
          <button
            type="button"
            onClick={onFitZoom}
            title="Sesuaikan zoom ke panjang timeline"
            className="h-7 px-2 rounded bg-[#2a2c31] border border-[#42454d] text-[10px] text-[#d0d2d8] hover:bg-[#35383e] cursor-pointer whitespace-nowrap"
          >
            Fit
          </button>
          <input
            aria-label="Zoom timeline"
            type="range"
            min={-120}
            max={230}
            value={timelineZoom}
            onChange={(e) => onSetTimelineZoom(Number(e.target.value))}
            className="w-20"
          />
        </div>
      </div>

      {/* Ruler (Drag-Scrubbable!) */}
      <div
        ref={rulerScrollRef}
        onPointerDown={startScrub}
        onScroll={(e) => {
          if (tracksScrollRef.current) tracksScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
        }}
        style={
          showTimelineGrid
            ? { backgroundImage: 'repeating-linear-gradient(90deg,transparent 0,transparent 49px,rgba(255,255,255,.025) 50px)' }
            : undefined
        }
        className="h-7 flex-none bg-[#1a1b1f] border-b border-[#34363c] overflow-x-auto overflow-y-hidden cursor-ew-resize"
      >
        <div
          style={{ width: `${TRACK_LABEL_WIDTH + contentWidth}px` }}
          className="h-full flex items-end relative"
        >
          <div style={{ width: `${TRACK_LABEL_WIDTH}px` }} className="flex-none h-full bg-[#202125] border-r border-[#34363c]" />
          <div className="flex items-end h-full">
            {rulerTicks.ticks.map((tick) => (
              <div
                key={tick.sec}
                style={{ width: `${rulerTicks.tickSec * pxPerSec}px` }}
                className="flex-none h-3.5 border-l border-[#454850] relative"
              >
                <span className="absolute -top-3 left-1 font-mono text-[9px] text-[#9ea3ac] tabular-nums">
                  {tick.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tracks Viewport */}
      <div
        ref={tracksScrollRef}
        onScroll={(e) => {
          if (rulerScrollRef.current) rulerScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if ((e.target as HTMLElement).closest('[data-clip-interactive]')) return;
          onSeek(timeFromClientX(e.clientX));
        }}
        className="flex-1 min-h-0 overflow-auto relative bg-[#1b1c20]"
      >
        <div style={{ width: `${TRACK_LABEL_WIDTH + contentWidth}px` }} className="relative min-h-full">
          {trackRows.map((row) => {
            const rowVideoClips = row.kind === 'video' ? clips.filter((c) => c.track === row.id) : [];
            const rowLayers =
              row.kind === 'text'
                ? editorLayers.filter((l) => l.type === 'text')
                : row.kind === 'overlay'
                  ? editorLayers.filter((l) => l.type !== 'text' && l.track === row.id)
                  : [];
            const rowAudio = row.kind === 'audio' ? audioClips.filter((a) => a.track === row.id) : [];

            return (
              <div
                key={row.id}
                className="h-12 flex border-b border-[#2d3036] relative"
              >
                {/* Sticky Track Header */}
                <div
                  style={{ width: `${TRACK_LABEL_WIDTH}px`, borderLeft: `2px solid ${row.borderColor}` }}
                  className="sticky left-0 z-20 flex-none bg-[#23252a] border-r border-[#34363d] px-2 flex items-center justify-between text-[10px] text-[#c5c8d0] truncate"
                  title={trackDisplayName(row.id)}
                >
                  <span className="truncate">{trackDisplayName(row.id)}</span>
                </div>

                {/* Track Drop & Clip Body */}
                <div
                  data-track-id={row.id}
                  onDragOver={(e) => {
                    if (![...(e.dataTransfer?.types || [])].includes(MEDIA_DRAG_TYPE)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                    setDropHoverTrack(row.id);
                  }}
                  onDragLeave={() => setDropHoverTrack((prev) => (prev === row.id ? null : prev))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropHoverTrack(null);
                    const id = e.dataTransfer.getData(MEDIA_DRAG_TYPE) || e.dataTransfer.getData('text/plain');
                    if (id) {
                      const dropT = timeFromClientX(e.clientX);
                      onDropMediaOnTrack(id, row.id, dropT);
                    }
                  }}
                  className={`relative flex-1 transition-colors ${
                    dropHoverTrack === row.id ? 'bg-[#20c6a3]/15 outline-2 outline-dashed outline-[#36d8b1] -outline-offset-2' : ''
                  }`}
                >
                  {/* Drop Hint on empty main video track */}
                  {row.id === 'video' && rowVideoClips.length === 0 && (
                    <div className="absolute inset-y-1.5 left-2 right-4 border border-dashed border-[#40444d] rounded flex items-center px-3 text-[10px] text-[#8e949f] pointer-events-none">
                      Seret video dari Media ke sini atau tekan tombol + pada kartu Media
                    </div>
                  )}

                  {/* Video Clips */}
                  {rowVideoClips.map((clip) => {
                    const item = mediaItems.find((m) => m.id === clip.mediaId);
                    const dur = videoClipDuration(clip);
                    const leftPx = Math.round(clip.timelineStart * pxPerSec);
                    const widthPx = Math.max(18, Math.round(dur * pxPerSec));
                    const isSelected = selectedTarget?.type === 'video' && selectedTarget.id === clip.id;
                    const clipIndex = clips.findIndex((c) => c.id === clip.id);
                    const hasOutTransition = clipIndex >= 0 && !!clipTransitions[clipIndex];
                    const thumb = item?.thumbnailDataUrl || item?.metadata?.thumb;

                    return (
                      <div
                        key={clip.id}
                        data-clip-interactive="true"
                        onPointerDown={(e) => beginClipMove(e, 'video', clip.id, clip.timelineStart, dur, clip.track)}
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        className={`group absolute top-1 h-10 rounded overflow-hidden flex flex-col cursor-grab active:cursor-grabbing border ${
                          isSelected
                            ? 'border-white ring-1 ring-white/50 z-10'
                            : item?.offline
                              ? 'border-[#f15d70]'
                              : 'border-[#20c6a3]'
                        } bg-[#182e2a]`}
                      >
                        {/* Left Trim Handle */}
                        <div
                          onPointerDown={(e) => beginEdgeTrim(e, 'video', clip.id, 'left')}
                          title="Seret untuk memangkas awal klip"
                          className="absolute left-0 top-0 bottom-0 w-2 z-20 cursor-ew-resize bg-white/0 hover:bg-[#45dfbd]/70"
                        />
                        {/* Right Trim Handle */}
                        <div
                          onPointerDown={(e) => beginEdgeTrim(e, 'video', clip.id, 'right')}
                          title="Seret untuk memangkas akhir klip"
                          className="absolute right-0 top-0 bottom-0 w-2 z-20 cursor-ew-resize bg-white/0 hover:bg-[#45dfbd]/70"
                        />

                        <div className="bg-[#147f69] text-[#e1fff7] text-[9px] font-semibold px-1.5 py-0.5 truncate pr-5">
                          {item?.name || 'Media Offline'}
                          {clip.playbackRate && clip.playbackRate !== 1 ? ` · ${clip.playbackRate}x` : ''}
                        </div>
                        <div
                          className="flex-1 bg-repeat-x bg-left bg-cover opacity-80"
                          style={thumb ? { backgroundImage: `url(${thumb})`, backgroundSize: 'auto 100%' } : undefined}
                        />
                        <div className="h-2 bg-[#0a2926] border-t border-[#147f69]/60" />

                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteById(clip.id);
                          }}
                          aria-label={`Hapus klip ${item?.name || clip.id}`}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-xs bg-[#18191e]/90 text-[#ffd5d9] hover:bg-[#9f2b3a] hover:text-white text-[10px] leading-none grid place-items-center opacity-0 group-hover:opacity-100 z-30 cursor-pointer"
                        >
                          ×
                        </button>

                        {hasOutTransition && (
                          <span
                            title={`Transisi: ${clipTransitions[clipIndex]?.type}`}
                            className="absolute right-1 bottom-1 px-1 rounded-xs bg-[#20c6a3] text-[#071713] text-[8px] font-bold uppercase z-20 pointer-events-none"
                          >
                            {clipTransitions[clipIndex]?.type}
                          </span>
                        )}
                      </div>
                    );
                  })}

                  {/* Text / Overlay / Shape Layer Clips */}
                  {rowLayers.map((layer) => {
                    const dur = Math.max(0.15, layer.end - layer.start);
                    const leftPx = Math.round(layer.start * pxPerSec);
                    const widthPx = Math.max(18, Math.round(dur * pxPerSec));
                    const isSelected = selectedTarget?.type === 'layer' && selectedTarget.id === layer.id;

                    return (
                      <div
                        key={layer.id}
                        data-clip-interactive="true"
                        onPointerDown={(e) => beginClipMove(e, 'layer', layer.id, layer.start, dur, layer.track)}
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        className={`group absolute top-1.5 h-9 rounded px-2 flex items-center text-[10px] font-medium cursor-grab active:cursor-grabbing border ${
                          layer.type === 'text'
                            ? 'bg-[#4f3872] border-[#8e6ab9] text-[#f3e8ff]'
                            : 'bg-[#2a4763] border-[#4f76a3] text-[#e8f2ff]'
                        } ${isSelected ? 'ring-1 ring-white border-white z-10' : ''}`}
                      >
                        <div
                          onPointerDown={(e) => beginEdgeTrim(e, 'layer', layer.id, 'left')}
                          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40"
                        />
                        <div
                          onPointerDown={(e) => beginEdgeTrim(e, 'layer', layer.id, 'right')}
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40"
                        />
                        <span className="truncate pr-4">
                          {layer.type === 'text' ? 'T ' : layer.type === 'image' ? '▧ ' : '◈ '}
                          {layer.text || layer.name}
                        </span>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteById(layer.id);
                          }}
                          aria-label={`Hapus layer ${layer.name}`}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-xs bg-[#18191e]/90 text-[#ffd5d9] hover:bg-[#9f2b3a] hover:text-white text-[10px] leading-none grid place-items-center opacity-0 group-hover:opacity-100 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}

                  {/* Audio Clips */}
                  {rowAudio.map((aClip) => {
                    const item = mediaItems.find((m) => m.id === aClip.mediaId);
                    const dur = Math.max(0.15, aClip.end - aClip.start);
                    const leftPx = Math.round(aClip.start * pxPerSec);
                    const widthPx = Math.max(18, Math.round(dur * pxPerSec));
                    const isSelected = selectedTarget?.type === 'audio' && selectedTarget.id === aClip.id;

                    return (
                      <div
                        key={aClip.id}
                        data-clip-interactive="true"
                        onPointerDown={(e) => beginClipMove(e, 'audio', aClip.id, aClip.start, dur, aClip.track)}
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        className={`group absolute top-1.5 h-9 rounded px-2 flex items-center text-[10px] font-medium cursor-grab active:cursor-grabbing border bg-[#5e4722] border-[#be9650] text-[#fef3c7] ${
                          isSelected ? 'ring-1 ring-white border-white z-10' : ''
                        }`}
                      >
                        <div
                          onPointerDown={(e) => beginEdgeTrim(e, 'audio', aClip.id, 'left')}
                          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40"
                        />
                        <div
                          onPointerDown={(e) => beginEdgeTrim(e, 'audio', aClip.id, 'right')}
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40"
                        />
                        <span className="truncate pr-4">♫ {item?.name || 'Audio'}</span>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteById(aClip.id);
                          }}
                          aria-label={`Hapus audio ${item?.name || aClip.id}`}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-xs bg-[#18191e]/90 text-[#ffd5d9] hover:bg-[#9f2b3a] hover:text-white text-[10px] leading-none grid place-items-center opacity-0 group-hover:opacity-100 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Full-Height Playhead Needle */}
          <div
            style={{ left: `${playheadLeft}px` }}
            className="absolute top-0 bottom-0 w-7 -ml-3.5 z-30 pointer-events-none flex flex-col items-center"
          >
            <div
              onPointerDown={startScrub}
              className="w-3.5 h-3 bg-[#f5f6f7] playhead-handle-shape pointer-events-auto cursor-ew-resize shadow"
            />
            <div className="w-[2px] flex-1 bg-[#ff637b] shadow-[0_0_5px_rgba(255,99,123,0.45)]" />
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="h-6 flex-none px-3 border-t border-[#303238] bg-[#1a1b1f] flex items-center justify-between text-[10px] text-[#858a94]">
        <div className="flex items-center gap-3 tabular-nums">
          <span>Project: {projectName}</span>
          <span>·</span>
          <span>Durasi: {fmtTimecode(totalDuration, fps).substring(0, 8)}</span>
          <span>·</span>
          <span>{clips.length} video · {editorLayers.length} layer · {audioClips.length} audio</span>
        </div>
        <span className="hidden md:inline">Seret tepi kiri/kanan klip untuk trim · Space untuk Putar/Jeda</span>
      </div>
    </section>
  );
};
