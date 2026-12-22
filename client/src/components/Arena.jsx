// The arena look's stage pieces (visual pass 2026-12-11, plan B1-B3, B9, B13).
// Only rendered when isArenaLook() is on; the old look never imports a
// stylesheet rule or an image from here.
import { useEffect, useState } from 'react';
import { statInfo, statGap } from '../lib/stats';
import arenaBg from '../assets/arena/arena_bg.webp';
import phoneBg from '../assets/arena/phone_bg.webp';

const PHONE_MQ = '(max-width: 639px)';

function slowConnection() {
  const c = typeof navigator !== 'undefined' ? navigator.connection : null;
  if (!c) return false;
  return !!c.saveData || /(^|-)2g$/.test(c.effectiveType || '');
}

/**
 * The painted stage. The image is only requested once the first round is on
 * screen (`ready`), and never on Save-Data or 2G, where the gradient alone
 * carries the look. Phones get the tall version.
 */
export function ArenaStage({ ready, children, className = '' }) {
  const [bg, setBg] = useState(null);

  useEffect(() => {
    if (!ready || bg || slowConnection()) return undefined;
    let cancelled = false;
    const phone = typeof window.matchMedia === 'function' && window.matchMedia(PHONE_MQ).matches;
    const src = phone ? phoneBg : arenaBg;
    const start = () => {
      if (typeof Image === 'undefined') return;
      const img = new Image();
      img.onload = () => { if (!cancelled) setBg(src); };
      img.src = src;
    };
    // After the round has painted: idle time if the browser offers it.
    const idle = typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(start, { timeout: 1200 })
      : setTimeout(start, 200);
    return () => {
      cancelled = true;
      if (typeof window.cancelIdleCallback === 'function' && typeof window.requestIdleCallback === 'function') {
        window.cancelIdleCallback(idle);
      } else {
        clearTimeout(idle);
      }
    };
  }, [ready, bg]);

  return (
    <div
      className={`ra2-stage${bg ? ' is-lit' : ''} ${className}`}
      style={bg ? { '--ra2-stage-img': `url('${bg}')` } : undefined}
    >
      {children}
    </div>
  );
}

/** Drawn flame for the streak chip (no emoji: plan B13). */
export function Flame({ className = 'ra2-flame' }) {
  return (
    <svg className={className} viewBox="0 0 16 20" aria-hidden="true">
      <path d="M8 1c.6 3.2 4.6 5.2 4.6 10A4.6 4.6 0 0 1 3.4 11c0-2 1-3.4 2.2-4.4-.1 1.6.5 2.8 1.6 3.2C7 7.2 6.8 4.2 8 1z" fill="#FF9A3C" />
      <path d="M8 9.5c.3 1.6 2.2 2.3 2.2 4.3a2.2 2.2 0 0 1-4.4 0c0-1 .5-1.7 1.1-2.2 0 .7.3 1.2.8 1.4.1-1.3 0-2.4.3-3.5z" fill="#FFD36B" />
    </svg>
  );
}

export function StreakChip({ days }) {
  if (!days || days < 1) return null;
  return (
    <span className="ra2-streak" title={`${days}-day streak`}>
      <Flame />
      <span className="ra2-streak-full">{days}-day streak</span>
      <span className="ra2-streak-short" aria-hidden="true">{days}</span>
    </span>
  );
}

/** Ten round pips: green right, red wrong, gold for the round being played. */
export function Pips({ total, results, current, live = true, className = 'ra2-pips' }) {
  const n = Math.max(0, total || 0);
  return (
    <span className={className} role="img" aria-label={`${results.filter((r) => r.correct).length} right out of ${results.length} played`}>
      {Array.from({ length: n }, (_, i) => {
        const r = results[i];
        const cls = r ? (r.correct ? 'is-ok' : 'is-no') : (live && i === current ? 'is-now' : '');
        return <i key={i} className={cls} />;
      })}
    </span>
  );
}

/** B2: one strip in place of the old header line and the separate streak line. */
export function Scoreboard({ mode, number, round, total, results, score, streak, best, revealing }) {
  if (mode === 'endless') {
    return (
      <div className="ra2-board ra2-board--endless">
        <span className="ra2-board-l">Endless</span>
        <span className="ra2-board-m">Best <b>{best}</b></span>
        <span className="ra2-board-r"><span className="ra2-board-score">Run <b>{score}</b></span></span>
      </div>
    );
  }
  return (
    <div className="ra2-board">
      <span className="ra2-board-l">Daily #{number} &middot; Round {round}</span>
      <Pips total={total} results={results} current={round - 1} live={!revealing} />
      <span className="ra2-board-r">
        <StreakChip days={streak} />
        <span className="ra2-board-score">Score <b>{score}</b></span>
      </span>
    </div>
  );
}

/** B3: the question, once, big, on every screen size. */
export function QuestionLine({ statCategory }) {
  const info = statInfo(statCategory);
  return (
    <h2 className="ra2-q">
      <img src={info.icon} alt="" width={34} height={34} />
      <span>{info.question}</span>
    </h2>
  );
}

/** B1/B6: the VS disc between the cards; its ring spins while a pick is checked, and after a reveal it shows the gap. */
export function VsDisc({ statCategory, statA, statB, revealed, checking = false }) {
  const info = statInfo(statCategory);
  const gap = revealed ? statGap(statA, statB, statCategory) : null;
  return (
    <div className="ra2-vs" aria-hidden="true">
      <div className={`ra2-disc${gap ? ' is-gap' : ''}${checking ? ' is-checking' : ''}`}>
        {gap ? (<><b>{gap}</b>{gap !== 'TIE' && <small>gap</small>}</>) : <b>VS</b>}
      </div>
      <div className="ra2-pill">
        <img src={info.icon} alt="" width={22} height={22} />
        {info.pill}
      </div>
    </div>
  );
}
