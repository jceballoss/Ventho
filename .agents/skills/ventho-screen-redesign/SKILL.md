---
name: ventho-screen-redesign
description: >-
  Redesign and implement Ventho dashboard screens with the official 6-step
  workflow (screenshot, review code, verify design system, redesign in Open
  Design, implement). Use when redesigning, migrating, or applying the new
  visual design to any Ventho screen (tablero de pedidos, carta/menú, stock,
  reportes, ajustes, usuarios, etc.), or when the user says "rediseñar pantalla",
  "migrar pantalla al nuevo diseño", or "seguir con la siguiente pantalla".
license: Apache-2.0
metadata:
  author: ventho
  version: "1.0"
---

# Ventho Screen Redesign

Migrate one Ventho dashboard screen at a time from the current UI to the new
visual system, following a fixed 6-step workflow. Rioplatense Spanish in all
copy.

## Sources of Truth

- **`DESIGN.md`** (repo root): the design system spec. North star *"El Camino
  Corto"*. Single accent **Fuego `#C23628`** (hover **Fuego Deep `#9A1E12`**),
  cool **Steel** neutrals (no warm beige), independent **status** vocabulary
  (new/paid/preparing/ready/cancelled), **Geist** type, tactile elevation.
- **`src/index.css`**: tokens already wired (Fuego primary, steel, `bg-status-*`,
  `shadow-rest/lift/float/raised`). Aligned with `DESIGN.md`.
- **`src/shared/ui/`**: shadcn primitives to compose with (`button`, `card`,
  `badge`, `status-badge`, `timer-chip`, `kpi-card`, `order-card`, `field`,
  `dialog`, `drawer`, `tabs`, `table`, `select`, `input`, `label`, `sonner`).
- **Open Design DS `user:ventho`**: the same system registered in Open Design,
  used to generate hi-fi mockups.
- **Open Design project `ventho-tablero-pedidos`**: the single general Ventho
  project. ALL screens live here as separate `<screen>.html` files (don't spin
  up a new project per screen). Its display name is "Ventho Tablero Pedidos
  (rediseño)" — there's no rename API, so the id is what matters.

The component design system does **not** need changes for most screens — verify,
don't assume. Gaps are usually page composition + wiring, not tokens.

## The 6-Step Workflow (per screen)

Copy this checklist and track progress:

```
- [ ] 1. Screenshot the current screen (real app state)
- [ ] 2. Review the screen's code (components, data, queries, real states)
- [ ] 3. Verify if the DS (user:ventho) needs changes
- [ ] 4. Apply DS changes if needed (edit DESIGN.md + re-publish)
- [ ] 5. Redesign the screen in Open Design, anchored to user:ventho
- [ ] 6. Implement in real code, composing shadcn primitives
```

### Step 1 — Screenshot current state

The app runs locally at `http://localhost:5173` (vite) with `npx convex dev`.
Dashboard routes (`/dashboard/*`) are behind Clerk login (`requireStaffAccess`),
so a fresh browser hits `/sign-in`. Ask the user to either paste a logged-in
screenshot or provide test credentials. Do **not** hardcode credentials in files.

### Step 2 — Review the code

Read the page component and its data layer. Identify: real domain states (never
invent states the backend doesn't have), which queries/mutations exist, and
whether needed actions (e.g. create, transition) already exist. Note drift
between the page and the DS primitives.

### Step 3 — Verify the DS

Check the existing primitives in `src/shared/ui/` + tokens in `src/index.css`
cover the target. Usually they do. If the target needs a token/primitive that
doesn't exist, that's a step-4 change.

### Step 4 — Adjust the DS (only if needed)

Edit `DESIGN.md` and re-publish the `user:ventho` design system. Skip if step 3
found no gaps.

### Step 5 — Redesign in Open Design

Use the `user-open-design` MCP. Read tool descriptors before calling.

**One project for all Ventho screens.** Do NOT create a new project per screen.
The general project is **`ventho-tablero-pedidos`** (id; anchored to
`user:ventho`). Each screen is its own file `<screen>.html` (e.g.
`tablero-pedidos.html`, `carta.html`). `index.html` is a hub listing the
screens — update it when you add one.

```
start_run     → project: "ventho-tablero-pedidos", agent: "cursor-agent", model: "gpt-5.3-codex-high", prompt: <brief that says: write to <screen>.html>
get_run       → poll every 30–60s until status terminal (runs take 5–30 min; running ≠ hung, do NOT cancel)
get_artifact  → project: "ventho-tablero-pedidos", entry: "<screen>.html"   (pull source)
write_file    → project: "ventho-tablero-pedidos", path: "<screen>.html", content: <full file>   (iterate; full content, no patch)
write_file    → path: "index.html"   (add the new screen card to the hub)
```

Preview a screen at
`http://127.0.0.1:64287/api/projects/ventho-tablero-pedidos/raw/<screen>.html`.

Brief must pin: real states/columns, real nav, realistic rioplatense data,
DS rules (Fuego only on primary action / active nav / toggle; status as separate
vocabulary; flat-by-default shadows; 44px touch targets). Show the preview to the
user as a markdown link: `[Abrir el rediseño](PREVIEW_URL)`. Iterate via
`write_file` until the user approves.

### Step 6 — Implement in code

Compose the shadcn primitives. Match the approved mockup. Then **audit 1:1**
against the mockup (have the user paste a logged-in screenshot) and fix diffs.
Run `ReadLints` on edited files; fix new errors. Verify HMR is clean.

## Locked Conventions & Gotchas

- **Real states win over mockups.** Orders flow: `created → paid → in_preparation
  → ready → picked_up` (+`cancelled`). Active Kanban = 4 columns: Nuevo, Pagado,
  Preparando, Listo. `picked_up`/`cancelled` stay out of the board.
- **44px minimum touch targets** on every interactive element (`DESIGN.md` rule).
- **Fuego only** on primary action, active nav item, session toggle — never as
  decoration.
- **`Button` primitive gotcha:** the `default` variant hover is `[a]:hover:...`,
  which only applies to `<a>`, **not `<button>`**. Primary `<button>`s have no
  hover unless you add one (e.g. `hover:bg-[#9A1E12]`). The default `size` is
  `h-8` (32px) — use `size="touch"` for the 44px primary button. (Consider fixing
  the primitive instead of per-use patches.)
- **Delayed orders:** no `delayed` field in schema. Compute client-side from
  `order._creationTime` (threshold 20 min) with a `setInterval` tick (~30s) so
  times and the flag stay fresh.
- **State transitions** for orders happen in `OrderDetailPanel` (has
  transition/markAsPaid/cancel) — board cards just open the panel.
- **Don't restyle Clerk `<UserButton>`** or rebuild auth/session components
  unnecessarily; they're functional.
- If a feature has no backend yet (e.g. manual order creation), keep the button
  but wire it to a `toast("... próximamente")` and log the pending item.

## Memory

Save decisions/audits with engram under project **`ventho`** (pass
`project: "ventho"` — `mem_session_summary` ignores the override and lands under
`gabrielvera`, so re-save the summary as a `mem_save` observation in `ventho`).

## Pending Backlog (keep updated)

- Manual order creation backend (dashboard) — button shows "próximamente".
- Fix `Button` primitive default hover (`[a]:hover` → works on `<button>`).
- **Customer (mobile) flow** — `/m/:slug` surfaces, 100% mobile (NO desktop
  layout). `CustomerLayout` centers content in a `max-w-[480px]` phone column.
  OD files live in the same project as `<screen>-cliente.html`.
  - **Done:** Menú del cliente (`menu-cliente.html` → `src/menu/*` +
    `CustomerLayout`): header, search, sticky chips, product cards w/ promo &
    stock states, sticky **floating Fuego cart bar** (count + "Ver carrito · N
    ítems" + total), Mesa banner, closed/empty/search states.
  - **Done:** Carrito del cliente (`carrito-cliente.html` → `src/cart/*`):
    top bar (back + título + contador), filas-card con tile + `$ c/u` +
    subtotal + stepper compartido, "Vaciar carrito", barra de checkout fija
    (Total + CTA Fuego "Ir al checkout"), banner de Mesa, estado vacío.
  - **Shared:** `src/shared/ui/quantity-stepper.tsx` (`QuantityStepper`) lo usan
    ProductCard (menú) y CartItem (carrito) — mismo control `[− n +]` con tacho
    rojo a qty 1.
  - **Done:** Checkout del cliente (`checkout-cliente.html` → `src/checkout/CheckoutPage.tsx`):
    top bar, card Resumen (ítems + Total + link "Editar" al carrito), card Datos
    para el retiro (nombre obligatorio + tel + nota), card Método de pago con
    radio-cards (Efectivo siempre; Mercado Pago solo si `mpConnected`) con estado
    seleccionado en Fuego, barra de acción fija (Total + CTA Fuego "Realizar
    pedido" / "Ir a pagar" si MP). Toda la lógica de orders/mercadopago intacta.
  - **Done:** Seguimiento de pedido (`seguimiento-cliente.html` →
    `src/orders/OrderTrackingPage.tsx` + `StatusStepper.tsx`): header (kicker
    Pedido #N + link "Mis pedidos" neutro), **status hero** por estado (badge
    tint + título en color de status), `StatusStepper` 5 pasos, highlight de
    retiro, cards Detalle + Productos, botón "Cancelar pedido" (rojo) solo en
    created/paid/in_preparation. Mapeo de LOS 6 estados: created(azul),
    paid(ámbar), in_preparation(naranja), ready(verde), picked_up(neutro
    charcoal, stepper completo), cancelled(rojo, sin stepper).
  - **Flujo de cliente** (menú → carrito → checkout → seguimiento).
  - **Next:** Mis pedidos (`/my-orders`), Selector de mesa (`/m/:slug/table-picker`).
- **Done (dashboard):** Tablero de pedidos, Menú (ex-Armador, consolidado).
- **Menú consolidation:** "Menú" (old `MenuManagementPage`) + "Armador"
  (`MenuBuilderPage`) merged into a single **Menú** = the customer-menu builder.
  `MenuManagementPage`/`ProductFormPage`/`CategoryPage` were deleted (Stock is the
  canonical product/category CRUD). Route `/dashboard/menu` → `MenuBuilderPage`.
  Split: **Stock = catálogo** (crear productos/categorías) · **Menú = armar la carta**.
- Screens still to migrate: Stock, Reportes, Ajustes, Promociones, Usuarios.
```
