---
target: pantalla de mesas (Salón/canvas + panel contextual)
total_score: 33
p0_count: 0
p1_count: 0
timestamp: 2026-07-17T00-12-02Z
slug: src-tables-tablemanagerpage-tsx
---
Method: dual-agent (A: ce5f5d62 · B: d4958fdb)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 4 | Counters + ping dot + ticking timer + header dot; timer refreshes every 30s so it can look briefly frozen |
| 2 | Match System / Real World | 4 | Idiomatic es-AR ("Liberar mesa", "asientos", QR hint); no jargon |
| 3 | User Control and Freedom | 3 | Two-step confirms + Cancel added, but destructive actions still have no undo |
| 4 | Consistency and Standards | 3 | Token-driven now, but mixed touch sizes: primary `size="touch"` vs destructive `size="sm"` in same footer |
| 5 | Error Prevention | 4 | Confirms + active-session delete guard + input range validation |
| 6 | Recognition Rather Than Recall | 4 | Persistent panel, live counters, labels + status icons, contextual hints |
| 7 | Flexibility and Efficiency | 3 | Keyboard nudge + drag + snap grid; no bulk create, 1%/press nudge is slow |
| 8 | Aesthetic and Minimalist Design | 3 | 🍽️ emoji + always-dashed canvas add low-grade noise; otherwise restrained |
| 9 | Error Recovery | 2 | Validation is toast-only; DESIGN.md's inline input error state (border + helper) is unused |
| 10 | Help and Documentation | 3 | Good inline hints; no deeper help, acceptable for a tool |
| **Total** | | **33/40** | **Strong — ship-ready with polish. Up from 28.** |

## Anti-Patterns Verdict

**Not AI slop** overall, with one clear violation and one misleading affordance.

**LLM assessment:** Token usage is disciplined; no Fuego gradients, no second accent, no fake depth. Two tells remain: (1) a `🍽️` emoji at `text-4xl opacity-30` in the canvas empty state (`TableCanvas.tsx:172`) — the exact "generic food-app" decoration DESIGN.md rejects, and the odd one out vs every other empty state that uses a Lucide chip; (2) the canvas drop zone is `border-2 border-dashed` in BOTH live and edit mode (`TableCanvas.tsx:78`) — a droppable affordance shown when nothing is droppable.

**Deterministic scan** (`detect.mjs` on `src/tables`, exit 2, 2 findings): both are `border-accent-on-rounded` on `ReservationList.tsx:141` and `TableManagerPage.tsx:178` — **false positives**, the `animate-spin rounded-full … border-b-2` loading-spinner idiom, not bordered cards. After filtering: **0 genuine anti-patterns**. The 4 prior font-size advisories are gone.

**Visual overlays:** skipped — authenticated route behind Clerk login wall.

## Overall Impression

The fixes landed. Status is now genuinely dual-coded (icon + tint + dot + accessible name), the palette is 100% on-token, destructive actions have a two-step confirm, on-shape type clears the legibility floor, and new tables cascade. Score moved 28 → 33. The remaining gap is the last mile of production hardening: inline field validation, destructive touch-target sizing, and two cosmetic bits of canvas noise.

## Prior-Issue Verification

1. **[P1] Destructive confirm** — ✅ RESOLVED. `TableLiveDetail` `confirmingClose` (two-step Cancelar / "Sí, liberar", disabled while `closing`) and `TableInlineForm` `confirmingDelete` (warning card, resets on table change). Still confirm-only, no undo (acceptable).
2. **[P1] Color-only status** — ✅ RESOLVED. `TableItem` `STATUS_ICON` (Check/Users/Clock/Ban) in a corner badge + status word in the accessible name. Color is now reinforcement.
3. **[P2] Off-brand hex/purple** — ✅ RESOLVED. `TABLE_STATUS_SOLID` (CSS vars) + `TABLE_STATUS_SHAPE_CLASS` (`status-*-light`); no raw hex, no purple.
4. **[P2] Tiny on-shape type** — ✅ RESOLVED. Name `text-xs` (12px), redundant seat number removed, shapes enlarged (round 84 / square 76 / rect 108×64).
5. **[P3] Center-drop** — ✅ RESOLVED. Cascade in `handleCreate`. Edge case: positions derive from `tables.length`, so post-deletion overlaps and a wrap after ~30 tables are possible.

## What's Working

1. **Textbook dual-coding of status** — icon + light-tint fill + saturated dot + status word in the accessible name, consistent across canvas, counters, and panel header.
2. **Disciplined token migration** — status system is 100% CSS-var / utility-class driven with a documented mapping; no constants drift.
3. **Hybrid layout respects "one action per moment"** — persistent aside / mobile drawer, single-mode panel resolution, sticky footer actions, no modal stacks.

## Priority Issues

- **[P2] Destructive controls fall below the 44px touch minimum.** `Eliminar mesa` and its confirm buttons use `size="sm"` (~28px) in `TableInlineForm`, while `Liberar mesa` correctly uses `touch`. A destructive control being the smallest target is the worst case for kitchen hands.
  - **Fix:** Use `size="touch"` for the delete trigger + confirm buttons.
  - **Suggested command:** `/impeccable harden`

- **[P2] Validation is toast-only; the defined inline error state is unused.** `TableInlineForm.handleSave` fires `toast.error` and returns; fields never enter DESIGN.md's Cancelled-border + helper-text error state, so the user must map a transient toast back to the right field.
  - **Fix:** Per-field `aria-invalid` + helper text with the documented input error tokens; keep toast for save failures only.
  - **Suggested command:** `/impeccable clarify`

- **[P3] Canvas noise: emoji + permanently-dashed border.** `🍽️` empty state and always-dashed drop zone (misleading in live mode).
  - **Fix:** Lucide glyph in the standard chip; dashed border edit-mode-only.
  - **Suggested command:** `/impeccable polish`

- **[P3] Cascade collisions + 30s timer staleness.** New-table position derives from `tables.length` (post-deletion overlaps, wrap at ~30); the live duration lags up to 30s.
  - **Fix:** Next-free-slot placement; drop the timer interval to 1s.
  - **Suggested command:** `/impeccable optimize`

## Persona Red Flags

**Alex (power user):** No bulk create (20 tables = 20 form trips); nudge is 1%/press. Cascade helps first layout, not iterative editing.

**Sam (accessibility):** Strong (status in accessible name, focus rings, dnd announcements, `motion-reduce:hidden`). Flags: 10px status icon glyph; amber icon on amber-light tint (reserved) is a lower-contrast pairing; `SeatDots` expose no accessible seat count on the shape.

**Casey (mobile):** Drawer pattern good, but sub-44px destructive buttons hurt most on touch; canvas editing on a phone (76px shapes + drag/snap) is cramped; no mobile equivalent to keyboard nudge.

## Minor Observations

- `StatusIndicator` (top-1 left-1) can overlap the topmost seat dot on a small square.
- Drag preview shows "{seats} asientos" text while the live shape shows dots — two representations of one fact.
- `handleToggleEditMode` clears the selected table silently — a user mid-inspection loses panel context on flip.
- `reserved` borrows the Paid/amber token — fine visually; worth documenting.

## Questions to Consider

- If "Liberar mesa" ends a live session, should it be a confirm at all — or a 5-second undo toast, optimizing for the common correct tap during a rush?
- Does the floor need a freeform drag canvas, or would a snap-to-grid template serve Alex better and remove the collision/wrap math?
- With 15 live tables, does the field of Fuego ping-dots stay within DESIGN.md's "Fuego once or twice per surface" budget?
