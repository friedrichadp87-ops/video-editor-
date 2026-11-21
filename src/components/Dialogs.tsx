import React, { useEffect, useState } from 'react';
import { Cloud, FolderPlus, Keyboard, X } from 'lucide-react';
import { loadDriveConfig, saveDriveConfig } from '../engine/storageService';

// --- New Project Modal ---
interface NewProjectModalProps {
  open: boolean;
  onCreate: (name: string) => void;
  onClose: () => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({ open, onCreate, onClose }) => {
  const [name, setName] = useState('Project Studio Baru');

  useEffect(() => {
    if (open) setName('Project Studio Baru');
  }, [open]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    onCreate(cleaned);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="newProjTitle"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <form
        onSubmit={submit}
        className="w-full max-w-md bg-[#1d1e22] border border-[#3f424b] rounded-xl shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3.5 border-b border-[#303238] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-[#20c6a3]" />
            <strong id="newProjTitle" className="text-sm font-semibold text-white">
              Buat Project Baru
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1 rounded text-[#a0a3ab] hover:bg-[#303238] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-2.5 text-xs">
          <label htmlFor="newProjectNameInput" className="text-[#a0a3ab]">
            Nama Project
          </label>
          <input
            id="newProjectNameInput"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Vlog Liburan 2026"
            className="bg-[#151619] border border-[#3a3d45] rounded-md px-3 py-2 text-sm text-[#f3f4f6] outline-none focus:border-[#20c6a3]"
          />
          <p className="text-[11px] text-[#7f838d]">
            Project baru akan tersimpan otomatis secara lokal di PC Anda dan dapat disinkronkan ke Cloud.
          </p>
        </div>

        <div className="px-4 py-3 border-t border-[#303238] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-md text-xs font-medium bg-[#222429] border border-[#3a3d45] text-[#e5e7eb] hover:bg-[#2c2f36] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[#20c6a3] text-[#0b1312] hover:bg-[#19a98b] disabled:opacity-50 cursor-pointer"
          >
            Buat Project
          </button>
        </div>
      </form>
    </div>
  );
};

// --- Confirm Dialog ---
interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Lanjutkan',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmDlgTitle"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-[#1d1e22] border border-[#3f424b] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#303238] flex items-center justify-between">
          <strong id="confirmDlgTitle" className="text-sm font-semibold text-white">
            {title}
          </strong>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup"
            className="p-1 rounded text-[#a0a3ab] hover:bg-[#303238] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 text-xs text-[#d1d5db] leading-relaxed">{message}</div>

        <div className="px-4 py-3 border-t border-[#303238] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[#222429] border border-[#3a3d45] text-[#e5e7eb] hover:bg-[#2c2f36] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              danger
                ? 'bg-[#ef4444] text-white hover:bg-[#dc2626]'
                : 'bg-[#20c6a3] text-[#0b1312] hover:bg-[#19a98b]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Google Drive OAuth Config Modal ---
interface DriveConfigModalProps {
  open: boolean;
  onSaved: (summary: string) => void;
  onClose: () => void;
}

export const DriveConfigModal: React.FC<DriveConfigModalProps> = ({ open, onSaved, onClose }) => {
  const [clientId, setClientId] = useState('');
  const [pickerApiKey, setPickerApiKey] = useState('');
  const [pickerAppId, setPickerAppId] = useState('');

  useEffect(() => {
    if (open) {
      const cfg = loadDriveConfig();
      setClientId(cfg.clientId);
      setPickerApiKey(cfg.pickerApiKey);
      setPickerAppId(cfg.pickerAppId);
    }
  }, [open]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveDriveConfig({ clientId, pickerApiKey, pickerAppId });
    const summary = clientId.trim()
      ? 'Google Drive OAuth terkonfigurasi (siap dipakai).'
      : 'Konfigurasi Google Drive dikosongkan.';
    onSaved(summary);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="driveCfgTitle"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-md bg-[#1d1e22] border border-[#3f424b] rounded-xl shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3.5 border-b border-[#303238] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#20c6a3]" />
            <strong id="driveCfgTitle" className="text-sm font-semibold text-white">
              Pengaturan Google Drive OAuth
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1 rounded text-[#a0a3ab] hover:bg-[#303238] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 text-xs">
          <p className="text-[11px] text-[#9ca1a9] leading-relaxed">
            Masukkan kredensial Google Cloud OAuth 2.0 Client ID Anda (opsional) untuk mengunggah atau
            memilih media langsung dari Google Drive. Disimpan hanya di browser PC Anda.
          </p>

          <div className="flex flex-col gap-1">
            <label htmlFor="driveClientId" className="text-[#a0a3ab]">
              OAuth 2.0 Client ID
            </label>
            <input
              id="driveClientId"
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="xxxx.apps.googleusercontent.com"
              className="bg-[#151619] border border-[#3a3d45] rounded-md px-2.5 py-2 text-xs text-[#f3f4f6] outline-none focus:border-[#20c6a3]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="drivePickerKey" className="text-[#a0a3ab]">
              Google Picker API Key (opsional)
            </label>
            <input
              id="drivePickerKey"
              type="text"
              value={pickerApiKey}
              onChange={(e) => setPickerApiKey(e.target.value)}
              placeholder="AIza..."
              className="bg-[#151619] border border-[#3a3d45] rounded-md px-2.5 py-2 text-xs text-[#f3f4f6] outline-none focus:border-[#20c6a3]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="driveAppId" className="text-[#a0a3ab]">
              Cloud Project Number / App ID (opsional)
            </label>
            <input
              id="driveAppId"
              type="text"
              value={pickerAppId}
              onChange={(e) => setPickerAppId(e.target.value)}
              placeholder="123456789012"
              className="bg-[#151619] border border-[#3a3d45] rounded-md px-2.5 py-2 text-xs text-[#f3f4f6] outline-none focus:border-[#20c6a3]"
            />
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#303238] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[#222429] border border-[#3a3d45] text-[#e5e7eb] hover:bg-[#2c2f36] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-md text-xs font-semibold bg-[#20c6a3] text-[#0b1312] hover:bg-[#19a98b] cursor-pointer"
          >
            Simpan Pengaturan
          </button>
        </div>
      </form>
    </div>
  );
};

// --- Keyboard Shortcuts Modal ---
interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_LIST: Array<{ keys: string; desc: string }> = [
  { keys: 'Spasi', desc: 'Putar / Jeda timeline' },
  { keys: '← / →', desc: 'Geser mundur / maju 1 frame' },
  { keys: 'Shift + ← / →', desc: 'Geser mundur / maju 1 detik' },
  { keys: 'Ctrl + B', desc: 'Split (potong) klip pada posisi playhead' },
  { keys: 'Ctrl + Z', desc: 'Undo langkah terakhir' },
  { keys: 'Ctrl + Shift + Z / Ctrl + Y', desc: 'Redo langkah terakhir' },
  { keys: 'Ctrl + C / Ctrl + V', desc: 'Salin & tempel layer atau klip audio terpilih' },
  { keys: 'Ctrl + D', desc: 'Duplikat klip atau layer terpilih' },
  { keys: 'Delete / Backspace', desc: 'Hapus klip atau layer terpilih' },
  { keys: 'Ctrl + S', desc: 'Simpan project (Lokal & Cloud)' },
  { keys: 'Ctrl + E', desc: 'Buka dialog Ekspor Video' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcutsTitle"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#1d1e22] border border-[#3f424b] rounded-xl shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3.5 border-b border-[#303238] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#20c6a3]" />
            <strong id="shortcutsTitle" className="text-sm font-semibold text-white">
              Pintasan Keyboard Studio
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1 rounded text-[#a0a3ab] hover:bg-[#303238] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-[65vh] overflow-y-auto flex flex-col gap-1.5">
          {SHORTCUT_LIST.map((item) => (
            <div
              key={item.keys}
              className="flex items-center justify-between gap-3 py-1.5 border-b border-[#2a2c32] last:border-b-0 text-xs"
            >
              <span className="text-[#d1d5db]">{item.desc}</span>
              <kbd className="px-2 py-0.5 rounded bg-[#151619] border border-[#3a3d45] font-mono text-[11px] text-[#20c6a3] whitespace-nowrap">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-[#303238] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md text-xs font-semibold bg-[#20c6a3] text-[#0b1312] hover:bg-[#19a98b] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
