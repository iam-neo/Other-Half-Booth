import React from 'react';
import { SHOT_COUNT } from '../constants/booth';

interface LyricTrackerProps {
  visible: boolean;
  caption: string;
  progresses: number[];
}

export const LyricTracker: React.FC<LyricTrackerProps> = ({
  visible,
  caption,
  progresses,
}) => {
  return (
    <section className="side">
      <div className={`track${visible ? '' : ' hide'}`} id="cueWrap">
        <div className="tl" id="trackLbl">
          {caption}
        </div>
        <div className="segs" id="segs">
          {Array.from({ length: SHOT_COUNT }, (_, idx) => (
            <i key={idx}>
              <b style={{ width: `${Math.min(100, Math.max(0, progresses[idx] ?? 0))}%` }} />
            </i>
          ))}
        </div>
      </div>
    </section>
  );
};
