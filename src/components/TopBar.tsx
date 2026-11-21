import React, { useState } from 'react';
import { Cloud, Download, Home, Layers, Redo2, Scissors, Undo2 } from 'lucide-react';

interface TopBarProps {
  activeView: 'home' | 'editor';
  projectName: string;
  saveStatus: string;
  canUndo: boolean;
  canRedo: boolean;
  saving: boolean;
  exporting: boolean;
  onGoHome: () => void;
  onGoEditor: () => void;
  onRenameProject: (name: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveProject: () => void;
  onOpenExport: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  projectName,
  saveStatus,
  canUndo,
  canRedo,
  saving,
  exporting,
  onGoHome,
  onGoEditor,
  onRenameProject,
  onUndo,
  onRedo,
  onSaveProject,
  onOpenExport,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(projectName);

  const commitTitle = () => {
    setEditingTitle(false);
    const cleaned = draftTitle.trim();
    if (cleaned && cleaned !== projectName) {
      onRenameProject(cleaned);
    } else {
      setDraftTitle(projectName);
    }
  };

  return (
    <header className="h-14 flex-none flex items-center justify-between gap-4 px-3.5 bg-[#1b1c20] border-b border-[#303238] select-none">
      {/* Zone 1: Brand + Primary Navigation */}
      <div className="flex items-center gap-4 min-w-0 shrink-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#26282d] border border-[#454850] grid place-items-center text-[#20c6a3]">
            <Scissors className="w-4 h-4" />
          </div>
          <span className="text-[15px] font-bold tracking-tight text-[#f3f4f6] whitespace-nowrap">
            VideoEditor AI
          </span>
        </div>

        <nav className="flex items-center gap-1" aria-label="Navigasi utama">
          <button
            type="button"
            onClick={onGoHome}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeView === 'home'
                ? 'bg-[#2c2e33] text-white border border-[#42454c]'
                : 'text-[#b5b8c0] hover:bg-[#26282d] hover:text-white border border-transparent'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            Beranda
          </button>
          <button
            type="button"
            onClick={onGoEditor}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeView === 'editor'
                ? 'bg-[#2c2e33] text-white border border-[#42454c]'
                : 'text-[#b5b8c0] hover:bg-[#26282d] hover:text-white border border-transparent'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Editor
          </button>
        </nav>
      </div>

      {/* Zone 2: Editable Project Title & Status */}
      <div className="hidden md:flex items-center justify-center gap-2 min-w-0 flex-1 text-xs">
        {editingTitle ? (
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setDraftTitle(projectName);
                setEditingTitle(false);
              }
            }}
            aria-label="Ubah nama project"
            autoFocus
            className="bg-[#25272c] border border-[#20c6a3] rounded px-2.5 py-1 text-xs font-semibold text-white outline-none w-56 text-center"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftTitle(projectName);
              setEditingTitle(true);
            }}
            title="Klik untuk mengganti nama project"
            className="font-semibold text-[#f3f4f6] hover:text-[#45dfbd] truncate max-w-[240px] cursor-pointer px-1.5 py-0.5 rounded hover:bg-[#26282d]"
          >
            {projectName}
          </button>
        )}
        <span className="text-[#565a63]" aria-hidden="true">·</span>
        <span className="text-[#9ca1a9] whitespace-nowrap">{saveStatus}</span>
      </div>

      {/* Zone 3: Undo/Redo, Save, Primary Export CTA */}
      <div className="flex items-center gap-1.5 shrink-0">
        {activeView === 'editor' && (
          <>
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="p-2 rounded-md text-[#c1c3ca] hover:bg-[#303238] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z / Ctrl+Y)"
              aria-label="Redo"
              className="p-2 rounded-md text-[#c1c3ca] hover:bg-[#303238] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onSaveProject}
              disabled={saving}
              title="Simpan ke PC & Cloud (Ctrl+S)"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#26282d] border border-[#3f424a] text-[#e5e7eb] hover:bg-[#303238] hover:border-[#565a65] whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-[#20c6a3]" />
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
            <button
              type="button"
              onClick={onOpenExport}
              disabled={exporting}
              title="Ekspor Video (Ctrl+E)"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold bg-[#20c6a3] text-[#071713] hover:brightness-110 whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
          </>
        )}
      </div>
    </header>
  );
};
