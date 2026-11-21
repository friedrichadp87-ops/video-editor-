import React, { useEffect, useRef, useState } from 'react';
import {
  Film,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Upload,
} from 'lucide-react';
import type {
  ActiveTransitionState,
  AspectRatioValue,
  EditorLayer,
  MediaItem,
  VideoClip,
} from '../types/editor';
import { aspectRatioNumeric, fmtTimecode } from '../engine/editorLogic';
import { mediaUrl } from '../engine/mediaUtils';

interface PreviewPanelProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  overlayVideoRefs: React.MutableRefObject<Map<string, HTMLVideoElement>>;
  canvasWrapRef: React.RefObject<HTMLDivElement | null>;
  previewMode: 'empty' | 'media' | 'timeline';
  isPlaying: boolean;
  currentTime: number;
  totalDuration: number;
  fps: number;
  ratio: AspectRatioValue;
  posX: number;
  posY: number;
  zoom: number;
  cssFilter: string;
  trackingOn: boolean;
  showPreviewLayers: boolean;
  activeOverlayClips: VideoClip[];
  activeBaseClip: VideoClip | null;
  activeTransition: ActiveTransitionState | null;
  editorLayers: EditorLayer[];
  overlayTrackOrder: string[];
  mediaItems: MediaItem[];
  selectedLayerId: string | null;
  selectedVideoClipId: string | null;
  previewQuality: string;
  previewFitMode: 'fit' | 'fill';
  onTogglePlay: () => void;
  onStepFrame: (deltaFrames: number) => void;
  onChangeRatio: (r: AspectRatioValue) => void;
  onChangeQuality: (q: string) => void;
  onToggleFitMode: () => void;
  onSelectLayer: (id: string) => void;
  onTransformLayer: (id: string, patch: Partial<EditorLayer>, commit: boolean) => void;
  onTransformVideoClip: (id: string, patch: Partial<VideoClip>, commit: boolean) => void;
  onOpenUpload: () => void;
  onLoadDemoQuick: () => void;
}

export const PreviewPanel: React.FC<PreviewPanelProps> = ({
  videoRef,
  overlayVideoRefs,
  canvasWrapRef,
  previewMode,
  isPlaying,
  currentTime,
  totalDuration,
  fps,
  ratio,
  posX,
  posY,
  zoom,
  cssFilter,
  trackingOn,
  showPreviewLayers,
  activeOverlayClips,
  activeBaseClip,
  activeTransition,
  editorLayers,
  overlayTrackOrder,
  mediaItems,
  selectedLayerId,
  selectedVideoClipId,
  previewQuality,
  previewFitMode,
  onTogglePlay,
  onStepFrame,
  onChangeRatio,
  onChangeQuality,
  onToggleFitMode,
  onSelectLayer,
  onTransformLayer,
  onTransformVideoClip,
  onOpenUpload,
  onLoadDemoQuick,
}) => {
  const [volLevels, setVolLevels] = useState<[number, number]>([12, 12]);
  const dragRef = useRef<{
    kind: 'layer' | 'video';
    id: string;
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    origFontSize: number;
  } | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      setVolLevels([10, 10]);
      return;
    }
    const id = window.setInterval(() => {
      setVolLevels([
        Math.round(30 + Math.random() * 62),
        Math.round(30 + Math.random() * 62),
      ]);
    }, 140);
    return () => clearInterval(id);
  }, [isPlaying]);

  const videoEl = videoRef.current;
  const sourceW = videoEl?.videoWidth || 16;
  const sourceH = videoEl?.videoHeight || 9;
  const numericAspect = aspectRatioNumeric(ratio, sourceW, sourceH);

  // Ordered visible layers at currentTime
  const visibleLayers = showPreviewLayers
    ? [...editorLayers]
        .filter((l) => currentTime >= l.start && currentTime < l.end)
        .sort((a, b) => {
          const pa = a.type === 'text' ? overlayTrackOrder.length + 1 : Math.max(0, overlayTrackOrder.indexOf(a.track));
          const pb = b.type === 'text' ? overlayTrackOrder.length + 1 : Math.max(0, overlayTrackOrder.indexOf(b.track));
          return pa - pb;
        })
    : [];

  // Compute live transition CSS style on preview video stage
  let transitionStyle: React.CSSProperties = {};
  let flashOpacity = 0;
  if (activeTransition) {
    const { type, progress, phase } = activeTransition;
    const k = phase === 'out' ? 1 - progress * 2 : (progress - 0.5) * 2;
    if (type === 'fade') {
      transitionStyle = { opacity: Math.max(0.08, k) };
    } else if (type === 'zoom') {
      const z = phase === 'out' ? 1 + (1 - k) * 0.14 : 0.88 + k * 0.12;
      transitionStyle = { transform: `scale(${z.toFixed(3)})`, opacity: Math.max(0.2, k) };
    } else if (type === 'slide') {
      const pct = phase === 'out' ? -(1 - k) * 22 : (1 - k) * 22;
      transitionStyle = { transform: `translateX(${pct.toFixed(1)}%)`, opacity: Math.max(0.25, k) };
    } else if (type === 'flash') {
      flashOpacity = Math.max(0, 1 - Math.abs(progress - 0.5) * 2) * 0.85;
    }
  }

  // Base video layout preserving Auto Reframe zoom/pan (Fixes wipe-out bug!)
  const baseIsMain = !activeBaseClip || activeBaseClip.track === 'video';
  const baseLayout = activeBaseClip
    ? {
        x: activeBaseClip.layoutX,
        y: activeBaseClip.layoutY,
        w: activeBaseClip.layoutWidth,
        h: activeBaseClip.layoutHeight,
        opacity: (activeBaseClip.opacity ?? 100) / 100,
      }
    : { x: 50, y: 50, w: 100, h: 100, opacity: 1 };

  const baseVideoStyle: React.CSSProperties = {
    position: 'absolute',
    left: `${baseLayout.x}%`,
    top: `${baseLayout.y}%`,
    width: `${baseLayout.w}%`,
    height: `${baseLayout.h}%`,
    objectFit: ratio === 'original' && baseIsMain ? 'contain' : 'cover',
    objectPosition: baseIsMain ? `${posX}% ${posY}%` : '50% 50%',
    transformOrigin: baseIsMain ? `${posX}% ${posY}%` : '50% 50%',
    transform: `translate(-50%, -50%) scale(${baseIsMain ? zoom / 100 : 1})`,
    filter: cssFilter,
    opacity: previewMode === 'empty' || (previewMode === 'timeline' && !activeBaseClip) ? 0 : baseLayout.opacity,
    pointerEvents: 'none',
    zIndex: 1,
  };

  // Interactive transform pointer handlers
  const beginDrag = (
    e: React.PointerEvent,
    kind: 'layer' | 'video',
    id: string,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se',
    orig: { x: number; y: number; w: number; h: number; fontSize?: number },
  ) => {
    if (e.button !== 0 || isPlaying) return;
    e.preventDefault();
    e.stopPropagation();
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    dragRef.current = {
      kind,
      id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: orig.x,
      origY: orig.y,
      origW: orig.w,
      origH: orig.h,
      origFontSize: orig.fontSize || 36,
    };

    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dxPct = ((ev.clientX - d.startX) / rect.width) * 100;
      const dyPct = ((ev.clientY - d.startY) / rect.height) * 100;

      if (d.mode === 'move') {
        const nx = Math.max(0, Math.min(100, d.origX + dxPct));
        const ny = Math.max(0, Math.min(100, d.origY + dyPct));
        if (d.kind === 'layer') onTransformLayer(d.id, { x: nx, y: ny }, false);
        else onTransformVideoClip(d.id, { layoutX: nx, layoutY: ny, layoutCustomized: true }, false);
      } else {
        const signX = d.mode.includes('e') ? 1 : -1;
        const signY = d.mode.includes('s') ? 1 : -1;
        const nw = Math.max(6, Math.min(100, d.origW + signX * dxPct * 2));
        const nh = Math.max(6, Math.min(100, d.origH + signY * dyPct * 2));
        if (d.kind === 'layer') {
          const targetLayer = editorLayers.find((l) => l.id === d.id);
          if (targetLayer?.type === 'text') {
            const scale = Math.max(0.3, Math.min(3, nw / Math.max(10, d.origW)));
            onTransformLayer(d.id, { fontSize: Math.max(12, Math.min(120, Math.round(d.origFontSize * scale))) }, false);
          } else {
            onTransformLayer(d.id, { width: nw, height: nh }, false);
          }
        } else {
          onTransformVideoClip(d.id, { layoutWidth: nw, layoutHeight: nh, layoutCustomized: true }, false);
        }
      }
    };

    const onUp = () => {
      const d = dragRef.current;
      dragRef.current = null;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      if (d) {
        if (d.kind === 'layer') onTransformLayer(d.id, {}, true);
        else onTransformVideoClip(d.id, {}, true);
      }
    };

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  };

  const showEmptyOverlay =
    previewMode === 'empty' && visibleLayers.length === 0 && !activeBaseClip && activeOverlayClips.length === 0;

  return (
    <section
      aria-label="Preview video"
      className="flex-1 min-w-0 h-full min-h-0 bg-[#1b1c20] border border-[#303238] rounded-md flex flex-col overflow-hidden"
    >
      {/* Preview Stage */}
      <div className="flex-1 min-h-0 bg-[#141518] flex items-center justify-center p-3 overflow-hidden relative">
        <div
          ref={canvasWrapRef}
          data-testid="preview-stage"
          style={{
            aspectRatio: String(numericAspect),
            height: previewFitMode === 'fill' ? '100%' : '100%',
            maxWidth: '100%',
            maxHeight: previewFitMode === 'fill' ? '100%' : '390px',
          }}
          className="relative bg-black border border-[#3f424b] rounded-sm overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.4)]"
        >
          {/* Transition wrapper */}
          <div className="absolute inset-0" style={transitionStyle}>
            {/* Primary base video element */}
            <video ref={videoRef} playsInline preload="auto" style={baseVideoStyle} />

            {/* Additional stacked video layers (Video 2, Video 3...) */}
            {activeOverlayClips.map((clip, idx) => {
              const item = mediaItems.find((m) => m.id === clip.mediaId);
              const src = mediaUrl(item);
              const isSelected = selectedVideoClipId === clip.id && !selectedLayerId;
              return (
                <React.Fragment key={clip.id}>
                  <video
                    ref={(el) => {
                      if (el) overlayVideoRefs.current.set(clip.id, el);
                      else overlayVideoRefs.current.delete(clip.id);
                    }}
                    src={src || undefined}
                    playsInline
                    muted
                    preload="auto"
                    style={{
                      position: 'absolute',
                      left: `${clip.layoutX}%`,
                      top: `${clip.layoutY}%`,
                      width: `${clip.layoutWidth}%`,
                      height: `${clip.layoutHeight}%`,
                      transform: 'translate(-50%, -50%)',
                      objectFit: 'cover',
                      filter: cssFilter,
                      opacity: (clip.opacity ?? 100) / 100,
                      zIndex: idx + 2,
                      pointerEvents: 'none',
                    }}
                  />
                  {isSelected && !isPlaying && (
                    <div
                      onPointerDown={(e) =>
                        beginDrag(e, 'video', clip.id, 'move', {
                          x: clip.layoutX,
                          y: clip.layoutY,
                          w: clip.layoutWidth,
                          h: clip.layoutHeight,
                        })
                      }
                      style={{
                        left: `${clip.layoutX}%`,
                        top: `${clip.layoutY}%`,
                        width: `${clip.layoutWidth}%`,
                        height: `${clip.layoutHeight}%`,
                        transform: 'translate(-50%, -50%)',
                        zIndex: 25,
                      }}
                      className="absolute border-2 border-[#45dfbd] cursor-move"
                    >
                      {(['nw', 'ne', 'sw', 'se'] as const).map((h) => (
                        <button
                          key={h}
                          type="button"
                          aria-label={`Ubah ukuran video ${h}`}
                          onPointerDown={(e) =>
                            beginDrag(e, 'video', clip.id, h, {
                              x: clip.layoutX,
                              y: clip.layoutY,
                              w: clip.layoutWidth,
                              h: clip.layoutHeight,
                            })
                          }
                          className={`absolute w-2.5 h-2.5 bg-white border border-[#128e78] rounded-xs ${
                            h === 'nw'
                              ? '-top-1 -left-1 cursor-nwse-resize'
                              : h === 'ne'
                                ? '-top-1 -right-1 cursor-nesw-resize'
                                : h === 'sw'
                                  ? '-bottom-1 -left-1 cursor-nesw-resize'
                                  : '-bottom-1 -right-1 cursor-nwse-resize'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Flash transition overlay */}
          {flashOpacity > 0.01 && (
            <div
              className="absolute inset-0 bg-white pointer-events-none z-20"
              style={{ opacity: flashOpacity }}
            />
          )}

          {/* Editor Layers: Images, Shapes, Text */}
          <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
            {visibleLayers.map((layer) => {
              const isSelected = selectedLayerId === layer.id;
              const imgItem = layer.type === 'image' ? mediaItems.find((m) => m.id === layer.mediaId) : null;
              const imgSrc = imgItem ? mediaUrl(imgItem) : null;

              return (
                <div
                  key={layer.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectLayer(layer.id);
                  }}
                  onPointerDown={(e) =>
                    beginDrag(e, 'layer', layer.id, 'move', {
                      x: layer.x,
                      y: layer.y,
                      w: layer.width || 30,
                      h: layer.height || 20,
                      fontSize: layer.fontSize || 36,
                    })
                  }
                  style={{
                    position: 'absolute',
                    left: `${layer.x}%`,
                    top: `${layer.y}%`,
                    transform: 'translate(-50%, -50%)',
                    width: layer.type === 'text' ? 'auto' : `${layer.width || 26}%`,
                    height: layer.type === 'shape' ? `${layer.height || 16}%` : 'auto',
                    maxWidth: '90%',
                    pointerEvents: 'auto',
                    cursor: isPlaying ? 'default' : 'move',
                  }}
                  className={isSelected && !isPlaying ? 'outline-[1.5px] outline-[#45dfbd] outline-offset-2' : ''}
                >
                  {layer.type === 'text' && (
                    <div
                      style={{
                        fontSize: `${layer.fontSize || 36}px`,
                        color: layer.color || '#ffffff',
                        fontWeight: layer.bold ? 800 : 500,
                        textAlign: layer.align || 'center',
                        textShadow: '0 2px 6px rgba(0,0,0,0.85)',
                        lineHeight: 1.15,
                        whiteSpace: 'pre-wrap',
                        background:
                          layer.preset === 'lower-third' || layer.preset === 'subtitle' || layer.preset === 'caption'
                            ? 'rgba(0,0,0,0.58)'
                            : 'transparent',
                        padding:
                          layer.preset === 'lower-third'
                            ? '0.25em 0.55em'
                            : layer.preset === 'subtitle' || layer.preset === 'caption'
                              ? '0.2em 0.45em'
                              : undefined,
                        borderLeft: layer.preset === 'lower-third' ? '4px solid #20c6a3' : undefined,
                        borderRadius: layer.preset === 'subtitle' || layer.preset === 'caption' ? '4px' : undefined,
                      }}
                    >
                      {layer.text || 'Teks'}
                    </div>
                  )}

                  {layer.type === 'image' && imgSrc && (
                    <img
                      src={imgSrc}
                      alt={layer.name}
                      draggable={false}
                      className="w-full h-auto block select-none drop-shadow"
                    />
                  )}

                  {layer.type === 'shape' && (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        opacity: (layer.opacity ?? 85) / 100,
                        background:
                          layer.shape === 'line' || layer.shape === 'arrow'
                            ? 'transparent'
                            : layer.color || '#20c6a3',
                        border:
                          layer.shape === 'arrow'
                            ? 'none'
                            : layer.shape === 'line'
                              ? `3px solid ${layer.color || '#20c6a3'}`
                              : `2px solid ${layer.color || '#20c6a3'}`,
                        borderRadius: layer.shape === 'circle' ? '50%' : '2px',
                        color: layer.color || '#20c6a3',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: '42px',
                      }}
                    >
                      {layer.shape === 'arrow' ? '➜' : null}
                    </div>
                  )}

                  {/* Corner resize handles for selected layer */}
                  {isSelected && !isPlaying && (
                    <>
                      {(['nw', 'ne', 'sw', 'se'] as const).map((h) => (
                        <button
                          key={h}
                          type="button"
                          aria-label={`Ubah ukuran layer ${h}`}
                          onPointerDown={(e) =>
                            beginDrag(e, 'layer', layer.id, h, {
                              x: layer.x,
                              y: layer.y,
                              w: layer.width || 30,
                              h: layer.height || 20,
                              fontSize: layer.fontSize || 36,
                            })
                          }
                          className={`absolute w-2.5 h-2.5 bg-white border border-[#128e78] rounded-xs ${
                            h === 'nw'
                              ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                              : h === 'ne'
                                ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                                : h === 'sw'
                                  ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                                  : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                          }`}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* AI Tracking Overlay */}
          {trackingOn && !showEmptyOverlay && (
            <div className="absolute inset-0 pointer-events-none z-15">
              <div className="absolute left-2.5 top-2.5 bg-[#1b1c20]/90 border border-[#454850] px-2 py-1 rounded text-[10px] text-[#8ee4c8]">
                Auto Reframe · {ratio === 'original' ? 'Asli' : ratio}
              </div>
              {ratio !== 'original' && (
                <div
                  style={{
                    left: `${Math.max(2, Math.min(72, posX - 13))}%`,
                    top: `${Math.max(2, Math.min(72, posY - 31))}%`,
                    width: '26%',
                    height: '62%',
                  }}
                  className="absolute border-2 border-[#38d9b5] rounded-xs shadow-[0_0_0_9999px_rgba(0,0,0,0.18)]"
                />
              )}
              <div
                style={{ left: `${posX}%`, top: `${posY}%` }}
                className="absolute w-2.5 h-2.5 -ml-1.5 -mt-1.5 rounded-full bg-[#20c6a3] shadow"
              />
            </div>
          )}

          {/* Empty Preview State */}
          {showEmptyOverlay && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center p-6 gap-2.5 bg-[#0c0d10]">
              <Film className="w-8 h-8 text-[#45dfbd]" />
              <strong className="text-sm text-[#f3f4f6]">Belum ada video di timeline</strong>
              <span className="text-[11px] text-[#9ca1a9] max-w-xs">
                Impor video dari PC Anda, seret ke timeline, atau muat klip contoh untuk langsung mencoba editor.
              </span>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#20c6a3] text-[#071713] text-xs font-bold hover:brightness-110 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Video
                </button>
                <button
                  type="button"
                  onClick={onLoadDemoQuick}
                  className="px-3 py-1.5 rounded bg-[#26282d] border border-[#454850] text-xs text-[#e5e7eb] hover:bg-[#303238] cursor-pointer"
                >
                  Isi Klip Contoh
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CapCut-style Playbar */}
      <div className="h-12 flex-none border-t border-[#303238] bg-[#1d1e22] px-3 flex items-center justify-between gap-2 select-none">
        {/* Left: Timecode + Volume Meter */}
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="font-mono text-xs tabular-nums whitespace-nowrap">
            <span className="text-[#45dfbd]">{fmtTimecode(currentTime, fps)}</span>
            <span className="text-[#4a4e57] mx-1">/</span>
            <span className="text-[#8d929b]">{fmtTimecode(totalDuration, fps)}</span>
          </div>

          <div className="hidden sm:flex items-end gap-0.5 h-4" aria-hidden="true" title="Level audio preview">
            <div className="w-1.5 h-full bg-white/10 rounded-xs overflow-hidden flex items-end">
              <div
                className="w-full bg-[#20c6a3] transition-all duration-100"
                style={{ height: `${volLevels[0]}%` }}
              />
            </div>
            <div className="w-1.5 h-full bg-white/10 rounded-xs overflow-hidden flex items-end">
              <div
                className="w-full bg-[#20c6a3] transition-all duration-100"
                style={{ height: `${volLevels[1]}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center: Transport Controls */}
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            title="Mundur 1 frame (←)"
            aria-label="Mundur 1 frame"
            className="w-8 h-8 rounded-full grid place-items-center text-[#c5c8d0] hover:bg-[#2a2c32] hover:text-white cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title="Putar / Jeda (Space)"
            aria-label={isPlaying ? 'Jeda preview' : 'Putar preview'}
            className="w-9 h-9 rounded-full grid place-items-center bg-[#26282e] border border-[#3f424b] text-white hover:border-[#20c6a3] hover:text-[#45dfbd] cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            title="Maju 1 frame (→)"
            aria-label="Maju 1 frame"
            className="w-8 h-8 rounded-full grid place-items-center text-[#c5c8d0] hover:bg-[#2a2c32] hover:text-white cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: Quality, Fit, Ratio, Fullscreen (ALL WIRED!) */}
        <div className="flex items-center justify-end gap-1.5 flex-1 min-w-0">
          <select
            aria-label="Kualitas preview"
            value={previewQuality}
            onChange={(e) => onChangeQuality(e.target.value)}
            className="bg-[#282a2f] border border-[#44474f] rounded px-1.5 py-1 text-[10px] text-[#dbdde2] cursor-pointer"
          >
            <option value="Penuh">Penuh</option>
            <option value="1080p">1080p</option>
            <option value="720p">720p</option>
            <option value="540p">540p</option>
          </select>

          <button
            type="button"
            onClick={onToggleFitMode}
            title={previewFitMode === 'fit' ? 'Perbesar memenuhi area preview' : 'Sesuaikan ke bingkai'}
            aria-label="Sesuaikan tampilan preview"
            className="p-1.5 rounded text-[#aeb2ba] hover:text-[#45dfbd] hover:bg-[#282a2f] cursor-pointer"
          >
            {previewFitMode === 'fit' ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>

          <select
            aria-label="Rasio aspek preview"
            value={ratio}
            onChange={(e) => onChangeRatio(e.target.value as AspectRatioValue)}
            className="bg-[#282a2f] border border-[#44474f] rounded px-1.5 py-1 text-[10px] text-[#dbdde2] cursor-pointer"
          >
            <option value="original">Asli</option>
            <option value="16:9">16:9</option>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="4:5">4:5</option>
            <option value="3:4">3:4</option>
          </select>

          <button
            type="button"
            onClick={() => canvasWrapRef.current?.requestFullscreen?.().catch(() => {})}
            title="Layar penuh"
            aria-label="Layar penuh preview"
            className="px-1.5 py-1 rounded text-xs text-[#aeb2ba] hover:text-[#45dfbd] hover:bg-[#282a2f] cursor-pointer"
          >
            ⤢
          </button>
        </div>
      </div>
    </section>
  );
};
