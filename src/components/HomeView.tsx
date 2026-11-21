import React, { useRef } from 'react';
import { Film, FolderUp, Play, Plus, Trash2 } from 'lucide-react';
import type { SavedProjectRecord } from '../types/editor';

interface HomeViewProps {
  projects: SavedProjectRecord[];
  cloudStatus: string;
  loadingDemo: boolean;
  onCreateNew: () => void;
  onLoadDemo: () => void;
  onOpenProject: (project: SavedProjectRecord) => void;
  onDeleteProject: (project: SavedProjectRecord) => void;
  onImportJsonFile: (file: File) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  projects,
  cloudStatus,
  loadingDemo,
  onCreateNew,
  onLoadDemo,
  onOpenProject,
  onDeleteProject,
  onImportJsonFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <section className="flex-1 overflow-auto bg-[#151619] px-8 py-8 md:px-12">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#303238]">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#f3f4f6]">
              Project Studio Anda
            </h1>
            <p className="text-xs text-[#9ca1a9] mt-1">
              Simpan otomatis di PC Anda dan sinkronisasi Cloud · {cloudStatus}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJsonFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium bg-[#222429] border border-[#3a3d45] text-[#e5e7eb] hover:bg-[#2c2f36] whitespace-nowrap cursor-pointer"
            >
              <FolderUp className="w-3.5 h-3.5" />
              Impor JSON
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              disabled={loadingDemo}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium bg-[#1d2c29] border border-[#26735f] text-[#8ee4c8] hover:bg-[#223834] whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {loadingDemo ? 'Menyiapkan Demo...' : 'Coba Project Contoh'}
            </button>
            <button
              type="button"
              onClick={onCreateNew}
              className="flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-bold bg-[#20c6a3] text-[#071713] hover:brightness-110 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Project Baru
            </button>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="border border-dashed border-[#383b43] rounded-lg bg-[#1b1c20] py-16 px-6 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-[#25272c] border border-[#3a3d44] grid place-items-center text-[#20c6a3]">
              <Film className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-[#f3f4f6]">
              Belum ada project tersimpan
            </h2>
            <p className="text-xs text-[#9ca1a9] max-w-md leading-relaxed">
              Mulai project kosong untuk mengimpor video dari komputer Anda, atau buka Project Contoh untuk langsung mencoba timeline multi-track, split, transisi, dan ekspor.
            </p>
            <div className="flex items-center gap-2.5 mt-2">
              <button
                type="button"
                onClick={onLoadDemo}
                disabled={loadingDemo}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[#20c6a3] text-[#071713] hover:brightness-110 cursor-pointer"
              >
                {loadingDemo ? 'Menyiapkan Demo...' : 'Buka Project Contoh'}
              </button>
              <button
                type="button"
                onClick={onCreateNew}
                className="px-4 py-2 rounded-md text-xs font-medium bg-[#26282d] border border-[#3f424a] text-[#e5e7eb] hover:bg-[#303238] cursor-pointer"
              >
                Buat Project Kosong
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {projects.map((project) => {
              const clipCount = project.state?.clips?.length ?? 0;
              const layerCount = project.state?.editorLayers?.length ?? 0;
              const dateLabel = new Date(project.updatedAt).toLocaleDateString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              });
              return (
                <div
                  key={`${project.source}-${project.id}`}
                  className="group relative bg-[#1d1e22] border border-[#303238] hover:border-[#20c6a3] rounded-lg p-3.5 flex flex-col gap-3 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(project)}
                    className="text-left flex flex-col gap-3 w-full cursor-pointer"
                  >
                    <div className="h-32 rounded-md bg-[#16171b] border border-[#2b2e35] grid place-items-center text-[#7e8592] group-hover:text-[#20c6a3] transition-colors">
                      <Film className="w-9 h-9" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#f3f4f6] truncate">
                        {project.name}
                      </div>
                      <div className="text-[11px] text-[#9ca1a9] mt-1 tabular-nums">
                        {project.source === 'cloud' ? 'Cloud' : 'Lokal PC'} · {clipCount} klip · {layerCount} layer · {dateLabel}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(project)}
                    title={`Hapus project ${project.name}`}
                    aria-label={`Hapus project ${project.name}`}
                    className="absolute top-5 right-5 w-7 h-7 rounded bg-[#151619]/90 border border-[#454850] text-[#d0d2d8] hover:bg-[#b93b47] hover:border-[#d94b58] hover:text-white grid place-items-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
