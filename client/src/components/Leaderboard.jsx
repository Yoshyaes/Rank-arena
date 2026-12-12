import { useState, useEffect, useCallback } from 'react';
import { fetchDailyLeaderboard, fetchEndlessLeaderboard, fetchUserStats, getLoginUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { isArenaLook } from '../lib/look';

const PAGE_SIZE = 20;
const YOUR_STATS_THRESHOLD = 10;

const MEDALS = ['🥇', '🥈', '🥉'];

// Arena look (visual pass 2026-12-11, plan B12/B13): drawn medals in place of
// the emoji, and the top three on a small podium.
const MEDAL_TONES = [
  { face: '#FFC94A', rim: '#B8860B', ribbon: '#22C5D4' },
  { face: '#D9DEE8', rim: '#8B95A8', ribbon: '#8B7BFF' },
  { face: '#E08A4B', rim: '#8A4B1F', ribbon: '#22C5D4' },
];

export function Medal({ rank, size = 28 }) {
  const t = MEDAL_TONES[rank - 1];
  if (!t) return null;
  return (
    <svg className="ra2-medal" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={`Rank ${rank}`}>
      <path d="M9 2h6l3 9h-6z" fill={t.ribbon} />
      <path d="M23 2h-6l-3 9h6z" fill={t.ribbon} opacity=".75" />
      <circle cx="16" cy="20" r="10" fill={t.rim} />
      <circle cx="16" cy="20" r="8" fill={t.face} />
      <text x="16" y="24.5" textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="11" fill="#0B0F1A">{rank}</text>
    </svg>
  );
}

function Podium({ top }) {
  const order = [top[1], top[0], top[2]].filter(Boolean);
  return (
    <div className="ra2-podium">
      {order.map((e) => (
        <div key={`${e.userId || e.displayName}-${e.rank}`} className={`ra2-podium-step is-${e.rank}`}>
          <Medal rank={e.rank} size={e.rank === 1 ? 40 : 32} />
          <span className="ra2-podium-name">{e.displayName}</span>
          <span className="ra2-podium-score">{e.score}</span>
          <span className="ra2-podium-block" aria-hidden="true">{e.rank}</span>
        </div>
      ))}
    </div>
  );
}

export default function Leaderboard() {
  const { user } = useAuth();
  const arena = isArenaLook();
  const [tab, setTab] = useState('daily');
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [userRank, setUserRank] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [userStats, setUserStats] = useState(null);

  const fetchData = useCallback(async (currentTab, offset = 0) => {
    if (currentTab === 'daily') return fetchDailyLeaderboard(null, offset, PAGE_SIZE);
    return fetchEndlessLeaderboard(offset, PAGE_SIZE);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setData([]);
    setError(null);
    fetchData(tab)
      .then(res => {
        if (cancelled) return;
        setData(res.leaderboard || []);
        setHasMore(!!res.hasMore);
        setTotal(res.total || 0);
        setUserRank(res.userRank || null);
      })
      .catch(err => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [tab, fetchData, retryCount]);

  // R8: a leaderboard with under 10 players reads as a dead product. Swap
  // in the viewer's own stats instead, once we know how few players there are.
  useEffect(() => {
    if (loading || !user || total >= YOUR_STATS_THRESHOLD) {
      setUserStats(null);
      return;
    }
    let cancelled = false;
    fetchUserStats().then(stats => { if (!cancelled) setUserStats(stats); }).catch(() => {});
    return () => { cancelled = true; };
  }, [loading, user, total]);

  const retry = useCallback(() => setRetryCount(c => c + 1), []);
  // Arena look: the first three entries (ranks 1-3, ties included) go on the podium.
  const podium = arena ? data.slice(0, 3).filter((e) => e.rank <= 3) : [];

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const res = await fetchData(tab, data.length);
      const entries = res.leaderboard || [];
      setData(prev => [...prev, ...entries]);
      setHasMore(!!res.hasMore);
      setTotal(res.total || 0);
      setUserRank(res.userRank || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMore(false);
    }
  }, [tab, data.length, fetchData]);

  return (
    <div className="max-w-lg mx-auto">
      {/* Tabs */}
      <div
        className="flex gap-1 p-1 mb-6"
        style={{
          background: 'var(--tag-surface-midnight)',
          borderRadius: 'var(--tag-radius-pill)',
          border: '1px solid var(--tag-border-hairline)',
        }}
      >
        {[
          { id: 'daily', label: 'Daily' },
          { id: 'endless', label: 'Endless' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="flex-1 py-2.5 transition-colors"
            style={{
              borderRadius: 'var(--tag-radius-pill)',
              fontFamily: 'var(--tag-font-body)',
              fontSize: '0.875rem',
              fontWeight: 700,
              letterSpacing: '0.02em',
              background: tab === t.id ? 'var(--tag-accent-cyan)' : 'transparent',
              color: tab === t.id ? 'var(--tag-surface-void)' : 'var(--tag-text-secondary)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center py-12 tag-pixel-label">LOADING…</div>
      ) : error ? (
        <div className="text-center py-12">
          <p className="mb-3" style={{ color: 'var(--tag-status-error)' }}>{error}</p>
          <button onClick={retry} className="tag-btn-ghost">Try again</button>
        </div>
      ) : userStats ? (
        <div>
          <p className="tag-pixel-label text-center mb-4">Your stats</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Streak', value: userStats.currentStreak },
              { label: 'Best score', value: userStats.bestDailyScore },
              { label: 'Games played', value: userStats.totalGamesPlayed },
            ].map(stat => (
              <div
                key={stat.label}
                className="tag-card-flat flex flex-col items-center justify-center py-4 px-2 text-center"
              >
                <span style={{ fontFamily: 'var(--tag-font-display)', fontSize: '1.75rem', color: 'var(--tag-accent-cyan)' }}>
                  {stat.value}
                </span>
                <span className="mt-1" style={{ color: 'var(--tag-text-secondary)', fontSize: '0.75rem' }}>
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
          <p className="text-center mt-4" style={{ color: 'var(--tag-text-secondary)', fontSize: '0.8125rem' }}>
            Fewer than {YOUR_STATS_THRESHOLD} players so far today — the full leaderboard fills in as more people play.
          </p>
        </div>
      ) : data.length === 0 ? (
        <div className="text-center py-12" style={{ color: 'var(--tag-text-secondary)' }}>
          <p className="mb-2">No scores yet.</p>
          <p className="text-sm">Be the first to play today's challenge.</p>
        </div>
      ) : (
        <>
          {podium.length > 0 && <Podium top={podium} />}
          <div className="space-y-2">
            {data.slice(podium.length).map((entry) => (
              <div
                key={`${entry.userId || entry.displayName}-${entry.score}-${entry.rank}`}
                className="tag-card-flat flex items-center gap-4 px-4 py-3"
              >
                <span
                  className="w-9 text-center"
                  style={{
                    fontFamily: 'var(--tag-font-display)',
                    fontSize: entry.rank <= 3 ? '1.5rem' : '1.125rem',
                    color: entry.rank === 1 ? 'var(--tag-status-gold)' : 'var(--tag-text-secondary)',
                  }}
                >
                  {entry.rank <= 3 ? MEDALS[entry.rank - 1] : entry.rank}
                </span>
                <span className="flex-1 truncate" style={{ color: 'var(--tag-text-primary)', fontWeight: 600 }}>
                  {entry.displayName}
                </span>
                <span style={{ fontFamily: 'var(--tag-font-display)', fontSize: '1.125rem', color: 'var(--tag-accent-cyan)' }}>
                  {entry.score}
                </span>
              </div>
            ))}
          </div>

          {hasMore && (
            <div className="text-center mt-4">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="tag-btn-ghost"
              >
                {loadingMore ? 'Loading…' : `Show more (${data.length} of ${total})`}
              </button>
            </div>
          )}

          {userRank && !data.some(e => e.rank === userRank.rank) && (
            <div
              className="mt-6 flex items-center gap-4 px-4 py-3"
              style={{
                background: 'rgba(34, 197, 212, 0.10)',
                border: '1px solid rgba(34, 197, 212, 0.3)',
                borderRadius: 'var(--tag-radius-md)',
              }}
            >
              <span
                className="w-9 text-center"
                style={{ fontFamily: 'var(--tag-font-display)', fontSize: '1.125rem', color: 'var(--tag-accent-cyan)' }}
              >
                #{userRank.rank}
              </span>
              <span className="flex-1 truncate" style={{ color: 'var(--tag-text-primary)', fontWeight: 600 }}>You</span>
              <span style={{ fontFamily: 'var(--tag-font-display)', fontSize: '1.125rem', color: 'var(--tag-accent-cyan)' }}>
                {userRank.score}
              </span>
            </div>
          )}
        </>
      )}

      {!user && (
        <div className="text-center mt-8" style={{ color: 'var(--tag-text-secondary)', fontSize: '0.875rem' }}>
          <a href={getLoginUrl()} style={{ color: 'var(--tag-accent-cyan)' }}>Sign in</a>{' '}
          to appear on the leaderboard.
        </div>
      )}
    </div>
  );
}
