// Visual pass 2026-12-11 (docs/visual-pass.md in the plugin): the arena look
// ships behind a flag so it can go live for admins first. The shortcode sets
// window.rankArena.visual to 2 when the rank_arena_visual option lets this
// viewer see it; anything else keeps the old look, untouched.
//
// Read at render time (not once at import) so tests and the e2e harness can
// switch it per case.
export function isArenaLook() {
  if (typeof window === 'undefined') return false;
  const v = Number(window.rankArena?.visual);
  return Number.isFinite(v) && v >= 2;
}
