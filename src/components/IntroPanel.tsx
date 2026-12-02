import React, { useRef } from 'react';
import { ExternalLink, FileDown, FileUp, ImagePlus, Sparkles } from 'lucide-react';
import { BRAND, HEART_PATH_D, VIEW_CONFIGS } from '../constants/booth';
import type { BoothView, InputSourceMode } from '../types/booth';
import type { CameraStatus } from '../hooks/useCamera';

interface IntroPanelProps {
  view: BoothView;
  titleOverride?: string[];
  subOverride?: string;
  startDisabled: boolean;
  linkUrl: string;
  hint: string;
  cameraStatus: CameraStatus;
  sourceMode: InputSourceMode;
  onStart: () => void;
  onSendLink: () => void;
  onRetake: () => void;
  onStartOwn: () => void;
  onOpenFriendTab: () => void;
  onExportBooth: () => void;
  onImportBoothFile: (file: File) => void;
  onUploadFallbackFiles: (files: FileList) => void;
  onUseSampleSource: () => void;
}

export const IntroPanel: React.FC<IntroPanelProps> = ({
  view,
  titleOverride,
  subOverride,
  startDisabled,
  linkUrl,
  hint,
  cameraStatus,
  sourceMode,
  onStart,
  onSendLink,
  onRetake,
  onStartOwn,
  onOpenFriendTab,
  onExportBooth,
  onImportBoothFile,
  onUploadFallbackFiles,
  onUseSampleSource,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const cfg = VIEW_CONFIGS[view];
  const lines = titleOverride ?? cfg.title;
  const subText = subOverride !== undefined ? subOverride : cfg.sub ?? '';
  const isLong = lines ? lines.some((l) => l.length > 8) : false;

  const showStart = cfg.buttons.includes('start');
  const showSend = cfg.buttons.includes('send');
  const showRetake = cfg.buttons.includes('retake');
  const showNew = cfg.buttons.includes('new');

  const showCameraFallback =
    (view === 'start' || view === 'gstart') &&
    sourceMode === 'camera' &&
    (cameraStatus === 'denied' || cameraStatus === 'unavailable');

  return (
    <section className="intro">
      <div className="brand" id="brand">
        {BRAND}
      </div>
      <h1 id="title" className={isLong ? 'long' : undefined}>
        <span className="star">★</span>
        {(lines ?? ['4 poses', '1 song', '2 cities']).map((line, i) => (
          <span className="l" key={`${line}-${i}`}>
            {line}
          </span>
        ))}
      </h1>
      <p className="sub" id="sub">
        {subText}
      </p>

      <div className="controls">
        <button
          className="btn"
          id="start"
          hidden={!showStart}
          disabled={startDisabled}
          onClick={onStart}
          type="button"
        >
          Start{' '}
          <svg className="hg" viewBox="-1.15 -1.1 2.3 2.2" aria-hidden="true">
            <path d={HEART_PATH_D} />
          </svg>
        </button>

        <button
          className="btn"
          id="sendBtn"
          hidden={!showSend}
          onClick={onSendLink}
          type="button"
        >
          {view === 'waiting' ? 'Send again' : 'Send the link'}
        </button>

        <button
          className="btn link"
          id="retakeBtn"
          hidden={!showRetake}
          onClick={onRetake}
          type="button"
        >
          Retake
        </button>

        <button
          className="btn ghost"
          id="newBtn"
          hidden={!showNew}
          onClick={onStartOwn}
          type="button"
        >
          Start your own
        </button>
      </div>

      {cfg.showLink && linkUrl && (
        <>
          <p id="linkTxt">{linkUrl}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn ghost compact inline-flex items-center gap-1.5"
              onClick={onOpenFriendTab}
              title="Open the friend link in a new tab on this device"
            >
              <ExternalLink size={13} aria-hidden="true" />
              Open friend&apos;s half
            </button>
            <button
              type="button"
              className="btn ghost compact inline-flex items-center gap-1.5"
              onClick={onExportBooth}
              title="Download a .otherhalf file to share offline with a friend"
            >
              <FileDown size={13} aria-hidden="true" />
              Export file
            </button>
          </div>
        </>
      )}

      {(view === 'start' || view === 'missing') && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn link compact inline-flex items-center gap-1.5 !pl-0 text-xs opacity-75 hover:opacity-100"
            onClick={() => importInputRef.current?.click()}
          >
            <FileUp size={13} aria-hidden="true" />
            Import friend&apos;s .otherhalf file
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,.otherhalf,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportBoothFile(f);
              e.target.value = '';
            }}
          />
        </div>
      )}

      {showCameraFallback && (
        <div className="rounded-xl border border-[#161412]/15 bg-[#FBF9F4]/85 p-3 text-xs leading-relaxed text-[#4a443e]">
          <div className="mb-2 font-medium text-[#161412]">
            No live webcam active — continue offline with:
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn ghost compact inline-flex items-center gap-1.5"
              onClick={() => uploadInputRef.current?.click()}
            >
              <ImagePlus size={13} aria-hidden="true" />
              Upload photos
            </button>
            <button
              type="button"
              className="btn ghost compact inline-flex items-center gap-1.5"
              onClick={onUseSampleSource}
            >
              <Sparkles size={13} aria-hidden="true" />
              Sample pose
            </button>
          </div>
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onUploadFallbackFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      )}

      <span id="hint" aria-live="polite">
        {hint}
      </span>
    </section>
  );
};
