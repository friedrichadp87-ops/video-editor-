import React from 'react';
import { Trash2 } from 'lucide-react';
import type {
  AspectRatioValue,
  AudioClip,
  ClipTransition,
  ColorAdjustments,
  EditorLayer,
  EffectPresetId,
  FilterPresetId,
  InspectorTab,
  MediaItem,
  TextPresetId,
  TrackingTarget,
  TransitionType,
  VideoClip,
} from '../types/editor';
import { trackDisplayName } from '../engine/editorLogic';

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onSelectTab: (tab: InspectorTab) => void;
  // Video & Reframe
  ratio: AspectRatioValue;
  stabil: string;
  speed: string;
  camera: string;
  trackingTarget: TrackingTarget;
  trackingMode: string;
  smooth: number;
  manualCorrection: boolean;
  trackingOn: boolean;
  trackingStatus: { message: string; state: 'info' | 'success' | 'error' };
  trackingBusy: boolean;
  posX: number;
  posY: number;
  zoom: number;
  onChangeRatio: (r: AspectRatioValue) => void;
  onChangeReframe: (patch: {
    stabil?: string;
    speed?: string;
    camera?: string;
    trackingTarget?: TrackingTarget;
    trackingMode?: string;
    smooth?: number;
    manualCorrection?: boolean;
    posX?: number;
    posY?: number;
    zoom?: number;
  }) => void;
  onToggleTracking: () => void;
  onStartTracking: () => void;
  // Selected Video Clip
  selectedVideoClip: VideoClip | null;
  mediaItems: MediaItem[];
  onUpdateVideoClip: (patch: Partial<VideoClip>, commit?: boolean) => void;
  onFitVideoLayer: () => void;
  onMakeVideoOverlay: () => void;
  // Audio
  selectedAudioClip: AudioClip | null;
  audioVolume: number;
  previewMuted: boolean;
  normalizeStatusText: string;
  onSetAudioVolume: (v: number) => void;
  onTogglePreviewMuted: () => void;
  onUpdateAudioBasic: (patch: { volumeDb?: number; fadeIn?: number; fadeOut?: number }, commit?: boolean) => void;
  onToggleAudioNormalize: (checked: boolean) => void;
  // Selected Text / Editor Layer
  selectedLayer: EditorLayer | null;
  onUpdateSelectedLayer: (patch: Partial<EditorLayer>, commit?: boolean) => void;
  onDeleteSelectedLayer: () => void;
  // Effects & Color Adjustments
  filterId: FilterPresetId;
  effectId: EffectPresetId;
  colorAdjustments: ColorAdjustments;
  onSetFilter: (f: FilterPresetId) => void;
  onSetEffect: (e: EffectPresetId) => void;
  onSetColorAdjustments: (patch: Partial<ColorAdjustments>, commit?: boolean) => void;
  onResetLook: () => void;
  // Transitions
  selectedTransitionType: TransitionType;
  transitionDurationMs: number;
  clipTransitions: (ClipTransition | null)[];
  clipCount: number;
  onSetSelectedTransitionType: (t: TransitionType) => void;
  onSetTransitionDurationMs: (ms: number) => void;
  onApplyTransition: () => void;
  onRemoveTransition: (boundaryIndex: number) => void;
}

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'text', label: 'Teks' },
  { id: 'effects', label: 'Efek' },
  { id: 'transition', label: 'Transisi' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = (props) => {
  const {
    activeTab,
    onSelectTab,
    ratio,
    stabil,
    speed,
    camera,
    trackingTarget,
    trackingMode,
    smooth,
    manualCorrection,
    trackingOn,
    trackingStatus,
    trackingBusy,
    posX,
    posY,
    zoom,
    onChangeRatio,
    onChangeReframe,
    onToggleTracking,
    onStartTracking,
    selectedVideoClip,
    mediaItems,
    onUpdateVideoClip,
    onFitVideoLayer,
    onMakeVideoOverlay,
    selectedAudioClip,
    audioVolume,
    previewMuted,
    normalizeStatusText,
    onSetAudioVolume,
    onTogglePreviewMuted,
    onUpdateAudioBasic,
    onToggleAudioNormalize,
    selectedLayer,
    onUpdateSelectedLayer,
    onDeleteSelectedLayer,
    filterId,
    effectId,
    colorAdjustments,
    onSetFilter,
    onSetEffect,
    onSetColorAdjustments,
    onResetLook,
    selectedTransitionType,
    transitionDurationMs,
    clipTransitions,
    clipCount,
    onSetSelectedTransitionType,
    onSetTransitionDurationMs,
    onApplyTransition,
    onRemoveTransition,
  } = props;

  const selectedVideoMedia = selectedVideoClip
    ? mediaItems.find((m) => m.id === selectedVideoClip.mediaId)
    : null;
  const audioTarget = selectedAudioClip || selectedVideoClip;
  const audioTargetMedia = audioTarget
    ? mediaItems.find((m) => m.id === audioTarget.mediaId)
    : null;

  return (
    <section
      aria-label="Inspector properti"
      className="w-[280px] shrink-0 h-full min-h-0 bg-[#1d1e22] border border-[#303238] rounded-md flex flex-col overflow-hidden"
    >
      {/* Inspector Tabs (ALL 5 WIRED!) */}
      <div className="h-10 flex-none flex bg-[#1a1b1f] border-b border-[#303238]" role="tablist">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectTab(tab.id)}
              className={`flex-1 text-[11px] font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'text-[#45dfbd] border-[#20c6a3]'
                  : 'text-[#969ba5] border-transparent hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Inspector Content */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3 text-xs">
        {/* TAB 1: VIDEO */}
        {activeTab === 'video' && (
          <>
            <div className="font-semibold text-[#f3f4f6]">Ubah Bingkai Otomatis</div>
            <div className="grid grid-cols-[1fr_132px] items-center gap-2">
              <label htmlFor="insRatio" className="text-[11px] text-[#9ea2ab]">Rasio aspek</label>
              <select
                id="insRatio"
                value={ratio}
                onChange={(e) => onChangeRatio(e.target.value as AspectRatioValue)}
                className="bg-[#292b30] border border-[#44474f] rounded px-2 py-1.5 text-[11px] text-white"
              >
                <option value="original">Asli</option>
                <option value="16:9">16:9</option>
                <option value="9:16">9:16 (Portrait)</option>
                <option value="1:1">1:1</option>
                <option value="4:5">4:5</option>
                <option value="3:4">3:4</option>
              </select>

              <label htmlFor="insStabil" className="text-[11px] text-[#9ea2ab]">Stabilisasi</label>
              <select
                id="insStabil"
                value={stabil}
                onChange={(e) => onChangeReframe({ stabil: e.target.value })}
                className="bg-[#292b30] border border-[#44474f] rounded px-2 py-1.5 text-[11px] text-white"
              >
                <option>Default</option>
                <option>Fleksibel</option>
                <option>Rendah</option>
                <option>Sedang</option>
                <option>Tinggi</option>
              </select>

              <label htmlFor="insSpeed" className="text-[11px] text-[#9ea2ab]">Kecepatan gerak</label>
              <select
                id="insSpeed"
                value={speed}
                onChange={(e) => onChangeReframe({ speed: e.target.value })}
                className="bg-[#292b30] border border-[#44474f] rounded px-2 py-1.5 text-[11px] text-white"
              >
                <option>Default</option>
                <option>Lambat</option>
                <option>Sedang</option>
                <option>Cepat</option>
              </select>

              <label htmlFor="insCamera" className="text-[11px] text-[#9ea2ab]">Kamera</label>
              <select
                id="insCamera"
                value={camera}
                onChange={(e) => onChangeReframe({ camera: e.target.value })}
                className="bg-[#292b30] border border-[#44474f] rounded px-2 py-1.5 text-[11px] text-white"
              >
                <option>Default</option>
                <option>Follow</option>
                <option>Center</option>
                <option>Face Focus</option>
                <option>Subject Focus</option>
              </select>
            </div>

            <div className="border-t border-[#303238] pt-3 flex flex-col gap-2">
              <div className="font-semibold text-[#f3f4f6]">Lapisan Video Timeline</div>
              <div className="text-[10px] text-[#8e949f] truncate">
                {selectedVideoClip
                  ? `${selectedVideoMedia?.name || 'Klip'} · ${trackDisplayName(selectedVideoClip.track)}`
                  : 'Pilih klip video pada timeline'}
              </div>

              {(
                [
                  { id: 'insVidX', label: 'Posisi X', key: 'layoutX' as const, min: 0, max: 100, suffix: '%' },
                  { id: 'insVidY', label: 'Posisi Y', key: 'layoutY' as const, min: 0, max: 100, suffix: '%' },
                  { id: 'insVidW', label: 'Lebar', key: 'layoutWidth' as const, min: 5, max: 100, suffix: '%' },
                  { id: 'insVidH', label: 'Tinggi', key: 'layoutHeight' as const, min: 5, max: 100, suffix: '%' },
                ] as const
              ).map(({ id, label, key, min, max, suffix }) => {
                const val = selectedVideoClip ? Math.round(selectedVideoClip[key]) : 50;
                return (
                  <div key={id}>
                    <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                      <label htmlFor={id}>{label}</label>
                      <span className="font-mono tabular-nums">{val}{suffix}</span>
                    </div>
                    <input
                      id={id}
                      type="range"
                      min={min}
                      max={max}
                      disabled={!selectedVideoClip}
                      value={val}
                      onChange={(e) =>
                        onUpdateVideoClip({ [key]: Number(e.target.value), layoutCustomized: true }, false)
                      }
                      onMouseUp={() => onUpdateVideoClip({}, true)}
                      className="w-full"
                    />
                  </div>
                );
              })}

              {/* Playback Speed & Opacity for Selected Clip */}
              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insVidRate">Kecepatan putar klip</label>
                  <span className="font-mono tabular-nums">{(selectedVideoClip?.playbackRate ?? 1).toFixed(2)}x</span>
                </div>
                <input
                  id="insVidRate"
                  type="range"
                  min={0.25}
                  max={2}
                  step={0.25}
                  disabled={!selectedVideoClip}
                  value={selectedVideoClip?.playbackRate ?? 1}
                  onChange={(e) => onUpdateVideoClip({ playbackRate: Number(e.target.value) }, true)}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insVidOpacity">Opasitas klip</label>
                  <span className="font-mono tabular-nums">{selectedVideoClip?.opacity ?? 100}%</span>
                </div>
                <input
                  id="insVidOpacity"
                  type="range"
                  min={10}
                  max={100}
                  disabled={!selectedVideoClip}
                  value={selectedVideoClip?.opacity ?? 100}
                  onChange={(e) => onUpdateVideoClip({ opacity: Number(e.target.value) }, false)}
                  onMouseUp={() => onUpdateVideoClip({}, true)}
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 mt-1">
                <button
                  type="button"
                  disabled={!selectedVideoClip}
                  onClick={onFitVideoLayer}
                  className="py-1.5 rounded bg-[#292b30] border border-[#41444c] text-[10px] text-[#e5e7eb] hover:bg-[#33363c] disabled:opacity-40 cursor-pointer"
                >
                  Penuhkan Bingkai
                </button>
                <button
                  type="button"
                  disabled={!selectedVideoClip}
                  onClick={onMakeVideoOverlay}
                  className="py-1.5 rounded bg-[#292b30] border border-[#41444c] text-[10px] text-[#e5e7eb] hover:bg-[#33363c] disabled:opacity-40 cursor-pointer"
                >
                  Jadikan Overlay
                </button>
              </div>
            </div>

            {/* AI Tracking Card */}
            <div className="p-2.5 rounded-md bg-[#24262b] border border-[#393c43] flex flex-col gap-2.5">
              <div className="flex items-center gap-2 font-semibold text-xs">
                <span className="px-1.5 py-0.5 rounded bg-[#20c6a3] text-[#071713] text-[10px] font-bold">AI</span>
                AI Tracking
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'person', label: 'Orang' },
                    { id: 'face', label: 'Wajah' },
                    { id: 'object', label: 'Objek' },
                    { id: 'all', label: 'Semua' },
                  ] as Array<{ id: TrackingTarget; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeReframe({ trackingTarget: item.id })}
                    className={`py-2 rounded border text-[10px] font-medium cursor-pointer ${
                      trackingTarget === item.id
                        ? 'bg-[#293331] border-[#20c6a3] text-white'
                        : 'bg-[#1e2024] border-[#3a3d44] text-[#9ca1a9] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <label htmlFor="insTrackMode" className="text-[10px] text-[#9ea2ab]">Mode Tracking</label>
                <select
                  id="insTrackMode"
                  value={trackingMode}
                  onChange={(e) => onChangeReframe({ trackingMode: e.target.value })}
                  className="bg-[#1e2024] border border-[#3a3d44] rounded px-2 py-1 text-[10px] text-white"
                >
                  <option>Auto</option>
                  <option>Stabil</option>
                  <option>Responsif</option>
                </select>
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insSmoothRange">Kehalusan</label>
                  <span className="font-mono tabular-nums">{smooth}%</span>
                </div>
                <input
                  id="insSmoothRange"
                  type="range"
                  min={0}
                  max={100}
                  value={smooth}
                  onChange={(e) => onChangeReframe({ smooth: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[#9ea2ab]">Manual Correction</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={manualCorrection}
                  onClick={() => onChangeReframe({ manualCorrection: !manualCorrection })}
                  className={`w-9 h-5 rounded-full transition-colors cursor-pointer ${
                    manualCorrection ? 'bg-[#20c6a3]' : 'bg-[#34363c]'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                      manualCorrection ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                disabled={trackingBusy}
                onClick={onToggleTracking}
                className="w-full py-1.5 rounded bg-[#2d3036] border border-[#20c6a3] text-[11px] font-medium text-[#e5e7eb] hover:bg-[#343a40] disabled:opacity-50 cursor-pointer"
              >
                {trackingOn ? 'Sembunyikan Tracking' : 'Tampilkan Tracking'}
              </button>

              <p
                className={`text-[10px] p-2 rounded border leading-snug ${
                  trackingStatus.state === 'success'
                    ? 'bg-[#192925] border-[#26735f] text-[#8ee4c8]'
                    : trackingStatus.state === 'error'
                      ? 'bg-[#2a1b1f] border-[#85434c] text-[#ffb1ba]'
                      : 'bg-[#1e2024] border-[#393c43] text-[#aab0ba]'
                }`}
              >
                {trackingStatus.message}
              </p>
            </div>

            {/* Posisi & Zoom */}
            <div className="border-t border-[#303238] pt-3 flex flex-col gap-2">
              <div className="font-semibold text-[#f3f4f6]">Posisi & Zoom Bingkai</div>
              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insPosX">Posisi X</label>
                  <span className="font-mono tabular-nums">{posX}%</span>
                </div>
                <input
                  id="insPosX"
                  type="range"
                  min={0}
                  max={100}
                  value={posX}
                  onChange={(e) => onChangeReframe({ posX: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insPosY">Posisi Y</label>
                  <span className="font-mono tabular-nums">{posY}%</span>
                </div>
                <input
                  id="insPosY"
                  type="range"
                  min={0}
                  max={100}
                  value={posY}
                  onChange={(e) => onChangeReframe({ posY: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insZoom">Zoom</label>
                  <span className="font-mono tabular-nums">{zoom}%</span>
                </div>
                <input
                  id="insZoom"
                  type="range"
                  min={100}
                  max={250}
                  value={zoom}
                  onChange={(e) => onChangeReframe({ zoom: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <button
                type="button"
                disabled={trackingBusy}
                onClick={onStartTracking}
                className="w-full py-2 mt-1 rounded bg-[#20c6a3] text-[#071713] text-xs font-bold hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {trackingBusy ? 'Memuat Model...' : 'Analisis & Terapkan'}
              </button>
            </div>
          </>
        )}

        {/* TAB 2: AUDIO (NOW FULLY WIRED!) */}
        {activeTab === 'audio' && (
          <div className="flex flex-col gap-3">
            <div className="font-semibold text-[#f3f4f6]">Mixer Audio Klip</div>
            <div className="p-2.5 rounded-md bg-[#24262b] border border-[#3a3d45] flex flex-col gap-2.5">
              <div className="flex justify-between items-center text-[11px]">
                <span className="font-medium text-[#e5e7eb] truncate">
                  {audioTargetMedia ? audioTargetMedia.name : 'Tidak ada klip terpilih'}
                </span>
                <span className="text-[#45dfbd] text-[10px] shrink-0">
                  {selectedAudioClip ? 'Audio' : selectedVideoClip ? 'Video' : '-'}
                </span>
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insAudVolDb">Volume Klip</label>
                  <span className="font-mono tabular-nums">{(audioTarget?.volumeDb ?? 0).toFixed(1)} dB</span>
                </div>
                <input
                  id="insAudVolDb"
                  type="range"
                  min={-60}
                  max={12}
                  step={0.5}
                  disabled={!audioTarget}
                  value={audioTarget?.volumeDb ?? 0}
                  onChange={(e) => onUpdateAudioBasic({ volumeDb: Number(e.target.value) }, false)}
                  onMouseUp={() => onUpdateAudioBasic({}, true)}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insAudFadeIn">Pudar Masuk</label>
                  <span className="font-mono tabular-nums">{(audioTarget?.fadeIn ?? 0).toFixed(1)} dtk</span>
                </div>
                <input
                  id="insAudFadeIn"
                  type="range"
                  min={0}
                  max={10}
                  step={0.1}
                  disabled={!audioTarget}
                  value={audioTarget?.fadeIn ?? 0}
                  onChange={(e) => onUpdateAudioBasic({ fadeIn: Number(e.target.value) }, false)}
                  onMouseUp={() => onUpdateAudioBasic({}, true)}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insAudFadeOut">Pudar Keluar</label>
                  <span className="font-mono tabular-nums">{(audioTarget?.fadeOut ?? 0).toFixed(1)} dtk</span>
                </div>
                <input
                  id="insAudFadeOut"
                  type="range"
                  min={0}
                  max={10}
                  step={0.1}
                  disabled={!audioTarget}
                  value={audioTarget?.fadeOut ?? 0}
                  onChange={(e) => onUpdateAudioBasic({ fadeOut: Number(e.target.value) }, false)}
                  onMouseUp={() => onUpdateAudioBasic({}, true)}
                  className="w-full"
                />
              </div>

              <label className="flex items-center justify-between pt-2 border-t border-[#34373f] text-[11px] cursor-pointer">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!selectedAudioClip || !!audioTargetMedia?.offline}
                    checked={!!selectedAudioClip?.normalizeLoudness}
                    onChange={(e) => onToggleAudioNormalize(e.target.checked)}
                    className="accent-[#20c6a3]"
                  />
                  Normalisasi (-23 LUFS)
                </span>
              </label>
              <p className="text-[10px] text-[#8e949f]">{normalizeStatusText}</p>
            </div>

            <div className="border-t border-[#303238] pt-3 flex flex-col gap-2">
              <div className="font-semibold text-[#f3f4f6]">Output Preview</div>
              <div>
                <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                  <label htmlFor="insMasterAudio">Master Audio Tambahan</label>
                  <span className="font-mono tabular-nums">{audioVolume}%</span>
                </div>
                <input
                  id="insMasterAudio"
                  type="range"
                  min={0}
                  max={100}
                  value={audioVolume}
                  onChange={(e) => onSetAudioVolume(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <button
                type="button"
                onClick={onTogglePreviewMuted}
                className="w-full py-1.5 rounded bg-[#292b30] border border-[#41444c] text-[11px] text-[#e5e7eb] hover:bg-[#33363c] cursor-pointer"
              >
                {previewMuted ? 'Aktifkan Suara Preview' : 'Bisukan Suara Preview'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: TEKS & LAYER (NOW FULLY WIRED!) */}
        {activeTab === 'text' && (
          <div className="flex flex-col gap-3">
            <div className="font-semibold text-[#f3f4f6]">Properti Teks & Layer</div>
            {!selectedLayer ? (
              <p className="text-[11px] text-[#8e949f] leading-relaxed">
                Pilih layer teks, gambar, atau bentuk di Preview atau Timeline untuk mengedit propertinya di sini.
              </p>
            ) : (
              <>
                {selectedLayer.type === 'text' && (
                  <>
                    <div>
                      <label htmlFor="insLayerText" className="block text-[10px] text-[#9ea2ab] mb-1">
                        Isi Teks
                      </label>
                      <textarea
                        id="insLayerText"
                        rows={3}
                        value={selectedLayer.text || ''}
                        onChange={(e) =>
                          onUpdateSelectedLayer({ text: e.target.value, name: e.target.value.slice(0, 36) }, false)
                        }
                        onBlur={() => onUpdateSelectedLayer({}, true)}
                        className="w-full bg-[#25272c] border border-[#3d4149] rounded p-2 text-xs text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="insLayerPreset" className="block text-[10px] text-[#9ea2ab] mb-1">
                          Gaya
                        </label>
                        <select
                          id="insLayerPreset"
                          value={selectedLayer.preset || 'title'}
                          onChange={(e) =>
                            onUpdateSelectedLayer({ preset: e.target.value as TextPresetId }, true)
                          }
                          className="w-full bg-[#25272c] border border-[#3d4149] rounded px-2 py-1.5 text-[11px] text-white"
                        >
                          <option value="title">Judul Besar</option>
                          <option value="subtitle">Subtitle</option>
                          <option value="lower-third">Lower Third</option>
                          <option value="caption">Keterangan</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="insLayerColor" className="block text-[10px] text-[#9ea2ab] mb-1">
                          Warna
                        </label>
                        <input
                          id="insLayerColor"
                          type="color"
                          value={selectedLayer.color || '#ffffff'}
                          onChange={(e) => onUpdateSelectedLayer({ color: e.target.value }, true)}
                          className="w-full h-8 rounded bg-[#25272c] border border-[#3d4149] p-0.5 cursor-pointer"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                        <label htmlFor="insLayerFontSize">Ukuran Font</label>
                        <span className="font-mono tabular-nums">{Math.round(selectedLayer.fontSize || 36)} px</span>
                      </div>
                      <input
                        id="insLayerFontSize"
                        type="range"
                        min={12}
                        max={120}
                        value={Math.round(selectedLayer.fontSize || 36)}
                        onChange={(e) => onUpdateSelectedLayer({ fontSize: Number(e.target.value) }, false)}
                        onMouseUp={() => onUpdateSelectedLayer({}, true)}
                        className="w-full"
                      />
                    </div>
                  </>
                )}

                <div>
                  <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                    <label htmlFor="insLayerX">Posisi X</label>
                    <span className="font-mono tabular-nums">{Math.round(selectedLayer.x)}%</span>
                  </div>
                  <input
                    id="insLayerX"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selectedLayer.x)}
                    onChange={(e) => onUpdateSelectedLayer({ x: Number(e.target.value) }, false)}
                    onMouseUp={() => onUpdateSelectedLayer({}, true)}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                    <label htmlFor="insLayerY">Posisi Y</label>
                    <span className="font-mono tabular-nums">{Math.round(selectedLayer.y)}%</span>
                  </div>
                  <input
                    id="insLayerY"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selectedLayer.y)}
                    onChange={(e) => onUpdateSelectedLayer({ y: Number(e.target.value) }, false)}
                    onMouseUp={() => onUpdateSelectedLayer({}, true)}
                    className="w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label htmlFor="insLayerStart" className="block text-[10px] text-[#9ea2ab] mb-0.5">
                      Mulai (dtk)
                    </label>
                    <input
                      id="insLayerStart"
                      type="number"
                      step={0.1}
                      min={0}
                      value={Number(selectedLayer.start.toFixed(2))}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        if (v < selectedLayer.end - 0.1) onUpdateSelectedLayer({ start: v }, true);
                      }}
                      className="w-full bg-[#25272c] border border-[#3d4149] rounded px-2 py-1 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="insLayerEnd" className="block text-[10px] text-[#9ea2ab] mb-0.5">
                      Selesai (dtk)
                    </label>
                    <input
                      id="insLayerEnd"
                      type="number"
                      step={0.1}
                      min={0.2}
                      value={Number(selectedLayer.end.toFixed(2))}
                      onChange={(e) => {
                        const v = Math.max(selectedLayer.start + 0.15, Number(e.target.value) || 0.2);
                        onUpdateSelectedLayer({ end: v }, true);
                      }}
                      className="w-full bg-[#25272c] border border-[#3d4149] rounded px-2 py-1 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onDeleteSelectedLayer}
                  className="w-full py-1.5 rounded bg-[#341f25] border border-[#633943] text-[11px] text-[#ffb0ba] hover:bg-[#482730] cursor-pointer"
                >
                  Hapus Layer Terpilih
                </button>
              </>
            )}
          </div>
        )}

        {/* TAB 4: EFEK & PENYESUAIAN WARNA (NOW FULLY WIRED!) */}
        {activeTab === 'effects' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#f3f4f6] whitespace-nowrap">Penyesuaian Warna</span>
              <button
                type="button"
                onClick={onResetLook}
                className="text-[10px] text-[#45dfbd] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reset
              </button>
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                <label htmlFor="insBright">Kecerahan</label>
                <span className="font-mono tabular-nums">{colorAdjustments.brightness}%</span>
              </div>
              <input
                id="insBright"
                type="range"
                min={50}
                max={150}
                value={colorAdjustments.brightness}
                onChange={(e) => onSetColorAdjustments({ brightness: Number(e.target.value) }, false)}
                onMouseUp={() => onSetColorAdjustments({}, true)}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                <label htmlFor="insContrast">Kontras</label>
                <span className="font-mono tabular-nums">{colorAdjustments.contrast}%</span>
              </div>
              <input
                id="insContrast"
                type="range"
                min={50}
                max={150}
                value={colorAdjustments.contrast}
                onChange={(e) => onSetColorAdjustments({ contrast: Number(e.target.value) }, false)}
                onMouseUp={() => onSetColorAdjustments({}, true)}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                <label htmlFor="insSaturate">Saturasi</label>
                <span className="font-mono tabular-nums">{colorAdjustments.saturate}%</span>
              </div>
              <input
                id="insSaturate"
                type="range"
                min={0}
                max={200}
                value={colorAdjustments.saturate}
                onChange={(e) => onSetColorAdjustments({ saturate: Number(e.target.value) }, false)}
                onMouseUp={() => onSetColorAdjustments({}, true)}
                className="w-full"
              />
            </div>

            <div className="border-t border-[#303238] pt-3 flex flex-col gap-2">
              <div className="font-semibold text-[#f3f4f6]">Filter Cepat</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['none', 'bright', 'warm', 'vintage', 'bw', 'cool', 'vivid'] as FilterPresetId[]).map((fid) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => onSetFilter(fid)}
                    className={`py-1.5 rounded border text-[10px] capitalize cursor-pointer ${
                      filterId === fid
                        ? 'bg-[#263530] border-[#20c6a3] text-white'
                        : 'bg-[#25272b] border-[#383b42] text-[#c5c8d0]'
                    }`}
                  >
                    {fid === 'none' ? 'Asli' : fid}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#303238] pt-3 flex flex-col gap-2">
              <div className="font-semibold text-[#f3f4f6]">Efek Aktif</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['none', 'soft', 'dream', 'mono', 'warm', 'vintage'] as EffectPresetId[]).map((eid) => (
                  <button
                    key={eid}
                    type="button"
                    onClick={() => onSetEffect(eid)}
                    className={`py-1.5 rounded border text-[10px] capitalize cursor-pointer ${
                      effectId === eid
                        ? 'bg-[#263530] border-[#20c6a3] text-white'
                        : 'bg-[#25272b] border-[#383b42] text-[#c5c8d0]'
                    }`}
                  >
                    {eid === 'none' ? 'Normal' : eid}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: TRANSISI (NOW FULLY WIRED!) */}
        {activeTab === 'transition' && (
          <div className="flex flex-col gap-3">
            <div className="font-semibold text-[#f3f4f6]">Pengaturan Transisi</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['fade', 'flash', 'zoom', 'slide'] as TransitionType[]).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => onSetSelectedTransitionType(tr)}
                  className={`py-2 rounded border text-xs capitalize font-medium cursor-pointer ${
                    selectedTransitionType === tr
                      ? 'bg-[#263530] border-[#20c6a3] text-white'
                      : 'bg-[#25272b] border-[#383b42] text-[#c5c8d0]'
                  }`}
                >
                  {tr}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-[#9ea2ab] mb-0.5">
                <label htmlFor="insTransDur">Durasi</label>
                <span className="font-mono tabular-nums">{(transitionDurationMs / 1000).toFixed(2)} dtk</span>
              </div>
              <input
                id="insTransDur"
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
              Terapkan ke Sambungan Klip
            </button>

            <div className="border-t border-[#303238] pt-2.5 flex flex-col gap-1.5">
              <div className="text-[11px] font-semibold">Daftar Transisi Aktif</div>
              {clipTransitions.filter(Boolean).length === 0 ? (
                <p className="text-[11px] text-[#8e949f]">Belum ada transisi pada timeline.</p>
              ) : (
                clipTransitions.map((tr, idx) =>
                  tr ? (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 rounded bg-[#25272b] border border-[#383b42] text-[11px]"
                    >
                      <span>
                        Klip {idx + 1}→{idx + 2}: <strong className="text-[#45dfbd] uppercase">{tr.type}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveTransition(idx)}
                        aria-label={`Hapus transisi ${idx + 1}`}
                        className="text-[#ffb0ba] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : null,
                )
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
