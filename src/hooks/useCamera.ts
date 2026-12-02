import { useCallback, useEffect, useRef, useState } from 'react';
import type { InputSourceMode } from '../types/booth';
import { grabFrame, generateSyntheticPose } from '../utils/filmDevelop';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export type CameraStatus = 'idle' | 'starting' | 'ready' | 'denied' | 'unavailable';

export function useCamera(selectedDeviceId: string) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [status, setStatus] = useState<CameraStatus>('idle');
  const [devices, setDevices] = useState<CameraDeviceInfo[]>([]);
  const [sourceMode, setSourceMode] = useState<InputSourceMode>('camera');
  const [uploadedImages, setUploadedImages] = useState<HTMLImageElement[]>([]);
  const [uploadedPreviews, setUploadedPreviews] = useState<string[]>([]);
  const [errorNote, setErrorNote] = useState<string>('');

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      setDevices(cams);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (overrideDeviceId?: string, forceCamera = false): Promise<boolean> => {
      if (!forceCamera && sourceMode !== 'camera') return true;
      if (streamRef.current && streamRef.current.active && !overrideDeviceId) {
        if (videoRef.current && videoRef.current.srcObject !== streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          videoRef.current.play().catch(() => {});
        }
        setStatus('ready');
        return true;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('unavailable');
        setErrorNote(
          window.location.protocol === 'file:'
            ? 'Camera requires http://localhost (run launch.bat) or use photo upload / sample mode.'
            : 'Camera API is unavailable in this browser. You can upload photos or use sample mode.',
        );
        return false;
      }

      if (overrideDeviceId && streamRef.current) {
        stopCamera();
      }

      setStatus('starting');
      setErrorNote('');
      const devId = overrideDeviceId ?? selectedDeviceId;

      try {
        const videoConstraints: MediaTrackConstraints = devId
          ? { deviceId: { exact: devId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus('ready');
        await refreshDevices();
        return true;
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('denied');
          setErrorNote('Camera permission was blocked. Allow camera access or use upload / sample mode.');
        } else {
          setStatus('unavailable');
          setErrorNote('No camera was detected. You can upload photos or use sample pose mode.');
        }
        return false;
      }
    },
    [refreshDevices, selectedDeviceId, sourceMode, stopCamera],
  );

  const loadUploadedFiles = useCallback(async (files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, 4);
    if (!arr.length) return;

    const loadedImgs: HTMLImageElement[] = [];
    const previews: string[] = [];

    for (const file of arr) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = dataUrl;
      });
      loadedImgs.push(img);
      previews.push(dataUrl);
    }

    stopCamera();
    setUploadedImages(loadedImgs);
    setUploadedPreviews(previews);
    setSourceMode('upload');
    setStatus('ready');
    setErrorNote('');
  }, [stopCamera]);

  const enableDemoSource = useCallback(() => {
    stopCamera();
    setSourceMode('demo');
    setStatus('ready');
    setErrorNote('');
  }, [stopCamera]);

  const enableCameraSource = useCallback(async () => {
    setSourceMode('camera');
    return true;
  }, []);

  const captureHalf = useCallback(
    (side: 'l' | 'r', poseIndex: number): HTMLCanvasElement => {
      if (sourceMode === 'upload' && uploadedImages.length > 0) {
        const img = uploadedImages[poseIndex % uploadedImages.length];
        return grabFrame(img, false);
      }
      if (sourceMode === 'demo') {
        return generateSyntheticPose(side, poseIndex);
      }
      if (videoRef.current && videoRef.current.readyState >= 2) {
        return grabFrame(videoRef.current, true);
      }
      return generateSyntheticPose(side, poseIndex);
    },
    [sourceMode, uploadedImages],
  );

  const attachVideoRef = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      el.play().catch(() => {});
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return {
    videoRef,
    attachVideoRef,
    streamRef,
    status,
    devices,
    sourceMode,
    uploadedPreviews,
    errorNote,
    startCamera,
    stopCamera,
    loadUploadedFiles,
    enableDemoSource,
    enableCameraSource,
    captureHalf,
  };
}
