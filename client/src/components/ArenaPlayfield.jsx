// One round in the arena look (visual pass 2026-12-11): the stage panel with
// the scoreboard strip, the question, two cards round a VS disc, the answer
// buttons and the RAWG credit. Challenge and Endless both render through this
// when isArenaLook() is on; the classic layout in those pages is untouched.
import { ArenaStage, QuestionLine, VsDisc } from './Arena';
import RawgCredit from './RawgCredit';
import { higherSide } from '../lib/stats';

/** 'higher' | 'lower' | 'tie' | null for one side, once both stats are known. */
export function rankFor(side, statA, statB, revealed) {
  if (!revealed) return null;
  const h = higherSide(statA, statB);
  if (!h) return null;
  if (h === 'tie') return 'tie';
  return h === side ? 'higher' : 'lower';
}

export default function ArenaPlayfield({
  board, statCategory, ready, cardA, cardB, statA, statB, revealed, checking = false, actions,
}) {
  return (
    <ArenaStage ready={ready}>
      {board}
      <QuestionLine statCategory={statCategory} />
      <div className="ra2-row">
        <div className="flex-1 min-w-0 ra2-col">{cardA}</div>
        <VsDisc statCategory={statCategory} statA={statA} statB={statB} revealed={revealed} checking={checking} />
        <div className="flex-1 min-w-0 ra2-col">{cardB}</div>
      </div>
      {actions}
      {/* Screen readers: the pick landed and the answer is on its way. */}
      <p className="ra2-sr" role="status">{checking ? 'Locked in. Checking the numbers.' : ''}</p>
      <RawgCredit />
    </ArenaStage>
  );
}
