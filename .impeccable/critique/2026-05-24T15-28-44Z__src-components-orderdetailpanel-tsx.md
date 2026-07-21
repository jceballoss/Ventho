---
target: src/components/OrderDetailPanel.tsx
total_score: 23
p0_count: 2
p1_count: 2
timestamp: 2026-05-24T15-28-44Z
slug: src-components-orderdetailpanel-tsx
---
## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Botón "Confirmar pago" usa Fuego (rojo) que se confunde con "cancelar" |
| 2 | Match System / Real World | 2 | Rojo transmite peligro, no confirmación. Iconos genéricos no reconocibles en cocina |
| 3 | User Control and Freedom | 3 | Cancelar está, pero es link ghost casi invisible |
| 4 | Consistency and Standards | 2 | Usa @base-ui/dialog en vez de shadcn Drawer |
| 5 | Error Prevention | 3 | Avance sin confirmación ni undo |
| 6 | Recognition Rather Than Recall | 2 | Secciones sin iconos, stepper iconos de 14px ilegibles |
| 7 | Flexibility and Efficiency | 2 | Sin atajos, sin swipe, no se ven múltiples pedidos |
| 8 | Aesthetic and Minimalist Design | 3 | Layout monótono, nota rompe ritmo visual |
| 9 | Error Recovery | 2 | No hay undo para transición de estado |
| 10 | Help and Documentation | 1 | Sin contextual help |
| **Total** | | **23/40** | **Needs significant work** |

## Anti-Patterns Verdict

AI slop: parcialmente. Estructura bien pensada pero visualmente genérico.
Violación: "Modal as first thought" — Dialog en vez de Drawer.
Deterministic scan: unavailable (no bundled detector).

## Priority Issues

[P0] Componente base incorrecto — Dialog en vez de Drawer
[P0] Botón acción primaria transmite emoción equivocada (rojo = peligro)
[P1] Stepper no escaneable en cocina (iconos 14px, labels 12px)
[P1] No hay undo para transición de estado
[P2] Layout monótono sin jerarquía visual entre secciones

## User Decisions

1. Drawer se cierra automáticamente después de avanzar estado
2. Cada paso usa su propio color semántico en el botón de avance
3. Atacar todo: P0 + P1 + P2
