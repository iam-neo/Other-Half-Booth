import React, { useRef } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  FileUp,
  Trash2,
  X,
} from 'lucide-react';
import type { BoothRecord } from '../types/booth';

interface SavedBoothsDrawerProps {
  isOpen: boolean;
  booths: BoothRecord[];
  mineIds: string[];
  activeId: string | null;
  onClose: () => void;
  onOpenBooth: (record: BoothRecord, asGuest?: boolean) => void;
  onExportBooth: (record: BoothRecord) => void;
  onDeleteBooth: (id: string) => void;
  onImportFile: (file: File) => void;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const SavedBoothsDrawer: React.FC<SavedBoothsDrawerProps> = ({
  isOpen,
  booths,
  mineIds,
  activeId,
  onClose,
  onOpenBooth,
  onExportBooth,
  onDeleteBooth,
  onImportFile,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#161412]/35 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Saved offline booths"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-[#FBF9F4] text-[#161412] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#161412]/12 px-5 py-4">
          <div>
            <h3 className="m-0 text-base font-extrabold uppercase tracking-wider">
              Saved Booths
            </h3>
            <p className="m-0 mt-0.5 text-xs text-[#5a534c]">
              Stored locally in IndexedDB · works completely offline
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#161412]/20 p-1.5 text-[#161412] hover:bg-[#161412]/5"
            aria-label="Close saved booths"
          >
            <X size={16} />
          </button>
        </div>

        <div className="border-b border-[#161412]/10 bg-[#EDE8E0]/55 px-5 py-3 text-xs leading-relaxed text-[#4a443e]">
          <div className="flex items-center justify-between gap-2">
            <span>
              Share across devices offline by exporting a <code>.otherhalf</code> file, or
              open a waiting booth as your friend in another tab.
            </span>
            <button
              type="button"
              className="btn ghost compact shrink-0 inline-flex items-center gap-1.5"
              onClick={() => fileRef.current?.click()}
            >
              <FileUp size={13} />
              Import
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.otherhalf,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportFile(file);
              e.target.value = '';
            }}
          />
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {booths.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#161412]/20 p-6 text-center text-sm text-[#5a534c]">
              No booths saved yet. Take 4 poses to create your first strip!
            </div>
          ) : (
            booths.map((rec) => {
              const completed = Boolean(rec.guest && rec.guest.length === 4);
              const isMine = mineIds.includes(rec.id);
              const isCurrent = rec.id === activeId;

              return (
                <div
                  key={rec.id}
                  className={`rounded-2xl border p-3.5 transition ${
                    isCurrent
                      ? 'border-[#161412] bg-[#EDE8E0]/50'
                      : 'border-[#161412]/15 bg-white/70'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="grid grid-cols-2 gap-0.5 overflow-hidden rounded-lg border border-[#161412]/25 bg-[#141210] p-0.5 shrink-0 w-20 h-16">
                      {rec.host.slice(0, 2).map((src, idx) => (
                        <React.Fragment key={idx}>
                          <img
                            src={src}
                            alt={`Frame ${idx + 1} left`}
                            className="h-full w-full object-cover"
                          />
                          {rec.guest?.[idx] ? (
                            <img
                              src={rec.guest[idx]}
                              alt={`Frame ${idx + 1} right`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex items-center justify-center bg-[#1b1917] text-[9px] text-[#f4efe6]/50">
                              ?
                            </div>
                          )}
                        </React.Fragment>
                      ))}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
                        {completed ? (
                          <span className="inline-flex items-center gap-1 text-[#161412]">
                            <CheckCircle2 size={13} />
                            Completed strip
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#5a534c]">
                            <Clock size={13} />
                            Waiting for friend
                          </span>
                        )}
                        {isMine && (
                          <span className="rounded-full bg-[#161412]/10 px-1.5 py-0.5 text-[10px] font-medium lowercase">
                            yours
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#5a534c]">
                        ID: <code>{rec.id}</code> · {formatTime(rec.updatedAt)}
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {completed ? (
                          <button
                            type="button"
                            className="btn compact"
                            onClick={() => onOpenBooth(rec, false)}
                          >
                            View & Print
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn compact"
                              onClick={() => onOpenBooth(rec, true)}
                            >
                              Finish 2nd half
                            </button>
                            <button
                              type="button"
                              className="btn ghost compact inline-flex items-center gap-1"
                              onClick={() => onOpenBooth(rec, false)}
                            >
                              <ExternalLink size={12} />
                              Open
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="btn ghost compact inline-flex items-center gap-1"
                          onClick={() => onExportBooth(rec)}
                          title="Export .otherhalf file"
                        >
                          <FileDown size={12} />
                          Export
                        </button>
                        <button
                          type="button"
                          className="rounded-full border border-[#161412]/20 p-1.5 text-[#5a534c] hover:border-red-700/40 hover:text-red-700"
                          onClick={() => onDeleteBooth(rec.id)}
                          aria-label={`Delete booth ${rec.id}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
