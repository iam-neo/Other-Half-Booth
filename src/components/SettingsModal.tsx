import React, { useRef } from 'react';
import { Camera, Film, ImagePlus, RotateCcw, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { DEFAULT_CAPTIONS, DEFAULT_SETTINGS } from '../constants/booth';
import type { BoothSettings, InputSourceMode } from '../types/booth';
import type { CameraDeviceInfo } from '../hooks/useCamera';

interface SettingsModalProps {
  isOpen: boolean;
  settings: BoothSettings;
  devices: CameraDeviceInfo[];
  sourceMode: InputSourceMode;
  uploadedCount: number;
  customHeartName: string;
  onUpdateSettings: (patch: Partial<BoothSettings>) => void;
  onSwitchToCamera: (deviceId?: string) => void;
  onUploadPhotos: (files: FileList) => void;
  onSwitchToDemo: () => void;
  onLoadHeartVideo: (file: File) => void;
  onClearHeartVideo: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  devices,
  sourceMode,
  uploadedCount,
  customHeartName,
  onUpdateSettings,
  onSwitchToCamera,
  onUploadPhotos,
  onSwitchToDemo,
  onLoadHeartVideo,
  onClearHeartVideo,
  onClose,
}) => {
  const photoRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161412]/35 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Booth options"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#161412]/15 bg-[#FBF9F4] text-[#161412] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#161412]/12 px-6 py-4">
          <div>
            <h3 className="m-0 text-base font-extrabold uppercase tracking-wider">
              Booth Options
            </h3>
            <p className="m-0 mt-0.5 text-xs text-[#5a534c]">
              Camera input, offline hand detection, audio &amp; captions
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#161412]/20 p-1.5 text-[#161412] hover:bg-[#161412]/5"
            aria-label="Close options"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
          {/* Input source */}
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#5a534c]">
              Capture Source
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onSwitchToCamera()}
                className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-bold uppercase ${
                  sourceMode === 'camera'
                    ? 'border-[#161412] bg-[#161412] text-[#F6F2EA]'
                    : 'border-[#161412]/20 bg-white/70 text-[#161412] hover:bg-[#EDE8E0]/60'
                }`}
              >
                <Camera size={16} />
                Webcam
              </button>
              <button
                type="button"
                onClick={() => photoRef.current?.click()}
                className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-bold uppercase ${
                  sourceMode === 'upload'
                    ? 'border-[#161412] bg-[#161412] text-[#F6F2EA]'
                    : 'border-[#161412]/20 bg-white/70 text-[#161412] hover:bg-[#EDE8E0]/60'
                }`}
              >
                <ImagePlus size={16} />
                Photos {uploadedCount > 0 ? `(${uploadedCount})` : ''}
              </button>
              <button
                type="button"
                onClick={onSwitchToDemo}
                className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-bold uppercase ${
                  sourceMode === 'demo'
                    ? 'border-[#161412] bg-[#161412] text-[#F6F2EA]'
                    : 'border-[#161412]/20 bg-white/70 text-[#161412] hover:bg-[#EDE8E0]/60'
                }`}
              >
                <Sparkles size={16} />
                Sample
              </button>
            </div>
            <input
              ref={photoRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onUploadPhotos(e.target.files);
                e.target.value = '';
              }}
            />

            {sourceMode === 'camera' && devices.length > 1 && (
              <label className="mt-2.5 block">
                <span className="text-xs text-[#5a534c]">Camera device</span>
                <select
                  value={settings.selectedDeviceId}
                  onChange={(e) => {
                    onUpdateSettings({ selectedDeviceId: e.target.value });
                    onSwitchToCamera(e.target.value);
                  }}
                  className="mt-1 w-full rounded-lg border border-[#161412]/25 bg-white px-3 py-1.5 text-xs text-[#161412]"
                >
                  <option value="">Default camera</option>
                  {devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Audio */}
          <div className="space-y-2 border-t border-[#161412]/10 pt-4">
            <div className="text-xs font-bold uppercase tracking-wider text-[#5a534c]">
              Music &amp; Booth Sounds
            </div>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                className="inline-flex items-center gap-2 rounded-full border border-[#161412]/25 px-3 py-1.5 text-xs font-bold uppercase"
              >
                {settings.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                {settings.soundEnabled ? 'SFX On' : 'SFX Muted'}
              </button>
              <label className="flex flex-1 items-center gap-2 text-xs text-[#5a534c]">
                <span>Song vol</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) =>
                    onUpdateSettings({ musicVolume: Number(e.target.value) })
                  }
                  className="w-full accent-[#161412]"
                />
              </label>
            </div>
          </div>

          {/* Paper heart */}
          <div className="space-y-2.5 border-t border-[#161412]/10 pt-4">
            <div className="text-xs font-bold uppercase tracking-wider text-[#5a534c]">
              Paper Heart Sticker (Photo 1)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['always', 'hands', 'off'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ heartMode: mode })}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-bold uppercase ${
                    settings.heartMode === mode
                      ? 'border-[#161412] bg-[#161412] text-[#F6F2EA]'
                      : 'border-[#161412]/20 bg-white/70 text-[#161412]'
                  }`}
                >
                  {mode === 'always'
                    ? 'Always on'
                    : mode === 'hands'
                      ? 'Hand check'
                      : 'Off'}
                </button>
              ))}
            </div>
            <p className="m-0 text-xs text-[#5a534c]">
              {settings.heartMode === 'hands'
                ? 'Uses the bundled offline MediaPipe HandLandmarker model to place the heart only when your two hands meet at the seam.'
                : settings.heartMode === 'always'
                  ? 'Always folds and sticks the paper heart across photo 1 (original default).'
                  : 'No paper heart sticker on photo 1.'}
            </p>

            <div className="flex flex-wrap gap-4 pt-1 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.heartGuide}
                  onChange={(e) => onUpdateSettings({ heartGuide: e.target.checked })}
                  className="accent-[#161412]"
                />
                Show dotted heart guide
              </label>
              {settings.heartMode === 'hands' && (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.debugHands}
                    onChange={(e) => onUpdateSettings({ debugHands: e.target.checked })}
                    className="accent-[#161412]"
                  />
                  Show hand landmarks
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                className="btn ghost compact inline-flex items-center gap-1.5"
                onClick={() => videoRef.current?.click()}
              >
                <Film size={13} />
                {customHeartName ? `Heart MP4: ${customHeartName}` : 'Load custom heart.mp4'}
              </button>
              {customHeartName && (
                <button
                  type="button"
                  className="btn link compact !text-xs"
                  onClick={onClearHeartVideo}
                >
                  Use built-in SVG fold
                </button>
              )}
              <input
                ref={videoRef}
                type="file"
                accept="video/mp4,video/webm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onLoadHeartVideo(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Captions */}
          <div className="space-y-2 border-t border-[#161412]/10 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5a534c]">
                Song Captions (4 poses)
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    captions: [...DEFAULT_CAPTIONS],
                    heartY: DEFAULT_SETTINGS.heartY,
                    heartSize: DEFAULT_SETTINGS.heartSize,
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-[#5a534c] hover:text-[#161412]"
              >
                <RotateCcw size={12} />
                Reset
              </button>
            </div>
            <div className="space-y-1.5">
              {settings.captions.map((cap, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={cap}
                  placeholder={`Photo ${idx + 1} of 4`}
                  onChange={(e) => {
                    const next = [...settings.captions];
                    next[idx] = e.target.value;
                    onUpdateSettings({ captions: next });
                  }}
                  className="w-full rounded-lg border border-[#161412]/20 bg-white px-3 py-1.5 text-xs text-[#161412]"
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
