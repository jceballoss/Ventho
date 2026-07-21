# Product

## Register

product

## Users

Two distinct user groups sharing a platform, not a marketplace:

1. **Restaurant and event vendors.** Small business owners and kitchen staff in Argentina. They're checking orders on a phone or tablet between tasks, sometimes with greasy hands, often during peak hours when every second counts. Their primary tool is the order board (Kanban de pedidos). They need to see status at a glance, tap to advance, and never lose an order in the noise.

2. **Customers.** Scanning a QR code at the table or counter, browsing a menu on their phone, placing an order and tracking it. They're hungry, possibly in a group, and want the transaction done fast so they can get back to their conversation.

Both groups value speed above all else. The interface should feel like it vanishes into the task.

## Product Purpose

Ventho connects restaurants and events with their customers through a shared ordering session. A vendor opens a session (turns on order reception), customers scan a QR code to see the menu and place orders, and the vendor manages those orders in real time. When the session ends, ordering stops.

Success looks like: a waiter sees a new order appear, taps once to mark it "in preparation," and the customer gets a notification. Five seconds total. No confusion, no missed orders, no calling across the kitchen.

## Brand Personality

Rápido, simple, confiable. Warmth through clarity, not through decoration. Every element should feel like it was placed by someone who respects your time.

## Anti-references

- **Rappi/Pedidos Ya's visual clutter.** They're reference apps for the *workflow*, not the aesthetic. Walls of promotional banners, gamified rewards, notification spam, that chaos is the opposite of what Ventho stands for.
- **SaaS-dark dev-tool dashboards.** Dark mode with monospace fonts and terminal aesthetics. Ventho serves restaurants, not engineers.
- **Generic food delivery beige.** The wash of warm-neutral-with-orange-accent that every food app defaults to. It reads as "we didn't think about color."
- **Over-designed restaurant apps.** Ornate typography, full-bleed food photography as layout, editorial layouts. This is a tool, not a magazine.

## Design Principles

1. **Speed is the feature.** Every tap must feel instant. No decorative transitions, no loading choreography, no ambiguity about what to do next. The fastest interface is the one you never notice.

2. **Confidence under pressure.** Kitchen chaos, wet hands, bad lighting. Touch targets are generous, status colors are unmistakable, hierarchy is scannable in under a second. The dashboard must work when everything else is falling apart.

3. **The menu belongs to the restaurant.** On the customer-facing surface, Ventho's brand steps back. Each vendor's menu is *their* menu. Ventho provides the frame, not the spotlight. The ordering flow should feel as direct as pointing at a dish and nodding.

4. **One action per moment.** No modal stacks, no nested cards, no decision trees. Each screen answers one question: "what do I do now?" The answer should always be obvious.

5. **Consistent vocabulary, not consistent decoration.** Same button shapes, same status colors, same icon style across the entire surface. Consistency serves recognition speed, not visual monotony.

## Accessibility & Inclusion

- **Kitchen environment**: large touch targets (minimum 44px, 48px preferred), high-contrast status indicators, no reliance on color alone for critical state
- **Visual difficulties among waitstaff**: larger type option for order details, strong foreground-background contrast (WCAG AA minimum, aiming for AAA on status indicators)
- **Outdoor use**: screens must remain legible in bright sunlight, so light mode is the default and contrast ratios must exceed typical minimums
- **One-handed phone use**: action buttons positioned within thumb reach, no pinch-to-zoom requirements
- **Spanish-language first**: all copy in Rioplatense Spanish, date/time formats for Argentina (es-AR), currency in ARS