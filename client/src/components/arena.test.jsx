// Visual pass 2026-12-11: the arena look (window.rankArena.visual = 2) and the
// phone CONFIRM PICK fix. The classic look keeps its own tests unchanged.
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import ActionButtons from './ActionButtons';
import GameCard from './GameCard';
import { Scoreboard, VsDisc } from './Arena';
import { rankFor } from './ArenaPlayfield';
import { shortStat, statGap, higherSide } from '../lib/stats';
import { isArenaLook } from '../lib/look';

const noop = () => {};
const game = { id: 1, title: 'Grand Theft Auto V', year: 2013, genre: ['Action', 'Open World'], cover_url: null };

function setLook(v) {
  window.rankArena = v == null ? undefined : { visual: v };
}

describe('CONFIRM PICK during the reveal (phone bug)', () => {
  afterEach(() => setLook(null));

  for (const look of [null, 2]) {
    it(`is not offered once the round is locked (${look ? 'arena' : 'classic'} look)`, () => {
      setLook(look);
      const { queryByText, rerender } = render(
        <ActionButtons onHigher={noop} onLower={noop} selectedCard="a" onConfirm={noop} disabled={false} />
      );
      expect(queryByText('CONFIRM PICK')).not.toBeNull();
      // The selection is kept while the answer call and the reveal run.
      rerender(<ActionButtons onHigher={noop} onLower={noop} selectedCard="a" onConfirm={noop} disabled />);
      expect(queryByText('CONFIRM PICK')).toBeNull();
    });
  }
});

describe('arena look', () => {
  beforeEach(() => setLook(2));
  afterEach(() => setLook(null));

  it('reads the flag from window.rankArena.visual (string or number)', () => {
    expect(isArenaLook()).toBe(true);
    window.rankArena = { visual: '2' };
    expect(isArenaLook()).toBe(true);
    window.rankArena = { visual: '1' };
    expect(isArenaLook()).toBe(false);
    window.rankArena = undefined;
    expect(isArenaLook()).toBe(false);
  });

  it('answer buttons carry the full names, no 14-character cut', () => {
    const { getByText } = render(
      <ActionButtons onHigher={noop} onLower={noop} gameATitle="Grand Theft Auto V" gameBTitle="The Witcher 3: Wild Hunt" />
    );
    expect(getByText('The Witcher 3: Wild Hunt', { selector: '.ra2-actions .ra2-pick-name' })).toBeTruthy();
  });

  it('the phone bar hides while the reveal plays and offers Next after', () => {
    const bar = () => Array.from(document.body.querySelectorAll('div')).find((d) => d.style.position === 'fixed');
    const { rerender, getAllByText } = render(<ActionButtons onHigher={noop} onLower={noop} disabled />);
    expect(bar().className).toContain('is-hidden');
    expect(bar().getAttribute('style')).toContain('var(--ra-bottom-offset, 64px)');
    let next = 0;
    rerender(<ActionButtons onHigher={noop} onLower={noop} disabled onNext={() => { next += 1; }} />);
    expect(bar().className).not.toContain('is-hidden');
    fireEvent.click(getAllByText(/Next round/)[0]);
    expect(next).toBe(1);
  });

  it('a card is still one button, with the slot and the stat unit', () => {
    const { getByRole, baseElement: host } = render(
      <GameCard game={game} statCategory="sales_millions" statLabel="Total Sales" side="b" onClick={noop} />
    );
    const card = getByRole('button');
    expect(card.className).toContain('ra2-card--b');
    expect(host.querySelector('.ra2-val').textContent).toBe('?');
    expect(host.querySelector('.ra2-unit').textContent).toBe('copies sold');
    // No cover from RAWG: the mystery cartridge art, not a giant letter.
    expect(host.querySelector('img.ra2-art-mystery')).not.toBeNull();
  });

  it('after a reveal the higher card gets the ribbon and the short number', () => {
    // cardState alone reveals the slot without the count-up (jsdom has no
    // real animation frames), so the final short number shows at once.
    const { getByRole, getByText } = render(
      <GameCard game={game} statCategory="sales_millions" statLabel="Total Sales" statValue={58.7}
        cardState="winner" rank="higher" />
    );
    expect(getByRole('button').className).toContain('is-higher');
    expect(getByText('Higher')).toBeTruthy();
    expect(getByText('58.7M')).toBeTruthy();
  });

  it('scoreboard pips: green right, red wrong, gold for now', () => {
    const { baseElement: host } = render(
      <Scoreboard mode="challenge" number={266} round={3} total={10} score={1} streak={3}
        results={[{ correct: true }, { correct: false }]} />
    );
    const pips = Array.from(host.querySelectorAll('.ra2-pips i')).map((i) => i.className);
    expect(pips).toHaveLength(10);
    expect(pips.slice(0, 3)).toEqual(['is-ok', 'is-no', 'is-now']);
    expect(host.textContent).toContain('3-day streak');
  });

  it('the VS disc turns into the gap after a reveal', () => {
    const { baseElement: host, rerender } = render(<VsDisc statCategory="sales_millions" statA={41} statB={58.7} revealed={false} />);
    expect(host.querySelector('.ra2-disc').textContent).toBe('VS');
    rerender(<VsDisc statCategory="sales_millions" statA={41} statB={58.7} revealed />);
    expect(host.querySelector('.ra2-disc b').textContent).toBe('17.7M');
  });
});

describe('arena number formats', () => {
  it('short stats fit a phone card', () => {
    expect(shortStat(58.7, 'sales_millions')).toBe('58.7M');
    expect(shortStat(92, 'metacritic')).toBe('92');
    expect(shortStat(84512, 'peak_players')).toBe('84,512');
    expect(shortStat(845123, 'peak_players')).toBe('845K');
    expect(shortStat(1234567, 'peak_players')).toBe('1.23M');
    expect(shortStat(12345678, 'peak_players')).toBe('12.3M');
    expect(shortStat(45.2, 'avg_playtime_hours')).toBe('45h');
    expect(shortStat(null, 'metacritic')).toBe('?');
  });

  it('gap, higher side and ties', () => {
    expect(statGap(90, 90, 'metacritic')).toBe('TIE');
    expect(statGap(88, 93, 'metacritic')).toBe('5');
    expect(higherSide(1, 2)).toBe('b');
    expect(rankFor('a', 3, 2, true)).toBe('higher');
    expect(rankFor('b', 3, 2, true)).toBe('lower');
    expect(rankFor('a', 2, 2, true)).toBe('tie');
    expect(rankFor('a', 3, 2, false)).toBeNull();
  });
});
