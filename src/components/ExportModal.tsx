import React from 'react';
import { Download, X } from 'lucide-react';
import type { AspectRatioValue, ExportSettings } from '../types/editor';

interface ExportModalProps {
  open: boolean;
  settings: ExportSettings;
  exporting: boolean;
  progress: number;
  statusMessage: string;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
  onSelectPreset: (presetName: string, ratio: AspectRatioValue) => void;
  onStartExport: () => void;
  onCancelExport: () => void;
  onClose: () => void;
}

const SOCIAL_PRESETS: Array<{ name: string; title: string; ratioLabel: string; ratio: AspectRatioValue }> = [
  { name: 'YouTube (16:9)', title: 'YouTube', ratioLabel: '16:9', ratio: '16:9' },
  { name: 'YouTube Shorts (9:16)', title: 'Shorts', ratioLabel: '9:16', ratio: '9:16' },
  { name: 'TikTok (9:16)', title: 'TikTok', ratioLabel: '9:16', ratio: '9:16' },
  { name: 'Instagram Reels (9:16)', title: 'Reels', ratioLabel: '9:16', ratio: '9:16' },
  { name: 'Instagram Post (1:1)', title: 'Instagram', ratioLabel: '1:1', ratio: '1:1' },
  { name: 'Facebook (1:1)', title: 'Facebook', ratioLabel: '1:1', ratio: '1:1' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  settings,
  exporting,
  progress,
  statusMessage,
  onUpdateSettings,
  onSelectPreset,
  onStartExport,
  onCancelExport,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exportModalTitle"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-[#1d1e22] border border-[#3f424b] rounded-xl shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3.5 border-b border-[#303238] flex items-center justify-between">
          <strong id="exportModalTitle" className="text-sm font-semibold text-white">
            Ekspor Video
          </strong>
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            aria-label="Tutup modal ekspor"
            className="p-1 rounded text-[#a0a3ab] hover:bg-[#303238] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto max-h-[70vh] flex flex-col gap-3 text-xs">
          <div className="grid grid-cols-[1fr_180px] items-center gap-2.5">
            <label htmlFor="expRes" className="text-[#a0a3ab]">Resolusi</label>
            <select
              id="expRes"
              disabled={exporting}
              value={settings.resolution}
              onChange={(e) => onUpdateSettings({ resolution: e.target.value as ExportSettings['resolution'] })}
              className="bg-[#26282d] border border-[#42454d] rounded px-2.5 py-1.5 text-white"
            >
              <option value="720p">720p (HD)</option>
              <option value="1080p (Full HD)">1080p (Full HD)</option>
              <option value="1440p">1440p (2K)</option>
              <option value="4K">4K (Ultra HD)</option>
            </select>

            <label htmlFor="expFps" className="text-[#a0a3ab]">Frame Rate (FPS)</label>
            <select
              id="expFps"
              disabled={exporting}
              value={settings.fps}
              onChange={(e) => onUpdateSettings({ fps: Number(e.target.value) })}
              className="bg-[#26282d] border border-[#42454d] rounded px-2.5 py-1.5 text-white"
            >
              <option value={24}>24 fps</option>
              <option value={25}>25 fps</option>
              <option value={30}>30 fps</option>
              <option value={50}>50 fps</option>
              <option value={60}>60 fps</option>
            </select>

            <label htmlFor="expFmt" className="text-[#a0a3ab]">Format</label>
            <select
              id="expFmt"
              disabled={exporting}
              value={settings.format}
              onChange={(e) => onUpdateSettings({ format: e.target.value as 'MP4' | 'WebM' })}
              className="bg-[#26282d] border border-[#42454d] rounded px-2.5 py-1.5 text-white"
            >
              <option value="MP4">MP4 (jika didukung browser)</option>
              <option value="WebM">WebM (VP9 / VP8)</option>
            </select>

            <label htmlFor="expCodec" className="text-[#a0a3ab]">Codec</label>
            <select
              id="expCodec"
              disabled={exporting}
              value={settings.codec}
              onChange={(e) => onUpdateSettings({ codec: e.target.value as 'H.264' | 'VP9' | 'VP8' })}
              className="bg-[#26282d] border border-[#42454d] rounded px-2.5 py-1.5 text-white"
            >
              <option value="H.264">H.264</option>
              <option value="VP9">VP9</option>
              <option value="VP8">VP8</option>
            </select>

            <label htmlFor="expPreset" className="text-[#a0a3ab]">Preset Sosial Media</label>
            <select
              id="expPreset"
              disabled={exporting}
              value={settings.preset}
              onChange={(e) => {
                const name = e.target.value;
                const found = SOCIAL_PRESETS.find((p) => p.name === name);
                onSelectPreset(name, found ? found.ratio : '16:9');
              }}
              className="bg-[#26282d] border border-[#42454d] rounded px-2.5 py-1.5 text-white"
            >
              {SOCIAL_PRESETS.map((p) => (
                <option key={p.name} value={p.name}>{p.name}</option>
              ))}
              <option value="Custom">Custom</option>
            </select>
          </div>

          {/* Progress Bar */}
          {(exporting || progress > 0) && (
            <div className="mt-1">
              <div className="h-2 rounded-full bg-[#303238] overflow-hidden">
                <div
                  className="h-full bg-[#20c6a3] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-[11px] text-[#9ca1a9] text-center mt-1.5 tabular-nums">{statusMessage}</p>
            </div>
          )}

          <div className="border-t border-[#303238] pt-3">
            <div className="text-[11px] font-semibold text-[#e5e7eb] mb-2">Preset Cepat</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SOCIAL_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  disabled={exporting}
                  onClick={() => onSelectPreset(p.name, p.ratio)}
                  className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                    settings.preset === p.name
                      ? 'bg-[#263530] border-[#20c6a3] text-white'
                      : 'bg-[#25272b] border-[#383b42] text-[#c5c8d0] hover:bg-[#2f3238]'
                  }`}
                >
                  <div className="text-[11px] font-semibold">{p.title}</div>
                  <div className="text-[10px] text-[#9ca1a9]">{p.ratioLabel}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#303238] flex items-center justify-end gap-2">
          {exporting ? (
            <button
              type="button"
              onClick={onCancelExport}
              className="px-4 py-2 rounded-md text-xs font-medium bg-[#3b1c23] border border-[#8f3241] text-[#ffb0ba] hover:bg-[#4e222b] cursor-pointer"
            >
              Batalkan Ekspor
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md text-xs font-medium bg-[#26282d] border border-[#3f424b] text-[#e5e7eb] hover:bg-[#303238] cursor-pointer"
            >
              Tutup
            </button>
          )}
          <button
            type="button"
            disabled={exporting}
            onClick={onStartExport}
            className="flex items-center gap-1.5 px-5 py-2 rounded-md text-xs font-bold bg-[#20c6a3] text-[#071713] hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Mengekspor...' : 'Mulai Export'}
          </button>
        </div>
      </div>
    </div>
  );
};
