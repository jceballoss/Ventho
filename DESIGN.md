---
name: Ventho
description: Ordering platform where speed and confidence outlast decoration
colors:
  fuego: "#C23628"
  fuego-deep: "#9A1E12"
  fuego-light: "#FBEAE7"
  steel-light: "#FAFAFB"
  steel: "#F3F4F6"
  steel-dark: "#E5E7EB"
  iron: "#6B7280"
  charcoal: "#1C1917"
  ink: "#0C0A09"
  status-new: "#2563EB"
  status-paid: "#D97706"
  status-preparing: "#EA580C"
  status-ready: "#16A34A"
  status-cancelled: "#DC2626"
typography:
  body:
    fontFamily: "'Geist Variable', 'Inter', system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  headline:
    fontFamily: "'Geist Variable', 'Inter', system-ui, -apple-system, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
  title:
    fontFamily: "'Geist Variable', 'Inter', system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
  label:
    fontFamily: "'Geist Variable', 'Inter', system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0.02em"
  display:
    fontFamily: "'Geist Variable', 'Inter', system-ui, -apple-system, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.1
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.fuego}"
    textColor: "#FFFFFF"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  button-primary-hover:
    backgroundColor: "{colors.fuego-deep}"
    textColor: "#FFFFFF"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  button-secondary:
    backgroundColor: "{colors.steel}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.iron}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  input-default:
    backgroundColor: "#FFFFFF"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
    height: "44px"
  card-surface:
    backgroundColor: "#FFFFFF"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "{spacing.md}"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.iron}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  nav-item-active:
    backgroundColor: "{colors.fuego}"
    textColor: "#FFFFFF"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  order-card:
    backgroundColor: "#FFFFFF"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px"
---

# Design System: Ventho

## 1. Overview

**Creative North Star: "El Camino Corto"**

The shortcut someone shows you when they know the neighborhood. No detours, no decorative stops, just the most direct line to where you need to be. Every element is placed by someone who respects your time, because the people using this are in a hurry: a cook checking orders between flames, a waiter scanning status from across the pass, a customer who wants to order and get back to their conversation.

The visual system follows the same logic. Color carries state and action, not mood. Typography carries hierarchy, not personality. Shadows indicate where you can press and where things land, not depth for its own sake. The accent color, Fuego, earns its Committed role: it marks primary actions, active navigation, and critical status, and disappears everywhere else. Restraint is the workspace; commitment is the tool.

**What this system explicitly rejects:** Rappi's promotional chaos, PedidosYa's banner walls and gamified reward strips, generic food-app warm beige with orange accents, dark dev-tool dashboards with monospace type, and editorial restaurant layouts with serif display fonts. This is a tool for people in motion, not a magazine for people browsing.

**Key Characteristics:**
- Fuego Red as the single committed accent, carrying action and status
- Steel-toned neutral palette with cool micro-tint, no warmth in the background
- Tactile, confident controls with visible edges, never ghostly
- Status vocabulary in four named colors, never relying on Fuego alone
- One font family, weight and size do the work

## 2. Colors

A Committed palette where Fuego carries primary actions and the neutral surface stays out of the way.

### Primary
- **Fuego** (#C23628 / oklch(0.50 0.18 25)): The committed accent. Used on primary buttons, active navigation items, session toggle, critical call-to-action. It appears on every screen, but only once or twice per surface. Its power comes from scarcity.
- **Fuego Deep** (#9A1E12 / oklch(0.38 0.17 22)): Hover and pressed state for Fuego elements. Darker and slightly more saturated, it signals engagement without shifting hue.

### Secondary
- **Fuego Light** (#FBEAE7 / oklch(0.96 0.02 22)): The faint warm wash behind Fuego-tinted surfaces. Used for subtle hover states, selected backgrounds, and the faint glow that ties accent elements back to their source color. Not a decorative fill; a relational signal.

### Neutral
- **Steel Light** (#FAFAFB / oklch(0.985 0.002 270)): The page background. Cool, almost-white with an imperceptible blue shift that keeps it from looking creamy or yellowed. Distinguishes content from cards.
- **Steel** (#F3F4F6 / oklch(0.955 0.003 270)): Card backgrounds, sidebar fills, muted sections. Visible against Steel Light but still recessive.
- **Steel Dark** (#E5E7EB / oklch(0.895 0.005 270)): Borders, dividers, input strokes at rest. The structural line of the interface.
- **Iron** (#6B7280 / oklch(0.55 0.01 260)): Secondary text, labels, inactive navigation items, muted icons. The workhorse gray that doesn't compete with charcoal.
- **Charcoal** (#1C1917 / oklch(0.15 0.01 60)): Primary text. Warm-black with a barely-there tint, not pure black. Readable all day without screaming.
- **Ink** (#0C0A09 / oklch(0.07 0.01 40)): Absolute text for headings and buttons on light backgrounds. The deepest neutral, used sparingly for maximum contrast.

### Status
- **Status New** (#2563EB / oklch(0.45 0.2 260)): New orders, fresh state signals. Blue reads as "awaiting action" without urgency.
- **Status Paid** (#D97706 / oklch(0.65 0.15 75)): Payment confirmed, acknowledged. Amber signals "seen but not yet in progress."
- **Status Preparing** (#EA580C / oklch(0.60 0.19 55)): In the kitchen, happening now. Orange signals active work.
- **Status Ready** (#16A34A / oklch(0.52 0.15 145)): Ready for pickup, the goal state. Green signals completion.
- **Status Cancelled** (#DC2626 / oklch(0.50 0.20 25)): Cancelled or failed. Red for termination, distinct from Fuego by context (status dot vs. action button).

**The One Accent Rule.** Fuego appears on primary actions, active navigation, and the session toggle. It does not appear as decoration, section dividers, or background fills. When every element is red, none of them are urgent.

**The Status Independence Rule.** Status colors are a separate vocabulary. They never substitute for Fuego, and Fuego never substitutes for them. A red "cancelled" badge and a Fuego "place order" button coexist; context makes them unambiguous.

## 3. Typography

**Font Family:** Geist Variable (with Inter, system-ui, -apple-system as fallbacks)

**Character:** One family doing the work. Geist is geometric without being cold, compact without being cramped. Its variable weight range means bold carries real authority and regular reads clean at small sizes. No display pairing needed: the hierarchy comes from weight contrast and scale, not from mixing typefaces.

### Hierarchy
- **Display** (700, 2.25rem, line-height 1.1): Landing page hero text. Used once per surface at most.
- **Headline** (600, 1.5rem, line-height 1.25): Page titles, section headings, the primary question each screen answers.
- **Title** (600, 1.125rem, line-height 1.3): Card headers, subsection labels, order summaries.
- **Body** (400, 0.875rem, line-height 1.5): Everything else. Product names, descriptions, form labels, order details. Capped at 65-75ch for prose blocks.
- **Label** (500, 0.75rem, line-height 1.5, letter-spacing 0.02em): Status badges, metadata, timestamps, section kickers. The smallest voice, used for orientation not information.

**The Scale Contrast Rule.** Every step in the hierarchy must be at least 1.25× the step below. Display-to-Headline is 1.5×. Headline-to-Title is 1.33×. Title-to-Body is 1.28×. If two adjacent levels look the same, move one.

**The Fixed Size Rule.** Product UI uses fixed rem sizes, not fluid clamp(). A headline in a sidebar must read the same as a headline on a full-width page. Consistency IS the affordance.

## 4. Elevation

Shadows serve a tactile purpose: they tell you where something lifts off the surface. This is a system people tap with wet or greasy fingers; the drop shadow on a primary button says "this presses," the shadow under a card says "this contains something."

**Ambient by default.** Shadows are soft and diffuse, never dramatic. A shadow that reads as "floating" is too strong; a shadow that reads as "a stain" is too tight. The sweet spot: you notice it when looking for depth, you don't notice it when you're scanning for information.

### Shadow Vocabulary
- **Rest** (`0 1px 2px rgba(12, 10, 9, 0.04)`): The minimum presence. Cards at rest, input fields, the quiet layer.
- **Lift** (`0 2px 8px rgba(12, 10, 9, 0.08)`): Hover states, active order cards, elements that respond to touch.
- **Float** (`0 4px 16px rgba(12, 10, 9, 0.12)`): Dropdowns, popovers, the floating cart button. Things that overlay content.
- **Raised** (`0 8px 32px rgba(12, 10, 9, 0.16)`): Modals and overlays. The highest elevation, used rarely.

**The Flat-By-Default Rule.** Surfaces are flat at rest. Shadows appear only as a response to state: hover, focus, elevation, overlay. A card on the dashboard at rest has no shadow; a card being dragged or selected gets Lift.

## 5. Components

### Buttons
Tactile and confident. Every button communicates pressability through background, border, and shadow. No ghost buttons on isolated surfaces.

- **Shape:** Rounded medium (10px). Enough curve to feel friendly, enough edge to feel precise.
- **Primary:** Fuego background, white text, 10px 20px padding. Hover shifts to Fuego Deep. Focus ring in Fuego with 2px offset.
- **Secondary:** Steel background, Charcoal text, Steel Dark border (1px). Hover shifts to Steel Dark background.
- **Ghost:** Transparent background, Iron text. Iron border (1px) on hover to signal affordance. Used inside cards and for navigation, never as the main action.
- **Disabled:** Steel background, Iron text at 50% opacity. No shadow, no interactivity.

All buttons minimum 44px touch target height (48px preferred). Transition: 150ms ease-out-quart for background-color and box-shadow.

### Cards / Containers
- **Corner Style:** Rounded large (14px). Softer than buttons to distinguish containment from action.
- **Background:** White on Steel Light page. Steel on white page (for sidebar sections).
- **Shadow Strategy:** Rest at rest. Lift on hover or selection. Float for overlays.
- **Border:** Steel Dark (1px) on Steel-colored cards to separate from same-tone backgrounds. No border on white cards against Steel Light.
- **Internal Padding:** 16px standard, 12px for dense list items (order cards in the Kanban).

### Inputs / Fields
- **Style:** White background, Steel Dark border (1px), 10px radius. 44px minimum height in line with button touch targets.
- **Focus:** Fuego border (2px), replacing the default border. No glow ring; the border shift is enough and more visible in kitchen lighting.
- **Error:** Status Cancelled border (2px), Status Cancelled helper text below.
- **Disabled:** Steel background, Iron text at 50% opacity.

### Navigation
- **Sidebar:** 14rem wide, Steel background, Steel Dark right border. Iron text at rest. Active item: Fuego background, white text, no border. Hover: Steel background wash.
- **Header:** White background, Steel Dark bottom border, 56px height. Logo left, session timer center-right, user avatar far right.
- **Mobile:** Bottom tab bar with icons, hiding the sidebar. Same colors, same active state logic.

### Status Badges
- **Shape:** Rounded full (9999px), small, 4px horizontal padding, 2px vertical.
- **New:** Status New background (light tint), Status New text.
- **Paid:** Status Paid background (light tint), Status Paid text.
- **Preparing:** Status Preparing background (light tint), Status Preparing text.
- **Ready:** Status Ready background (light tint), Status Ready text.
- **Cancelled:** Grey, removed from the active Kanban flow (accessible via filter).

### Order Cards (Signature Component)
The heart of the vendor dashboard. Each card must be scannable in under 1 second by a cook or waiter glancing across a rush.

- **Shape:** 10px radius, 12px internal padding.
- **Content:** Order number (title weight), pickup name (body), items count (label), total (body medium), elapsed time (label, top-right corner).
- **Touch:** Entire card clickable. Lift shadow on hover, Steel background wash on active/pressed.
- **Accessibility:** Order number in bold, status communicated via position in column AND color AND icon, never color alone.

## 6. Do's and Don'ts

### Do:
- **Do** use Fuego for primary actions only: the main CTA, the active nav item, the session toggle. Its scarcity makes it unmistakable.
- **Do** rely on position, icon, and label for status, with color as reinforcement. A "new" order is in the left column, has a clipboard icon, and wears blue; all three signals, never just the blue.
- **Do** keep 44px minimum touch targets on every interactive element. Kitchen hands are not precision instruments.
- **Do** use steel-cool neutrals for backgrounds. The cool micro-tint avoids the warm beige that reads as "generic food app."
- **Do** let shadows indicate state changes. A card that lifts on hover says "I am tappable" without words.
- **Do** cap body text at 65-75ch. Long menu descriptions wrap; short labels don't.
- **Do** use fixed rem sizes for product typography. A headline in the sidebar is the same size as a headline on the full page.
- **Do** make status colors tints for badges (light background, saturated text) and full saturation for icons and dots. Never full saturation as badge background.

### Don't:
- **Don't** use Fuego as decoration, section dividers, or background fills. When everything is red, nothing is urgent.
- **Don't** use warm beige (#FFF8F0, cream, ivory) as a background. That territory belongs to Rappi and PedidosYa, and it reads as "we didn't think about color."
- **Don't** shade or blend Fuego with gradients. Flat color, committed, no decoration.
- **Don't** use shadows at rest for cards on the Kanban. Save Lift for hover and selection; Rest shadow for subtle depth only.
- **Don't** pair Fuego with a second accent color on the same surface. Status colors are structural, not decorative.
- **Don't** use display fonts, serifs, or monospace in the product UI. Geist Variable at different weights and sizes is the complete vocabulary.
- **Don't** add promotional banners, gamified elements, or notification badges that compete with order status indicators. The vendor dashboard is a tool, not a marketplace.
- **Don't** rely on color alone for any critical information. The order board must work for someone with deuteranopia scanning across a steamy kitchen.