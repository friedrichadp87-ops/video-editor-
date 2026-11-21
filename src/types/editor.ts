export type AspectRatioValue = 'original' | '16:9' | '9:16' | '1:1' | '4:5' | '3:4';

export type SidebarTool =
  | 'media'
  | 'text'
  | 'overlay'
  | 'effects'
  | 'filters'
  | 'audio'
  | 'transition'
  | 'elements'
  | 'settings';

export type InspectorTab = 'video' | 'audio' | 'text' | 'effects' | 'transition';

export type MediaCategory = 'Semua' | 'Video' | 'Audio' | 'Gambar';

export type FilterPresetId = 'none' | 'bright' | 'warm' | 'vintage' | 'bw' | 'cool' | 'vivid';
export type EffectPresetId = 'none' | 'soft' | 'dream' | 'mono' | 'warm' | 'vintage';
export type TransitionType = 'fade' | 'flash' | 'zoom' | 'slide';
export type TrackingTarget = 'person' | 'face' | 'object' | 'all';
export type TextPresetId = 'title' | 'subtitle' | 'lower-third' | 'caption';
export type ShapeTypeId = 'rect' | 'circle' | 'line' | 'arrow';

export interface MediaMetadata {
  duration: number;
  width: number;
  height: number;
  thumb: string | null;
}

export interface MediaItem {
  id: string;
  name: string;
  type: string;
  size: number | string;
  icon: string;
  folder?: string | null;
  offline?: boolean;
  file?: File | Blob | null;
  url?: string | null;
  thumbnailDataUrl?: string | null;
  metadata?: MediaMetadata;
  audioDuration?: number;
  driveFileId?: string | null;
  driveWebViewLink?: string | null;
  driveMimeType?: string | null;
  driveUploadedAt?: string | null;
}

export interface VideoClip {
  id: string;
  mediaId: string;
  start: number;
  end: number;
  sourceDuration?: number;
  timelineStart: number;
  track: string;
  layoutX: number;
  layoutY: number;
  layoutWidth: number;
  layoutHeight: number;
  layoutCustomized?: boolean;
  playbackRate?: number;
  opacity?: number;
  volumeDb?: number;
  fadeIn?: number;
  fadeOut?: number;
  normalizeLoudness?: boolean;
  normalizationGainDb?: number;
}

export interface EditorLayer {
  id: string;
  type: 'text' | 'image' | 'shape';
  track: string;
  name: string;
  start: number;
  end: number;
  x: number;
  y: number;
  width?: number;
  height?: number;
  opacity?: number;
  // Text properties
  text?: string;
  preset?: TextPresetId;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  // Image properties
  mediaId?: string;
  // Shape properties
  shape?: ShapeTypeId;
}

export interface AudioClip {
  id: string;
  mediaId: string;
  start: number;
  end: number;
  sourceStart: number;
  sourceDuration?: number;
  track: 'audio' | 'audio2';
  volumeDb: number;
  fadeIn: number;
  fadeOut: number;
  normalizeLoudness: boolean;
  normalizationGainDb: number;
}

export interface ClipTransition {
  type: TransitionType;
  duration: number; // ms
}

export interface ColorAdjustments {
  brightness: number; // 50 - 150, default 100
  contrast: number; // 50 - 150, default 100
  saturate: number; // 0 - 200, default 100
}

export interface EditorStateSnapshot {
  ratio: AspectRatioValue;
  stabil: string;
  speed: string;
  camera: string;
  trackingMode: string;
  trackingTarget: TrackingTarget;
  smooth: number;
  manualCorrection: boolean;
  posX: number;
  posY: number;
  zoom: number;
  clips: VideoClip[];
  editorLayers: EditorLayer[];
  audioClips: AudioClip[];
  clipTransitions: (ClipTransition | null)[];
  videoTrackIds: string[];
  overlayTrackIds: string[];
  visibleEmptyTrackIds: string[];
  mainTrackMagnetEnabled: boolean;
  timelineSnapEnabled: boolean;
  clipLinkageEnabled: boolean;
  previewAudioMuted: boolean;
  filterId: FilterPresetId;
  effectId: EffectPresetId;
  colorAdjustments: ColorAdjustments;
  showPreviewLayers: boolean;
  showTimelineGrid: boolean;
  audioVolume: number;
}

export interface SavedProjectRecord {
  id: string;
  name: string;
  source: 'local' | 'cloud';
  updatedAt: string;
  state: EditorStateSnapshot;
  media: Array<{
    id: string;
    name: string;
    type: string;
    icon: string;
    folder?: string | null;
    size: number | string;
    driveFileId?: string | null;
    driveWebViewLink?: string | null;
    driveMimeType?: string | null;
    driveUploadedAt?: string | null;
  }>;
}

export interface AutoSplitPart {
  index: number;
  start: number;
  end: number;
  duration: number;
}

export interface ActiveTransitionState {
  type: TransitionType;
  progress: number; // 0 to 1 across transition duration
  phase: 'out' | 'in'; // first half vs second half
  boundaryIndex: number;
}

export interface SelectedTimelineTarget {
  type: 'video' | 'audio' | 'layer';
  id: string;
}

export interface ExportSettings {
  resolution: '720p' | '1080p (Full HD)' | '1440p' | '4K';
  fps: number;
  format: 'MP4' | 'WebM';
  codec: 'H.264' | 'VP9' | 'VP8';
  preset: string;
}
