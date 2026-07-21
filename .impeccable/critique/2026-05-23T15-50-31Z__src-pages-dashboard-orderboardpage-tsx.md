---
target: la pantalla de pedidos
total_score: 27
p0_count: 0
p1_count: 3
timestamp: 2026-05-23T15-50-31Z
slug: src-pages-dashboard-orderboardpage-tsx
---
## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Skeletons y toasts presentes, pero el chip de avance no muestra estado de carga al tocarlo. |
| 2 | Match System / Real World | 3 | Kanban de cocina es natural; "Retirado" en vez de "Entregado" es un poco forzado. |
| 3 | User Control and Freedom | 3 | Panel lateral se cierra, cancelar tiene confirmación. No hay "undo" de avance de estado. |
| 4 | Consistency and Standards | 2 | **Side-stripe borders** en cards (baneado). El chip de avance usa el color del *siguiente* estado, no del actual. |
| 5 | Error Prevention | 3 | Confirmación al cancelar, pero chip de avance tiene touch target de solo 28px (riesgo de error táctil). |
| 6 | Recognition Rather Than Recall | 4 | Todo visible: estados, acciones, contadores. No hay menús ocultos. |
| 7 | Flexibility and Efficiency | 2 | Cero atajos de teclado. Sin acciones bulk. Power users sufren en rush. |
| 8 | Aesthetic and Minimalist Design | 3 | Limpio, sin decoración. El side-stripe es el único ruido visual. |
| 9 | Error Recovery | 3 | Toast de error claro, pero sin retry explícito ni mensajes específicos del backend. |
| 10 | Help and Documentation | 1 | Sin ayuda contextual ni guía. Empty states son aceptables pero no educan. |
| **Total** | | **27/40** | **Acceptable** |

## Anti-Patterns Verdict

**LLM assessment:** No se siente genérico AI-slop. Tiene una identidad clara. **PERO** comete un pecado grave: el **side-stripe border** (`border-l-2`) en cada card. Es un patrón baneado absoluto en Impeccable. El chip de avance con colores cambiantes también es un hack visual.

**Deterministic scan:** Detector no disponible.

**Visual overlays:** No aplicables.

## Overall Impression

Es una interfaz funcional y directa para el contexto de cocina, pero **está una capa de pulida por debajo de lo que necesita un restaurante en hora pico**. El Kanban funciona, la estructura es sólida, pero los detalles táctiles y de consistencia van a generar fricción real.

## What's Working

1. **Kanban de 4 columnas con vocabulario de estado claro.** Mapea perfectamente al flujo mental de cocina.
2. **Chip de avance rápido dentro de la card.** Permite avanzar estado sin abrir el panel lateral.
3. **Empty states con icono y guía.** Explican qué va a aparecer en cada columna.

## Priority Issues

### [P1] Side-stripe border en las order cards
- **What**: Cada card usa `border-l-2` con el color del estado.
- **Why it matters**: Patrón baneado en Impeccable. En cocina es invisible. Debería ser un dot, badge, o header tint.
- **Fix**: Reemplazar stripe por dot de estado o badge.
- **Suggested command**: `impeccable layout`

### [P1] Touch target del chip de avance es inaceptable para cocina
- **What**: `min-h-[28px]`.
- **Why it matters**: PRODUCT.md exige mínimo 44px. Manos húmedas/aceitosas van a fallar clicks.
- **Fix**: Subir a 44-48px. Considerar card tappable para avanzar.
- **Suggested command**: `impeccable adapt`

### [P1] Color del chip de avance anticipa el siguiente estado
- **What**: Usa `advanceColorVar` (color de la siguiente columna).
- **Why it matters**: Rompe el vocabulario de color. Fuerza decodificación innecesaria.
- **Fix**: Usar Fuego o estilo Ghost estándar para el chip.
- **Suggested command**: `impeccable colorize`

### [P2] Cero atajos de teclado
- **What**: No hay keyboard shortcuts.
- **Why it matters**: "Speed is the feature". Un cajero/cocinero necesita eficiencia.
- **Fix**: Flechas para navegar, Enter para avanzar, Escape para cerrar.
- **Suggested command**: `impeccable harden`

### [P2] Nombre del cliente truncado sin tooltip
- **What**: `truncate` sin `title`.
- **Why it matters**: Nombres similares pueden confundir al llamar pedidos.
- **Fix**: Agregar `title` o tooltip.
- **Suggested command**: `impeccable clarify`

## Persona Red Flags

**Alex (Power User)**:
- No keyboard shortcuts. Debe usar mouse para todo.
- Sin acciones bulk. 5 pedidos listos = 5 clicks individuales.
- Sin filtro ni búsqueda. Escanear visualmente 15+ pedidos es lento.

**Jordan (First-Timer)**:
- No entiende por qué el botón azul en columna azul es amarillo.
- No es obvio qué hace la card vs. el chip.
- Sin ayuda contextual ni guía de estados.

**Casey (Mobile)**:
- Touch target de 28px es imposible en tablet/phone.

**Sam (Accessibility)**:
- `aria-label` del chip debería especificar destino: "Avanzar pedido #4 a Pagado".
- Texto truncado sin `title` puede perderse en screen readers.

## Minor Observations

- Tiempo sin alerta de envejecimiento (30m en "Nuevo" debería resaltar).
- Cards no muestran items del pedido; cocina debe abrir panel para ver qué cocinar.
- Contador de columna podría tener más peso visual con acumulación.

## Questions to Consider

- "What if advancing an order were the primary tap on the card?"
- "Does the advance chip need to change color per column, or would a single Fuego accent work?"
- "What if cards showed the first 1-2 items directly?"
