import React, { useEffect, useRef, useState } from 'react';
import { FileDown } from 'lucide-react';
import { boothAudio } from '../utils/soundEffects';

interface ResultsViewProps {
  visible: boolean;
  stripCanvas: HTMLCanvasElement | null;
  printRunId: number;
  sent: boolean;
  shareNote: string;
  onResend: () => void;
  onShare: () => void;
  onSavePoster: () => void;
  onExportBooth: () => void;
  onStartOwn: () => void;
  onOpenLight: (strip: HTMLCanvasElement) => void;
}

const LAND = { x: 0, r: -2 };

export const ResultsView: React.FC<ResultsViewProps> = ({
  visible,
  stripCanvas,
  printRunId,
  sent,
  shareNote,
  onResend,
  onShare,
  onSavePoster,
  onExportBooth,
  onStartOwn,
  onOpenLight,
}) => {
  const feedRef = useRef<HTMLDivElement | null>(null);
  const animsRef = useRef<Animation[]>([]);
  const skipRef = useRef(false);

  const [shown, setShown] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printed, setPrinted] = useState(false);
  const [printNote, setPrintNote] = useState('Printing your strip…');

  const skipPrint = () => {
    if (!visible || printed) return;
    skipRef.current = true;
    for (const a of animsRef.current) {
      try {
        a.finish();
      } catch {
        // ignore finished animations
      }
    }
  };

  useEffect(() => {
    if (!visible) {
      setShown(false);
      setPrinting(false);
      setPrinted(false);
      return;
    }
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  useEffect(() => {
    if (!visible || !stripCanvas || !feedRef.current) return;

    const feed = feedRef.current;
    feed.innerHTML = '';
    const c = stripCanvas;
    c.className = '';
    c.style.visibility = 'hidden';
    c.style.left = `calc(50% - ${(31.5 * c.width) / c.height}cqh)`;
    c.tabIndex = 0;
    c.setAttribute('role', 'button');
    c.setAttribute('aria-label', 'Open strip 1');
    c.onclick = () => {
      if (c.classList.contains('landed')) {
        onOpenLight(c);
      } else {
        skipPrint();
      }
    };
    c.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (c.classList.contains('landed')) {
          onOpenLight(c);
        } else {
          skipPrint();
        }
      }
    };
    feed.appendChild(c);

    skipRef.current = false;
    setPrinted(false);
    setPrinting(false);
    setPrintNote('Printing your strip…');

    let cancelled = false;
    const startTimer = window.setTimeout(async () => {
      if (cancelled) return;
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const pause = (ms: number) =>
        new Promise<void>((res) => setTimeout(res, skipRef.current || still ? 0 : ms));

      setPrinting(true);
      boothAudio.init();

      const q = still || skipRef.current;
      const D = (ms: number) => (q ? 1 : ms);
      c.style.visibility = 'visible';
      if (!q) boothAudio.whir(2.5);

      const shade = 'drop-shadow(0 .6cqh .9cqh rgba(30,30,30,.2))';
      c.animate(
        [
          { filter: `brightness(1.75) contrast(.42) ${shade}` },
          { filter: `brightness(1) contrast(1) ${shade}` },
        ],
        { duration: D(4400), easing: 'ease-out', fill: 'forwards' },
      );

      const pull = c.animate(
        [
          [0, -63],
          [0.22, -47.8],
          [0.27, -47.25],
          [0.47, -32],
          [0.52, -31.5],
          [0.72, -16.3],
          [0.77, -15.75],
          [1, 0],
        ].map(([o, y]) => ({ offset: o, transform: `translate(0, ${y}cqh)` })),
        { duration: D(2500), fill: 'forwards' },
      );
      animsRef.current = [pull];

      try {
        await pull.finished;
      } catch {
        // ignore cancel
      }
      if (cancelled) return;

      await pause(320);
      if (cancelled) return;

      const q2 = still || skipRef.current;
      const D2 = (ms: number) => (q2 ? 1 : ms);
      const at = (y: number, r: number) => `translate(${LAND.x}cqh, ${y}cqh) rotate(${r}deg)`;

      const drop = c.animate(
        [
          {
            offset: 0,
            transform: 'translate(0, 0cqh) rotate(0deg)',
            easing: 'cubic-bezier(.5,0,.9,.55)',
          },
          { offset: 0.7, transform: at(22.4, LAND.r * 1.7), easing: 'ease-out' },
          { offset: 0.85, transform: at(21.8, LAND.r * 0.75), easing: 'ease-in-out' },
          { offset: 1, transform: at(22.4, LAND.r) },
        ],
        { duration: D2(820), fill: 'forwards' },
      );

      if (!q2) {
        window.setTimeout(() => {
          if (!cancelled && !skipRef.current) boothAudio.tap();
        }, 575);
      }

      animsRef.current = [drop];
      try {
        await drop.finished;
      } catch {
        // ignore cancel
      }
      if (cancelled) return;

      c.classList.add('landed');
      await pause(250);
      if (cancelled) return;

      setPrinting(false);
      setPrinted(true);
      setPrintNote('Tap the strip to see it on its own.');
    }, 700);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      for (const a of animsRef.current) {
        try {
          a.cancel();
        } catch {
          // ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, stripCanvas, printRunId]);

  const cls = [shown ? 'show' : '', printed ? 'printed' : ''].filter(Boolean).join(' ');

  return (
    <section id="results" hidden={!visible} className={cls || undefined} aria-live="polite">
      <div className="rl">
        <h2>
          <span className="l">★</span>
          <span className="l">your</span>
          <span className="l">strip</span>
        </h2>
        <p id="printNote" className="pnote">
          {printNote}
        </p>
        <div className="acts">
          <button id="shareBtn" type="button" onClick={onShare}>
            Share
          </button>
          <button id="saveBtn" type="button" onClick={onSavePoster}>
            Save image
          </button>
          <button
            id="resendBtn"
            type="button"
            hidden={sent}
            onClick={onResend}
          >
            Try sending again
          </button>
          <button id="againBtn" type="button" onClick={onStartOwn}>
            Start your own
          </button>
          <button
            type="button"
            className="!bg-transparent !px-3 !text-xs !font-medium !tracking-normal !normal-case text-[#5a534c] underline underline-offset-4 hover:text-[#161412] inline-flex items-center gap-1"
            onClick={onExportBooth}
            title="Save portable .otherhalf booth file"
          >
            <FileDown size={13} aria-hidden="true" />
            Export .otherhalf
          </button>
        </div>
        <div id="shareNote">{shareNote}</div>
      </div>

      <div className="pair" id="pair">
        <div
          className={`stage${printing ? ' printing' : ''}`}
          id="stage"
          onClick={(e) => {
            if ((e.target as HTMLElement).tagName !== 'CANVAS') skipPrint();
          }}
        >
          <i className="rod l" />
          <i className="rod r" />
          <div className="plate">
            <i className="screw" style={{ left: '1.6cqh' }} />
            <span className="mark">other half</span>
            <i className="slit" />
            <i className="led" />
            <i className="screw" style={{ right: '1.6cqh', left: 'auto' }} />
          </div>
          <div className="tray-back" />
          <div className="feed" id="feed" ref={feedRef} />
          <div className="tray-front" />
          <div className="base" />
        </div>
      </div>
    </section>
  );
};
