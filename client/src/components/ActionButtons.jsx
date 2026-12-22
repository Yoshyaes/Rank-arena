import useAdClearance from '../hooks/useAdClearance';
import useSlow from '../hooks/useSlow';
import { haptic } from '../lib/touchKit';
import { isArenaLook } from '../lib/look';

function truncate(str, max) {
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

const PROMPTS = {
  sales_millions:      'Which sold more copies?',
  metacritic:          'Which scored higher on Metacritic?',
  peak_players:        'Which peaked higher on Steam?',
  avg_playtime_hours:  'Which do people play longer?',
  user_score:          'Which rated higher by players?',
};
const DEFAULT_PROMPT = {
  touch: 'Which has the higher stat? Tap a card or use a button.',
  other: 'Which has the higher stat? Click a card or use a button.',
};

// The one-line how-to above the phone action bar, per input actually in use.
export function barPrompt(inputMode, hasSelection) {
  if (inputMode === 'keyboard') return hasSelection ? 'Enter locks it in' : 'Arrow keys to pick, Enter to lock in';
  if (inputMode === 'touch') return hasSelection ? 'Or tap the card again' : 'Swipe a card up to vote, or tap to pick';
  return hasSelection ? 'Or click the card again' : 'Click a card, then confirm';
}

export default function ActionButtons(props) {
  if (isArenaLook()) return <ArenaActionButtons {...props} />;
  return <ClassicActionButtons {...props} />;
}

function ClassicActionButtons({
  onHigher, onLower, disabled = false,
  gameATitle, gameBTitle, selectedCard, onConfirm, statCategory,
  inputMode = 'touch',
}) {
  const nameA = gameATitle ? truncate(gameATitle, 14) : 'LEFT';
  const nameB = gameBTitle ? truncate(gameBTitle, 14) : 'RIGHT';
  const prompt = PROMPTS[statCategory] || DEFAULT_PROMPT[inputMode === 'touch' ? 'touch' : 'other'];
  const adClearance = useAdClearance();

  return (
    <>
      {/* Inline (desktop): two side-by-side picker buttons */}
      <div className="hidden sm:block mt-6 max-w-2xl mx-auto">
        <p className="text-center mb-3" style={{ color: 'var(--tag-text-secondary)', fontSize: '0.875rem' }}>
          {prompt}
        </p>
        <div className="flex gap-3 w-full">
          <button
            onClick={() => { haptic('tap', 15); onHigher(); }}
            disabled={disabled}
            className="tag-btn-primary tag-btn-xl flex-1"
            style={selectedCard === 'a' ? { boxShadow: 'var(--tag-shadow-hover)', filter: 'brightness(1.1)' } : undefined}
          >
            <span className="truncate">{nameA}</span>
          </button>
          <button
            onClick={() => { haptic('tap', 15); onLower(); }}
            disabled={disabled}
            className="tag-btn-ghost tag-btn-xl flex-1"
            style={selectedCard === 'b'
              ? { background: 'var(--tag-accent-purple)', color: 'var(--tag-surface-void)', borderColor: 'var(--tag-accent-purple)' }
              : undefined}
          >
            <span className="truncate">{nameB}</span>
          </button>
        </div>
      </div>

      {/* Sticky bottom (mobile): thumb-zone CTAs.
          `sm:hidden` must stay in step with MOBILE_BREAKPOINT (640) in
          useMobileConfirm, or a width range ends up with no Confirm.
          The TAG site renders its own #tag-bottom-bar (community nav) at
          fixed bottom:0 z-40 on mobile, so we sit ABOVE it with a 64px offset
          (--ra-bottom-offset, overridable by the host page) plus safe-area
          inset, and z-50 so the CTAs are always reachable.
          The theme lifts Mediavine's adhesion ad to that same bottom:64px, so
          the offset is floored at --ra-ad-clearance: the measured distance
          from the viewport bottom to the top of any visible bottom ad
          (useAdClearance). Confirm is never under an ad. */}
      <div
        className="sm:hidden"
        style={{
          '--ra-ad-clearance': `${adClearance}px`,
          position: 'fixed',
          bottom: 'max(calc(var(--ra-bottom-offset, 64px) + env(safe-area-inset-bottom, 0px)), var(--ra-ad-clearance, 0px))',
          left: 0,
          right: 0,
          zIndex: 50,
          padding: '0.75rem 1rem',
          background: 'linear-gradient(to top, var(--tag-surface-void) 70%, rgba(11, 15, 26, 0.6) 92%, transparent)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
      >
        {!disabled ? (
          <p className="ra-touch-prompt" aria-live="polite">{barPrompt(inputMode, !!selectedCard)}</p>
        ) : null}
        {/* While the answer is showing (disabled), CONFIRM PICK steps aside and
            the two picks sit dimmed: nothing in the bar looks pressable. */}
        {selectedCard && onConfirm && !disabled ? (
          <button
            onClick={() => { haptic('heavy', [20, 40, 20]); onConfirm(); }}
            className="tag-btn-primary tag-btn-xl w-full"
            style={{ animation: 'tag-glow 2s ease-in-out infinite' }}
          >
            CONFIRM PICK
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={() => { haptic('tap', 15); onHigher(); }}
              disabled={disabled}
              className="tag-btn-primary tag-btn-xl flex-1"
              style={disabled ? { opacity: 0.35 } : undefined}
            >
              <span className="truncate">{nameA}</span>
            </button>
            <button
              onClick={() => { haptic('tap', 15); onLower(); }}
              disabled={disabled}
              className="tag-btn-ghost tag-btn-xl flex-1"
              style={{ background: 'var(--tag-accent-purple)', color: 'var(--tag-surface-void)', borderColor: 'var(--tag-accent-purple)', ...(disabled ? { opacity: 0.35 } : null) }}
            >
              <span className="truncate">{nameB}</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
}

// Arena look (visual pass 2026-12-11, plan B7 and B9): two equal choices in
// the cards' colours with arrows pointing at their card, full names that wrap,
// and a phone bar that steps aside while the answer is on screen.
function ArenaActionButtons({
  onHigher, onLower, disabled = false,
  gameATitle, gameBTitle, selectedCard, onConfirm,
  inputMode = 'touch', onNext = null,
  // The side just picked, while the server is being asked for the answer.
  lockedSide = null,
}) {
  const nameA = gameATitle || 'Left';
  const nameB = gameBTitle || 'Right';
  const adClearance = useAdClearance();
  const canConfirm = !!(selectedCard && onConfirm && !disabled);
  const slow = useSlow(!!lockedSide);
  // The bar stays put while the pick is checked, hides while a reveal plays,
  // and offers Next once the round can move on.
  const barHidden = disabled && !onNext && !lockedSide;
  const pickState = (side) => (lockedSide === side ? ' is-locked' : !lockedSide && selectedCard === side ? ' is-selected' : '');
  const spinner = <span className="ra2-spin" aria-hidden="true" />;

  const pickA = (
    <button
      type="button"
      onClick={() => { haptic('tap', 15); onHigher(); }}
      disabled={disabled}
      className={`ra2-pick ra2-pick--a${pickState('a')}`}
    >
      {lockedSide === 'a' ? spinner : <span className="ra2-pick-arrow" aria-hidden="true">&#9664;</span>}
      <span className="ra2-pick-name">{nameA}</span>
    </button>
  );
  const pickB = (
    <button
      type="button"
      onClick={() => { haptic('tap', 15); onLower(); }}
      disabled={disabled}
      className={`ra2-pick ra2-pick--b${pickState('b')}`}
    >
      <span className="ra2-pick-name">{nameB}</span>
      {lockedSide === 'b' ? spinner : <span className="ra2-pick-arrow" aria-hidden="true">&#9654;</span>}
    </button>
  );
  const next = onNext ? (
    <button type="button" onClick={onNext} className="ra2-next">Next round &rarr;</button>
  ) : null;

  return (
    <>
      <div className="ra2-actions">
        {next || <div className="ra2-picks">{pickA}{pickB}</div>}
      </div>

      {/* Phone bar. `sm:hidden` stays in step with MOBILE_BREAKPOINT (640) in
          useMobileConfirm; the offset and ad-clearance floor are the same as
          the classic bar's (see ClassicActionButtons above). */}
      <div
        className={`sm:hidden ra2-bar${barHidden ? ' is-hidden' : ''}`}
        aria-hidden={barHidden ? 'true' : undefined}
        style={{
          '--ra-ad-clearance': `${adClearance}px`,
          position: 'fixed',
          bottom: 'max(calc(var(--ra-bottom-offset, 64px) + env(safe-area-inset-bottom, 0px)), var(--ra-ad-clearance, 0px))',
          left: 0,
          right: 0,
          zIndex: 50,
        }}
      >
        {next ? next : (
          <>
            {!disabled ? (
              <p className="ra-touch-prompt" aria-live="polite">{barPrompt(inputMode, !!selectedCard)}</p>
            ) : lockedSide ? (
              <p className="ra-touch-prompt" aria-hidden="true">{slow ? 'Still checking the numbers...' : 'Checking the numbers...'}</p>
            ) : null}
            {canConfirm ? (
              <button
                type="button"
                onClick={() => { haptic('heavy', [20, 40, 20]); onConfirm(); }}
                className={`ra2-confirm ra2-confirm--${selectedCard}`}
              >
                CONFIRM PICK
              </button>
            ) : (
              <div className="ra2-picks">{pickA}{pickB}</div>
            )}
          </>
        )}
      </div>
    </>
  );
}
