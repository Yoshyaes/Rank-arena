// The wait between a pick and the server's answer: the pick must look landed
// the moment it is made, and the screen must look busy, not frozen.
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, renderHook, act, waitFor } from '@testing-library/react';
import ActionButtons from './ActionButtons';
import GameCard from './GameCard';
import { VsDisc } from './Arena';
import useGame from '../hooks/useGame';
import { SLOW_MS } from '../hooks/useSlow';
import { submitAnswer } from '../lib/api';

const day = {
  date: '2026-12-22', challengeNumber: 276, statCategory: 'metacritic', statLabel: 'Metacritic',
  matchups: [{ game_a: { id: 1, title: 'A' }, game_b: { id: 2, title: 'B' } }, { game_a: { id: 3, title: 'C' }, game_b: { id: 4, title: 'D' } }],
};
vi.mock('../lib/api', () => ({
  fetchTodayChallenge: vi.fn(async () => day),
  submitAnswer: vi.fn(),
  fetchEndlessPair: vi.fn(), submitEndlessAnswer: vi.fn(), submitChallengeResult: vi.fn(),
  submitEndlessResult: vi.fn(), fetchMyResult: vi.fn(), isLoggedIn: () => false,
}));

const noop = () => {};
const game = { id: 1, title: 'Hades', year: 2020, genre: ['Action'], cover_url: null };

describe('while a pick is being checked', () => {
  beforeEach(() => { window.rankArena = { visual: 2 }; localStorage.clear(); });
  afterEach(() => { window.rankArena = undefined; vi.useRealTimers(); });

  it('useGame names the picked side at once and clears it with the answer', async () => {
    let answer;
    submitAnswer.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    const { result } = renderHook(() => useGame('challenge'));
    await waitFor(() => expect(result.current.state).toBe('IDLE'));
    act(() => { result.current.makeChoice('b'); });
    expect(result.current.state).toBe('ROUND_ACTIVE');
    expect(result.current.pendingChoice).toBe('b');
    await act(async () => { answer({ correct: true, correctAnswer: 'b', game_a_stat: 80, game_b_stat: 90 }); });
    expect(result.current.state).toBe('REVEALING');
    expect(result.current.pendingChoice).toBeNull();
  });

  it('a failed answer call lets go of the pick', async () => {
    submitAnswer.mockImplementationOnce(async () => { throw new Error('nope'); });
    const { result } = renderHook(() => useGame('challenge'));
    await waitFor(() => expect(result.current.state).toBe('IDLE'));
    await act(async () => { await result.current.makeChoice('a'); });
    expect(result.current.pendingChoice).toBeNull();
  });

  it('the picked card says Locked in, never "Tap again", and keeps the stat hidden', () => {
    const { container, queryByText } = render(
      <GameCard game={game} statCategory="metacritic" cardState="locked" checking disabled selectedHint="Tap again to lock in" onClick={noop} />
    );
    expect(queryByText('Locked in')).not.toBeNull();
    expect(queryByText('Tap again to lock in')).toBeNull();
    expect(queryByText('Checking')).not.toBeNull();
    const card = container.querySelector('.ra2-card');
    expect(card.className).toContain('is-locked');
    expect(card.className).not.toContain('is-revealed');
  });

  it('both slots scan, and a slow answer says so', () => {
    vi.useFakeTimers();
    const { container, queryByText } = render(
      <GameCard game={game} statCategory="metacritic" cardState="idle" checking disabled onClick={noop} />
    );
    expect(container.querySelector('.ra2-card.is-checking .ra2-scan')).not.toBeNull();
    expect(queryByText('Locked in')).toBeNull();
    act(() => { vi.advanceTimersByTime(SLOW_MS + 10); });
    expect(queryByText('Still checking')).not.toBeNull();
  });

  it('the scan is gone once the stats are in', () => {
    const { container } = render(
      <GameCard game={game} statCategory="metacritic" statValue={90} cardState="correct" isRevealing disabled onClick={noop} />
    );
    expect(container.querySelector('.ra2-scan')).toBeNull();
    expect(container.querySelector('.is-checking')).toBeNull();
  });

  it('the picked button spins and the phone bar stays up', () => {
    const { container } = render(
      <ActionButtons onHigher={noop} onLower={noop} gameATitle="A" gameBTitle="B" selectedCard="a" onConfirm={noop} lockedSide="a" disabled />
    );
    expect(container.querySelector('.ra2-bar').className).not.toContain('is-hidden');
    expect(container.querySelectorAll('.ra2-pick--a.is-locked .ra2-spin').length).toBe(2);
    expect(container.querySelector('.ra2-pick--b .ra2-spin')).toBeNull();
    expect(container.querySelector('.ra2-bar .ra-touch-prompt').textContent).toMatch(/Checking the numbers/);
  });

  it('the VS ring spins', () => {
    const { container } = render(<VsDisc statCategory="metacritic" checking revealed={false} />);
    expect(container.querySelector('.ra2-disc.is-checking')).not.toBeNull();
  });
});
