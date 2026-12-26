STANDING RULE: Never start dev servers (npm run dev, next dev, uvicorn) in the foreground or wait on them. If a live check needs the backend, use standalone Python scripts with timeouts, or start the process detached in the background, verify with one quick request, then kill it. Every command that could hang must have a timeout (120s max). Never leave a process running when you finish. For merges and docs tasks, do not start any server at all.

# UI3b: Hero right side upgrade ("live inspect" panel)

Continue on the current UI3 branch: `git fetch origin && git checkout feat/ui-landing-v2 && git pull`. Push to the same branch. Never force-push, never rewrite history, do NOT merge.

Read first: `docs/design/RepoGPT_Design_Brief.md` (incl. v2 decisions), `docs/prompts/Antigravity_Prompt_UI3_Dark_Scroll_Story.md` (all non-negotiables still apply: real only, dark, one highlight per viewport, hierarchy, reduced-motion, no AI tells).

## Security (unchanged)
No secrets in code or logs. Secrets scan before the final commit, print `file:line` only.

## Feedback from the owner
The LEFT side of the hero (eyebrow, "Answers you can inspect." headline, sentence, buttons) is perfect: DO NOT change its copy, size, position or animation. The RIGHT side is disappointing: it is only a dim, murky code field with the two stats floating on top of code lines (text collides: "measured on our eval set" overlaps code), and the upper right is empty. Make the right side the visual highlight of the hero.

## Build: a "live inspect" product panel
1. A floating product window on the right (about 52 to 58 percent of the hero width on desktop, vertically centered, never overlapping the left text column). Surface `#0E1013` with a 1px `rgba(255,255,255,0.10)` border, 14px radius, a soft deep shadow, and a thin blue edge light along the top border only. Small "Sample" caption. Faithful to the real workspace look (chat + source viewer), but clean and legible.
2. Layout inside: title bar with a repo chip (`nitish-creat/RepoGpt`) and a status dot; left 55 percent chat, right 45 percent source viewer with real line numbers in Geist Mono.
3. Auto-play loop (the ONE ambient motion of the whole hero, about 12 s per cycle, eased, no bounce):
   - a user question types in,
   - the answer streams in with one citation chip,
   - the chip becomes the single highlighted element (blue glow, the only glow in the viewport),
   - the source viewer slides/fades in the exact lines with a blue left border, a subtle line highlight and a small "verified" tag (check icon),
   - hold for a beat, then reset smoothly and loop.
   Pause the loop while the pointer hovers the panel or the tab is hidden or the panel is off-screen. With `prefers-reduced-motion` or touch: no loop, show the final verified state statically.
4. The Q and A MUST be true. Choose a real question about this repo (for example where CORS origins are configured, or how citations are verified), write a short accurate answer, and take the cited lines from the actual file. Store the data in `lib/inspectSnippets.js` (or a new `lib/heroPanelData.js`) as `{path, startLine, lines[]}` and add a vitest that reads the real file and asserts the lines match at the stated line numbers (same approach as the existing snippet test). Never show a `path:line` that is wrong.
5. One small floating satellite card overlapping the panel's top-right corner area (for example a "Citation verified" toast-like card with the `path:line` tag), with a different parallax depth than the panel. Keep it small and dim until the verify moment, when it brightens in sync with the loop. No other floating cards.
6. Cursor and depth: subtle 3D tilt of the panel following the pointer (max 4 degrees) with a soft specular edge; the cursor becomes the blue reticle over the panel (reuse the existing cursor system). Keep performance smooth (transform/opacity only).
7. The two key numbers: move them OUT of the code area. Place them as a clean two-column stat row directly under the panel (or under the left CTA row if that reads better), with clear space around them, no overlap with any text, labeled "measured on our eval set". They use `REAL_NUMBERS`. 99.5% stays blue and is the numeric #1; 88.6% is white.
8. The code field background: keep the cursor-spotlight inspect effect (it is part of the concept) but make it deliberately lower contrast behind the panel and behind the left text (mask it out in those zones) so nothing collides; where the spotlight is, lines stay clearly legible with a visible `path:line` tag. The upper right must no longer feel empty: the panel and satellite card fill that space with balanced whitespace.
9. Hierarchy for the hero: headline #1, panel's highlighted chip/lines #2 (the only glow), primary button #3, stats #4. Remove any other glow in the hero.
10. Scroll continuity (do it if it stays clean, otherwise skip and say so): as the user scrolls, the same panel component scales and moves into the pinned story's mockup in scene 1, instead of two separate mockups.

## Quality gates
- No overlap or clipping at 1440, 1280, 1024; at 768 and 390 the panel stacks below the left text, simplified (chat only plus one source snippet), still readable; no horizontal scroll.
- AA contrast for all panel text; visible focus; panel content exists in the DOM as real text (not only animation); `aria-hidden` on decorative motion.
- Tests (vitest): panel data line parity with real files; reduced-motion renders the final verified state; hero still has one `<h1>` and one primary button; no stats positioned inside the code field container. Existing tests must pass. `npm test`, `npm run lint` (no new warnings), `npm run build` clean.
- Visual check: try Playwright Chromium; if it works, start `next start` DETACHED on a free port, screenshot the hero at 1440 and 390 (and 2 frames of the loop: question typing and verified state) to `docs/images/ui3/`, then kill the process; skip and say so if it cannot run.

## Report
Append a "UI3b" section to `docs/reports/UI3_Report.md` (what changed, how the loop works, data verification, screenshots or skipped, known gaps). Copy this prompt to `docs/prompts/Antigravity_Prompt_UI3b_Hero_Right_Panel.md`. Commit and push to `feat/ui-landing-v2`; reply with the commit hash and a 4-line summary. Do not merge.
