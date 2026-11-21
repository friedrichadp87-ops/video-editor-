import React, { useEffect, useRef, useState } from 'react';
import { Download, Play, Plus, X } from 'lucide-react';
import type { AspectRatioValue, AutoSplitPart, MediaItem } from '../types/editor';
import {
  aspectRatioNumeric,
  buildAutoSplitParts,
  formatSplitClock,
  makeStoreZip,
} from '../engine/editorLogic';
import { mediaUrl, readVideoMetadata } from '../engine/mediaUtils';
import { renderAutoSplitPartBlob, sanitizeFilename, triggerBlobDownload } from '../engine/exportEngine';

interface AutoSplitModalProps {
  open: boolean;
  mediaItems: MediaItem[];
  ratio: AspectRatioValue;
  posX: number;
  posY: number;
  zoom: number;
  camera: string;
  cssFilter: string;
  onChangeRatio: (r: AspectRatioValue) => void;
  onAddPartsToTimeline: (mediaId: string, parts: AutoSplitPart[]) => void;
  onOpenImport: () => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const AutoSplitModal: React.FC<AutoSplitModalProps> = ({
  open,
  mediaItems,
  ratio,
  posX,
  posY,
  zoom,
  camera,
  cssFilter,
  onChangeRatio,
  onAddPartsToTimeline,
  onOpenImport,
  onToast,
  onClose,
}) => {
  const videos = mediaItems.filter((m) => m.type.startsWith('video/'));
  const [sourceId, setSourceId] = useState<string>('');
  const [minutes, setMinutes] = useState<number>(0);
  const [seconds, setSeconds] = useState<number>(2);
  const [sourceDuration, setSourceDuration] = useState<number>(0);
  const [parts, setParts] = useState<AutoSplitPart[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Pilih video sumber dan tekan Hitung Potongan.');
  const [previewIndex, setPreviewIndex] = useState<number>(-1);
  const [previewAll, setPreviewAll] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    if (!sourceId || !videos.some((v) => v.id === sourceId && !v.offline)) {
      const ready = videos.find((v) => !v.offline);
      if (ready) setSourceId(ready.id);
    }
  }, [open, videos, sourceId]);

  if (!open) return null;

  const selectedItem = videos.find((v) => v.id === sourceId) || null;

  const handleAnalyze = async () => {
    if (!selectedItem || selectedItem.offline) {
      onToast('Impor atau pilih video yang tersedia terlebih dahulu.');
      return;
    }
    const targetSec = Math.max(0, Math.floor(minutes) * 60 + Math.floor(seconds));
    if (targetSec <= 0) {
      onToast('Durasi target harus lebih dari 0 detik.');
      return;
    }
    setStatus('Membaca durasi video...');
    try {
      const meta = await readVideoMetadata(selectedItem);
      const calculated = buildAutoSplitParts(meta.duration, targetSec);
      setSourceDuration(meta.duration);
      setParts(calculated);
      setPreviewIndex(-1);
      setStatus(
        `Siap: ${calculated.length} bagian (${formatSplitClock(meta.duration)} total). Sisa video tetap ikut sebagai bagian terakhir.`,
      );
    } catch (err) {
      setStatus(`Gagal menganalisis: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const openPartPreview = (idx: number, playSequence = false) => {
    const part = parts[idx];
    if (!part || !selectedItem) return;
    setPreviewAll(playSequence);
    setPreviewIndex(idx);
    const url = mediaUrl(selectedItem);
    const v = previewVideoRef.current;
    if (v && url) {
      if (v.getAttribute('src') !== url) {
        v.src = url;
        v.load();
      }
      v.currentTime = part.start;
      v.play().catch(() => {});
    }
  };

  const handleExportOne = async (part: AutoSplitPart) => {
    if (!selectedItem || busy) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setProgress(0);
    setStatus(`Mengekspor bagian ${part.index}/${parts.length}...`);
    try {
      const res = await renderAutoSplitPartBlob({
        item: selectedItem,
        part,
        ratio,
        posX,
        posY,
        zoom,
        camera,
        cssFilter,
        signal: ctrl.signal,
        onProgress: (f) => setProgress(Math.round(f * 100)),
      });
      const filename = `${sanitizeFilename(selectedItem.name)}-bagian-${String(part.index).padStart(2, '0')}.${res.ext}`;
      triggerBlobDownload(res.blob, filename);
      setProgress(100);
      setStatus(`Bagian ${part.index} selesai diunduh.`);
      onToast(`Bagian ${part.index} berhasil diunduh.`);
    } catch (err) {
      setStatus(err instanceof Error && err.name === 'AbortError' ? 'Dibatalkan.' : `Gagal: ${String(err)}`);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const handleExportZip = async () => {
    if (!selectedItem || !parts.length || busy) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setProgress(0);
    const entries: Array<{ name: string; blob: Blob }> = [];
    try {
      const base = sanitizeFilename(selectedItem.name);
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        setStatus(`Mengekspor bagian ${i + 1}/${parts.length}...`);
        const res = await renderAutoSplitPartBlob({
          item: selectedItem,
          part,
          ratio,
          posX,
          posY,
          zoom,
          camera,
          cssFilter,
          signal: ctrl.signal,
          onProgress: (f) => setProgress(Math.round(((i + f) / parts.length) * 100)),
        });
        entries.push({
          name: `${base}-bagian-${String(i + 1).padStart(2, '0')}-dari-${String(parts.length).padStart(2, '0')}.${res.ext}`,
          blob: res.blob,
        });
      }
      setStatus('Menyusun arsip ZIP...');
      const zip = await makeStoreZip(entries);
      triggerBlobDownload(zip, `${base}-potongan-otomatis.zip`);
      setProgress(100);
      setStatus(`Selesai! ${entries.length} bagian disimpan dalam file ZIP.`);
      onToast(`${entries.length} bagian berhasil diekspor ke ZIP.`);
    } catch (err) {
      setStatus(err instanceof Error && err.name === 'AbortError' ? 'Ekspor ZIP dibatalkan.' : `Gagal: ${String(err)}`);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="autoSplitTitle"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-[#1d1e22] border border-[#3f424b] rounded-xl shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3.5 border-b border-[#303238] flex items-center justify-between">
          <strong id="autoSplitTitle" className="text-sm font-semibold text-white">
            Potong Otomatis berdasarkan Durasi
          </strong>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Tutup modal potong otomatis"
            className="p-1 rounded text-[#a0a3ab] hover:bg-[#303238] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto max-h-[72vh] flex flex-col gap-3 text-xs">
          <p className="text-[#9ca1a9] leading-relaxed">
            Potong satu video menjadi beberapa bagian berurutan dengan durasi target. Sisa video di akhir tetap dipertahankan sebagai potongan terakhir.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-[1.6fr_1fr_90px_90px] gap-2.5 items-end">
            <div>
              <label htmlFor="asSource" className="block text-[11px] text-[#9ca1a9] mb-1">Video sumber</label>
              <select
                id="asSource"
                disabled={busy || !videos.length}
                value={sourceId}
                onChange={(e) => {
                  setSourceId(e.target.value);
                  setParts([]);
                  setPreviewIndex(-1);
                }}
                className="w-full bg-[#26282d] border border-[#42454d] rounded px-2 py-1.5 text-white"
              >
                {videos.length === 0 ? (
                  <option value="">Impor video terlebih dahulu</option>
                ) : (
                  videos.map((v) => (
                    <option key={v.id} value={v.id} disabled={!!v.offline}>
                      {v.name}{v.offline ? ' (offline)' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="asRatio" className="block text-[11px] text-[#9ca1a9] mb-1">Rasio output</label>
              <select
                id="asRatio"
                disabled={busy}
                value={ratio}
                onChange={(e) => onChangeRatio(e.target.value as AspectRatioValue)}
                className="w-full bg-[#26282d] border border-[#42454d] rounded px-2 py-1.5 text-white"
              >
                <option value="original">Asli</option>
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
                <option value="4:5">4:5</option>
                <option value="3:4">3:4</option>
              </select>
            </div>

            <div>
              <label htmlFor="asMin" className="block text-[11px] text-[#9ca1a9] mb-1">Menit</label>
              <input
                id="asMin"
                type="number"
                min={0}
                max={999}
                value={minutes}
                onChange={(e) => setMinutes(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-[#26282d] border border-[#42454d] rounded px-2 py-1.5 text-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="asSec" className="block text-[11px] text-[#9ca1a9] mb-1">Detik</label>
              <input
                id="asSec"
                type="number"
                min={0}
                max={59}
                value={seconds}
                onChange={(e) => setSeconds(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                className="w-full bg-[#26282d] border border-[#42454d] rounded px-2 py-1.5 text-white font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !selectedItem}
              onClick={handleAnalyze}
              className="px-3.5 py-1.5 rounded bg-[#20c6a3] text-[#071713] font-bold hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              Hitung Potongan
            </button>
            <button
              type="button"
              disabled={busy || !parts.length}
              onClick={() => openPartPreview(0, true)}
              className="flex items-center gap-1 px-3 py-1.5 rounded bg-[#26282d] border border-[#42454d] text-[#e5e7eb] hover:bg-[#303238] disabled:opacity-40 cursor-pointer"
            >
              <Play className="w-3 h-3" />
              Pratinjau Semua
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onOpenImport}
              className="flex items-center gap-1 px-3 py-1.5 rounded bg-[#26282d] border border-[#42454d] text-[#e5e7eb] hover:bg-[#303238] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Impor Video
            </button>
          </div>

          {/* Live Part Preview */}
          {previewIndex >= 0 && parts[previewIndex] && (
            <div className="p-2.5 rounded-md bg-[#25272c] border border-[#3c3f48] flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#e5e7eb]">
                  Pratinjau Bagian {parts[previewIndex].index} · {formatSplitClock(parts[previewIndex].start)}–{formatSplitClock(parts[previewIndex].end)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    previewVideoRef.current?.pause();
                    setPreviewIndex(-1);
                  }}
                  className="text-[11px] text-[#9ca1a9] hover:text-white cursor-pointer"
                >
                  Tutup preview
                </button>
              </div>
              <div className="flex justify-center bg-black rounded p-2">
                <div
                  style={{ aspectRatio: String(aspectRatioNumeric(ratio, 16, 9)), maxHeight: '220px', width: '100%' }}
                  className="relative overflow-hidden bg-black flex items-center justify-center"
                >
                  <video
                    ref={previewVideoRef}
                    controls
                    playsInline
                    onTimeUpdate={(e) => {
                      const p = parts[previewIndex];
                      if (!p) return;
                      if (e.currentTarget.currentTime >= p.end - 0.03) {
                        if (previewAll && previewIndex < parts.length - 1) {
                          openPartPreview(previewIndex + 1, true);
                        } else {
                          e.currentTarget.pause();
                          setPreviewAll(false);
                        }
                      }
                    }}
                    className="w-full h-full object-cover"
                    style={{ filter: cssFilter }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Parts List */}
          {parts.length > 0 && (
            <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
              {parts.map((part) => (
                <div
                  key={part.index}
                  className="flex items-center gap-3 px-2.5 py-2 rounded bg-[#25272b] border border-[#34373f]"
                >
                  <span className="font-mono font-bold text-[#20c6a3] w-6">
                    {String(part.index).padStart(2, '0')}
                  </span>
                  <span className="font-mono tabular-nums text-[#e5e7eb] flex-1">
                    {formatSplitClock(part.start)} – {formatSplitClock(part.end)}
                  </span>
                  <span className="font-mono tabular-nums text-[#9ca1a9]">
                    {formatSplitClock(part.duration)}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openPartPreview(part.index - 1, false)}
                    className="px-2 py-1 rounded bg-[#303238] border border-[#454850] text-[10px] hover:border-[#20c6a3] cursor-pointer"
                  >
                    Pratinjau
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleExportOne(part)}
                    className="px-2 py-1 rounded bg-[#303238] border border-[#454850] text-[10px] hover:border-[#20c6a3] cursor-pointer"
                  >
                    Unduh
                  </button>
                </div>
              ))}
            </div>
          )}

          {busy && (
            <div className="h-2 rounded-full bg-[#303238] overflow-hidden">
              <div className="h-full bg-[#20c6a3] transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}

          <p className="text-[11px] text-[#9ca1a9] tabular-nums">
            {status}
            {sourceDuration > 0 ? ` (Total sumber: ${formatSplitClock(sourceDuration)})` : ''}
          </p>
        </div>

        <div className="px-4 py-3 border-t border-[#303238] flex flex-wrap items-center justify-end gap-2">
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="px-3.5 py-2 rounded text-xs bg-[#3b1c23] border border-[#8f3241] text-[#ffb0ba] cursor-pointer"
            >
              Batalkan
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded text-xs bg-[#26282d] border border-[#3f424b] text-[#e5e7eb] hover:bg-[#303238] cursor-pointer"
            >
              Tutup
            </button>
          )}
          <button
            type="button"
            disabled={busy || !parts.length || !selectedItem}
            onClick={() => {
              if (selectedItem) {
                onAddPartsToTimeline(selectedItem.id, parts);
                onClose();
              }
            }}
            className="px-3.5 py-2 rounded text-xs bg-[#26282d] border border-[#454850] text-[#e5e7eb] hover:bg-[#303238] disabled:opacity-40 cursor-pointer"
          >
            Tambahkan ke Timeline
          </button>
          <button
            type="button"
            disabled={busy || !parts.length || !selectedItem}
            onClick={handleExportZip}
            className="flex items-center gap-1.5 px-4 py-2 rounded text-xs font-bold bg-[#20c6a3] text-[#071713] hover:brightness-110 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor Semua sebagai ZIP
          </button>
        </div>
      </div>
    </div>
  );
};
