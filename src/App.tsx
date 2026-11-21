/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AspectRatioValue,
  AudioClip,
  AutoSplitPart,
  ClipTransition,
  ColorAdjustments,
  EditorLayer,
  EditorStateSnapshot,
  EffectPresetId,
  ExportSettings,
  FilterPresetId,
  InspectorTab,
  MediaCategory,
  MediaItem,
  SavedProjectRecord,
  SelectedTimelineTarget,
  ShapeTypeId,
  SidebarTool,
  TextPresetId,
  TrackingTarget,
  TransitionType,
  VideoClip,
} from './types/editor';
import {
  activeVideoClipsAt,
  buildCombinedCssFilter,
  clipAudioGainAtTime,
  computeTimelineDuration,
  computeTransitionState,
  defaultVideoLayout,
  deleteVideoClipAndTransitions,
  splitVideoClipAtTime,
  trimSimpleItemEdge,
  trimVideoClipEdge,
  videoClipDuration,
  videoClipEnd,
} from './engine/editorLogic';
import {
  estimateNormalizationGainDb,
  generateDemoAudioWav,
  generateDemoBadgePng,
  generateDemoVideoBlob,
  iconForMime,
  mediaUrl,
  readAudioDuration,
  readVideoMetadata,
} from './engine/mediaUtils';
import {
  deleteCloudProject,
  deleteLocalProject,
  downloadProjectJson,
  fetchCloudProjects,
  loadDriveConfig,
  loadLocalProjects,
  saveCloudProject,
  saveLocalProject,
} from './engine/storageService';
import { exportTimelineVideo } from './engine/exportEngine';
import { TopBar } from './components/TopBar';
import { HomeView } from './components/HomeView';
import { LeftToolPanel } from './components/LeftToolPanel';
import { PreviewPanel } from './components/PreviewPanel';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelinePanel } from './components/TimelinePanel';
import { ExportModal } from './components/ExportModal';
import { AutoSplitModal } from './components/AutoSplitModal';
import {
  ConfirmDialog,
  DriveConfigModal,
  NewProjectModal,
  ShortcutsModal,
} from './components/Dialogs';

const MAX_HISTORY = 25;

function createInitialSnapshot(): EditorStateSnapshot {
  return {
    ratio: '16:9',
    stabil: 'Default',
    speed: 'Default',
    camera: 'Default',
    trackingMode: 'Otomatis',
    trackingTarget: 'person',
    smooth: 60,
    manualCorrection: true,
    posX: 50,
    posY: 50,
    zoom: 100,
    clips: [],
    editorLayers: [],
    audioClips: [],
    clipTransitions: [],
    videoTrackIds: ['video'],
    overlayTrackIds: ['overlay'],
    visibleEmptyTrackIds: [],
    mainTrackMagnetEnabled: false,
    timelineSnapEnabled: true,
    clipLinkageEnabled: true,
    previewAudioMuted: false,
    filterId: 'none',
    effectId: 'none',
    colorAdjustments: { brightness: 100, contrast: 100, saturate: 100 },
    showPreviewLayers: true,
    showTimelineGrid: true,
    audioVolume: 100,
  };
}

function cloneSnapshot(s: EditorStateSnapshot): EditorStateSnapshot {
  return JSON.parse(JSON.stringify(s));
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeSnapshot(raw?: Partial<EditorStateSnapshot> | null): EditorStateSnapshot {
  const base = createInitialSnapshot();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    colorAdjustments: {
      ...base.colorAdjustments,
      ...(raw.colorAdjustments || {}),
    },
    clips: Array.isArray(raw.clips) ? raw.clips : [],
    editorLayers: Array.isArray(raw.editorLayers) ? raw.editorLayers : [],
    audioClips: Array.isArray(raw.audioClips) ? raw.audioClips : [],
    clipTransitions: Array.isArray(raw.clipTransitions) ? raw.clipTransitions : [],
    videoTrackIds:
      Array.isArray(raw.videoTrackIds) && raw.videoTrackIds.length > 0 ? raw.videoTrackIds : ['video'],
    overlayTrackIds:
      Array.isArray(raw.overlayTrackIds) && raw.overlayTrackIds.length > 0
        ? raw.overlayTrackIds
        : ['overlay'],
    visibleEmptyTrackIds: Array.isArray(raw.visibleEmptyTrackIds) ? raw.visibleEmptyTrackIds : [],
  };
}

export default function App() {
  // Navigation & Project metadata
  const [activeView, setActiveView] = useState<'home' | 'editor'>('home');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string>('Project Tanpa Judul');
  const [projects, setProjects] = useState<SavedProjectRecord[]>(() => loadLocalProjects());
  const [cloudStatus, setCloudStatus] = useState<string>('Mode Lokal Siap');
  const [saveStatus, setSaveStatus] = useState<string>('Belum disimpan');
  const [saving, setSaving] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [generatingDemoClip, setGeneratingDemoClip] = useState(false);

  // Core undoable editor state
  const [editor, setEditor] = useState<EditorStateSnapshot>(() => createInitialSnapshot());
  const [undoStack, setUndoStack] = useState<EditorStateSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorStateSnapshot[]>([]);

  // Media library (contains live File/Blob handles for current session)
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [mediaCategory, setMediaCategory] = useState<MediaCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMediaIds, setSelectedMediaIds] = useState<Set<string>>(() => new Set());
  const [previewMediaId, setPreviewMediaId] = useState<string | null>(null);

  // UI & Selection
  const [activeTool, setActiveTool] = useState<SidebarTool>('media');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('video');
  const [selectedTarget, setSelectedTarget] = useState<SelectedTimelineTarget | null>(null);
  const [clipboardItem, setClipboardItem] = useState<
    | { kind: 'layer'; data: EditorLayer }
    | { kind: 'audio'; data: AudioClip }
    | { kind: 'video'; data: VideoClip }
    | null
  >(null);
  const [targetTrackForAdd, setTargetTrackForAdd] = useState<string>('video');
  const [timelineZoom, setTimelineZoom] = useState<number>(200);
  const [previewQuality, setPreviewQuality] = useState<string>('Tinggi');
  const [previewFitMode, setPreviewFitMode] = useState<'fit' | 'fill'>('fit');

  // Transitions UI
  const [selectedTransitionType, setSelectedTransitionType] = useState<TransitionType>('fade');
  const [transitionDurationMs, setTransitionDurationMs] = useState<number>(600);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [fps] = useState(30);

  // AI Tracking state
  const [trackingOn, setTrackingOn] = useState(false);
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [trackingStatus, setTrackingStatus] = useState<{
    message: string;
    state: 'info' | 'success' | 'error';
  }>({
    message: 'Nonaktif. Muat video lalu klik Mulai AI Tracking.',
    state: 'info',
  });
  const [normalizeStatusText, setNormalizeStatusText] = useState(
    'Mengukur loudness BS.1770 (target -23 LUFS).',
  );

  // Modals & Toast
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    resolution: '1080p (Full HD)',
    fps: 30,
    format: 'WebM',
    codec: 'VP9',
    preset: 'YouTube (16:9)',
  });
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatusMessage, setExportStatusMessage] = useState('Siap ekspor video.');
  const exportAbortRef = useRef<AbortController | null>(null);

  const [autoSplitOpen, setAutoSplitOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [driveConfigOpen, setDriveConfigOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  const [driveStatus, setDriveStatus] = useState<string>(() => {
    const cfg = loadDriveConfig();
    return cfg.clientId ? 'Google Drive OAuth terkonfigurasi.' : 'Belum dikonfigurasi (opsional).';
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Refs for preview media & audio playback
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayVideoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const audioPlayersRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const currentTimeRef = useRef(0);
  currentTimeRef.current = currentTime;
  const editorRef = useRef(editor);
  editorRef.current = editor;
  const mediaItemsRef = useRef(mediaItems);
  mediaItemsRef.current = mediaItems;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  // --- Undoable state helper ---
  const updateEditor = useCallback(
    (updater: (prev: EditorStateSnapshot) => EditorStateSnapshot, recordHistory = true) => {
      setEditor((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordHistory) {
          setUndoStack((stack) => [...stack.slice(-(MAX_HISTORY - 1)), cloneSnapshot(prev)]);
          setRedoStack([]);
        }
        return next;
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), cloneSnapshot(editorRef.current)]);
      setEditor(previous);
      showToast('Undo diterapkan');
      return stack.slice(0, -1);
    });
  }, [showToast]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cloneSnapshot(editorRef.current)]);
      setEditor(next);
      showToast('Redo diterapkan');
      return stack.slice(0, -1);
    });
  }, [showToast]);

  // --- Load Cloud projects in background and merge with local ---
  useEffect(() => {
    let active = true;
    fetchCloudProjects().then((cloudList) => {
      if (!active) return;
      if (cloudList.length > 0) {
        setCloudStatus(`Cloud terhubung (${cloudList.length} project)`);
        setProjects((prev) => {
          const map = new Map<string, SavedProjectRecord>();
          prev.forEach((p) => map.set(p.id, p));
          cloudList.forEach((p) => {
            if (!map.has(p.id)) map.set(p.id, p);
          });
          return Array.from(map.values()).sort((a, b) =>
            String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
          );
        });
      } else {
        setCloudStatus('Lokal aktif · Cloud opsional');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // --- Derived timeline & preview metrics ---
  const totalDuration = useMemo(
    () => computeTimelineDuration(editor.clips, editor.editorLayers, editor.audioClips),
    [editor.clips, editor.editorLayers, editor.audioClips],
  );

  const cssFilter = useMemo(
    () => buildCombinedCssFilter(editor.filterId, editor.effectId, editor.colorAdjustments),
    [editor.filterId, editor.effectId, editor.colorAdjustments],
  );

  const previewMode: 'empty' | 'media' | 'timeline' = useMemo(() => {
    if (editor.clips.length > 0 || editor.editorLayers.length > 0 || editor.audioClips.length > 0) {
      return 'timeline';
    }
    if (previewMediaId && mediaItems.some((m) => m.id === previewMediaId && m.type.startsWith('video/'))) {
      return 'media';
    }
    return 'empty';
  }, [editor.clips.length, editor.editorLayers.length, editor.audioClips.length, previewMediaId, mediaItems]);

  const activeVideos = useMemo(
    () => activeVideoClipsAt(editor.clips, currentTime, editor.videoTrackIds),
    [editor.clips, currentTime, editor.videoTrackIds],
  );

  const activeBaseClip = useMemo(() => {
    if (previewMode !== 'timeline') return null;
    return activeVideos.find((c) => c.track === 'video') || activeVideos[0] || null;
  }, [activeVideos, previewMode]);

  const activeOverlayClips = useMemo(() => {
    if (previewMode !== 'timeline') return [];
    if (!activeBaseClip) return [];
    return activeVideos.filter((c) => c.id !== activeBaseClip.id);
  }, [activeVideos, activeBaseClip, previewMode]);

  const activeTransition = useMemo(
    () => computeTransitionState(editor.clips, editor.clipTransitions, currentTime),
    [editor.clips, editor.clipTransitions, currentTime],
  );

  const selectedVideoClip = useMemo(
    () =>
      selectedTarget?.type === 'video'
        ? editor.clips.find((c) => c.id === selectedTarget.id) || null
        : null,
    [editor.clips, selectedTarget],
  );

  const selectedAudioClip = useMemo(
    () =>
      selectedTarget?.type === 'audio'
        ? editor.audioClips.find((c) => c.id === selectedTarget.id) || null
        : null,
    [editor.audioClips, selectedTarget],
  );

  const selectedLayer = useMemo(
    () =>
      selectedTarget?.type === 'layer'
        ? editor.editorLayers.find((l) => l.id === selectedTarget.id) || null
        : null,
    [editor.editorLayers, selectedTarget],
  );

  // --- Sync primary <video>, overlay <video>s, and audio tracks to currentTime & isPlaying ---
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (previewMode === 'media') {
      const item = mediaItems.find((m) => m.id === previewMediaId);
      const url = mediaUrl(item);
      if (url && videoEl.getAttribute('src') !== url) {
        videoEl.src = url;
        videoEl.load();
      }
      videoEl.muted = editor.previewAudioMuted;
      videoEl.volume = Math.max(0, Math.min(1, editor.audioVolume / 100));
      return;
    }

    if (previewMode === 'timeline' && activeBaseClip) {
      const item = mediaItems.find((m) => m.id === activeBaseClip.mediaId);
      const url = mediaUrl(item);
      if (url && videoEl.getAttribute('src') !== url) {
        videoEl.src = url;
        videoEl.load();
      }
      const rate = Math.max(0.25, Math.min(4, activeBaseClip.playbackRate || 1));
      const clipOffset = Math.max(0, currentTime - activeBaseClip.timelineStart);
      const targetSourceTime = Math.min(
        activeBaseClip.end,
        activeBaseClip.start + clipOffset * rate,
      );
      if (videoEl.playbackRate !== rate) videoEl.playbackRate = rate;

      const gain =
        clipAudioGainAtTime(
          activeBaseClip,
          currentTime,
          activeBaseClip.timelineStart,
          videoClipEnd(activeBaseClip),
        ) *
        (editor.audioVolume / 100);
      videoEl.muted = editor.previewAudioMuted || gain <= 0.001;
      videoEl.volume = Math.max(0, Math.min(1, gain));

      const applySeekNow = () => {
        try {
          if (Math.abs((videoEl.currentTime || 0) - targetSourceTime) > 0.04) {
            videoEl.currentTime = targetSourceTime;
          }
        } catch {
          // ignore seek while loading
        }
      };

      const drift = Math.abs((videoEl.currentTime || 0) - targetSourceTime);
      if (videoEl.readyState >= 1 && (!isPlaying || drift > 0.25)) {
        applySeekNow();
      } else if (videoEl.readyState < 2 && !isPlaying) {
        videoEl.addEventListener('loadeddata', applySeekNow, { once: true });
      }

      if (isPlaying) {
        if (videoEl.paused && videoEl.readyState >= 2) {
          videoEl.play().catch(() => {});
        }
      } else if (!videoEl.paused) {
        videoEl.pause();
      }
    } else if (!videoEl.paused) {
      videoEl.pause();
    }
  }, [
    previewMode,
    previewMediaId,
    activeBaseClip,
    mediaItems,
    currentTime,
    isPlaying,
    editor.previewAudioMuted,
    editor.audioVolume,
  ]);

  // Sync overlay video elements
  useEffect(() => {
    overlayVideoRefs.current.forEach((el, clipId) => {
      const clip = activeOverlayClips.find((c) => c.id === clipId);
      if (!clip) {
        if (!el.paused) el.pause();
        return;
      }
      const rate = Math.max(0.25, Math.min(4, clip.playbackRate || 1));
      const targetTime = Math.min(clip.end, clip.start + Math.max(0, currentTime - clip.timelineStart) * rate);
      if (el.playbackRate !== rate) el.playbackRate = rate;
      const gain =
        clipAudioGainAtTime(clip, currentTime, clip.timelineStart, videoClipEnd(clip)) *
        (editor.audioVolume / 100);
      el.muted = editor.previewAudioMuted || gain <= 0.001;
      el.volume = Math.max(0, Math.min(1, gain));
      if (el.readyState >= 1 && (!isPlaying || Math.abs(el.currentTime - targetTime) > 0.25)) {
        try {
          el.currentTime = targetTime;
        } catch {
          // ignore
        }
      }
      if (isPlaying) {
        if (el.paused && el.readyState >= 2) el.play().catch(() => {});
      } else if (!el.paused) {
        el.pause();
      }
    });
  }, [activeOverlayClips, currentTime, isPlaying, editor.previewAudioMuted, editor.audioVolume]);

  // Sync audio track players
  useEffect(() => {
    const activeIds = new Set<string>();
    const map = audioPlayersRef.current;

    editor.audioClips.forEach((ac) => {
      activeIds.add(ac.id);
      const item = mediaItems.find((m) => m.id === ac.mediaId);
      const url = mediaUrl(item);
      if (!url) return;

      let el = map.get(ac.id);
      if (!el) {
        el = new Audio();
        el.preload = 'auto';
        map.set(ac.id, el);
      }
      if (el.getAttribute('src') !== url) {
        el.src = url;
        el.load();
      }

      const inRange = currentTime >= ac.start && currentTime < ac.end;
      const gain =
        clipAudioGainAtTime(ac, currentTime, ac.start, ac.end) * (editor.audioVolume / 100);
      el.muted = editor.previewAudioMuted || gain <= 0.001;
      el.volume = Math.max(0, Math.min(1, gain));

      if (inRange && isPlaying) {
        const target = Math.max(0, (ac.sourceStart || 0) + (currentTime - ac.start));
        if (el.readyState >= 1 && Math.abs(el.currentTime - target) > 0.3) {
          try {
            el.currentTime = target;
          } catch {
            // ignore
          }
        }
        if (el.paused) {
          el.play().catch(() => {});
        }
      } else if (!el.paused) {
        el.pause();
      }
    });

    // Clean removed audio clips
    Array.from(map.keys()).forEach((id) => {
      if (!activeIds.has(id)) {
        const el = map.get(id);
        if (el) {
          el.pause();
          el.removeAttribute('src');
        }
        map.delete(id);
      }
    });
  }, [editor.audioClips, mediaItems, currentTime, isPlaying, editor.audioVolume, editor.previewAudioMuted]);

  // Cleanup audio players on unmount
  useEffect(() => {
    return () => {
      audioPlayersRef.current.forEach((el) => {
        el.pause();
        el.removeAttribute('src');
      });
      audioPlayersRef.current.clear();
    };
  }, []);

  // --- Master Timeline Playback Loop ---
  useEffect(() => {
    if (!isPlaying) return;
    if (previewMode === 'empty') {
      setIsPlaying(false);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (previewMode === 'media' && videoRef.current) {
        const v = videoRef.current;
        if (v.paused && v.readyState >= 2) v.play().catch(() => {});
        setCurrentTime(v.currentTime || 0);
        if (v.ended) {
          setIsPlaying(false);
          return;
        }
      } else {
        const dur = computeTimelineDuration(
          editorRef.current.clips,
          editorRef.current.editorLayers,
          editorRef.current.audioClips,
        );
        const next = currentTimeRef.current + dt;
        if (dur > 0 && next >= dur) {
          setCurrentTime(dur);
          setIsPlaying(false);
          return;
        }
        setCurrentTime(next);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, previewMode]);

  // --- Playback controls ---
  const handleTogglePlay = useCallback(() => {
    if (previewMode === 'empty') {
      showToast('Tambahkan media ke timeline atau klik Coba Demo terlebih dahulu.');
      return;
    }
    if (!isPlaying) {
      const dur = computeTimelineDuration(
        editorRef.current.clips,
        editorRef.current.editorLayers,
        editorRef.current.audioClips,
      );
      if (previewMode === 'timeline' && dur > 0 && currentTimeRef.current >= dur - 0.04) {
        setCurrentTime(0);
      }
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  }, [isPlaying, previewMode, showToast]);

  const handleSeek = useCallback(
    (time: number) => {
      const clamped = Math.max(0, Math.min(Math.max(totalDuration, 0), time));
      setCurrentTime(clamped);
    },
    [totalDuration],
  );

  const handleStepFrame = useCallback(
    (deltaFrames: number) => {
      setIsPlaying(false);
      const step = deltaFrames / fps;
      setCurrentTime((t) => Math.max(0, Math.min(Math.max(totalDuration, 0), t + step)));
    },
    [fps, totalDuration],
  );

  // --- Demo Project & Demo Clip Generators ---
  const handleLoadDemoProject = useCallback(async () => {
    if (loadingDemo) return;
    setLoadingDemo(true);
    setIsPlaying(false);
    try {
      const [clipA, clipB, badgeFile] = await Promise.all([
        generateDemoVideoBlob('senja', 2.4),
        generateDemoVideoBlob('panggung', 2.4),
        generateDemoBadgePng(),
      ]);
      const audioFile = generateDemoAudioWav(4.8);

      const idA = makeId('media-v');
      const idB = makeId('media-v');
      const idAudio = makeId('media-a');
      const idBadge = makeId('media-i');

      const items: MediaItem[] = [
        {
          id: idA,
          name: clipA.file.name,
          type: clipA.file.type,
          size: clipA.file.size,
          icon: iconForMime(clipA.file.type),
          file: clipA.file,
          url: URL.createObjectURL(clipA.file),
          thumbnailDataUrl: clipA.thumb,
          metadata: {
            duration: clipA.duration,
            width: clipA.width,
            height: clipA.height,
            thumb: clipA.thumb,
          },
        },
        {
          id: idB,
          name: clipB.file.name,
          type: clipB.file.type,
          size: clipB.file.size,
          icon: iconForMime(clipB.file.type),
          file: clipB.file,
          url: URL.createObjectURL(clipB.file),
          thumbnailDataUrl: clipB.thumb,
          metadata: {
            duration: clipB.duration,
            width: clipB.width,
            height: clipB.height,
            thumb: clipB.thumb,
          },
        },
        {
          id: idAudio,
          name: audioFile.name,
          type: audioFile.type,
          size: audioFile.size,
          icon: iconForMime(audioFile.type),
          file: audioFile,
          url: URL.createObjectURL(audioFile),
          audioDuration: 4.8,
        },
        {
          id: idBadge,
          name: badgeFile.name,
          type: badgeFile.type,
          size: badgeFile.size,
          icon: iconForMime(badgeFile.type),
          file: badgeFile,
          url: URL.createObjectURL(badgeFile),
        },
      ];

      const vClip1Id = makeId('clip');
      const vClip2Id = makeId('clip');
      const textLayerId = makeId('layer');
      const badgeLayerId = makeId('layer');
      const audioClipId = makeId('aclip');

      const snap = createInitialSnapshot();
      snap.clips = [
        {
          id: vClip1Id,
          mediaId: idA,
          start: 0,
          end: clipA.duration,
          sourceDuration: clipA.duration,
          timelineStart: 0,
          track: 'video',
          ...defaultVideoLayout('video'),
          playbackRate: 1,
          opacity: 100,
          volumeDb: 0,
          fadeIn: 0,
          fadeOut: 0,
        },
        {
          id: vClip2Id,
          mediaId: idB,
          start: 0,
          end: clipB.duration,
          sourceDuration: clipB.duration,
          timelineStart: clipA.duration,
          track: 'video',
          ...defaultVideoLayout('video'),
          playbackRate: 1,
          opacity: 100,
          volumeDb: 0,
          fadeIn: 0,
          fadeOut: 0,
        },
      ];
      snap.clipTransitions = [{ type: 'fade', duration: 600 }];
      snap.editorLayers = [
        {
          id: textLayerId,
          type: 'text',
          track: 'text',
          name: 'SENJA KOTA STUDIO',
          text: 'SENJA KOTA STUDIO',
          preset: 'lower-third',
          fontSize: 26,
          color: '#ffffff',
          bold: true,
          align: 'left',
          start: 0.2,
          end: 4.4,
          x: 34,
          y: 80,
          opacity: 100,
        },
        {
          id: badgeLayerId,
          type: 'image',
          track: 'overlay',
          name: 'Badge Studio Live',
          mediaId: idBadge,
          start: 0,
          end: 4.8,
          x: 84,
          y: 12,
          width: 22,
          height: 11,
          opacity: 94,
        },
      ];
      snap.audioClips = [
        {
          id: audioClipId,
          mediaId: idAudio,
          start: 0,
          end: 4.8,
          sourceStart: 0,
          sourceDuration: 4.8,
          track: 'audio',
          volumeDb: -4,
          fadeIn: 0.4,
          fadeOut: 0.6,
          normalizeLoudness: false,
          normalizationGainDb: 0,
        },
      ];

      setMediaItems(items);
      setEditor(snap);
      setUndoStack([]);
      setRedoStack([]);
      setTimelineZoom(215);
      setProjectId(null);
      setProjectName('Demo Studio Video');
      setSaveStatus('Demo siap diedit');
      setSelectedTarget({ type: 'video', id: vClip1Id });
      setCurrentTime(0.6);
      setActiveView('editor');
      showToast('Project contoh siap! Coba Putar, Split, Filter, atau Ekspor.');
    } catch (err) {
      showToast(`Gagal membuat demo: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoadingDemo(false);
    }
  }, [loadingDemo, showToast]);

  const handleGenerateDemoClip = useCallback(async () => {
    if (generatingDemoClip) return;
    setGeneratingDemoClip(true);
    try {
      const scene = mediaItems.filter((m) => m.type.startsWith('video/')).length % 2 === 0 ? 'senja' : 'panggung';
      const generated = await generateDemoVideoBlob(scene, 2.4);
      const newItem: MediaItem = {
        id: makeId('media-v'),
        name: generated.file.name,
        type: generated.file.type,
        size: generated.file.size,
        icon: iconForMime(generated.file.type),
        file: generated.file,
        url: URL.createObjectURL(generated.file),
        thumbnailDataUrl: generated.thumb,
        metadata: {
          duration: generated.duration,
          width: generated.width,
          height: generated.height,
          thumb: generated.thumb,
        },
      };
      setMediaItems((prev) => [newItem, ...prev]);
      showToast(`Klip contoh "${newItem.name}" ditambahkan ke pustaka.`);
    } catch (err) {
      showToast(`Gagal membuat klip contoh: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setGeneratingDemoClip(false);
    }
  }, [generatingDemoClip, mediaItems, showToast]);

  // Support ?autostart=1 for instant studio launch
  const autostartDoneRef = useRef(false);
  useEffect(() => {
    if (autostartDoneRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      autostartDoneRef.current = true;
      handleLoadDemoProject();
    }
  }, [handleLoadDemoProject]);

  // --- Media Import & Timeline Insertion ---
  const importFilesList = useCallback(
    async (files: File[], autoAction?: 'overlay-image' | 'audio') => {
      if (!files.length) return;
      const created: MediaItem[] = [];
      for (const file of files) {
        const item: MediaItem = {
          id: makeId('media'),
          name: file.name,
          type: file.type || 'application/octet-stream',
          size: file.size,
          icon: iconForMime(file.type || ''),
          file,
          url: URL.createObjectURL(file),
        };
        if (item.type.startsWith('video/')) {
          try {
            await readVideoMetadata(item);
          } catch {
            // metadata optional
          }
        } else if (item.type.startsWith('audio/')) {
          try {
            await readAudioDuration(item);
          } catch {
            item.audioDuration = 6;
          }
        }
        created.push(item);
      }

      setMediaItems((prev) => [...created, ...prev]);

      if (autoAction === 'overlay-image') {
        const imgs = created.filter((c) => c.type.startsWith('image/'));
        if (imgs.length) {
          updateEditor((prev) => {
            const newLayers: EditorLayer[] = imgs.map((img, i) => ({
              id: makeId('layer'),
              type: 'image',
              track: prev.overlayTrackIds[0] || 'overlay',
              name: img.name,
              mediaId: img.id,
              start: currentTimeRef.current + i * 0.2,
              end: currentTimeRef.current + 5 + i * 0.2,
              x: 50,
              y: 50,
              width: 34,
              height: 26,
              opacity: 100,
            }));
            return { ...prev, editorLayers: [...prev.editorLayers, ...newLayers] };
          });
          showToast(`${imgs.length} gambar overlay ditambahkan ke timeline.`);
        }
      } else if (autoAction === 'audio') {
        const auds = created.filter((c) => c.type.startsWith('audio/'));
        if (auds.length) {
          updateEditor((prev) => {
            const newAuds: AudioClip[] = auds.map((a) => ({
              id: makeId('aclip'),
              mediaId: a.id,
              start: currentTimeRef.current,
              end: currentTimeRef.current + (a.audioDuration || 6),
              sourceStart: 0,
              sourceDuration: a.audioDuration || 6,
              track: 'audio',
              volumeDb: 0,
              fadeIn: 0,
              fadeOut: 0,
              normalizeLoudness: false,
              normalizationGainDb: 0,
            }));
            return { ...prev, audioClips: [...prev.audioClips, ...newAuds] };
          });
          showToast(`${auds.length} audio ditambahkan ke timeline.`);
        }
      } else {
        showToast(`${created.length} file media berhasil diimpor.`);
      }
    },
    [showToast, updateEditor],
  );

  const addMediaToTimelineAt = useCallback(
    async (mediaId: string, preferredTrack?: string, preferredStart?: number) => {
      const item = mediaItemsRef.current.find((m) => m.id === mediaId);
      if (!item || item.offline) {
        showToast('Media offline atau tidak ditemukan.');
        return;
      }

      if (item.type.startsWith('video/')) {
        let dur = item.metadata?.duration || 4;
        if (!item.metadata) {
          try {
            const meta = await readVideoMetadata(item);
            dur = meta.duration;
            setMediaItems((prev) => [...prev]);
          } catch {
            dur = 4;
          }
        }
        const track = preferredTrack?.startsWith('video')
          ? preferredTrack
          : targetTrackForAdd.startsWith('video')
            ? targetTrackForAdd
            : 'video';
        const newId = makeId('clip');
        updateEditor((prev) => {
          const sameTrackClips = prev.clips.filter((c) => c.track === track);
          const autoStart = sameTrackClips.reduce((m, c) => Math.max(m, videoClipEnd(c)), 0);
          const timelineStart = preferredStart !== undefined ? Math.max(0, preferredStart) : autoStart;
          const newClip: VideoClip = {
            id: newId,
            mediaId: item.id,
            start: 0,
            end: dur,
            sourceDuration: dur,
            timelineStart,
            track,
            ...defaultVideoLayout(track),
            playbackRate: 1,
            opacity: 100,
            volumeDb: 0,
            fadeIn: 0,
            fadeOut: 0,
          };
          const videoTrackIds = prev.videoTrackIds.includes(track)
            ? prev.videoTrackIds
            : [...prev.videoTrackIds, track];
          return {
            ...prev,
            clips: [...prev.clips, newClip],
            videoTrackIds,
          };
        });
        setSelectedTarget({ type: 'video', id: newId });
        setInspectorTab('video');
        showToast(`Video "${item.name}" ditambahkan ke timeline.`);
      } else if (item.type.startsWith('audio/')) {
        let dur = item.audioDuration || 6;
        if (!item.audioDuration) {
          try {
            dur = await readAudioDuration(item);
          } catch {
            dur = 6;
          }
        }
        const track: 'audio' | 'audio2' = preferredTrack === 'audio2' ? 'audio2' : 'audio';
        const newId = makeId('aclip');
        updateEditor((prev) => {
          const autoStart = prev.audioClips
            .filter((a) => a.track === track)
            .reduce((m, a) => Math.max(m, a.end), 0);
          const start = preferredStart !== undefined ? Math.max(0, preferredStart) : autoStart;
          const clip: AudioClip = {
            id: newId,
            mediaId: item.id,
            start,
            end: start + dur,
            sourceStart: 0,
            sourceDuration: dur,
            track,
            volumeDb: 0,
            fadeIn: 0,
            fadeOut: 0,
            normalizeLoudness: false,
            normalizationGainDb: 0,
          };
          return { ...prev, audioClips: [...prev.audioClips, clip] };
        });
        setSelectedTarget({ type: 'audio', id: newId });
        setInspectorTab('audio');
        showToast(`Audio "${item.name}" ditambahkan ke timeline.`);
      } else if (item.type.startsWith('image/')) {
        const track = preferredTrack?.startsWith('overlay')
          ? preferredTrack
          : editorRef.current.overlayTrackIds[0] || 'overlay';
        const newId = makeId('layer');
        const start = preferredStart !== undefined ? Math.max(0, preferredStart) : currentTimeRef.current;
        updateEditor((prev) => ({
          ...prev,
          editorLayers: [
            ...prev.editorLayers,
            {
              id: newId,
              type: 'image',
              track,
              name: item.name,
              mediaId: item.id,
              start,
              end: start + 5,
              x: 50,
              y: 50,
              width: 32,
              height: 24,
              opacity: 1,
            },
          ],
        }));
        setSelectedTarget({ type: 'layer', id: newId });
        showToast(`Gambar "${item.name}" ditambahkan ke overlay.`);
      }
    },
    [showToast, targetTrackForAdd, updateEditor],
  );

  // --- Timeline Edit Operations ---
  const handleSplit = useCallback(() => {
    const t = currentTimeRef.current;
    const prev = editorRef.current;

    // 1. Try selected video clip IF playhead is inside it, else fallback to any video clip under playhead
    const selectedVid =
      selectedTarget?.type === 'video' ? prev.clips.find((c) => c.id === selectedTarget.id) : null;
    const selectedContainsTime =
      selectedVid && t > selectedVid.timelineStart + 0.08 && t < videoClipEnd(selectedVid) - 0.08;
    const targetVideo =
      (selectedContainsTime ? selectedVid : null) ||
      prev.clips.find((c) => t > c.timelineStart + 0.08 && t < videoClipEnd(c) - 0.08);

    if (targetVideo) {
      const nextId = makeId('clip');
      const splitRes = splitVideoClipAtTime(
        prev.clips,
        prev.clipTransitions,
        targetVideo.id,
        t,
        nextId,
      );
      if (splitRes) {
        updateEditor((cur) => ({
          ...cur,
          clips: splitRes.clips,
          clipTransitions: splitRes.transitions,
        }));
        setSelectedTarget({ type: 'video', id: splitRes.newSelectedId });
        showToast('Klip video berhasil di-split.');
        return;
      }
    }

    // 2. Try selected layer
    if (selectedTarget?.type === 'layer') {
      const layer = prev.editorLayers.find((l) => l.id === selectedTarget.id);
      if (layer && t > layer.start + 0.1 && t < layer.end - 0.1) {
        const rightId = makeId('layer');
        updateEditor((cur) => ({
          ...cur,
          editorLayers: cur.editorLayers.flatMap((l) =>
            l.id !== layer.id
              ? [l]
              : [
                  { ...l, end: t },
                  { ...l, id: rightId, start: t },
                ],
          ),
        }));
        setSelectedTarget({ type: 'layer', id: rightId });
        showToast('Layer berhasil di-split.');
        return;
      }
    }

    // 3. Try selected audio clip
    if (selectedTarget?.type === 'audio') {
      const ac = prev.audioClips.find((a) => a.id === selectedTarget.id);
      if (ac && t > ac.start + 0.1 && t < ac.end - 0.1) {
        const rightId = makeId('aclip');
        const offset = t - ac.start;
        updateEditor((cur) => ({
          ...cur,
          audioClips: cur.audioClips.flatMap((a) =>
            a.id !== ac.id
              ? [a]
              : [
                  { ...a, end: t },
                  { ...a, id: rightId, start: t, sourceStart: (a.sourceStart || 0) + offset },
                ],
          ),
        }));
        setSelectedTarget({ type: 'audio', id: rightId });
        showToast('Klip audio berhasil di-split.');
        return;
      }
    }

    showToast('Posisikan playhead di tengah klip untuk melakukan Split.');
  }, [selectedTarget, showToast, updateEditor]);

  const handleCutDirection = useCallback(
    (direction: 'backward' | 'forward') => {
      const t = currentTimeRef.current;
      const prev = editorRef.current;
      const targetVideo =
        (selectedTarget?.type === 'video' ? prev.clips.find((c) => c.id === selectedTarget.id) : null) ||
        prev.clips.find((c) => t > c.timelineStart + 0.08 && t < videoClipEnd(c) - 0.08);

      if (!targetVideo) {
        showToast('Posisikan playhead di dalam klip video untuk memotong.');
        return;
      }

      const rate = Math.max(0.25, targetVideo.playbackRate || 1);
      if (direction === 'backward') {
        const delta = t - targetVideo.timelineStart;
        if (delta <= 0.08 || delta >= videoClipDuration(targetVideo) - 0.08) {
          showToast('Playhead terlalu dekat dengan tepi klip.');
          return;
        }
        updateEditor((cur) => ({
          ...cur,
          clips: cur.clips.map((c) => {
            if (c.id !== targetVideo.id) return c;
            return {
              ...c,
              start: c.start + delta * rate,
              timelineStart: cur.mainTrackMagnetEnabled && c.track === 'video' ? c.timelineStart : t,
            };
          }),
        }));
        showToast('Bagian kiri playhead berhasil dipotong.');
      } else {
        const delta = videoClipEnd(targetVideo) - t;
        if (delta <= 0.08 || delta >= videoClipDuration(targetVideo) - 0.08) {
          showToast('Playhead terlalu dekat dengan tepi klip.');
          return;
        }
        updateEditor((cur) => ({
          ...cur,
          clips: cur.clips.map((c) => {
            if (c.id !== targetVideo.id) return c;
            return { ...c, end: c.end - delta * rate };
          }),
        }));
        showToast('Bagian kanan playhead berhasil dipotong.');
      }
    },
    [selectedTarget, showToast, updateEditor],
  );

  const handleDeleteById = useCallback(
    (id: string) => {
      const cur = editorRef.current;
      if (cur.clips.some((c) => c.id === id)) {
        updateEditor((prev) => {
          const res = deleteVideoClipAndTransitions(
            prev.clips,
            prev.clipTransitions,
            id,
            prev.mainTrackMagnetEnabled,
          );
          return { ...prev, clips: res.clips, clipTransitions: res.transitions };
        });
        if (selectedTarget?.id === id) setSelectedTarget(null);
        showToast('Klip video dihapus.');
        return;
      }
      if (cur.editorLayers.some((l) => l.id === id)) {
        updateEditor((prev) => ({
          ...prev,
          editorLayers: prev.editorLayers.filter((l) => l.id !== id),
        }));
        if (selectedTarget?.id === id) setSelectedTarget(null);
        showToast('Layer dihapus.');
        return;
      }
      if (cur.audioClips.some((a) => a.id === id)) {
        updateEditor((prev) => ({
          ...prev,
          audioClips: prev.audioClips.filter((a) => a.id !== id),
        }));
        if (selectedTarget?.id === id) setSelectedTarget(null);
        showToast('Klip audio dihapus.');
      }
    },
    [selectedTarget, showToast, updateEditor],
  );

  const handleDeleteSelected = useCallback(() => {
    if (!selectedTarget) {
      showToast('Pilih klip atau layer terlebih dahulu.');
      return;
    }
    handleDeleteById(selectedTarget.id);
  }, [handleDeleteById, selectedTarget, showToast]);

  const handleDuplicate = useCallback(() => {
    if (!selectedTarget) {
      showToast('Pilih klip atau layer untuk diduplikat.');
      return;
    }
    const cur = editorRef.current;
    if (selectedTarget.type === 'video') {
      const clip = cur.clips.find((c) => c.id === selectedTarget.id);
      if (!clip) return;
      const newId = makeId('clip');
      const copy: VideoClip = {
        ...clip,
        id: newId,
        timelineStart: videoClipEnd(clip),
      };
      updateEditor((prev) => ({ ...prev, clips: [...prev.clips, copy] }));
      setSelectedTarget({ type: 'video', id: newId });
      showToast('Klip video diduplikat.');
    } else if (selectedTarget.type === 'layer') {
      const layer = cur.editorLayers.find((l) => l.id === selectedTarget.id);
      if (!layer) return;
      const newId = makeId('layer');
      const dur = Math.max(0.5, layer.end - layer.start);
      const copy: EditorLayer = {
        ...layer,
        id: newId,
        start: layer.end,
        end: layer.end + dur,
      };
      updateEditor((prev) => ({ ...prev, editorLayers: [...prev.editorLayers, copy] }));
      setSelectedTarget({ type: 'layer', id: newId });
      showToast('Layer diduplikat.');
    } else if (selectedTarget.type === 'audio') {
      const ac = cur.audioClips.find((a) => a.id === selectedTarget.id);
      if (!ac) return;
      const newId = makeId('aclip');
      const dur = Math.max(0.5, ac.end - ac.start);
      const copy: AudioClip = { ...ac, id: newId, start: ac.end, end: ac.end + dur };
      updateEditor((prev) => ({ ...prev, audioClips: [...prev.audioClips, copy] }));
      setSelectedTarget({ type: 'audio', id: newId });
      showToast('Klip audio diduplikat.');
    }
  }, [selectedTarget, showToast, updateEditor]);

  const handleCopy = useCallback(() => {
    if (!selectedTarget) return;
    const cur = editorRef.current;
    if (selectedTarget.type === 'layer') {
      const layer = cur.editorLayers.find((l) => l.id === selectedTarget.id);
      if (layer) {
        setClipboardItem({ kind: 'layer', data: { ...layer } });
        showToast('Layer disalin.');
      }
    } else if (selectedTarget.type === 'audio') {
      const ac = cur.audioClips.find((a) => a.id === selectedTarget.id);
      if (ac) {
        setClipboardItem({ kind: 'audio', data: { ...ac } });
        showToast('Klip audio disalin.');
      }
    } else if (selectedTarget.type === 'video') {
      const vc = cur.clips.find((c) => c.id === selectedTarget.id);
      if (vc) {
        setClipboardItem({ kind: 'video', data: { ...vc } });
        showToast('Klip video disalin.');
      }
    }
  }, [selectedTarget, showToast]);

  const handlePaste = useCallback(() => {
    if (!clipboardItem) {
      showToast('Clipboard kosong.');
      return;
    }
    const startAt = currentTimeRef.current;
    if (clipboardItem.kind === 'layer') {
      const dur = Math.max(0.5, clipboardItem.data.end - clipboardItem.data.start);
      const id = makeId('layer');
      updateEditor((prev) => ({
        ...prev,
        editorLayers: [...prev.editorLayers, { ...clipboardItem.data, id, start: startAt, end: startAt + dur }],
      }));
      setSelectedTarget({ type: 'layer', id });
      showToast('Layer ditempel pada playhead.');
    } else if (clipboardItem.kind === 'audio') {
      const dur = Math.max(0.5, clipboardItem.data.end - clipboardItem.data.start);
      const id = makeId('aclip');
      updateEditor((prev) => ({
        ...prev,
        audioClips: [...prev.audioClips, { ...clipboardItem.data, id, start: startAt, end: startAt + dur }],
      }));
      setSelectedTarget({ type: 'audio', id });
      showToast('Klip audio ditempel pada playhead.');
    } else if (clipboardItem.kind === 'video') {
      const id = makeId('clip');
      updateEditor((prev) => ({
        ...prev,
        clips: [...prev.clips, { ...clipboardItem.data, id, timelineStart: startAt }],
      }));
      setSelectedTarget({ type: 'video', id });
      showToast('Klip video ditempel pada playhead.');
    }
  }, [clipboardItem, showToast, updateEditor]);

  const handleMoveVideoClip = useCallback(
    (id: string, newStart: number, newTrack: string) => {
      updateEditor((prev) => {
        const target = prev.clips.find((c) => c.id === id);
        if (!target) return prev;
        const delta = Math.max(0, newStart) - target.timelineStart;
        const nextClips = prev.clips.map((c) => {
          if (c.id !== id) return c;
          const trackChanged = c.track !== newTrack;
          return {
            ...c,
            timelineStart: Math.max(0, newStart),
            track: newTrack,
            ...(trackChanged && !c.layoutCustomized ? defaultVideoLayout(newTrack) : {}),
          };
        });
        // Optional ripple/magnet on main video track
        if (prev.mainTrackMagnetEnabled && newTrack === 'video') {
          const mainSorted = nextClips
            .filter((c) => c.track === 'video')
            .sort((a, b) => a.timelineStart - b.timelineStart);
          let cursor = 0;
          const packed = new Map<string, number>();
          mainSorted.forEach((c) => {
            packed.set(c.id, cursor);
            cursor += videoClipDuration(c);
          });
          nextClips.forEach((c, i) => {
            const p = packed.get(c.id);
            if (p !== undefined) nextClips[i] = { ...c, timelineStart: p };
          });
        }

        // Optional linkage: move overlays that fell within original clip span
        let nextLayers = prev.editorLayers;
        if (prev.clipLinkageEnabled && Math.abs(delta) > 0.01 && target.track === 'video') {
          const origStart = target.timelineStart;
          const origEnd = videoClipEnd(target);
          nextLayers = prev.editorLayers.map((l) =>
            l.start >= origStart - 0.05 && l.end <= origEnd + 0.05
              ? { ...l, start: Math.max(0, l.start + delta), end: Math.max(0.2, l.end + delta) }
              : l,
          );
        }

        return { ...prev, clips: nextClips, editorLayers: nextLayers };
      });
    },
    [updateEditor],
  );

  const handleTrimVideoClip = useCallback(
    (id: string, edge: 'left' | 'right', deltaSec: number) => {
      updateEditor((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === id ? trimVideoClipEdge(c, edge, deltaSec) : c)),
      }));
    },
    [updateEditor],
  );

  const handleMoveLayerOrAudio = useCallback(
    (kind: 'layer' | 'audio', id: string, newStart: number, newTrack: string) => {
      updateEditor((prev) => {
        if (kind === 'layer') {
          return {
            ...prev,
            editorLayers: prev.editorLayers.map((l) => {
              if (l.id !== id) return l;
              const dur = Math.max(0.2, l.end - l.start);
              const start = Math.max(0, newStart);
              return { ...l, start, end: start + dur, track: newTrack || l.track };
            }),
          };
        }
        return {
          ...prev,
          audioClips: prev.audioClips.map((a) => {
            if (a.id !== id) return a;
            const dur = Math.max(0.2, a.end - a.start);
            const start = Math.max(0, newStart);
            const track: 'audio' | 'audio2' = newTrack === 'audio2' ? 'audio2' : 'audio';
            return { ...a, start, end: start + dur, track };
          }),
        };
      });
    },
    [updateEditor],
  );

  const handleTrimLayerOrAudio = useCallback(
    (kind: 'layer' | 'audio', id: string, edge: 'left' | 'right', deltaSec: number) => {
      updateEditor((prev) => {
        if (kind === 'layer') {
          return {
            ...prev,
            editorLayers: prev.editorLayers.map((l) =>
              l.id === id ? trimSimpleItemEdge(l, edge, deltaSec) : l,
            ),
          };
        }
        return {
          ...prev,
          audioClips: prev.audioClips.map((a) => {
            if (a.id !== id) return a;
            const trimmed = trimSimpleItemEdge(a, edge, deltaSec);
            const startShift = trimmed.start - a.start;
            return { ...trimmed, sourceStart: Math.max(0, (a.sourceStart || 0) + startShift) };
          }),
        };
      });
    },
    [updateEditor],
  );

  // --- Audio Basic & Loudness Normalization ---
  const handleUpdateAudioBasic = useCallback(
    (patch: { volumeDb?: number; fadeIn?: number; fadeOut?: number }, commit = true) => {
      if (selectedTarget?.type === 'audio') {
        updateEditor(
          (prev) => ({
            ...prev,
            audioClips: prev.audioClips.map((a) =>
              a.id === selectedTarget.id ? { ...a, ...patch } : a,
            ),
          }),
          commit,
        );
      } else if (selectedTarget?.type === 'video') {
        updateEditor(
          (prev) => ({
            ...prev,
            clips: prev.clips.map((c) => (c.id === selectedTarget.id ? { ...c, ...patch } : c)),
          }),
          commit,
        );
      }
    },
    [selectedTarget, updateEditor],
  );

  const handleToggleAudioNormalize = useCallback(
    async (checked: boolean) => {
      if (!selectedTarget || (selectedTarget.type !== 'audio' && selectedTarget.type !== 'video')) {
        showToast('Pilih klip audio atau video terlebih dahulu.');
        return;
      }
      if (!checked) {
        updateEditor((prev) => {
          if (selectedTarget.type === 'audio') {
            return {
              ...prev,
              audioClips: prev.audioClips.map((a) =>
                a.id === selectedTarget.id
                  ? { ...a, normalizeLoudness: false, normalizationGainDb: 0 }
                  : a,
              ),
            };
          }
          return {
            ...prev,
            clips: prev.clips.map((c) =>
              c.id === selectedTarget.id
                ? { ...c, normalizeLoudness: false, normalizationGainDb: 0 }
                : c,
            ),
          };
        });
        setNormalizeStatusText('Normalisasi loudness dimatikan.');
        return;
      }

      const mediaId =
        selectedTarget.type === 'audio'
          ? editorRef.current.audioClips.find((a) => a.id === selectedTarget.id)?.mediaId
          : editorRef.current.clips.find((c) => c.id === selectedTarget.id)?.mediaId;
      const item = mediaItemsRef.current.find((m) => m.id === mediaId);
      if (!item) {
        showToast('Media sumber tidak ditemukan.');
        return;
      }
      setNormalizeStatusText('Menganalisis loudness BS.1770...');
      try {
        const res = await estimateNormalizationGainDb(item, -23);
        updateEditor((prev) => {
          if (selectedTarget.type === 'audio') {
            return {
              ...prev,
              audioClips: prev.audioClips.map((a) =>
                a.id === selectedTarget.id
                  ? { ...a, normalizeLoudness: true, normalizationGainDb: res.gainDb }
                  : a,
              ),
            };
          }
          return {
            ...prev,
            clips: prev.clips.map((c) =>
              c.id === selectedTarget.id
                ? { ...c, normalizeLoudness: true, normalizationGainDb: res.gainDb }
                : c,
            ),
          };
        });
        const sign = res.gainDb >= 0 ? '+' : '';
        setNormalizeStatusText(
          `Terukur ${res.measuredLufs.toFixed(1)} LUFS · Penyesuaian ${sign}${res.gainDb.toFixed(1)} dB`,
        );
      } catch (err) {
        setNormalizeStatusText(err instanceof Error ? err.message : 'Gagal menganalisis loudness.');
      }
    },
    [selectedTarget, showToast, updateEditor],
  );

  // --- Transitions ---
  const handleApplyTransition = useCallback(() => {
    const mainClips = editorRef.current.clips.filter((c) => c.track === 'video');
    if (mainClips.length < 2) {
      showToast('Tambahkan minimal 2 klip video di Video Track 1 untuk memasang transisi.');
      return;
    }
    const boundaryCount = mainClips.length - 1;
    updateEditor((prev) => {
      const next: (ClipTransition | null)[] = Array.from({ length: boundaryCount }, () => ({
        type: selectedTransitionType,
        duration: transitionDurationMs,
      }));
      return { ...prev, clipTransitions: next };
    });
    showToast(`Transisi "${selectedTransitionType}" (${transitionDurationMs} ms) diterapkan.`);
  }, [selectedTransitionType, transitionDurationMs, showToast, updateEditor]);

  const handleRemoveTransition = useCallback(
    (boundaryIndex: number) => {
      updateEditor((prev) => {
        const next = [...prev.clipTransitions];
        if (boundaryIndex >= 0 && boundaryIndex < next.length) {
          next[boundaryIndex] = null;
        }
        return { ...prev, clipTransitions: next };
      });
      showToast('Transisi dihapus.');
    },
    [showToast, updateEditor],
  );

  // --- AI Auto Tracking (graceful dynamic MediaPipe loader) ---
  const handleStartTracking = useCallback(async () => {
    if (trackingBusy) return;
    const videoEl = videoRef.current;
    if (!videoEl || previewMode === 'empty') {
      setTrackingStatus({
        message: 'Tambahkan video ke timeline sebelum memulai AI Tracking.',
        state: 'error',
      });
      return;
    }

    setTrackingBusy(true);
    setTrackingOn(true);
    setTrackingStatus({ message: 'Memuat model MediaPipe AI Tracking...', state: 'info' });

    try {
      const mpUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
      const vision = await Promise.race([
        import(/* @vite-ignore */ mpUrl),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Timeout memuat CDN MediaPipe')), 8000)),
      ]);
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
      );
      const detector = await vision.ObjectDetector.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite',
        },
        scoreThreshold: 0.35,
        runningMode: 'IMAGE',
      });

      if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
        const result = detector.detect(videoEl);
        const target = editorRef.current.trackingTarget;
        const hit =
          result.detections?.find((d: { categories?: Array<{ categoryName?: string }> }) => {
            if (target === 'all') return true;
            const cat = (d.categories?.[0]?.categoryName || '').toLowerCase();
            return target === 'person' ? cat === 'person' : true;
          }) || result.detections?.[0];

        if (hit?.boundingBox) {
          const cx = (hit.boundingBox.originX + hit.boundingBox.width / 2) / videoEl.videoWidth;
          const cy = (hit.boundingBox.originY + hit.boundingBox.height / 2) / videoEl.videoHeight;
          const smoothFactor = Math.max(0.2, Math.min(1, editorRef.current.smooth / 100));
          const nextPosX = Math.round(50 + (cx - 0.5) * 60 * smoothFactor);
          const nextPosY = Math.round(50 + (cy - 0.5) * 60 * smoothFactor);
          updateEditor((prev) => ({
            ...prev,
            posX: Math.max(0, Math.min(100, nextPosX)),
            posY: Math.max(0, Math.min(100, nextPosY)),
            zoom: Math.max(115, prev.zoom),
          }));
          setTrackingStatus({
            message: `Subjek terdeteksi (${hit.categories?.[0]?.categoryName || 'objek'}) · Reframe otomatis aktif.`,
            state: 'success',
          });
        } else {
          setTrackingStatus({
            message: 'AI Tracking aktif. Tidak ada subjek dominan di frame ini — gunakan koreksi manual.',
            state: 'info',
          });
        }
      } else {
        setTrackingStatus({
          message: 'Model AI siap. Putar atau seek video untuk melacak subjek.',
          state: 'success',
        });
      }
      detector.close?.();
    } catch {
      setTrackingStatus({
        message: 'Mode Reframe Cerdas lokal aktif (offline/CDN terbatas). Geser Posisi & Zoom secara manual.',
        state: 'info',
      });
    } finally {
      setTrackingBusy(false);
    }
  }, [previewMode, trackingBusy, updateEditor]);

  // --- Save / Load / Delete Projects ---
  const buildCurrentProjectRecord = useCallback((): SavedProjectRecord => {
    return {
      id: projectId || `local-${Date.now()}`,
      name: projectName.trim() || 'Project Tanpa Judul',
      source: 'local',
      updatedAt: new Date().toISOString(),
      state: cloneSnapshot(editorRef.current),
      media: mediaItemsRef.current.map((m) => ({
        id: m.id,
        name: m.name,
        type: m.type,
        icon: m.icon,
        folder: m.folder || null,
        size: m.size,
        driveFileId: m.driveFileId || null,
        driveWebViewLink: m.driveWebViewLink || null,
        driveMimeType: m.driveMimeType || null,
        driveUploadedAt: m.driveUploadedAt || null,
      })),
    };
  }, [projectId, projectName]);

  const handleSaveProject = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setSaveStatus('Menyimpan...');
    try {
      const record = buildCurrentProjectRecord();
      const savedLocal = saveLocalProject(record);
      setProjectId(savedLocal.id);
      setProjects((prev) => {
        const rest = prev.filter((p) => p.id !== savedLocal.id);
        return [savedLocal, ...rest];
      });
      setSaveStatus('Tersimpan di PC');
      showToast(`Project "${savedLocal.name}" tersimpan lokal di PC.`);

      // Non-blocking background cloud sync
      saveCloudProject(savedLocal)
        .then((cloudId) => {
          if (cloudId) {
            setSaveStatus('Tersimpan · Lokal & Cloud');
          }
        })
        .catch(() => {
          // Local copy already safely saved
        });
    } finally {
      setSaving(false);
    }
  }, [buildCurrentProjectRecord, saving, showToast]);

  const handleOpenProject = useCallback(
    (proj: SavedProjectRecord) => {
      setIsPlaying(false);
      setProjectId(proj.id);
      setProjectName(proj.name || 'Project Studio');
      setEditor(normalizeSnapshot(proj.state));
      setUndoStack([]);
      setRedoStack([]);
      setSelectedTarget(null);
      setCurrentTime(0);

      // Re-attach existing live media items if matching IDs exist, otherwise mark metadata as offline until re-imported
      const restoredMedia: MediaItem[] = (proj.media || []).map((m) => {
        const existing = mediaItemsRef.current.find((cur) => cur.id === m.id && !cur.offline);
        if (existing) return existing;
        return {
          ...m,
          offline: true,
        };
      });
      setMediaItems(restoredMedia);
      setSaveStatus(proj.source === 'cloud' ? 'Dimuat dari Cloud' : 'Dimuat dari PC');
      setActiveView('editor');
      showToast(`Project "${proj.name}" dibuka.`);
    },
    [showToast],
  );

  const handleCreateNewProject = useCallback(
    (name: string) => {
      setNewProjectModalOpen(false);
      setIsPlaying(false);
      setProjectId(null);
      setProjectName(name);
      setEditor(createInitialSnapshot());
      setUndoStack([]);
      setRedoStack([]);
      setMediaItems([]);
      setSelectedTarget(null);
      setCurrentTime(0);
      setSaveStatus('Project baru');
      setActiveView('editor');
      showToast(`Project baru "${name}" dibuat.`);
    },
    [showToast],
  );

  const handleDeleteProject = useCallback(
    (proj: SavedProjectRecord) => {
      setConfirmState({
        open: true,
        title: 'Hapus Project',
        message: `Hapus project "${proj.name}" dari daftar? Tindakan ini tidak dapat dibatalkan.`,
        confirmLabel: 'Hapus',
        danger: true,
        onConfirm: () => {
          setConfirmState((s) => ({ ...s, open: false }));
          deleteLocalProject(proj.id);
          if (proj.source === 'cloud') {
            deleteCloudProject(proj.id).catch(() => {});
          }
          setProjects((prev) => prev.filter((p) => p.id !== proj.id));
          showToast(`Project "${proj.name}" dihapus.`);
        },
      });
    },
    [showToast],
  );

  const handleImportJsonFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<SavedProjectRecord>;
        if (!parsed || typeof parsed !== 'object' || !parsed.state) {
          throw new Error('Format file JSON project tidak valid.');
        }
        const imported: SavedProjectRecord = {
          id: `local-${Date.now()}`,
          name: parsed.name || file.name.replace(/\.json$/i, ''),
          source: 'local',
          updatedAt: new Date().toISOString(),
          state: normalizeSnapshot(parsed.state),
          media: Array.isArray(parsed.media) ? parsed.media : [],
        };
        const saved = saveLocalProject(imported);
        setProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
        handleOpenProject(saved);
      } catch (err) {
        showToast(`Gagal impor JSON: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [handleOpenProject, showToast],
  );

  // --- Export Video ---
  const handleStartExport = useCallback(async () => {
    if (exporting) return;
    setIsPlaying(false);
    setExporting(true);
    setExportProgress(0);
    setExportStatusMessage('Menyiapkan pipeline render video...');
    const ctrl = new AbortController();
    exportAbortRef.current = ctrl;

    try {
      const refHeight = canvasWrapRef.current?.clientHeight || 540;
      const result = await exportTimelineVideo({
        projectName,
        settings: exportSettings,
        ratio: editor.ratio,
        posX: editor.posX,
        posY: editor.posY,
        zoom: editor.zoom,
        camera: editor.camera,
        filterId: editor.filterId,
        effectId: editor.effectId,
        colorAdjustments: editor.colorAdjustments,
        showPreviewLayers: editor.showPreviewLayers,
        audioVolume: editor.audioVolume,
        clips: editor.clips,
        layers: editor.editorLayers,
        audioClips: editor.audioClips,
        clipTransitions: editor.clipTransitions,
        mediaItems,
        videoTrackOrder: editor.videoTrackIds,
        overlayTrackOrder: editor.overlayTrackIds,
        refPreviewHeight: refHeight,
        signal: ctrl.signal,
        onProgress: (pct, msg) => {
          setExportProgress(pct);
          setExportStatusMessage(msg);
        },
      });
      setExportProgress(100);
      setExportStatusMessage(`Selesai! File "${result.filename}" diunduh.`);
      showToast(`Ekspor selesai: ${result.filename}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExportStatusMessage('Ekspor dibatalkan oleh pengguna.');
        showToast('Ekspor dibatalkan.');
      } else {
        setExportStatusMessage(`Gagal ekspor: ${msg}`);
        showToast(`Ekspor gagal: ${msg}`);
      }
    } finally {
      setExporting(false);
      exportAbortRef.current = null;
    }
  }, [editor, exportSettings, exporting, mediaItems, projectName, showToast]);

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  // --- Auto-Split Add Parts to Timeline ---
  const handleAddAutoSplitParts = useCallback(
    (mediaId: string, parts: AutoSplitPart[]) => {
      const item = mediaItemsRef.current.find((m) => m.id === mediaId);
      if (!item || !parts.length) return;
      updateEditor((prev) => {
        let cursor = prev.clips
          .filter((c) => c.track === 'video')
          .reduce((m, c) => Math.max(m, videoClipEnd(c)), 0);
        const added: VideoClip[] = parts.map((p) => {
          const clip: VideoClip = {
            id: makeId('clip'),
            mediaId,
            start: p.start,
            end: p.end,
            sourceDuration: item.metadata?.duration || p.end,
            timelineStart: cursor,
            track: 'video',
            ...defaultVideoLayout('video'),
            playbackRate: 1,
            opacity: 100,
            volumeDb: 0,
            fadeIn: 0,
            fadeOut: 0,
          };
          cursor += p.duration;
          return clip;
        });
        return { ...prev, clips: [...prev.clips, ...added] };
      });
      setAutoSplitOpen(false);
      showToast(`${parts.length} bagian potongan ditambahkan ke timeline.`);
    },
    [showToast, updateEditor],
  );

  // --- Global Keyboard Shortcuts ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== 'editor') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? -fps : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? fps : 1);
      } else if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleSplit();
      } else if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePaste();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicate();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveProject();
      } else if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setExportModalOpen(true);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedTarget) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeView,
    fps,
    handleCopy,
    handleDeleteSelected,
    handleDuplicate,
    handlePaste,
    handleRedo,
    handleSaveProject,
    handleSplit,
    handleStepFrame,
    handleTogglePlay,
    handleUndo,
    selectedTarget,
  ]);

  // --- Hidden quick upload input for Preview empty state ---
  const quickUploadRef = useRef<HTMLInputElement>(null);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#151619] text-[#f3f4f6]">
      <input
        ref={quickUploadRef}
        type="file"
        multiple
        accept="video/*,audio/*,image/*"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) importFilesList(files);
          e.target.value = '';
        }}
      />

      <TopBar
        activeView={activeView}
        projectName={projectName}
        saveStatus={saveStatus}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        saving={saving}
        exporting={exporting}
        onGoHome={() => {
          setIsPlaying(false);
          setActiveView('home');
        }}
        onGoEditor={() => setActiveView('editor')}
        onRenameProject={(name) => {
          setProjectName(name);
          setSaveStatus('Diubah (belum disimpan)');
        }}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSaveProject={handleSaveProject}
        onOpenExport={() => {
          setIsPlaying(false);
          setExportModalOpen(true);
        }}
      />

      {activeView === 'home' ? (
        <HomeView
          projects={projects}
          cloudStatus={cloudStatus}
          loadingDemo={loadingDemo}
          onCreateNew={() => setNewProjectModalOpen(true)}
          onLoadDemo={handleLoadDemoProject}
          onOpenProject={handleOpenProject}
          onDeleteProject={handleDeleteProject}
          onImportJsonFile={handleImportJsonFile}
        />
      ) : (
        <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Upper 3-column Studio Workspace */}
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <LeftToolPanel
              activeTool={activeTool}
              onSelectTool={setActiveTool}
              mediaItems={mediaItems}
              mediaCategory={mediaCategory}
              searchQuery={searchQuery}
              selectedMediaIds={selectedMediaIds}
              previewMediaId={previewMediaId}
              exporting={exporting}
              onSetMediaCategory={setMediaCategory}
              onSetSearchQuery={setSearchQuery}
              onImportFiles={(files) => importFilesList(files)}
              onGenerateDemoClip={handleGenerateDemoClip}
              generatingDemo={generatingDemoClip}
              onPreviewMedia={(item) => {
                setPreviewMediaId(item.id);
                if (item.type.startsWith('video/')) {
                  showToast(`Pratinjau: ${item.name}`);
                }
              }}
              onToggleMediaSelect={(id) => {
                setSelectedMediaIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                });
              }}
              onAddMediaToTimeline={(id) => addMediaToTimelineAt(id)}
              onDeleteMediaIds={(ids) => {
                const idSet = new Set(ids);
                setMediaItems((prev) => prev.filter((m) => !idSet.has(m.id)));
                setSelectedMediaIds((prev) => {
                  const next = new Set(prev);
                  ids.forEach((id) => next.delete(id));
                  return next;
                });
                showToast(`${ids.length} media dihapus dari pustaka.`);
              }}
              onDragStartMedia={() => {}}
              editorLayers={editor.editorLayers}
              selectedLayerId={selectedTarget?.type === 'layer' ? selectedTarget.id : null}
              onAddTextLayer={(payload) => {
                const id = makeId('layer');
                const start = currentTimeRef.current;
                updateEditor((prev) => ({
                  ...prev,
                  editorLayers: [
                    ...prev.editorLayers,
                    {
                      id,
                      type: 'text',
                      track: 'text',
                      name: payload.text.slice(0, 28) || 'Teks',
                      text: payload.text,
                      preset: payload.preset,
                      fontSize: payload.fontSize,
                      color: payload.color,
                      bold: payload.bold,
                      align: payload.align,
                      start,
                      end: start + 4,
                      x: 50,
                      y: payload.preset === 'lower-third' ? 82 : payload.preset === 'subtitle' ? 86 : 30,
                      opacity: 100,
                    },
                  ],
                }));
                setSelectedTarget({ type: 'layer', id });
                setInspectorTab('text');
                showToast('Layer teks ditambahkan.');
              }}
              onUpdateTextLayer={(payload) => {
                if (selectedTarget?.type !== 'layer') return;
                updateEditor((prev) => ({
                  ...prev,
                  editorLayers: prev.editorLayers.map((l) =>
                    l.id === selectedTarget.id
                      ? { ...l, ...payload, name: payload.text.slice(0, 28) || l.name }
                      : l,
                  ),
                }));
              }}
              onSelectLayer={(id) => {
                setSelectedTarget({ type: 'layer', id });
                const layer = editor.editorLayers.find((l) => l.id === id);
                if (layer?.type === 'text') setInspectorTab('text');
              }}
              onDeleteSelectedLayer={() => {
                if (selectedTarget?.type === 'layer') handleDeleteById(selectedTarget.id);
              }}
              onImportOverlayImages={(files) => importFilesList(files, 'overlay-image')}
              filterId={editor.filterId}
              effectId={editor.effectId}
              onSetFilter={(f: FilterPresetId) => {
                updateEditor((prev) => ({ ...prev, filterId: f }));
              }}
              onSetEffect={(e: EffectPresetId) => {
                updateEditor((prev) => ({ ...prev, effectId: e }));
              }}
              onResetLook={() => {
                updateEditor((prev) => ({
                  ...prev,
                  filterId: 'none',
                  effectId: 'none',
                  colorAdjustments: { brightness: 100, contrast: 100, saturate: 100 },
                }));
                showToast('Filter & efek direset.');
              }}
              audioVolume={editor.audioVolume}
              audioClips={editor.audioClips}
              selectedAudioClipId={selectedTarget?.type === 'audio' ? selectedTarget.id : null}
              selectedVideoClip={selectedVideoClip}
              normalizeStatusText={normalizeStatusText}
              onSetAudioVolume={(v) => updateEditor((prev) => ({ ...prev, audioVolume: v }), false)}
              onImportAudioFiles={(files) => importFilesList(files, 'audio')}
              onAddAudioToTimeline={(item) => addMediaToTimelineAt(item.id, 'audio')}
              onSelectAudioClip={(id) => {
                setSelectedTarget({ type: 'audio', id });
                setInspectorTab('audio');
              }}
              onDeleteSelectedAudioClip={() => {
                if (selectedTarget?.type === 'audio') handleDeleteById(selectedTarget.id);
              }}
              onUpdateAudioBasic={(patch) => handleUpdateAudioBasic(patch, true)}
              onToggleAudioNormalize={handleToggleAudioNormalize}
              selectedTransitionType={selectedTransitionType}
              transitionDurationMs={transitionDurationMs}
              clipTransitions={editor.clipTransitions}
              clipCount={editor.clips.filter((c) => c.track === 'video').length}
              onSetSelectedTransitionType={setSelectedTransitionType}
              onSetTransitionDurationMs={setTransitionDurationMs}
              onApplyTransition={handleApplyTransition}
              onRemoveTransition={handleRemoveTransition}
              onAddShapeLayer={(shape: ShapeTypeId, color: string, opacity: number) => {
                const id = makeId('layer');
                const start = currentTimeRef.current;
                updateEditor((prev) => ({
                  ...prev,
                  editorLayers: [
                    ...prev.editorLayers,
                    {
                      id,
                      type: 'shape',
                      track: prev.overlayTrackIds[0] || 'overlay',
                      name: `Bentuk ${shape}`,
                      shape,
                      color,
                      opacity,
                      start,
                      end: start + 4,
                      x: 50,
                      y: 50,
                      width: shape === 'line' ? 35 : 22,
                      height: shape === 'line' ? 4 : 18,
                    },
                  ],
                }));
                setSelectedTarget({ type: 'layer', id });
                showToast(`Elemen "${shape}" ditambahkan.`);
              }}
              ratio={editor.ratio}
              showTimelineGrid={editor.showTimelineGrid}
              showPreviewLayers={editor.showPreviewLayers}
              driveStatus={driveStatus}
              onChangeRatio={(r: AspectRatioValue) => updateEditor((prev) => ({ ...prev, ratio: r }))}
              onToggleTimelineGrid={() =>
                updateEditor((prev) => ({ ...prev, showTimelineGrid: !prev.showTimelineGrid }))
              }
              onTogglePreviewLayers={() =>
                updateEditor((prev) => ({ ...prev, showPreviewLayers: !prev.showPreviewLayers }))
              }
              onOpenDriveConfig={() => setDriveConfigOpen(true)}
              onSaveProjectJson={() => {
                const rec = buildCurrentProjectRecord();
                downloadProjectJson(rec);
                showToast('Backup JSON project diunduh.');
              }}
            />

            <PreviewPanel
              videoRef={videoRef}
              overlayVideoRefs={overlayVideoRefs}
              canvasWrapRef={canvasWrapRef}
              previewMode={previewMode}
              isPlaying={isPlaying}
              currentTime={currentTime}
              totalDuration={totalDuration}
              fps={fps}
              ratio={editor.ratio}
              posX={editor.posX}
              posY={editor.posY}
              zoom={editor.zoom}
              cssFilter={cssFilter}
              trackingOn={trackingOn}
              showPreviewLayers={editor.showPreviewLayers}
              activeOverlayClips={activeOverlayClips}
              activeBaseClip={activeBaseClip}
              activeTransition={activeTransition}
              editorLayers={editor.editorLayers}
              overlayTrackOrder={editor.overlayTrackIds}
              mediaItems={mediaItems}
              selectedLayerId={selectedTarget?.type === 'layer' ? selectedTarget.id : null}
              selectedVideoClipId={selectedTarget?.type === 'video' ? selectedTarget.id : null}
              previewQuality={previewQuality}
              previewFitMode={previewFitMode}
              onTogglePlay={handleTogglePlay}
              onStepFrame={handleStepFrame}
              onChangeRatio={(r) => updateEditor((prev) => ({ ...prev, ratio: r }))}
              onChangeQuality={(q) => {
                setPreviewQuality(q);
                showToast(`Kualitas pratinjau: ${q}`);
              }}
              onToggleFitMode={() => setPreviewFitMode((m) => (m === 'fit' ? 'fill' : 'fit'))}
              onSelectLayer={(id) => {
                setSelectedTarget({ type: 'layer', id });
                const layer = editor.editorLayers.find((l) => l.id === id);
                if (layer?.type === 'text') setInspectorTab('text');
              }}
              onTransformLayer={(id, patch, commit) => {
                updateEditor(
                  (prev) => ({
                    ...prev,
                    editorLayers: prev.editorLayers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
                  }),
                  commit,
                );
              }}
              onTransformVideoClip={(id, patch, commit) => {
                updateEditor(
                  (prev) => ({
                    ...prev,
                    clips: prev.clips.map((c) =>
                      c.id === id ? { ...c, ...patch, layoutCustomized: true } : c,
                    ),
                  }),
                  commit,
                );
              }}
              onOpenUpload={() => quickUploadRef.current?.click()}
              onLoadDemoQuick={handleLoadDemoProject}
            />

            <InspectorPanel
              activeTab={inspectorTab}
              onSelectTab={setInspectorTab}
              ratio={editor.ratio}
              stabil={editor.stabil}
              speed={editor.speed}
              camera={editor.camera}
              trackingTarget={editor.trackingTarget}
              trackingMode={editor.trackingMode}
              smooth={editor.smooth}
              manualCorrection={editor.manualCorrection}
              trackingOn={trackingOn}
              trackingStatus={trackingStatus}
              trackingBusy={trackingBusy}
              posX={editor.posX}
              posY={editor.posY}
              zoom={editor.zoom}
              onChangeRatio={(r) => updateEditor((prev) => ({ ...prev, ratio: r }))}
              onChangeReframe={(patch) => updateEditor((prev) => ({ ...prev, ...patch }), false)}
              onToggleTracking={() => {
                setTrackingOn((on) => {
                  const next = !on;
                  setTrackingStatus({
                    message: next ? 'Overlay AI Tracking aktif.' : 'AI Tracking dinonaktifkan.',
                    state: 'info',
                  });
                  return next;
                });
              }}
              onStartTracking={handleStartTracking}
              selectedVideoClip={selectedVideoClip}
              mediaItems={mediaItems}
              onUpdateVideoClip={(patch, commit = true) => {
                if (selectedTarget?.type !== 'video') return;
                updateEditor(
                  (prev) => ({
                    ...prev,
                    clips: prev.clips.map((c) => (c.id === selectedTarget.id ? { ...c, ...patch } : c)),
                  }),
                  commit,
                );
              }}
              onFitVideoLayer={() => {
                if (selectedTarget?.type !== 'video') return;
                updateEditor((prev) => ({
                  ...prev,
                  clips: prev.clips.map((c) =>
                    c.id === selectedTarget.id
                      ? { ...c, layoutX: 50, layoutY: 50, layoutWidth: 100, layoutHeight: 100, layoutCustomized: false }
                      : c,
                  ),
                }));
              }}
              onMakeVideoOverlay={() => {
                if (selectedTarget?.type !== 'video') return;
                updateEditor((prev) => {
                  const nextTrack = prev.videoTrackIds.includes('video2') ? 'video2' : 'video2';
                  const tracks = prev.videoTrackIds.includes(nextTrack)
                    ? prev.videoTrackIds
                    : [...prev.videoTrackIds, nextTrack];
                  return {
                    ...prev,
                    videoTrackIds: tracks,
                    clips: prev.clips.map((c) =>
                      c.id === selectedTarget.id
                        ? { ...c, track: nextTrack, ...defaultVideoLayout(nextTrack), layoutCustomized: true }
                        : c,
                    ),
                  };
                });
                showToast('Klip dipindahkan menjadi PiP Overlay.');
              }}
              selectedAudioClip={selectedAudioClip}
              audioVolume={editor.audioVolume}
              previewMuted={editor.previewAudioMuted}
              normalizeStatusText={normalizeStatusText}
              onSetAudioVolume={(v) => updateEditor((prev) => ({ ...prev, audioVolume: v }), false)}
              onTogglePreviewMuted={() =>
                updateEditor((prev) => ({ ...prev, previewAudioMuted: !prev.previewAudioMuted }))
              }
              onUpdateAudioBasic={handleUpdateAudioBasic}
              onToggleAudioNormalize={handleToggleAudioNormalize}
              selectedLayer={selectedLayer}
              onUpdateSelectedLayer={(patch, commit = true) => {
                if (selectedTarget?.type !== 'layer') return;
                updateEditor(
                  (prev) => ({
                    ...prev,
                    editorLayers: prev.editorLayers.map((l) =>
                      l.id === selectedTarget.id ? { ...l, ...patch } : l,
                    ),
                  }),
                  commit,
                );
              }}
              onDeleteSelectedLayer={() => {
                if (selectedTarget?.type === 'layer') handleDeleteById(selectedTarget.id);
              }}
              filterId={editor.filterId}
              effectId={editor.effectId}
              colorAdjustments={editor.colorAdjustments}
              onSetFilter={(f) => updateEditor((prev) => ({ ...prev, filterId: f }))}
              onSetEffect={(e) => updateEditor((prev) => ({ ...prev, effectId: e }))}
              onSetColorAdjustments={(patch: Partial<ColorAdjustments>, commit = false) =>
                updateEditor(
                  (prev) => ({
                    ...prev,
                    colorAdjustments: { ...prev.colorAdjustments, ...patch },
                  }),
                  commit,
                )
              }
              onResetLook={() => {
                updateEditor((prev) => ({
                  ...prev,
                  filterId: 'none',
                  effectId: 'none',
                  colorAdjustments: { brightness: 100, contrast: 100, saturate: 100 },
                }));
              }}
              selectedTransitionType={selectedTransitionType}
              transitionDurationMs={transitionDurationMs}
              clipTransitions={editor.clipTransitions}
              clipCount={editor.clips.filter((c) => c.track === 'video').length}
              onSetSelectedTransitionType={setSelectedTransitionType}
              onSetTransitionDurationMs={setTransitionDurationMs}
              onApplyTransition={handleApplyTransition}
              onRemoveTransition={handleRemoveTransition}
            />
          </div>

          {/* Bottom Multi-Track Timeline */}
          <TimelinePanel
            projectName={projectName}
            fps={fps}
            currentTime={currentTime}
            totalDuration={totalDuration}
            timelineZoom={timelineZoom}
            showTimelineGrid={editor.showTimelineGrid}
            clips={editor.clips}
            editorLayers={editor.editorLayers}
            audioClips={editor.audioClips}
            clipTransitions={editor.clipTransitions}
            mediaItems={mediaItems}
            videoTrackOrder={editor.videoTrackIds}
            overlayTrackOrder={editor.overlayTrackIds}
            visibleEmptyTrackIds={editor.visibleEmptyTrackIds}
            selectedTarget={selectedTarget}
            hasClipboard={Boolean(clipboardItem)}
            mainTrackMagnetEnabled={editor.mainTrackMagnetEnabled}
            timelineSnapEnabled={editor.timelineSnapEnabled}
            clipLinkageEnabled={editor.clipLinkageEnabled}
            previewAudioMuted={editor.previewAudioMuted}
            targetTrackForAdd={targetTrackForAdd}
            exporting={exporting}
            onSeek={(t) => {
              setIsPlaying(false);
              handleSeek(t);
            }}
            onSetTimelineZoom={setTimelineZoom}
            onFitZoom={() => {
              const targetPxPerSec = 820 / Math.max(2, totalDuration || 10);
              const fitted = Math.max(-40, Math.min(230, Math.round(Math.log10(Math.max(0.5, targetPxPerSec)) * 100)));
              setTimelineZoom(fitted);
            }}
            onSelectTarget={(target) => {
              setSelectedTarget(target);
              if (target?.type === 'video') setInspectorTab('video');
              else if (target?.type === 'audio') setInspectorTab('audio');
              else if (target?.type === 'layer') {
                const layer = editor.editorLayers.find((l) => l.id === target.id);
                if (layer?.type === 'text') setInspectorTab('text');
              }
            }}
            onSplit={handleSplit}
            onCutBackward={() => handleCutDirection('backward')}
            onCutForward={() => handleCutDirection('forward')}
            onOpenAutoSplit={() => {
              setIsPlaying(false);
              setAutoSplitOpen(true);
            }}
            onDeleteSelected={handleDeleteSelected}
            onDeleteById={handleDeleteById}
            onDuplicate={handleDuplicate}
            onCopyLayer={handleCopy}
            onPasteLayer={handlePaste}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onToggleMagnet={() =>
              updateEditor((prev) => ({
                ...prev,
                mainTrackMagnetEnabled: !prev.mainTrackMagnetEnabled,
              }))
            }
            onToggleSnap={() =>
              updateEditor((prev) => ({
                ...prev,
                timelineSnapEnabled: !prev.timelineSnapEnabled,
              }))
            }
            onToggleLinkage={() =>
              updateEditor((prev) => ({
                ...prev,
                clipLinkageEnabled: !prev.clipLinkageEnabled,
              }))
            }
            onToggleMute={() =>
              updateEditor((prev) => ({
                ...prev,
                previewAudioMuted: !prev.previewAudioMuted,
              }))
            }
            onSetTargetTrackForAdd={setTargetTrackForAdd}
            onAddTrack={(type) => {
              updateEditor((prev) => {
                if (type === 'video') {
                  const nextNum = prev.videoTrackIds.length + 1;
                  const id = `video${nextNum}`;
                  return {
                    ...prev,
                    videoTrackIds: [...prev.videoTrackIds, id],
                    visibleEmptyTrackIds: [...prev.visibleEmptyTrackIds, id],
                  };
                }
                const nextNum = prev.overlayTrackIds.length + 1;
                const id = `overlay${nextNum}`;
                return {
                  ...prev,
                  overlayTrackIds: [...prev.overlayTrackIds, id],
                  visibleEmptyTrackIds: [...prev.visibleEmptyTrackIds, id],
                };
              });
              showToast(`Track ${type === 'video' ? 'Video' : 'Overlay'} baru ditambahkan.`);
            }}
            onDropMediaOnTrack={(mediaId, trackId, dropTime) =>
              addMediaToTimelineAt(mediaId, trackId, dropTime)
            }
            onMoveVideoClip={handleMoveVideoClip}
            onTrimVideoClip={handleTrimVideoClip}
            onMoveLayerOrAudio={handleMoveLayerOrAudio}
            onTrimLayerOrAudio={handleTrimLayerOrAudio}
          />
        </main>
      )}

      {/* Modals */}
      <ExportModal
        open={exportModalOpen}
        settings={exportSettings}
        exporting={exporting}
        progress={exportProgress}
        statusMessage={exportStatusMessage}
        onUpdateSettings={(patch) => setExportSettings((s) => ({ ...s, ...patch }))}
        onSelectPreset={(presetName, ratio) => {
          setExportSettings((s) => ({ ...s, preset: presetName }));
          updateEditor((prev) => ({ ...prev, ratio }));
        }}
        onStartExport={handleStartExport}
        onCancelExport={handleCancelExport}
        onClose={() => setExportModalOpen(false)}
      />

      <AutoSplitModal
        open={autoSplitOpen}
        mediaItems={mediaItems}
        ratio={editor.ratio}
        posX={editor.posX}
        posY={editor.posY}
        zoom={editor.zoom}
        camera={editor.camera}
        cssFilter={cssFilter}
        onChangeRatio={(r) => updateEditor((prev) => ({ ...prev, ratio: r }))}
        onAddPartsToTimeline={handleAddAutoSplitParts}
        onOpenImport={() => quickUploadRef.current?.click()}
        onToast={showToast}
        onClose={() => setAutoSplitOpen(false)}
      />

      <NewProjectModal
        open={newProjectModalOpen}
        onCreate={handleCreateNewProject}
        onClose={() => setNewProjectModalOpen(false)}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        danger={confirmState.danger}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />

      <DriveConfigModal
        open={driveConfigOpen}
        onSaved={(summary) => {
          setDriveStatus(summary);
          showToast(summary);
        }}
        onClose={() => setDriveConfigOpen(false)}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-[#23252b] border border-[#20c6a3]/60 text-xs text-[#f3f4f6] shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
