import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderHeart, Globe, SlidersHorizontal, WifiOff, Radio } from 'lucide-react';
import songUrl from './assets/song.m4a';
import { IntroPanel } from './components/IntroPanel';
import { LightboxModal } from './components/LightboxModal';
import { LyricTracker } from './components/LyricTracker';
import { PhotoBoothStrip, type PhotoBoothStripHandle } from './components/PhotoBoothStrip';
import { ResultsView } from './components/ResultsView';
import { SavedBoothsDrawer } from './components/SavedBoothsDrawer';
import { SettingsModal } from './components/SettingsModal';
import {
  BRAND,
  DEFAULT_SETTINGS,
  HEART_FRAME,
  PARTS,
  SHOT_COUNT,
} from './constants/booth';
import { useCamera } from './hooks/useCamera';
import {
  boothStore,
  buildShareUrl,
  getMineIds,
  loadSettings,
  markMineId,
  readBoothIdFromUrl,
  saveSettings,
  updateUrlBoothId,
  type StorageError,
} from './services/boothStorage';
import type {
  BoothPhase,
  BoothRecord,
  BoothRole,
  BoothSettings,
  BoothView,
  HeartPosition,
  StorageBackend,
} from './types/booth';
import {
  buildStrip,
  clamp,
  compositePoster,
  develop,
  makeCanvas,
  toCanvas,
  toJpeg,
} from './utils/filmDevelop';
import {
  cleanHeart,
  detectHeart,
  keyVideoFrame,
  preloadHandLandmarker,
} from './utils/heartDetection';
import { boothAudio } from './utils/soundEffects';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function isForcedGuestFromUrl(): boolean {
  const s = new URLSearchParams(window.location.search).get('as');
  if (s === 'guest') return true;
  const h = window.location.hash.replace(/^#/, '');
  return new URLSearchParams(h).get('as') === 'guest';
}

function downloadBlob(blob: Blob, filename = 'other-half.png'): void {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}

export function App() {
  const [settings, setSettings] = useState<BoothSettings>(() => loadSettings());
  const [storageMode, setStorageMode] = useState<StorageBackend>('local');

  const [role, setRole] = useState<BoothRole>('host');
  const [view, setView] = useState<BoothView>('start');
  const [titleOverride, setTitleOverride] = useState<string[] | undefined>(undefined);
  const [subOverride, setSubOverride] = useState<string | undefined>(undefined);
  const [phase, setPhase] = useState<BoothPhase>('idle');
  const [hint, setHint] = useState<string>('');
  const [boothId, setBoothId] = useState<string | null>(null);
  const [shareLink, setShareLink] = useState<string>('');
  const [activeCaptions, setActiveCaptions] = useState<string[]>(() => settings.captions);

  const [activeSlot, setActiveSlot] = useState<number | null>(0);
  const [liveSide, setLiveSide] = useState<'l' | 'r' | null>('l');
  const [stillLeft, setStillLeft] = useState<HTMLCanvasElement | null>(null);
  const [stillRight, setStillRight] = useState<HTMLCanvasElement | null>(null);
  const [emptyRightLabel, setEmptyRightLabel] = useState<string>('their half');
  const [shotIndex, setShotIndex] = useState<number>(0);
  const [barPercent, setBarPercent] = useState<number>(0);
  const [segProgresses, setSegProgresses] = useState<number[]>([0, 0, 0, 0]);

  const [hostCanvases, setHostCanvases] = useState<Array<HTMLCanvasElement | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [guestCanvases, setGuestCanvases] = useState<Array<HTMLCanvasElement | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [heartPos, setHeartPos] = useState<HeartPosition | null>(null);

  // Heart animation playback state
  const [heartActiveSlot, setHeartActiveSlot] = useState<number | null>(null);
  const [heartPlayPos, setHeartPlayPos] = useState<HeartPosition | null>(null);
  const [heartBusy, setHeartBusy] = useState<boolean>(false);
  const [customHeartName, setCustomHeartName] = useState<string>('');
  const [heartVideoReady, setHeartVideoReady] = useState<boolean>(false);
  const [heartStillCanvas, setHeartStillCanvas] = useState<HTMLCanvasElement | null>(null);

  // Results & Lightbox
  const [resultsVisible, setResultsVisible] = useState<boolean>(false);
  const [stripCanvas, setStripCanvas] = useState<HTMLCanvasElement | null>(null);
  const [printRunId, setPrintRunId] = useState<number>(0);
  const [guestSent, setGuestSent] = useState<boolean>(true);
  const [shareNote, setShareNote] = useState<string>('');
  const [lightOpen, setLightOpen] = useState<boolean>(false);
  const [lightCanvas, setLightCanvas] = useState<HTMLCanvasElement | null>(null);

  // Drawers
  const [savedOpen, setSavedOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [savedBooths, setSavedBooths] = useState<BoothRecord[]>([]);

  // Mutable refs for real-time loops / timers
  const stripRef = useRef<PhotoBoothStripHandle | null>(null);
  const songRef = useRef<HTMLAudioElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const heartVideoRef = useRef<HTMLVideoElement | null>(null);
  const heartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const heartKeyRef = useRef<[number, number, number] | null>(null);

  const phaseRef = useRef<BoothPhase>('idle');
  const viewRef = useRef<BoothView>('start');
  const roleRef = useRef<BoothRole>('host');
  const boothIdRef = useRef<string | null>(null);
  const shotIndexRef = useRef<number>(0);
  const rawFramesRef = useRef<Array<HTMLCanvasElement | null>>([null, null, null, null]);
  const hostDevRef = useRef<Array<HTMLCanvasElement | null>>([null, null, null, null]);
  const guestDevRef = useRef<Array<HTMLCanvasElement | null>>([null, null, null, null]);
  const heartPosRef = useRef<HeartPosition | null>(null);
  const compCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const revealingRef = useRef<boolean>(false);
  const pollTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  const camera = useCamera(settings.selectedDeviceId);

  const syncPhase = (next: BoothPhase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  const syncView = (next: BoothView, title?: string[], sub?: string) => {
    viewRef.current = next;
    setView(next);
    setTitleOverride(title);
    setSubOverride(sub);
  };

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    boothIdRef.current = boothId;
  }, [boothId]);

  useEffect(() => {
    boothAudio.enabled = settings.soundEnabled;
    if (songRef.current) {
      songRef.current.volume = settings.musicVolume;
    }
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (phase === 'idle' && !boothId) {
      setActiveCaptions(settings.captions);
    }
  }, [settings.captions, phase, boothId]);

  useEffect(() => {
    document.body.classList.toggle('done', resultsVisible);
    return () => document.body.classList.remove('done');
  }, [resultsVisible]);

  const refreshSavedBooths = useCallback(async () => {
    const list = await boothStore.listLocal();
    setSavedBooths(list);
  }, []);

  const updateSettings = useCallback((patch: Partial<BoothSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const triggerGlobalFlash = useCallback(() => {
    const fl = flashRef.current;
    if (!fl) return;
    fl.classList.remove('go');
    void fl.offsetWidth;
    fl.classList.add('go');
  }, []);

  const slotReady = useCallback(
    (i: number, overrideRole?: BoothRole, overrideHost?: Array<HTMLCanvasElement | null>) => {
      const r = overrideRole ?? roleRef.current;
      const hosts = overrideHost ?? hostDevRef.current;
      setActiveSlot(i);
      setShotIndex(i);
      if (r === 'guest') {
        setStillLeft(hosts[i] ?? null);
        setStillRight(null);
        setLiveSide('r');
      } else {
        setStillLeft(null);
        setStillRight(null);
        setEmptyRightLabel('their half');
        setLiveSide('l');
      }
    },
    [],
  );

  const playHeartAnimation = useCallback(
    (h: HeartPosition, slotIdx: number): Promise<void> => {
      setHeartPlayPos(h);
      setHeartActiveSlot(slotIdx);
      setHeartBusy(true);
      boothAudio.paper();

      return new Promise<void>((resolve) => {
        let over = false;
        const finish = (holdMs: number) => {
          if (over) return;
          over = true;
          window.setTimeout(() => {
            setHeartActiveSlot(null);
            window.setTimeout(() => {
              setHeartBusy(false);
              resolve();
            }, 300);
          }, holdMs);
        };

        const v = heartVideoRef.current;
        const c = heartCanvasRef.current;
        if (!heartVideoReady || !v || !c) {
          finish(1750);
          return;
        }

        v.currentTime = 0;
        const tick = () => {
          if (over) return;
          if (v.readyState >= 2 && heartCanvasRef.current) {
            heartKeyRef.current = keyVideoFrame(
              v,
              heartCanvasRef.current,
              heartKeyRef.current,
              settings.keySoft,
            );
          }
          if (v.ended) {
            finish(0);
          } else {
            requestAnimationFrame(tick);
          }
        };

        v.play()
          .then(() => requestAnimationFrame(tick))
          .catch(() => finish(1750));

        const maxDur = Number.isFinite(v.duration) ? v.duration * 1000 : 3000;
        window.setTimeout(() => finish(0), maxDur + 1500);
      });
    },
    [heartVideoReady, settings.keySoft],
  );

  const showResults = useCallback(
    (sent: boolean) => {
      syncPhase('results');
      camera.stopCamera();
      const s1 = buildStrip(
        hostDevRef.current,
        guestDevRef.current,
        heartPosRef.current,
        heartStillCanvas,
        0,
      );
      compCanvasRef.current = null;
      setStripCanvas(s1);
      setGuestSent(sent);
      setShareNote(sent ? '' : 'Your strip printed here, but it didn’t reach your friend yet.');
      setPrintRunId((id) => id + 1);
      setResultsVisible(true);
      refreshSavedBooths();
    },
    [camera, heartStillCanvas, refreshSavedBooths],
  );

  const reveal = useCallback(async () => {
    const id = boothIdRef.current;
    if (revealingRef.current || !id) return;
    revealingRef.current = true;
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    let d: BoothRecord;
    try {
      d = await boothStore.get(id);
    } catch {
      revealingRef.current = false;
      return;
    }

    if (!d.guest || d.guest.length < SHOT_COUNT) {
      revealingRef.current = false;
      return;
    }

    const guests = await Promise.all(d.guest.map(toCanvas));
    guestDevRef.current = guests;
    setGuestCanvases([...guests]);

    const h = cleanHeart(d.heart);
    heartPosRef.current = h;
    setHeartPos(h);

    syncView('gsaving', ['they finished', 'the pose']);
    setHint('');
    boothAudio.init();

    for (let i = 0; i < SHOT_COUNT; i++) {
      setActiveSlot(i);
      setStillLeft(hostDevRef.current[i] ?? null);
      setStillRight(guests[i] ?? null);
      setLiveSide(null);
      boothAudio.shutter();
      stripRef.current?.triggerSlotFlash();
      await sleep(350);

      if (i === HEART_FRAME && h) {
        setHeartBusy(true);
        stripRef.current?.updateSlotThumb(i, true);
        setActiveSlot(null);
        await playHeartAnimation(h, i);
        stripRef.current?.updateSlotThumb(i, false);
        await sleep(250);
        continue;
      }

      await sleep(450);
      stripRef.current?.updateSlotThumb(i, true);
      setActiveSlot(null);
      await sleep(250);
    }

    await sleep(600);
    revealingRef.current = false;
    showResults(true);
  }, [playHeartAnimation, showResults]);

  const startPolling = useCallback(() => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    const tick = async () => {
      const id = boothIdRef.current;
      if (viewRef.current !== 'waiting' || !id) return;
      try {
        const s = await boothStore.status(id);
        if (s.guest) {
          await reveal();
          return;
        }
      } catch {
        // retry
      }
      pollTimerRef.current = window.setTimeout(tick, 4000);
    };
    tick();
  }, [reveal]);

  const resetBooth = useCallback(
    (overrideRole?: BoothRole) => {
      if (countdownTimerRef.current) {
        window.clearTimeout(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      const song = songRef.current;
      if (song) {
        song.pause();
        song.currentTime = 0;
      }
      syncPhase('idle');
      setBarPercent(0);
      setSegProgresses([0, 0, 0, 0]);
      rawFramesRef.current = [null, null, null, null];
      shotIndexRef.current = 0;
      setShotIndex(0);
      stripRef.current?.clearCountdownPop();

      const r = overrideRole ?? roleRef.current;
      if (r === 'guest') {
        guestDevRef.current = [null, null, null, null];
        setGuestCanvases([null, null, null, null]);
        heartPosRef.current = null;
        setHeartPos(null);
        syncView('gstart');
      } else {
        hostDevRef.current = [null, null, null, null];
        setHostCanvases([null, null, null, null]);
        syncView('start');
      }
      slotReady(0, r);
    },
    [slotReady],
  );

  const hostDone = useCallback(async () => {
    syncPhase('saving');
    syncView('saving');
    setActiveSlot(null);
    setHint('saving your half…');
    try {
      const frames = hostDevRef.current.map((c) => toJpeg(c ?? makeCanvas(720, 720)));
      const id = await boothStore.create(frames, activeCaptions);
      markMineId(id);
      setBoothId(id);
      boothIdRef.current = id;
      const url = buildShareUrl(id);
      setShareLink(url);
      updateUrlBoothId(id);
      syncPhase('ready');
      syncView('ready');
      setHint('');
      refreshSavedBooths();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      syncPhase('idle');
      syncView('error', undefined, `Check your storage and try again. ${msg}`);
      setHint('');
    }
  }, [activeCaptions, refreshSavedBooths]);

  const guestDone = useCallback(async () => {
    syncPhase('gsaving');
    syncView('gsaving');
    setHint('sending your half back…');
    let sent = true;
    const id = boothIdRef.current;
    if (id) {
      try {
        const frames = guestDevRef.current.map((c) => toJpeg(c ?? makeCanvas(720, 720)));
        await boothStore.finish(id, frames, heartPosRef.current);
      } catch {
        sent = false;
      }
    }
    setHint('');
    showResults(sent);
  }, [showResults]);

  const finishShoot = useCallback(() => {
    syncPhase('developing');
    const song = songRef.current;
    if (song) song.pause();
    const isGuest = roleRef.current === 'guest';
    const out = isGuest ? guestDevRef.current : hostDevRef.current;
    window.setTimeout(() => {
      for (let i = 0; i < SHOT_COUNT; i++) {
        if (!out[i]) {
          out[i] = develop(rawFramesRef.current[i] ?? makeCanvas(720, 720));
        }
      }
      if (isGuest) setGuestCanvases([...out]);
      else setHostCanvases([...out]);
      camera.stopCamera();
      if (isGuest) guestDone();
      else hostDone();
    }, 300);
  }, [camera, guestDone, hostDone]);

  const shoot = useCallback(
    (i: number) => {
      boothAudio.shutter();
      triggerGlobalFlash();
      stripRef.current?.triggerSlotFlash();

      const side = roleRef.current === 'guest' ? 'r' : 'l';
      const raw = camera.captureHalf(side, i);
      rawFramesRef.current[i] = raw;

      const isGuest = roleRef.current === 'guest';
      const heartCheck = isGuest && i === HEART_FRAME;

      window.setTimeout(async () => {
        const developed = develop(raw);
        const target = isGuest ? guestDevRef.current : hostDevRef.current;
        target[i] = developed;

        if (isGuest) setGuestCanvases([...target]);
        else setHostCanvases([...target]);

        let detectedHeart: HeartPosition | null = null;
        if (heartCheck) {
          setStillRight(developed);
          const hostFrame = hostDevRef.current[i] ?? makeCanvas(720, 720);
          const res = await detectHeart(hostFrame, developed, {
            mode: settings.heartMode,
            heartY: settings.heartY,
            heartSize: settings.heartSize,
          });
          detectedHeart = res.heart;
          heartPosRef.current = detectedHeart;
          setHeartPos(detectedHeart);
          if (settings.debugHands && res.message) {
            setHint(res.message);
            stripRef.current?.drawHandDebug(res.landmarks);
          }
          if (detectedHeart) setHeartBusy(true);
        }

        stripRef.current?.updateSlotThumb(i, true);
        setActiveSlot(null);

        if (heartCheck && detectedHeart) {
          playHeartAnimation(detectedHeart, i).then(() => {
            stripRef.current?.updateSlotThumb(i, false);
          });
        }

        if (i + 1 < SHOT_COUNT && phaseRef.current === 'shooting') {
          window.setTimeout(() => {
            if (phaseRef.current === 'shooting') slotReady(i + 1);
          }, 650);
        }
      }, 90);
    },
    [
      camera,
      playHeartAnimation,
      settings.debugHands,
      settings.heartMode,
      settings.heartSize,
      settings.heartY,
      slotReady,
      triggerGlobalFlash,
    ],
  );

  const startSong = useCallback(() => {
    syncPhase('shooting');
    shotIndexRef.current = 0;
    setShotIndex(0);
    stripRef.current?.clearCountdownPop();

    const song = songRef.current;
    if (!song) return;
    song.currentTime = 0;
    const p = song.play();
    if (p && p.catch) {
      p.catch(() => {
        resetBooth();
        setHint('the music was blocked, press start again');
      });
    }
  }, [resetBooth]);

  const enter = useCallback(async () => {
    if (phaseRef.current !== 'idle') return;
    boothAudio.init();
    syncPhase('starting');
    setHint('turning on your camera…');

    const song = songRef.current;
    if (song) {
      song
        .play()
        .then(() => {
          song.pause();
          song.currentTime = 0;
        })
        .catch(() => {});
    }

    const ok = await camera.startCamera();
    if (!ok) {
      syncPhase('idle');
      setHint(camera.errorNote || 'allow the camera, then press start');
      return;
    }

    const isGuest = roleRef.current === 'guest';
    syncView('shooting');
    setHint('');
    if (isGuest) {
      guestDevRef.current = [null, null, null, null];
      setGuestCanvases([null, null, null, null]);
    } else {
      hostDevRef.current = [null, null, null, null];
      setHostCanvases([null, null, null, null]);
    }
    rawFramesRef.current = [null, null, null, null];
    shotIndexRef.current = 0;
    slotReady(0);

    countdownTimerRef.current = window.setTimeout(() => {
      syncPhase('countdown');
      let n = 3;
      const step = () => {
        if (phaseRef.current !== 'countdown') return;
        if (n === 0) {
          startSong();
          return;
        }
        stripRef.current?.triggerCountdownPop(n);
        boothAudio.beep(n === 1 ? 880 : 660);
        n--;
        countdownTimerRef.current = window.setTimeout(step, 800);
      };
      step();
    }, 350);
  }, [camera, slotReady, startSong]);

  // Main shooting animation loop
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (phaseRef.current !== 'shooting') return;
      const song = songRef.current;
      if (!song) return;

      const P = PARTS[0];
      const SHOTS = P.shots;
      const t = song.currentTime;

      if (shotIndexRef.current < SHOT_COUNT && t >= SHOTS[shotIndexRef.current]) {
        shoot(shotIndexRef.current);
        shotIndexRef.current += 1;
        setShotIndex(shotIndexRef.current);
      }

      const i = Math.min(shotIndexRef.current, SHOT_COUNT - 1);
      const a = i ? SHOTS[i - 1] : -2.4;
      const k = clamp((t - a) / (SHOTS[i] - a), 0, 1);

      setBarPercent(shotIndexRef.current >= SHOT_COUNT ? 100 : k * 100);
      setSegProgresses(
        Array.from({ length: SHOT_COUNT }, (_, j) =>
          j < shotIndexRef.current ? 100 : j === shotIndexRef.current ? k * 100 : 0,
        ),
      );

      if (shotIndexRef.current >= SHOT_COUNT && (song.ended || t >= P.end)) {
        finishShoot();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishShoot, shoot]);

  // Boot & URL routing
  const loadBoothById = useCallback(
    async (bid: string, forceGuest = false) => {
      setBoothId(bid);
      boothIdRef.current = bid;
      setShareLink(buildShareUrl(bid));
      syncView('loading');
      setActiveSlot(null);
      setResultsVisible(false);

      let d: BoothRecord | null = null;
      const tries = boothStore.mode === 'api' ? 6 : 1;
      for (let k = 0; k < tries; k++) {
        try {
          d = await boothStore.get(bid);
          break;
        } catch (err) {
          d = null;
          const se = err as StorageError;
          if (se.status !== 404 || k === tries - 1 || boothStore.mode !== 'api') break;
          setHint('opening their half…');
          await sleep(10000);
        }
      }
      setHint('');

      if (!d || !d.host || !d.host.length) {
        syncView('missing');
        return;
      }

      if (d.captions && d.captions.length === SHOT_COUNT) {
        setActiveCaptions(d.captions);
      }

      const hosts = await Promise.all(d.host.map(toCanvas));
      hostDevRef.current = hosts;
      setHostCanvases(hosts);

      if (d.guest && d.guest.length === SHOT_COUNT) {
        const guests = await Promise.all(d.guest.map(toCanvas));
        guestDevRef.current = guests;
        setGuestCanvases(guests);
        const h = cleanHeart(d.heart);
        heartPosRef.current = h;
        setHeartPos(h);
        syncView('gsaving', ['your strip', 'is ready']);
        window.setTimeout(() => showResults(true), 900);
        return;
      }

      if (!forceGuest && getMineIds().includes(bid)) {
        setRole('host');
        roleRef.current = 'host';
        syncView('waiting');
        startPolling();
        return;
      }

      setRole('guest');
      roleRef.current = 'guest';
      if (settings.heartMode === 'hands') preloadHandLandmarker();
      syncView('gstart');
      setEmptyRightLabel('you go here');
      slotReady(0, 'guest', hosts);
      camera.startCamera();
    },
    [camera, settings.heartMode, showResults, slotReady, startPolling],
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      const detected = await boothStore.detect();
      if (!mounted) return;
      setStorageMode(detected);
      await refreshSavedBooths();

      const bid = readBoothIdFromUrl();
      if (!bid) {
        setRole('host');
        roleRef.current = 'host';
        syncView('start');
        slotReady(0, 'host');
        camera.startCamera();
        return;
      }
      await loadBoothById(bid, isForcedGuestFromUrl());
    })();
    return () => {
      mounted = false;
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cross-tab BroadcastChannel + visibility listener
  useEffect(() => {
    const unsub = boothStore.onSync((updatedId) => {
      refreshSavedBooths();
      if (updatedId === boothIdRef.current && viewRef.current === 'waiting') {
        reveal();
      }
    });
    const onVis = () => {
      if (!document.hidden && viewRef.current === 'waiting') {
        startPolling();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [refreshSavedBooths, reveal, startPolling]);

  // Space/Enter shortcut to start on idle
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.key === 'Enter' || e.key === ' ') &&
        phaseRef.current === 'idle' &&
        (viewRef.current === 'start' || viewRef.current === 'gstart') &&
        document.activeElement === document.body &&
        !savedOpen &&
        !settingsOpen
      ) {
        e.preventDefault();
        enter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enter, savedOpen, settingsOpen]);

  // Share / Copy Link
  const handleSendLink = async () => {
    const url = shareLink;
    if (!url) return;

    const afterSend = (msg: string) => {
      if (viewRef.current !== 'waiting') {
        syncView('waiting');
        setActiveSlot(null);
        startPolling();
      }
      setHint(msg);
    };

    if (navigator.share) {
      try {
        await navigator.share({
          title: BRAND,
          text: 'i left you half a photo ♥ finish the pose:',
          url,
        });
        afterSend('');
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      afterSend('Link copied. Send it to your friend.');
    } catch {
      afterSend('Copy the link above and send it to your friend.');
    }
  };

  const handleOpenFriendTab = () => {
    const id = boothIdRef.current;
    if (!id) return;
    const base = buildShareUrl(id);
    const friendUrl = base.includes('?') ? `${base}&as=guest` : `${base}&as=guest`;
    if (viewRef.current !== 'waiting') {
      syncView('waiting');
      setActiveSlot(null);
      startPolling();
    }
    window.open(friendUrl, '_blank', 'noopener');
    setHint('Opened friend’s view in a new tab. Finish the pose there!');
  };

  const handleExportCurrentBooth = async () => {
    const id = boothIdRef.current;
    let rec: BoothRecord | null = null;
    if (id) {
      try {
        rec = await boothStore.get(id);
      } catch {
        rec = null;
      }
    }
    if (!rec && hostDevRef.current.every(Boolean)) {
      rec = {
        id: id || 'booth',
        host: hostDevRef.current.map((c) => toJpeg(c!)),
        guest: guestDevRef.current.every(Boolean)
          ? guestDevRef.current.map((c) => toJpeg(c!))
          : null,
        heart: heartPosRef.current,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        captions: activeCaptions,
      };
    }
    if (!rec) return;
    const payload = boothStore.exportRecordPayload(rec);
    downloadBlob(
      new Blob([payload], { type: 'application/json' }),
      `other-half-${rec.id}.otherhalf.json`,
    );
    setHint('Saved .otherhalf file. Send it to your friend to open offline!');
  };

  const handleImportBoothFile = async (file: File) => {
    try {
      const text = await file.text();
      const rec = await boothStore.saveImportedRecord(text);
      await refreshSavedBooths();
      setSavedOpen(false);
      updateUrlBoothId(rec.id);
      await loadBoothById(rec.id, !rec.guest);
    } catch (err) {
      setHint(err instanceof Error ? err.message : 'Could not load that booth file.');
    }
  };

  const handleStartOwn = useCallback(() => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    updateUrlBoothId(null);
    setBoothId(null);
    boothIdRef.current = null;
    setShareLink('');
    setResultsVisible(false);
    setStripCanvas(null);
    setRole('host');
    roleRef.current = 'host';
    setActiveCaptions(settings.captions);
    guestDevRef.current = [null, null, null, null];
    setGuestCanvases([null, null, null, null]);
    heartPosRef.current = null;
    setHeartPos(null);
    resetBooth('host');
    camera.startCamera();
  }, [camera, resetBooth, settings.captions]);

  const handleRetake = async () => {
    if (boothIdRef.current) updateUrlBoothId(null);
    setBoothId(null);
    boothIdRef.current = null;
    setShareLink('');
    setRole('host');
    roleRef.current = 'host';
    await camera.startCamera();
    resetBooth('host');
  };

  const getPosterBlob = async (): Promise<Blob | null> => {
    if (!stripCanvas) return null;
    if (!compCanvasRef.current) {
      await document.fonts.ready;
      compCanvasRef.current = compositePoster(stripCanvas, BRAND);
    }
    return new Promise<Blob | null>((res) => compCanvasRef.current!.toBlob(res, 'image/png'));
  };

  const handleSharePoster = async () => {
    const blob = await getPosterBlob();
    if (!blob) return;
    const file = new File([blob], 'other-half.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'our strip' });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    downloadBlob(blob, 'other-half.png');
    setShareNote('Saved the image so you can send it.');
  };

  const handleSavePoster = async () => {
    const blob = await getPosterBlob();
    if (!blob) return;
    downloadBlob(blob, 'other-half.png');
    setShareNote('Saved to your downloads.');
  };

  const handleResendGuest = async () => {
    const id = boothIdRef.current;
    if (!id) return;
    setShareNote('Sending…');
    try {
      await boothStore.finish(
        id,
        guestDevRef.current.map((c) => toJpeg(c ?? makeCanvas(720, 720))),
        heartPosRef.current,
      );
      setGuestSent(true);
      setShareNote('Sent. Your friend’s strip is printing.');
    } catch (err) {
      const se = err as StorageError;
      setShareNote(
        se.status === 409
          ? 'Someone already finished this booth.'
          : 'Still not sending. Check your connection.',
      );
    }
  };

  const handleLoadHeartVideo = (file: File) => {
    const v = heartVideoRef.current;
    if (!v) return;
    const url = URL.createObjectURL(file);
    setCustomHeartName(file.name);
    heartKeyRef.current = null;
    v.src = url;
    v.onloadeddata = () => {
      setHeartVideoReady(true);
      if (Number.isFinite(v.duration) && v.duration > 0) {
        v.onseeked = () => {
          const c = makeCanvas(400, 400);
          heartKeyRef.current = keyVideoFrame(v, c, null, settings.keySoft);
          setHeartStillCanvas(c);
          v.currentTime = 0;
        };
        v.currentTime = Math.max(0.01, v.duration * settings.heartStillAt);
      }
    };
  };

  const handleClearHeartVideo = () => {
    if (heartVideoRef.current) {
      heartVideoRef.current.removeAttribute('src');
    }
    setHeartVideoReady(false);
    setHeartStillCanvas(null);
    setCustomHeartName('');
    heartKeyRef.current = null;
  };

  // Expose debug API matching original window.__b
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__b = {
      getState: () => ({ role, view, phase, boothId, shareLink, storageMode }),
      store: boothStore,
      buildStrip,
      compositePoster,
      develop,
      DEFAULT_SETTINGS,
    };
  }, [role, view, phase, boothId, shareLink, storageMode]);

  const currentCaptionIdx = Math.min(shotIndex, SHOT_COUNT - 1);
  const currentCaption =
    (activeCaptions[currentCaptionIdx] || '').trim() ||
    `Photo ${currentCaptionIdx + 1} of ${SHOT_COUNT}`;

  const isLiveFrame = phase === 'countdown' || phase === 'shooting';

  return (
    <>
      <main id="page">
        <IntroPanel
          view={view}
          titleOverride={titleOverride}
          subOverride={subOverride}
          startDisabled={phase !== 'idle'}
          linkUrl={shareLink}
          hint={hint}
          cameraStatus={camera.status}
          sourceMode={camera.sourceMode}
          onStart={enter}
          onSendLink={handleSendLink}
          onRetake={handleRetake}
          onStartOwn={handleStartOwn}
          onOpenFriendTab={handleOpenFriendTab}
          onExportBooth={handleExportCurrentBooth}
          onImportBoothFile={handleImportBoothFile}
          onUploadFallbackFiles={async (files) => {
            await camera.loadUploadedFiles(files);
            setHint('Loaded your photos! Press Start to shoot to the beat.');
          }}
          onUseSampleSource={() => {
            camera.enableDemoSource();
            setHint('Sample pose mode active! Press Start to shoot to the beat.');
          }}
        />

        <PhotoBoothStrip
          ref={stripRef}
          hostCanvases={hostCanvases}
          guestCanvases={guestCanvases}
          activeSlot={activeSlot}
          liveSide={liveSide}
          stillLeft={stillLeft}
          stillRight={stillRight}
          emptyRightLabel={emptyRightLabel}
          isWaiting={view === 'waiting'}
          isLiveFrame={isLiveFrame}
          phase={phase}
          shotIndex={shotIndex}
          barPercent={barPercent}
          settings={settings}
          sourceMode={camera.sourceMode}
          uploadedPreviews={camera.uploadedPreviews}
          attachVideoRef={camera.attachVideoRef}
          heartActiveSlot={heartActiveSlot}
          heartPlayPos={heartPlayPos}
          heartUsingVideo={heartVideoReady}
          heartCanvasRef={heartCanvasRef}
          heartStickerPos={heartPos}
          heartStillCanvas={heartStillCanvas}
          heartBusy={heartBusy}
        />

        <LyricTracker
          visible={phase === 'shooting'}
          caption={currentCaption}
          progresses={segProgresses}
        />
      </main>

      <div
        id="flash"
        ref={flashRef}
        onAnimationEnd={(e) => e.currentTarget.classList.remove('go')}
      />

      <ResultsView
        visible={resultsVisible}
        stripCanvas={stripCanvas}
        printRunId={printRunId}
        sent={guestSent}
        shareNote={shareNote}
        onResend={handleResendGuest}
        onShare={handleSharePoster}
        onSavePoster={handleSavePoster}
        onExportBooth={handleExportCurrentBooth}
        onStartOwn={handleStartOwn}
        onOpenLight={(c) => {
          setLightCanvas(c);
          setLightOpen(true);
        }}
      />

      <LightboxModal
        stripCanvas={lightCanvas}
        isOpen={lightOpen}
        onClose={() => setLightOpen(false)}
        onSave={(c) => c.toBlob((b) => b && downloadBlob(b, 'other-half-strip.png'), 'image/png')}
      />

      {/* Hidden media elements */}
      <audio id="song" ref={songRef} preload="auto" src={songUrl} />
      <video
        ref={heartVideoRef}
        muted
        playsInline
        preload="auto"
        className="hidden"
        aria-hidden="true"
      />

      {/* Discreet offline controls & status pill */}
      <div className="bottom-bar">
        <span className="pill-badge" title="All assets, fonts, audio, and storage run locally offline">
          {storageMode === 'api' ? (
            boothStore.serverInfo.cloud ? (
              <>
                <Globe size={12} aria-hidden="true" />
                online · link sharing ready
              </>
            ) : (
              <>
                <Radio size={12} aria-hidden="true" />
                local server · LAN sync ready
              </>
            )
          ) : (
            <>
              <WifiOff size={12} aria-hidden="true" />
              offline mode · saved locally
            </>
          )}
        </span>

        <button
          type="button"
          className="pill-badge"
          onClick={() => {
            refreshSavedBooths();
            setSavedOpen(true);
          }}
        >
          <FolderHeart size={12} aria-hidden="true" />
          Booths ({savedBooths.length})
        </button>

        <button
          type="button"
          className="pill-badge"
          onClick={() => setSettingsOpen(true)}
        >
          <SlidersHorizontal size={12} aria-hidden="true" />
          Options
        </button>
      </div>

      <SavedBoothsDrawer
        isOpen={savedOpen}
        booths={savedBooths}
        mineIds={getMineIds()}
        activeId={boothId}
        onClose={() => setSavedOpen(false)}
        onOpenBooth={(rec, asGuest) => {
          setSavedOpen(false);
          updateUrlBoothId(rec.id);
          loadBoothById(rec.id, asGuest);
        }}
        onExportBooth={(rec) => {
          const payload = boothStore.exportRecordPayload(rec);
          downloadBlob(
            new Blob([payload], { type: 'application/json' }),
            `other-half-${rec.id}.otherhalf.json`,
          );
        }}
        onDeleteBooth={async (id) => {
          await boothStore.deleteLocal(id);
          await refreshSavedBooths();
          if (id === boothId) handleStartOwn();
        }}
        onImportFile={handleImportBoothFile}
      />

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        devices={camera.devices}
        sourceMode={camera.sourceMode}
        uploadedCount={camera.uploadedPreviews.length}
        customHeartName={customHeartName}
        onUpdateSettings={updateSettings}
        onSwitchToCamera={async (devId) => {
          await camera.enableCameraSource();
          await camera.startCamera(devId, true);
        }}
        onUploadPhotos={async (files) => {
          await camera.loadUploadedFiles(files);
          setHint('Loaded your photos! Press Start to shoot.');
        }}
        onSwitchToDemo={() => {
          camera.enableDemoSource();
          setHint('Sample pose mode active! Press Start to shoot.');
        }}
        onLoadHeartVideo={handleLoadHeartVideo}
        onClearHeartVideo={handleClearHeartVideo}
        onClose={() => setSettingsOpen(false)}
      />
    </>
  );
}

export default App;
