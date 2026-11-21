import React, { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Cloud,
  Download,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  Search,
  Settings,
  Shapes,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type {
  AspectRatioValue,
  AudioClip,
  ClipTransition,
  EditorLayer,
  EffectPresetId,
  FilterPresetId,
  MediaCategory,
  MediaItem,
  ShapeTypeId,
  SidebarTool,
  TextPresetId,
  TransitionType,
  VideoClip,
} from '../types/editor';
import { fmtTimecode, sizeFmt } from '../engine/editorLogic';
import { mediaUrl } from '../engine/mediaUtils';

export const MEDIA_DRAG_TYPE = 'application/x-video-editor-media';

interface LeftToolPanelProps {
  activeTool: SidebarTool;
  onSelectTool: (tool: SidebarTool) => void;
  // Media
  mediaItems: MediaItem[];
  mediaCategory: MediaCategory;
  searchQuery: string;
  selectedMediaIds: Set<string>;
  previewMediaId: string | null;
  exporting: boolean;
  onSetMediaCategory: (cat: MediaCategory) => void;
  onSetSearchQuery: (q: string) => void;
  onImportFiles: (files: File[]) => void;
  onGenerateDemoClip: () => void;
  generatingDemo: boolean;
  onPreviewMedia: (item: MediaItem) => void;
  onToggleMediaSelect: (id: string) => void;
  onAddMediaToTimeline: (id: string) => void;
  onDeleteMediaIds: (ids: string[]) => void;
  onDragStartMedia: (id: string) => void;
  // Text
  editorLayers: EditorLayer[];
  selectedLayerId: string | null;
  onAddTextLayer: (payload: {
    text: string;
    preset: TextPresetId;
    fontSize: number;
    color: string;
    bold: boolean;
    align: 'left' | 'center' | 'right';
  }) => void;
  onUpdateTextLayer: (payload: {
    text: string;
    preset: TextPresetId;
    fontSize: number;
    color: string;
    bold: boolean;
    align: 'left' | 'center' | 'right';
  }) => void;
  onSelectLayer: (id: string) => void;
  onDeleteSelectedLayer: () => void;
  // Overlay
  onImportOverlayImages: (files: File[]) => void;
  // Effects & Filters
  filterId: FilterPresetId;
  effectId: EffectPresetId;
  onSetFilter: (id: FilterPresetId) => void;
  onSetEffect: (id: EffectPresetId) => void;
  onResetLook: () => void;
  // Audio
  audioVolume: number;
  audioClips: AudioClip[];
  selectedAudioClipId: string | null;
  selectedVideoClip: VideoClip | null;
  normalizeStatusText: string;
  onSetAudioVolume: (v: number) => void;
  onImportAudioFiles: (files: File[]) => void;
  onAddAudioToTimeline: (item: MediaItem) => void;
  onSelectAudioClip: (id: string) => void;
  onDeleteSelectedAudioClip: () => void;
  onUpdateAudioBasic: (patch: { volumeDb?: number; fadeIn?: number; fadeOut?: number }) => void;
  onToggleAudioNormalize: (checked: boolean) => void;
  // Transitions
  selectedTransitionType: TransitionType;
  transitionDurationMs: number;
  clipTransitions: (ClipTransition | null)[];
  clipCount: number;
  onSetSelectedTransitionType: (t: TransitionType) => void;
  onSetTransitionDurationMs: (ms: number) => void;
  onApplyTransition: () => void;
  onRemoveTransition: (boundaryIndex: number) => void;
  // Shapes
  onAddShapeLayer: (shape: ShapeTypeId, color: string, opacity: number) => void;
  // Settings / Drive
  ratio: AspectRatioValue;
  showTimelineGrid: boolean;
  showPreviewLayers: boolean;
  driveStatus: string;
  onChangeRatio: (r: AspectRatioValue) => void;
  onToggleTimelineGrid: () => void;
  onTogglePreviewLayers: () => void;
  onOpenDriveConfig: () => void;
  onSaveProjectJson: () => void;
}

const SIDE_TOOLS: Array<{ id: SidebarTool; label: string; Icon: React.FC<{ className?: string }> }> = [
  { id: 'media', label: 'Media', Icon: Layers },
  { id: 'text', label: 'Teks', Icon: Type },
  { id: 'overlay', label: 'Overlay', Icon: ImageIcon },
  { id: 'effects', label: 'Efek', Icon: Sparkles },
  { id: 'filters', label: 'Filter', Icon: Sliders },
  { id: 'audio', label: 'Audio', Icon: Music },
  { id: 'transition', label: 'Transisi', Icon: ArrowLeftRight },
  { id: 'elements', label: 'Elemen', Icon: Shapes },
  { id: 'settings', label: 'Pengaturan', Icon: Settings },
];

const FILTER_PRESETS: Array<{ id: FilterPresetId; label: string; swatch: string }> = [
  { id: 'none', label: 'Asli', swatch: 'linear-gradient(135deg,#7395b7,#d6b892,#2a3f37)' },
  { id: 'bright', label: 'Cerah', swatch: 'linear-gradient(135deg,#b2d5eb,#fff0b7,#8bbfa1)' },
  { id: 'warm', label: 'Hangat', swatch: 'linear-gradient(135deg,#e0a36e,#f4d7a1,#7d4c39)' },
  { id: 'vintage', label: 'Vintage', swatch: 'linear-gradient(135deg,#b7a082,#8e9274,#65574e)' },
  { id: 'bw', label: 'Hitam Putih', swatch: 'linear-gradient(135deg,#eee,#777,#191919)' },
  { id: 'cool', label: 'Dingin', swatch: 'linear-gradient(135deg,#d2edfa,#7aa5ce,#293b69)' },
  { id: 'vivid', label: 'Vivid', swatch: 'linear-gradient(135deg,#ff786e,#eecf4b,#2acaa0)' },
];

const EFFECT_PRESETS: Array<{ id: EffectPresetId; label: string; desc: string }> = [
  { id: 'none', label: 'Normal', desc: 'Tanpa efek' },
  { id: 'soft', label: 'Soft Blur', desc: 'Halus lembut' },
  { id: 'dream', label: 'Dream Glow', desc: 'Cerah kontras' },
  { id: 'mono', label: 'Monokrom', desc: 'Hitam putih' },
  { id: 'warm', label: 'Warm Film', desc: 'Nuansa hangat' },
  { id: 'vintage', label: 'Vintage', desc: 'Film klasik' },
];

export const LeftToolPanel: React.FC<LeftToolPanelProps> = (props) => {
  const {
    activeTool,
    onSelectTool,
    mediaItems,
    mediaCategory,
    searchQuery,
    selectedMediaIds,
    previewMediaId,
    exporting,
    onSetMediaCategory,
    onSetSearchQuery,
    onImportFiles,
    onGenerateDemoClip,
    generatingDemo,
    onPreviewMedia,
    onToggleMediaSelect,
    onAddMediaToTimeline,
    onDeleteMediaIds,
    onDragStartMedia,
    editorLayers,
    selectedLayerId,
    onAddTextLayer,
    onUpdateTextLayer,
    onSelectLayer,
    onDeleteSelectedLayer,
    onImportOverlayImages,
    filterId,
    effectId,
    onSetFilter,
    onSetEffect,
    onResetLook,
    audioVolume,
    audioClips,
    selectedAudioClipId,
    selectedVideoClip,
    normalizeStatusText,
    onSetAudioVolume,
    onImportAudioFiles,
    onAddAudioToTimeline,
    onSelectAudioClip,
    onDeleteSelectedAudioClip,
    onUpdateAudioBasic,
    onToggleAudioNormalize,
    selectedTransitionType,
    transitionDurationMs,
    clipTransitions,
    clipCount,
    onSetSelectedTransitionType,
    onSetTransitionDurationMs,
    onApplyTransition,
    onRemoveTransition,
    onAddShapeLayer,
    ratio,
    showTimelineGrid,
    showPreviewLayers,
    driveStatus,
    onChangeRatio,
    onToggleTimelineGrid,
    onTogglePreviewLayers,
    onOpenDriveConfig,
    onSaveProjectJson,
  } = props;

  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const overlayFileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);

  // Text form state
  const [textContent, setTextContent] = useState('Judul Video');
  const [textPreset, setTextPreset] = useState<TextPresetId>('title');
  const [textSize, setTextSize] = useState(36);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textBold, setTextBold] = useState(true);
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('center');

  // Shape form state
  const [shapeType, setShapeType] = useState<ShapeTypeId>('rect');
  const [shapeColor, setShapeColor] = useState('#20c6a3');
  const [shapeOpacity, setShapeOpacity] = useState(85);

  const visibleMedia = mediaItems.filter((item) => {
    if (mediaCategory === 'Video' && !item.type.startsWith('video/')) return false;
    if (mediaCategory === 'Audio' && !item.type.startsWith('audio/')) return false;
    if (mediaCategory === 'Gambar' && !item.type.startsWith('image/')) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (item.name + ' ' + (item.folder || '')).toLowerCase().includes(q);
    }
    return true;
  });

  const textLayers = editorLayers.filter((l) => l.type === 'text');
  const overlayLayers = editorLayers.filter((l) => l.type === 'image');
  const shapeLayers = editorLayers.filter((l) => l.type === 'shape');
  const audioAssets = mediaItems.filter((m) => m.type.startsWith('audio/'));

  const selectedAudioObj = audioClips.find((c) => c.id === selectedAudioClipId) || null;
  const audioTargetKind = selectedAudioObj ? 'audio' : selectedVideoClip ? 'video' : null;
  const audioTargetClip = selectedAudioObj || selectedVideoClip;
  const audioTargetMedia = audioTargetClip ? mediaItems.find((m) => m.id === audioTargetClip.mediaId) : null;

  const loadTextLayerIntoForm = (layer: EditorLayer) => {
    onSelectLayer(layer.id);
    if (layer.type === 'text') {
      setTextContent(layer.text || '');
      setTextPreset(layer.preset || 'title');
      setTextSize(layer.fontSize || 36);
      setTextColor(layer.color || '#ffffff');
      setTextBold(layer.bold !== false);
      setTextAlign(layer.align || 'center');
    }
  };

  return (
    <div className="w-[356px] shrink-0 flex h-full min-h-0">
      {/* Vertical Sidebar Rail */}
      <aside
        aria-label="Menu alat editor"
        className="w-16 flex-none bg-[#1a1b1f] border-r border-[#303238] flex flex-col items-center py-2 gap-1 select-none"
      >
        {SIDE_TOOLS.map(({ id, label, Icon }) => {
          const active = activeTool === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTool(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative w-[54px] h-[50px] rounded-md flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                id === 'settings' ? 'mt-auto' : ''
              } ${
                active
                  ? 'bg-[#292e30] text-[#45dfbd] border border-[#343c3d]'
                  : 'text-[#a0a4ad] hover:bg-[#26282d] hover:text-white border border-transparent'
              }`}
            >
              {active && <span className="absolute -left-1.5 top-2 bottom-2 w-[3px] rounded-r bg-[#20c6a3]" />}
              <Icon className="w-4 h-4" />
              <span className="text-[10px] leading-none">{label}</span>
            </button>
          );
        })}
      </aside>

      {/* Active Tool Drawer Panel */}
      <section className="flex-1 min-w-0 bg-[#1d1e22] border border-[#303238] rounded-md flex flex-col overflow-hidden m-2">
        {/* Hidden inputs */}
        <input
          ref={mediaFileInputRef}
          type="file"
          multiple
          accept="video/*,audio/*,image/*"
          className="hidden"
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            if (files.length) onImportFiles(files);
            e.target.value = '';
          }}
        />
        <input
          ref={overlayFileInputRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            if (files.length) onImportOverlayImages(files);
            e.target.value = '';
          }}
        />
        <input
          ref={audioFileInputRef}
          type="file"
          multiple
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            if (files.length) onImportAudioFiles(files);
            e.target.value = '';
          }}
        />

        {/* PANEL: MEDIA */}
        {activeTool === 'media' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold text-[#f3f4f6]">Media</strong>
              <span className="text-[11px] text-[#8e929b] tabular-nums">{mediaItems.length} aset</span>
            </div>

            <div className="grid grid-cols-[auto_1fr] gap-1.5 p-2 border-b border-[#303238] flex-none">
              <button
                type="button"
                onClick={() => mediaFileInputRef.current?.click()}
                className="flex items-center gap-1 px-2.5 h-8 rounded bg-[#20c6a3] text-[#071713] text-[11px] font-bold hover:brightness-110 whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload
              </button>
              <div className="flex items-center gap-1.5 px-2 h-8 rounded bg-[#25262b] border border-[#3b3e45] focus-within:border-[#20c6a3]">
                <Search className="w-3.5 h-3.5 text-[#8e929b] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSetSearchQuery(e.target.value)}
                  placeholder="Cari file media..."
                  aria-label="Cari file media"
                  className="bg-transparent border-0 outline-none text-[11px] text-[#f3f4f6] w-full min-w-0"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 px-3 h-9 border-b border-[#303238] flex-none">
              {(['Semua', 'Video', 'Audio', 'Gambar'] as MediaCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSetMediaCategory(cat)}
                  className={`h-full text-[11px] font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    mediaCategory === cat
                      ? 'text-[#45dfbd] border-[#20c6a3]'
                      : 'text-[#9ca1a9] border-transparent hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-auto p-2.5">
              {visibleMedia.length === 0 ? (
                <div className="border border-dashed border-[#3b3e45] rounded-md p-4 text-center flex flex-col items-center gap-2.5 my-2">
                  <p className="text-[11px] text-[#9ca1a9] leading-relaxed">
                    {mediaItems.length
                      ? 'Tidak ada media yang cocok dengan filter.'
                      : 'Impor video, gambar, atau audio dari PC Anda, atau buat klip contoh untuk menguji editor.'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => mediaFileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded bg-[#26282d] border border-[#454850] text-[11px] text-white hover:bg-[#303238] cursor-pointer"
                    >
                      + Impor dari PC
                    </button>
                    <button
                      type="button"
                      onClick={onGenerateDemoClip}
                      disabled={generatingDemo}
                      className="px-3 py-1.5 rounded bg-[#1a332e] border border-[#247965] text-[11px] text-[#7ae6cb] hover:bg-[#1f3d37] disabled:opacity-50 cursor-pointer"
                    >
                      {generatingDemo ? 'Membuat...' : '+ Klip Contoh'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {visibleMedia.map((item) => {
                    const thumbSrc = item.type.startsWith('image/')
                      ? mediaUrl(item)
                      : item.thumbnailDataUrl || item.metadata?.thumb || null;
                    const isSelected = selectedMediaIds.has(item.id);
                    const isPreviewed = previewMediaId === item.id;
                    return (
                      <div
                        key={item.id}
                        draggable={!item.offline && !exporting}
                        onDragStart={(e) => {
                          if (item.offline || exporting) {
                            e.preventDefault();
                            return;
                          }
                          e.dataTransfer.effectAllowed = 'copy';
                          e.dataTransfer.setData(MEDIA_DRAG_TYPE, item.id);
                          e.dataTransfer.setData('text/plain', item.id);
                          onDragStartMedia(item.id);
                        }}
                        className={`group relative min-w-0 rounded-md overflow-hidden bg-[#25272c] border transition-colors ${
                          isSelected
                            ? 'border-[#20c6a3] ring-1 ring-[#20c6a3]/40'
                            : isPreviewed
                              ? 'border-[#45dfbd]'
                              : 'border-[#383b42] hover:border-[#565b66]'
                        } ${item.offline ? 'opacity-60 border-dashed' : ''}`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            if (e.ctrlKey || e.metaKey) onToggleMediaSelect(item.id);
                            else onPreviewMedia(item);
                          }}
                          className="w-full min-w-0 overflow-hidden text-left cursor-pointer block"
                        >
                          <div className="h-[74px] bg-[#191b1f] relative flex items-center justify-center overflow-hidden">
                            {thumbSrc ? (
                              <img
                                src={thumbSrc}
                                alt={item.name}
                                className={`w-full h-full ${item.type.startsWith('image/') ? 'object-contain p-1' : 'object-cover'}`}
                              />
                            ) : (
                              <span className="text-xl text-[#8ee4c8]">
                                {item.type.startsWith('audio/') ? '♫' : '▶'}
                              </span>
                            )}
                            {item.metadata?.duration ? (
                              <span className="absolute right-1 bottom-1 bg-black/75 px-1 py-0.5 rounded text-[9px] font-mono tabular-nums text-[#e5e7eb]">
                                {fmtTimecode(item.metadata.duration).slice(3, 8)}
                              </span>
                            ) : item.type.startsWith('audio/') ? (
                              <span className="absolute right-1 bottom-1 bg-black/75 px-1 py-0.5 rounded text-[9px] text-[#7ae6cb]">
                                AUDIO
                              </span>
                            ) : null}
                          </div>
                          <div className="p-1.5">
                            <div className="text-[10px] font-medium text-[#e8e9ed] truncate" title={item.name}>
                              {item.name}
                            </div>
                            <div className="text-[9px] text-[#8e949f] truncate mt-0.5">
                              {item.offline ? 'Offline' : sizeFmt(item.size)}
                            </div>
                          </div>
                        </button>

                        {/* Add to Timeline (+) button */}
                        <button
                          type="button"
                          disabled={!!item.offline || exporting}
                          onClick={() => onAddMediaToTimeline(item.id)}
                          aria-label={`Tambahkan ${item.name} ke timeline`}
                          title="Tambahkan ke timeline"
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#20c6a3] text-[#071713] font-bold grid place-items-center shadow hover:brightness-110 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>

                        {/* Remove Media button */}
                        <button
                          type="button"
                          onClick={() => onDeleteMediaIds([item.id])}
                          aria-label={`Hapus ${item.name} dari Media`}
                          title="Hapus aset dari project"
                          className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-[#1b1c20]/90 border border-[#454850] text-[#ffb6b6] hover:bg-[#9f2b3a] hover:text-white grid place-items-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* PANEL: TEKS */}
        {activeTool === 'text' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold">Tambahkan Teks</strong>
              <span className="text-[11px] text-[#8e929b] tabular-nums">{textLayers.length} layer</span>
            </div>
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-3">
              <div>
                <label htmlFor="toolTextContent" className="block text-[11px] text-[#c5c8d0] mb-1">
                  Isi teks
                </label>
                <textarea
                  id="toolTextContent"
                  rows={3}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  className="w-full bg-[#25272c] border border-[#3d4149] rounded px-2.5 py-2 text-xs text-white outline-none focus:border-[#20c6a3]"
                />
              </div>

              <div>
                <label htmlFor="toolTextPreset" className="block text-[11px] text-[#c5c8d0] mb-1">
                  Gaya teks
                </label>
                <select
                  id="toolTextPreset"
                  value={textPreset}
                  onChange={(e) => setTextPreset(e.target.value as TextPresetId)}
                  className="w-full bg-[#25272c] border border-[#3d4149] rounded px-2 py-1.5 text-xs text-white"
                >
                  <option value="title">Judul Besar</option>
                  <option value="subtitle">Subtitle</option>
                  <option value="lower-third">Lower Third</option>
                  <option value="caption">Keterangan</option>
                </select>
              </div>

              <div className="grid grid-cols-[1fr_64px] gap-2.5 items-end">
                <div>
                  <div className="flex justify-between text-[11px] text-[#c5c8d0] mb-1">
                    <label htmlFor="toolTextSize">Ukuran</label>
                    <span className="font-mono tabular-nums">{textSize} px</span>
                  </div>
                  <input
                    id="toolTextSize"
                    type="range"
                    min={14}
                    max={76}
                    value={textSize}
                    onChange={(e) => setTextSize(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label htmlFor="toolTextColor" className="block text-[11px] text-[#c5c8d0] mb-1">
                    Warna
                  </label>
                  <input
                    id="toolTextColor"
                    type="color"
                    value={textColor}
                    onChange={(e) => setTextColor(e.target.value)}
                    className="w-full h-8 rounded bg-[#25272c] border border-[#3d4149] p-0.5 cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-[#d0d2d8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={textBold}
                    onChange={(e) => setTextBold(e.target.checked)}
                    className="accent-[#20c6a3]"
                  />
                  Tebal
                </label>
                <select
                  aria-label="Perataan teks"
                  value={textAlign}
                  onChange={(e) => setTextAlign(e.target.value as 'left' | 'center' | 'right')}
                  className="bg-[#25272c] border border-[#3d4149] rounded px-2 py-1 text-xs text-white"
                >
                  <option value="center">Tengah</option>
                  <option value="left">Kiri</option>
                  <option value="right">Kanan</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() =>
                  onAddTextLayer({
                    text: textContent,
                    preset: textPreset,
                    fontSize: textSize,
                    color: textColor,
                    bold: textBold,
                    align: textAlign,
                  })
                }
                className="w-full py-2 rounded bg-[#20c6a3] text-[#071713] text-xs font-bold hover:brightness-110 cursor-pointer"
              >
                + Tambah Teks ke Timeline
              </button>

              <div className="border-t border-[#303238] pt-3 flex flex-col gap-2">
                <div className="text-[11px] font-semibold text-[#e2e4e9]">Teks di Project ({textLayers.length})</div>
                {textLayers.length === 0 ? (
                  <p className="text-[11px] text-[#7e8490]">Belum ada teks di timeline.</p>
                ) : (
                  textLayers.map((layer) => (
                    <div
                      key={layer.id}
                      className={`flex items-center gap-2 p-2 rounded border text-xs ${
                        selectedLayerId === layer.id
                          ? 'bg-[#263530] border-[#20c6a3]'
                          : 'bg-[#25272b] border-[#383b42]'
                      }`}
                    >
                      <span className="truncate flex-1 text-[#e8e9ed]">{layer.text || layer.name}</span>
                      <span className="text-[10px] font-mono tabular-nums text-[#8e949f]">
                        {fmtTimecode(layer.end - layer.start).slice(3, 8)}
                      </span>
                      <button
                        type="button"
                        onClick={() => loadTextLayerIntoForm(layer)}
                        className="px-2 py-0.5 rounded bg-[#303238] border border-[#454850] text-[10px] hover:border-[#20c6a3] cursor-pointer"
                      >
                        Pilih
                      </button>
                    </div>
                  ))
                )}

                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTextLayer({
                        text: textContent,
                        preset: textPreset,
                        fontSize: textSize,
                        color: textColor,
                        bold: textBold,
                        align: textAlign,
                      })
                    }
                    className="py-1.5 rounded bg-[#292b30] border border-[#41444c] text-[11px] text-[#e5e7eb] hover:bg-[#33363c] cursor-pointer"
                  >
                    Perbarui Pilihan
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteSelectedLayer}
                    className="py-1.5 rounded bg-[#341f25] border border-[#633943] text-[11px] text-[#ffb0ba] hover:bg-[#482730] cursor-pointer"
                  >
                    Hapus Pilihan
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* PANEL: OVERLAY */}
        {activeTool === 'overlay' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold">Overlay Gambar</strong>
              <button
                type="button"
                onClick={() => overlayFileInputRef.current?.click()}
                className="px-2.5 py-1 rounded bg-[#20c6a3] text-[#071713] text-[10px] font-bold hover:brightness-110 cursor-pointer"
              >
                + Tambah
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => overlayFileInputRef.current?.click()}
                className="w-full border border-dashed border-[#4b5059] hover:border-[#20c6a3] rounded-md p-5 bg-[#24262a] flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-6 h-6 text-[#45dfbd]" />
                <strong className="text-xs text-[#e5e7eb]">Pilih gambar overlay</strong>
                <span className="text-[10px] text-[#9298a2]">PNG, JPG, WEBP transparan</span>
              </button>

              <div className="text-[11px] font-semibold text-[#e2e4e9]">Overlay aktif ({overlayLayers.length})</div>
              {overlayLayers.length === 0 ? (
                <p className="text-[11px] text-[#7e8490]">Belum ada gambar overlay di timeline.</p>
              ) : (
                overlayLayers.map((layer) => (
                  <div
                    key={layer.id}
                    className={`flex items-center gap-2 p-2 rounded border text-xs ${
                      selectedLayerId === layer.id
                        ? 'bg-[#263530] border-[#20c6a3]'
                        : 'bg-[#25272b] border-[#383b42]'
                    }`}
                  >
                    <span className="truncate flex-1">{layer.name}</span>
                    <button
                      type="button"
                      onClick={() => onSelectLayer(layer.id)}
                      className="px-2 py-0.5 rounded bg-[#303238] border border-[#454850] text-[10px] hover:border-[#20c6a3] cursor-pointer"
                    >
                      Pilih
                    </button>
                  </div>
                ))
              )}

              <button
                type="button"
                onClick={onDeleteSelectedLayer}
                className="w-full py-1.5 rounded bg-[#341f25] border border-[#633943] text-[11px] text-[#ffb0ba] hover:bg-[#482730] cursor-pointer"
              >
                Hapus Overlay Terpilih
              </button>
            </div>
          </>
        )}

        {/* PANEL: EFEK */}
        {activeTool === 'effects' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold">Efek Video</strong>
              <button
                type="button"
                onClick={onResetLook}
                className="text-[10px] text-[#45dfbd] hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-3">
              <p className="text-[11px] text-[#9ca1a9] leading-relaxed">
                Efek diterapkan langsung ke preview dan ikut dirender saat ekspor video.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {EFFECT_PRESETS.map((eff) => (
                  <button
                    key={eff.id}
                    type="button"
                    onClick={() => onSetEffect(eff.id)}
                    className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                      effectId === eff.id
                        ? 'bg-[#263530] border-[#20c6a3] text-white'
                        : 'bg-[#25272b] border-[#393c43] text-[#d5d8de] hover:bg-[#2e3036]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{eff.label}</div>
                    <div className="text-[10px] text-[#9399a3] mt-0.5">{eff.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* PANEL: FILTER */}
        {activeTool === 'filters' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold">Filter Warna</strong>
              <button
                type="button"
                onClick={onResetLook}
                className="text-[10px] text-[#45dfbd] hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                {FILTER_PRESETS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSetFilter(f.id)}
                    className={`p-1.5 rounded border flex flex-col items-center gap-1.5 text-[10px] cursor-pointer ${
                      filterId === f.id
                        ? 'bg-[#263530] border-[#20c6a3] text-white'
                        : 'bg-[#25272b] border-[#383b42] text-[#cfd2d8] hover:border-[#555964]'
                    }`}
                  >
                    <span className="w-full h-9 rounded-sm block" style={{ background: f.swatch }} />
                    <span className="truncate w-full text-center">{f.label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onResetLook}
                className="w-full py-1.5 rounded bg-[#292b30] border border-[#41444c] text-[11px] text-[#d7d9df] hover:bg-[#33363c] cursor-pointer"
              >
                Reset Filter & Efek
              </button>
            </div>
          </>
        )}

        {/* PANEL: AUDIO */}
        {activeTool === 'audio' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold">Audio & Musik</strong>
              <button
                type="button"
                onClick={() => audioFileInputRef.current?.click()}
                className="px-2.5 py-1 rounded bg-[#20c6a3] text-[#071713] text-[10px] font-bold hover:brightness-110 cursor-pointer"
              >
                + Impor Audio
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-3">
              <div>
                <div className="flex justify-between text-[11px] text-[#c5c8d0] mb-1">
                  <label htmlFor="toolAudioMasterVol">Volume master audio tambahan</label>
                  <span className="font-mono tabular-nums">{audioVolume}%</span>
                </div>
                <input
                  id="toolAudioMasterVol"
                  type="range"
                  min={0}
                  max={100}
                  value={audioVolume}
                  onChange={(e) => onSetAudioVolume(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              {/* Audio Basic Card */}
              <div className="p-2.5 rounded-md bg-[#24262b] border border-[#3a3d45] flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <strong className="text-[#f3f4f6]">Dasar · Klip Terpilih</strong>
                  <span className="text-[#45dfbd] font-medium">
                    {audioTargetKind === 'audio' ? 'Audio' : audioTargetKind === 'video' ? 'Suara Video' : 'Belum dipilih'}
                  </span>
                </div>
                <p className="text-[10px] text-[#9ca1a9]">
                  {audioTargetMedia
                    ? audioTargetMedia.name
                    : 'Pilih satu klip audio atau video di timeline untuk mengatur suaranya.'}
                </p>

                <div className="flex flex-col gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-[#b5b8c0] mb-0.5">
                      <label htmlFor="leftAudioVolDb">Volume (dB)</label>
                      <span className="font-mono tabular-nums">{(audioTargetClip?.volumeDb ?? 0).toFixed(1)} dB</span>
                    </div>
                    <input
                      id="leftAudioVolDb"
                      type="range"
                      min={-60}
                      max={12}
                      step={0.5}
                      disabled={!audioTargetClip}
                      value={audioTargetClip?.volumeDb ?? 0}
                      onChange={(e) => onUpdateAudioBasic({ volumeDb: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-[#b5b8c0] mb-0.5">
                      <label htmlFor="leftAudioFadeIn">Pudar masuk</label>
                      <span className="font-mono tabular-nums">{(audioTargetClip?.fadeIn ?? 0).toFixed(1)} dtk</span>
                    </div>
                    <input
                      id="leftAudioFadeIn"
                      type="range"
                      min={0}
                      max={10}
                      step={0.1}
                      disabled={!audioTargetClip}
                      value={audioTargetClip?.fadeIn ?? 0}
                      onChange={(e) => onUpdateAudioBasic({ fadeIn: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-[#b5b8c0] mb-0.5">
                      <label htmlFor="leftAudioFadeOut">Pudar keluar</label>
                      <span className="font-mono tabular-nums">{(audioTargetClip?.fadeOut ?? 0).toFixed(1)} dtk</span>
                    </div>
                    <input
                      id="leftAudioFadeOut"
                      type="range"
                      min={0}
                      max={10}
                      step={0.1}
                      disabled={!audioTargetClip}
                      value={audioTargetClip?.fadeOut ?? 0}
                      onChange={(e) => onUpdateAudioBasic({ fadeOut: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <label className="flex items-center justify-between pt-2 border-t border-[#34373f] text-[11px] cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={audioTargetKind !== 'audio' || !!audioTargetMedia?.offline}
                        checked={audioTargetKind === 'audio' && !!selectedAudioObj?.normalizeLoudness}
                        onChange={(e) => onToggleAudioNormalize(e.target.checked)}
                        className="accent-[#20c6a3]"
                      />
                      Normalisasi kenyaringan
                    </span>
                    <span className="font-mono text-[10px] text-[#8ee4c8]">-23 LUFS</span>
                  </label>
                  <p className="text-[10px] text-[#8e949f] leading-snug">{normalizeStatusText}</p>
                </div>
              </div>

              <div className="text-[11px] font-semibold text-[#e2e4e9]">File audio ({audioAssets.length})</div>
              {audioAssets.length === 0 ? (
                <p className="text-[11px] text-[#7e8490]">Belum ada file audio.</p>
              ) : (
                audioAssets.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 p-2 rounded bg-[#25272b] border border-[#383b42] text-xs">
                    <span className="truncate flex-1">{item.name}</span>
                    <button
                      type="button"
                      disabled={!!item.offline}
                      onClick={() => onAddAudioToTimeline(item)}
                      className="px-2 py-0.5 rounded bg-[#20c6a3] text-[#071713] text-[10px] font-bold cursor-pointer disabled:opacity-40"
                    >
                      Tambah
                    </button>
                  </div>
                ))
              )}

              <div className="text-[11px] font-semibold text-[#e2e4e9]">Audio di timeline ({audioClips.length})</div>
              {audioClips.length === 0 ? (
                <p className="text-[11px] text-[#7e8490]">Belum ada audio di timeline.</p>
              ) : (
                audioClips.map((clip) => (
                  <div
                    key={clip.id}
                    className={`flex items-center gap-2 p-2 rounded border text-xs ${
                      selectedAudioClipId === clip.id
                        ? 'bg-[#263530] border-[#20c6a3]'
                        : 'bg-[#25272b] border-[#383b42]'
                    }`}
                  >
                    <span className="truncate flex-1">
                      {mediaItems.find((m) => m.id === clip.mediaId)?.name || 'Audio'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectAudioClip(clip.id)}
                      className="px-2 py-0.5 rounded bg-[#303238] border border-[#454850] text-[10px] cursor-pointer"
                    >
                      Pilih
                    </button>
                  </div>
                ))
              )}

              <button
                type="button"
                onClick={onDeleteSelectedAudioClip}
                className="w-full py-1.5 rounded bg-[#341f25] border border-[#633943] text-[11px] text-[#ffb0ba] hover:bg-[#482730] cursor-pointer"
              >
                Hapus Audio Terpilih
              </button>
            </div>
          </>
        )}

        {/* PANEL: TRANSISI */}
        {activeTool === 'transition' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold">Transisi Klip</strong>
              <span className="text-[10px] text-[#8e929b]">Preview & Ekspor</span>
            </div>
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-3">
              <p className="text-[11px] text-[#9ca1a9] leading-relaxed">
                Pilih klip video lalu terapkan transisi ke sambungan klip berikutnya. Transisi berjalan saat pemutaran preview maupun ekspor video.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'fade', label: 'Fade', desc: 'Memudar halus' },
                    { id: 'flash', label: 'Flash', desc: 'Kilat putih' },
                    { id: 'zoom', label: 'Zoom', desc: 'Perbesar dinamis' },
                    { id: 'slide', label: 'Slide', desc: 'Geser samping' },
                  ] as Array<{ id: TransitionType; label: string; desc: string }>
                ).map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onSetSelectedTransitionType(tr.id)}
                    className={`p-2.5 rounded-md border text-left cursor-pointer ${
                      selectedTransitionType === tr.id
                        ? 'bg-[#263530] border-[#20c6a3] text-white'
                        : 'bg-[#25272b] border-[#393c43] text-[#d5d8de] hover:bg-[#2e3036]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{tr.label}</div>
                    <div className="text-[10px] text-[#9399a3] mt-0.5">{tr.desc}</div>
                  </button>
                ))}
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-[#c5c8d0] mb-1">
                  <label htmlFor="toolTransDur">Durasi transisi</label>
                  <span className="font-mono tabular-nums">{(transitionDurationMs / 1000).toFixed(2)} dtk</span>
                </div>
                <input
                  id="toolTransDur"
                  type="range"
                  min={150}
                  max={1200}
                  step={50}
                  value={transitionDurationMs}
                  onChange={(e) => onSetTransitionDurationMs(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <button
                type="button"
                disabled={clipCount < 2}
                onClick={onApplyTransition}
                className="w-full py-2 rounded bg-[#20c6a3] text-[#071713] text-xs font-bold hover:brightness-110 disabled:opacity-45 cursor-pointer"
              >
                Terapkan pada Sambungan Klip
              </button>

              <div className="border-t border-[#303238] pt-2.5 flex flex-col gap-1.5">
                <div className="text-[11px] font-semibold text-[#e2e4e9]">Transisi aktif</div>
                {clipTransitions.filter(Boolean).length === 0 ? (
                  <p className="text-[11px] text-[#7e8490]">
                    {clipCount < 2
                      ? 'Tambahkan minimal 2 klip video (atau split klip) untuk menambahkan transisi.'
                      : 'Belum ada transisi yang diterapkan.'}
                  </p>
                ) : (
                  clipTransitions.map((tr, idx) =>
                    tr ? (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 p-2 rounded bg-[#25272b] border border-[#383b42] text-xs"
                      >
                        <span>
                          Klip {idx + 1} → {idx + 2} · <strong className="text-[#45dfbd] uppercase">{tr.type}</strong> ({(tr.duration / 1000).toFixed(1)}s)
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveTransition(idx)}
                          aria-label={`Hapus transisi sambungan ${idx + 1}`}
                          className="p-1 text-[#ffb0ba] hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : null,
                  )
                )}
              </div>
            </div>
          </>
        )}

        {/* PANEL: ELEMEN / SHAPES */}
        {activeTool === 'elements' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold">Elemen & Bentuk</strong>
              <span className="text-[11px] text-[#8e929b] tabular-nums">{shapeLayers.length}</span>
            </div>
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-3">
              <div>
                <label htmlFor="toolShapeType" className="block text-[11px] text-[#c5c8d0] mb-1">
                  Jenis elemen
                </label>
                <select
                  id="toolShapeType"
                  value={shapeType}
                  onChange={(e) => setShapeType(e.target.value as ShapeTypeId)}
                  className="w-full bg-[#25272c] border border-[#3d4149] rounded px-2 py-1.5 text-xs text-white"
                >
                  <option value="rect">Kotak</option>
                  <option value="circle">Lingkaran</option>
                  <option value="line">Garis</option>
                  <option value="arrow">Panah</option>
                </select>
              </div>
              <div>
                <label htmlFor="toolShapeColor" className="block text-[11px] text-[#c5c8d0] mb-1">
                  Warna elemen
                </label>
                <input
                  id="toolShapeColor"
                  type="color"
                  value={shapeColor}
                  onChange={(e) => setShapeColor(e.target.value)}
                  className="w-full h-8 rounded bg-[#25272c] border border-[#3d4149] p-0.5 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-[#c5c8d0] mb-1">
                  <label htmlFor="toolShapeOpacity">Opasitas</label>
                  <span className="font-mono tabular-nums">{shapeOpacity}%</span>
                </div>
                <input
                  id="toolShapeOpacity"
                  type="range"
                  min={10}
                  max={100}
                  value={shapeOpacity}
                  onChange={(e) => setShapeOpacity(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <button
                type="button"
                onClick={() => onAddShapeLayer(shapeType, shapeColor, shapeOpacity)}
                className="w-full py-2 rounded bg-[#20c6a3] text-[#071713] text-xs font-bold hover:brightness-110 cursor-pointer"
              >
                + Tambah Elemen ke Timeline
              </button>

              <div className="border-t border-[#303238] pt-3 flex flex-col gap-1.5">
                <div className="text-[11px] font-semibold">Elemen di Project ({shapeLayers.length})</div>
                {shapeLayers.length === 0 ? (
                  <p className="text-[11px] text-[#7e8490]">Belum ada elemen.</p>
                ) : (
                  shapeLayers.map((layer) => (
                    <div
                      key={layer.id}
                      className={`flex items-center gap-2 p-2 rounded border text-xs ${
                        selectedLayerId === layer.id
                          ? 'bg-[#263530] border-[#20c6a3]'
                          : 'bg-[#25272b] border-[#383b42]'
                      }`}
                    >
                      <span className="truncate flex-1">{layer.name}</span>
                      <button
                        type="button"
                        onClick={() => onSelectLayer(layer.id)}
                        className="px-2 py-0.5 rounded bg-[#303238] border border-[#454850] text-[10px] cursor-pointer"
                      >
                        Pilih
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* PANEL: PENGATURAN */}
        {activeTool === 'settings' && (
          <>
            <div className="h-11 flex-none flex items-center justify-between px-3 border-b border-[#303238]">
              <strong className="text-xs font-semibold">Pengaturan Editor</strong>
            </div>
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-3">
              <div className="p-2.5 rounded-md bg-[#222429] border border-[#343840] flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-[#20c6a3]" />
                    Google Drive
                  </span>
                </div>
                <p className="text-[10px] text-[#9ca1a9] leading-relaxed">{driveStatus}</p>
                <button
                  type="button"
                  onClick={onOpenDriveConfig}
                  className="w-full py-1.5 rounded bg-[#2a2d33] border border-[#454a53] text-[11px] text-[#e5e7eb] hover:border-[#20c6a3] cursor-pointer"
                >
                  Konfigurasi Google Drive OAuth
                </button>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-[#303238]">
                <div>
                  <div className="text-xs font-medium">Rasio kanvas</div>
                  <div className="text-[10px] text-[#8e949d]">Format preview & ekspor</div>
                </div>
                <select
                  aria-label="Rasio kanvas pengaturan"
                  value={ratio}
                  onChange={(e) => onChangeRatio(e.target.value as AspectRatioValue)}
                  className="bg-[#25272c] border border-[#3d4149] rounded px-2 py-1 text-xs text-white"
                >
                  <option value="original">Asli</option>
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                  <option value="4:5">4:5</option>
                  <option value="3:4">3:4</option>
                </select>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-[#303238]">
                <div>
                  <div className="text-xs font-medium">Grid panduan timeline</div>
                  <div className="text-[10px] text-[#8e949d]">Garis bantu skala waktu</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showTimelineGrid}
                  onClick={onToggleTimelineGrid}
                  className={`w-9 h-5 rounded-full relative transition-colors cursor-pointer ${
                    showTimelineGrid ? 'bg-[#20c6a3]' : 'bg-[#34363c]'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                      showTimelineGrid ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-[#303238]">
                <div>
                  <div className="text-xs font-medium">Tampilkan layer overlay</div>
                  <div className="text-[10px] text-[#8e949d]">Teks, gambar, dan bentuk</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showPreviewLayers}
                  onClick={onTogglePreviewLayers}
                  className={`w-9 h-5 rounded-full relative transition-colors cursor-pointer ${
                    showPreviewLayers ? 'bg-[#20c6a3]' : 'bg-[#34363c]'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                      showPreviewLayers ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={onSaveProjectJson}
                className="flex items-center justify-center gap-1.5 w-full py-2 rounded bg-[#26282d] border border-[#41444c] text-xs text-[#e5e7eb] hover:bg-[#303238] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#20c6a3]" />
                Unduh Backup Project (.json)
              </button>
              <button
                type="button"
                onClick={onResetLook}
                className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded bg-[#292b30] border border-[#41444c] text-[11px] text-[#d7d9df] hover:bg-[#33363c] cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Reset Semua Filter & Efek
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
