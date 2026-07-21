---
name: ventho-component-structure
description:
  Trigger: React component structure, folder organization, file naming,
  component folder layout, where to put hooks, services, utils, pages, shared
  code. Use when creating, moving, or refactoring components, deciding where a
  new file belongs, or organizing the src/ directory.
license: Apache-2.0
metadata:
  author: ventho
  version: "1.1"
---

# Ventho Component Structure

Organize React code by domain with progressive ceremony. Files live flat until
they earn a folder.

## When to Use

- Creating a new component, hook, service, or util
- Deciding where a file belongs in `src/`
- Refactoring or promoting shared code between domains
- Setting up a new domain folder

## Domain Structure

```
src/
├── auth/                     ← Domain: auth (sign-in/up + route guard)
│   ├── SignInPage.tsx
│   ├── SignUpPage.tsx
│   └── ProtectedRoute.tsx
│
├── cart/                     ← Domain: cart (customer shopping cart)
│   ├── CartItem.tsx
│   └── CartPage.tsx
│
├── checkout/                 ← Domain: checkout (payment flow)
│   ├── CheckoutPage.tsx
│   └── PaymentCallbackPage.tsx
│
├── dashboard/                ← Domain: dashboard (vendor admin panel)
│   ├── DashboardLayout.tsx
│   ├── SessionTimer.tsx
│   ├── ReportsPage.tsx
│   ├── SettingsPage.tsx
│   └── QRCodePage.tsx
│
├── landing/                  ← Domain: landing (public landing page)
│   └── LandingPage.tsx
│
├── menu/                     ← Domain: menu (products, categories, stock management)
│   ├── MenuPage.tsx
│   ├── MenuManagementPage.tsx
│   ├── ProductFormPage.tsx
│   ├── CategoryPage.tsx
│   ├── StockPage.tsx
│   ├── ProductCard.tsx
│   ├── ProductForm.tsx
│   └── CategoryForm.tsx
│
├── orders/                   ← Domain: orders (tracking, board, detail)
│   ├── OrderTrackingPage.tsx
│   ├── MyOrdersPage.tsx
│   ├── OrderBoardPage.tsx
│   ├── StatusStepper.tsx
│   ├── OrderDetailPanel.tsx
│   └── useIsDesktop.ts       ← Domain-specific hook (1 consumer → stays here)
│
├── shared/                   ← Cross-domain shared code (promoted by gravity rule)
│   ├── MainLayout.tsx
│   ├── hooks/
│   │   └── useCart.ts        ← Promoted: consumed by cart, menu, checkout domains
│   └── ui/                   ← shadcn primitives (flat files, 10 components)
│       ├── button.tsx
│       ├── card.tsx
│       ├── dialog.tsx
│       ├── drawer.tsx
│       ├── input.tsx
│       ├── label.tsx
│       ├── select.tsx
│       ├── sonner.tsx
│       ├── table.tsx
│       └── tabs.tsx
│
├── lib/                      ← Standalone utilities (not domain-owned)
│   └── utils.ts              ← cn(), CSS class merging
│
├── assets/                   ← Static assets (images, fonts)
├── router.tsx
├── main.tsx
└── index.css
```

All files are flat at domain root (**flat until earned**). Only `shared/` has subdirectories (`hooks/`, `ui/`) because the gravity rule explicitly promotes code there. No domain has `hooks/`, `services/`, or `utils/` subdirs yet — create them only when you have files to put in them.

## Hard Rules

| Rule | Requirement |
|------|-------------|
| Domain-first | Every component, hook, service, or util lives inside the domain that uses it. No `src/components/` dumping ground. |
| Flat until earned | Components start as flat files. Promote to folder only when the component needs `.types.ts`, `.constants.ts`, or `.test.tsx` alongside it. |
| Pages inside domain | `*Page.tsx` files live in the domain's `components/` or root, never in a top-level `pages/` folder. Pages are components that orchestrate. |
| Gravity rule | When 2+ domains need the same hook, component, or util, promote it to `shared/`. Never import across domains. |
| No cross-domain imports | `domains/menu/` must NOT import from `domains/cart/`. If both need something, it belongs in `shared/`. |
| shadcn stays flat | `shared/ui/` files stay as shadcn generates them (single file). Don't wrap in folders. |
| Layers | Components = UI only. Hooks = business logic + React Query. Services = HTTP calls only. Utils = pure functions. |

## When to Promote a Component to a Folder

A flat `ComponentName.tsx` earns its own folder when **any** of these are true:

1. It has types worth separating (interfaces reused elsewhere or 20+ lines of types)
2. It has constants worth separating (lookup tables, API mappings, static configs)
3. It has test files that belong next to the component
4. It's 200+ lines and the file is hard to navigate

Example: `orders/StatusStepper.tsx` (3800+ lines) → `orders/StatusStepper/`:

```
orders/
├── StatusStepper/
│   ├── StatusStepper.tsx          ← JSX and rendering
│   ├── StatusStepper.types.ts     ← Types and interfaces
│   ├── StatusStepper.constants.ts  ← Constants and static data
│   ├── StatusStepper.test.tsx     ← Integration tests
│   └── index.ts                   ← Barrel export
├── OrderDetailPanel.tsx
├── OrderBoardPage.tsx
├── OrderTrackingPage.tsx
├── MyOrdersPage.tsx
└── useIsDesktop.ts
```

Not all files are mandatory. Create only what the component needs. Minimum: `.tsx` + `index.ts`.

## Layer Architecture

| Layer | Where | Responsibility | Forbidden |
|-------|-------|---------------|-----------|
| Pages | `domain/*Page.tsx` | Coordinate components + hooks | Business logic |
| Components | `domain/ComponentName.tsx` or `domain/ComponentName/` | Pure UI, receive props | Data fetching, inline types/constants |
| Hooks | `domain/hooks/useX.ts` | Business logic, React Query | Direct UI rendering |
| Services | `domain/services/xService.ts` | HTTP calls only | Logic, state |
| Utils | `domain/utils/xUtils.ts` | Pure functions | Side effects |

## File Naming

| What | Pattern | Example |
|------|---------|---------|
| Component | PascalCase.tsx | `ProductCard.tsx` |
| Page component | PascalCasePage.tsx | `MenuManagementPage.tsx` |
| Hook | camelCase with `use` prefix | `useCart.ts` |
| Service | camelCase with `Service` suffix | `menuService.ts` |
| Util | camelCase with `Utils` suffix | `menuUtils.ts` |
| Types | PascalCase.types.ts | `StatusStepper.types.ts` |
| Constants | PascalCase.constants.ts | `StatusStepper.constants.ts` |
| Test | PascalCase.test.tsx | `StatusStepper.test.tsx` |
| Barrel | index.ts | `index.ts` |

## Existing Domains

| Domain | Purpose | Files |
|--------|---------|-------|
| `auth/` | Sign-in, sign-up, route protection | 3 |
| `cart/` | Customer shopping cart | 2 |
| `checkout/` | Payment flow | 2 |
| `dashboard/` | Vendor admin panel | 5 |
| `landing/` | Public landing page | 1 |
| `menu/` | Products, categories, stock management | 8 |
| `orders/` | Order tracking, board, detail panel | 6 |
| `shared/` | Cross-domain shared code (layouts, hooks, ui) | 12 |
| `lib/` | Standalone utilities | 1 |

## Adding a New Domain

When the app grows a new feature area (e.g., "notifications"):

1. Add the domain to the table above
2. Create `src/notifications/` with the minimum: the component files you need
3. Add `hooks/`, `services/`, `utils/` subfolders only when you have files for them
4. Empty subfolder? Don't create it. Only create what exists.

## Adding a New Component

1. Identify the domain it belongs to
2. If only one domain uses it → file goes in that domain root
3. If two+ domains need it → goes in `shared/`
4. Start flat. Promote to folder when the component earns it (see rules above)

## Promotion Checklist

When promoting code from a domain to `shared/`:

- [ ] At least 2 domains import it
- [ ] Move the file to the matching `shared/` subfolder
- [ ] Update all imports across domains
- [ ] If it was a domain-specific name, rename to be generic (e.g., `useMenuProducts` → `useProducts`)
- [ ] Verify no domain-specific logic leaked into the shared version

## Commands

```bash
# Check for stale old-style imports (should return zero after refactor)
rg '@/components/|@/hooks/|@/pages/' src/ || echo "No stale imports found"

# Audit: files importing from another non-shared domain (router.tsx excluded)
rg "from '@/(auth|cart|checkout|dashboard|landing|menu|orders)/" src/ \
  --glob '!src/router.tsx' | while read -r line; do
  file=$(echo "$line" | cut -d: -f1)
  domain=$(echo "$file" | cut -d/ -f2)
  echo "$line" | rg -q "from '@/${domain}/" || echo "$line"
done

# Find components that might need promotion to folders (200+ lines)
find src -name "*.tsx" -maxdepth 2 -exec sh -c 'lines=$(wc -l < "$1"); if [ "$lines" -gt 200 ]; then echo "$1 ($lines lines)"; fi' _ {} \;
```