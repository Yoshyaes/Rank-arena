// Per-stat copy, icons and number formats for the arena look (visual pass
// 2026-12-11). The old look keeps its own strings in GameCard/StatBadge/
// ActionButtons; nothing here changes how a stat is scored.
import iconSales from '../assets/arena/icon_sales.webp';
import iconScore from '../assets/arena/icon_score.webp';
import iconPlayers from '../assets/arena/icon_players.webp';
import iconPlaytime from '../assets/arena/icon_playtime.webp';

function compact(v) {
  const n = Math.abs(v);
  if (n < 100000) return Math.round(v).toLocaleString('en-US');
  const k = Math.round(n / 1000);
  if (k < 1000) return `${k}K`;
  const m = n / 1e6;
  return `${m >= 10 ? m.toFixed(1) : m.toFixed(2)}M`;
}

export const STATS = {
  sales_millions: {
    icon: iconSales,
    question: 'Which sold more copies?',
    unit: 'copies sold',
    pill: 'Total sales',
    short: (v) => `${v.toFixed(1)}M`,
  },
  metacritic: {
    icon: iconScore,
    question: 'Which scored higher on Metacritic?',
    unit: 'Metacritic',
    pill: 'Metacritic',
    short: (v) => `${Math.round(v)}`,
  },
  peak_players: {
    icon: iconPlayers,
    question: 'Which peaked higher on Steam?',
    unit: 'peak players',
    pill: 'Peak players',
    short: compact,
  },
  avg_playtime_hours: {
    icon: iconPlaytime,
    question: 'Which do people play longer?',
    unit: 'hours played',
    pill: 'Playtime',
    short: (v) => `${Math.round(v)}h`,
  },
  user_score: {
    icon: iconScore,
    question: 'Which rated higher by players?',
    unit: 'user score',
    pill: 'User score',
    short: (v) => v.toFixed(1),
  },
};

const FALLBACK = {
  icon: iconScore,
  question: 'Which has the higher stat?',
  unit: 'stat',
  pill: 'Stat',
  short: (v) => Math.round(v).toLocaleString('en-US'),
};

export function statInfo(category) {
  return STATS[category] || FALLBACK;
}

/** The short number shown in a card's slot ("58.7M", "92", "845K"). */
export function shortStat(value, category) {
  if (value == null || !Number.isFinite(Number(value))) return '?';
  return statInfo(category).short(Number(value));
}

/** The gap between two revealed stats, in the same short format. */
export function statGap(a, b, category) {
  if (a == null || b == null) return null;
  const d = Math.abs(Number(a) - Number(b));
  if (!Number.isFinite(d)) return null;
  if (d === 0) return 'TIE';
  return shortStat(d, category);
}

/** Which side is higher once both stats are known: 'a', 'b', 'tie' or null. */
export function higherSide(a, b) {
  if (a == null || b == null) return null;
  const x = Number(a);
  const y = Number(b);
  if (x === y) return 'tie';
  return x > y ? 'a' : 'b';
}
