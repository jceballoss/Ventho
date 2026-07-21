---
target: pantalla de mesas (Salón/canvas + panel contextual)
total_score: 28
p0_count: 0
p1_count: 2
timestamp: 2026-07-16T23-50-43Z
slug: src-tables-tablemanagerpage-tsx
---
Method: dual-agent (A: 9e0d7c4b · B: 3c911fe3)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Toasts + live dot + ticking timer + selection ring; canvas loads with a spinner instead of a skeleton |
| 2 | Match System / Real World | 4 | es-AR fluent ("Liberar mesa", "Modo edición", formas de mesa); nothing alien |
| 3 | User Control and Freedom | 2 | Cancel/close exist, but no undo and no confirm on destructive actions |
| 4 | Consistency and Standards | 3 | Reuses shared UI well; but STATUS_COLORS diverge from DESIGN.md and reservation badges use a different color system |
| 5 | Error Prevention | 2 | Delete guarded by active-session check, but Liberar/Eliminar fire with no confirmation |
| 6 | Recognition Rather Than Recall | 3 | Actions visible + labeled; panel co-locates context; mode is a clear switch |
| 7 | Flexibility and Efficiency | 2 | Keyboard nudge exists, but no bulk add, no mode shortcut; every new table drops dead-center |
| 8 | Aesthetic and Minimalist Design | 3 | Restrained and clean; 🍽️ emoji + borderline uppercase micro-labels are small tells |
| 9 | Error Recovery | 3 | Server messages surfaced via toast + inline form validation; some messages generic |
| 10 | Help and Documentation | 3 | Empty states teach the interface (QR hint, edit hint); no formal docs, acceptable for a tool |
| **Total** | | **28/40** | **Good — solid foundation, real gaps in destructive-action safety and status legibility** |

(Assessment A independently scored 29/40; synthesized total 28.)

## Anti-Patterns Verdict

**Not AI slop.** The canvas + persistent contextual-panel IA is a committed, non-generic structure; the single edit Switch and the explicit panel variants (live / edit / create / empty) read as deliberate product design, not template scaffolding.

**LLM assessment:** DON'Ts are largely clean — no gradient text, no glassmorphism, no hero-metric template, no identical card grid, no numbered scaffolding. Two minor tells: a 🍽️ emoji in the canvas empty state (off-brand for a steel/fuego tool) and uppercase tracked micro-labels ("PEDIDOS", counters) that flirt with the eyebrow trope.

**Deterministic scan** (`detect.mjs` on `src/tables`, exit 2, 6 findings):
- 2× `border-accent-on-rounded` (ReservationList.tsx:141, TableManagerPage.tsx:178) — **false positives**: both are the `rounded-full + border-b-2 + animate-spin` loading-spinner idiom, not bordered cards.
- 4× `design-system-font-size` advisories (TableCanvas.tsx:52 = 10px; TableItem.tsx:51/217/222 = 9px/11px/9px) — **legitimate**: on-shape labels sit below the DESIGN.md type ramp.

**Visual overlays:** skipped — the authenticated `/dashboard/tables` route is behind the Clerk login wall; no overlay injection possible.

## Overall Impression

This is a confident, coherent redesign that respects the product's "el camino corto" ethos: canvas front-and-center, one switch for mode, context resolved inline without modal stacks. The biggest opportunity is **safety and legibility under pressure** — the exact conditions PRODUCT.md calls out (kitchen chaos, wet hands, glances). Two things undercut it today: destructive actions with no guardrail, and table status carried by color alone at sizes too small to read across a room.

## What's Working

1. **Single-surface flow.** Edit and live operation share one canvas + panel; the explicit panel variants avoid boolean-prop soup and keep "one action per moment."
2. **Inline editing over modals.** Create/edit live in the side panel, matching the product's anti-modal principle; the persistent desktop aside / mobile drawer split is the right responsive move.
3. **Live glanceability.** The pulsing session dot, ticking timer, running total, and status counters give real operational status without new backend queries.

## Priority Issues

- **[P1] Destructive actions have no confirm and no undo.** `Liberar mesa` (closes the session) and `Eliminar mesa` execute immediately on tap.
  - **Why it matters:** A mis-tap with wet hands during a rush ends a live table's session or deletes it — irreversible, and exactly the persona failure PRODUCT.md warns about.
  - **Fix:** Add a lightweight confirm step for both (inline "¿Liberar? Sí/No" in the panel footer, not a modal stack) and/or a short-lived undo toast. Keep the existing active-session delete guard.
  - **Suggested command:** `/impeccable harden`

- **[P1] Table status is communicated by color alone on the canvas.** `TableItem` shows status via border tint + a color dot; PRODUCT.md explicitly requires "never color alone."
  - **Why it matters:** Deuteranopic staff and bright-sunlight outdoor use (both named requirements) can't distinguish available/occupied/reserved/blocked.
  - **Fix:** Add a non-color cue per status (tiny icon or one-letter/'·' glyph, or a short label on the shape), reinforcing the dot.
  - **Suggested command:** `/impeccable harden`

- **[P2] STATUS_COLORS diverge from the brand palette.** `useTableManager.constants.ts` uses raw Tailwind hex (`#22c55e`, `#3b82f6`, `#a855f7`, `#9ca3af`) including an off-system purple, instead of DESIGN.md tokens.
  - **Why it matters:** Breaks the "consistent vocabulary" principle and introduces a color the design system never sanctioned.
  - **Fix:** Map the four table states to design tokens (or a documented table-status scale) and reference CSS vars, not literals.
  - **Suggested command:** `/impeccable colorize`

- **[P2] On-shape type is below the legibility floor.** 9–11px labels on tables (detector-confirmed) fail the "scannable in under a second / larger type for waitstaff" bar.
  - **Why it matters:** Table names/seat counts are the primary scan target; sub-11px across a room is unreadable.
  - **Fix:** Raise on-shape labels toward the Label ramp (12px+), or grow shape sizes; drop the seat-count duplicate if space is tight.
  - **Suggested command:** `/impeccable typeset`

- **[P3] Every new table drops dead-center.** `handleCreate` places at x:50,y:50, stacking new tables on top of each other.
  - **Why it matters:** Building a real 12-table salon means dragging each one off the pile — slow for the power user.
  - **Fix:** Offset new tables (cascade) or drop near last-placed / an empty region.
  - **Suggested command:** `/impeccable layout`

## Persona Red Flags

**Alex (Power User):** No bulk "add N tables"; every create lands at center and must be dragged apart. No keyboard shortcut to toggle edit mode. Nudge-by-arrow exists (good), but there's no snap-to-neighbor or duplicate-table action.

**Sam (Accessibility):** Table status is color-only on the canvas (fails WCAG + the project's own rule). Selection ring is good; verify the canvas `role="button"` items expose status in their accessible name, not just visually. Reservation status badges rely on `bg-*-100`/text pairs that need contrast verification.

**Casey (Mobile):** The session/edit panel becomes a bottom drawer (thumb-friendly ✓), but dragging tables on the canvas with a thumb is imprecise and the shell's bottom tab bar already carries ~9 nav items, crowding the zone. New-table-at-center compounds on small screens.

## Minor Observations

- 🍽️ emoji in the canvas empty state is off-brand for the steel/fuego system; use a lucide icon.
- Uppercase micro-labels ("PEDIDOS", counter captions) edge toward the eyebrow tell; sentence case would sit better.
- Canvas loading uses a spinner; a skeleton of the plan would match the product's "skeletons, not spinners" guidance.
- `TableLiveDetail` running total excludes cancelled orders (correct) but there's no visual note that a cancelled order was omitted.

## Questions to Consider

- What would a confident "confirm" look like that adds zero friction for the 99% correct taps but catches the wet-handed mis-tap?
- Should table status live on the shape as a readable token (icon + short word) so the plan is legible from the pass, not just up close?
- Is "drop at center" ever the right default, or should the canvas always place new tables where there's room?
