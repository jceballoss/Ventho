import { useCallback } from "react";
import type { Tour, Step } from "nextstepjs";
import { useNextStep } from "nextstepjs";

/** Tour identifier for the "local" / "proveedor" onboarding. */
export const LOCAL_TOUR = "local-onboarding";

/**
 * Stable keys for each step, in order. Pages react to the active step by key
 * (not by numeric index) so the flow can be reordered without breaking the
 * tour-aware UI (e.g. StockPage switching tabs / opening dialogs).
 */
export const LOCAL_STEP_KEYS = [
  "welcome",
  "orders-intro",
  "stock-categories-tab",
  "add-category",
  "create-category",
  "add-product",
  "create-product",
  "menu",
  "activate-orders",
  "ready",
] as const;

export type LocalStepKey = (typeof LOCAL_STEP_KEYS)[number];

type KeyedStep = Step & { key: LocalStepKey };

/**
 * Builds the local onboarding tour. The vendor slug is injected so the final
 * step can show the public menu URL.
 */
export function buildLocalTourSteps(slug: string | undefined): Tour[] {
  const publicUrl = slug ? `ventho.app/m/${slug}` : "ventho.app/m/tu-negocio";

  const steps: KeyedStep[] = [
    {
      key: "welcome",
      icon: "👋",
      title: "¡Bienvenido a Ventho!",
      content: (
        <>
          Te acompañaremos para dejar tu local listo y empezar a recibir pedidos.
          Son unos pocos pasos, ¡comencemos!
        </>
      ),
      showControls: true,
      showSkip: true,
    },
    {
      key: "orders-intro",
      icon: "🧾",
      title: "Tu tablero de pedidos",
      content: (
        <>
          Aquí verás en vivo los pedidos que te lleguen. Antes de recibir el
          primero, configuremos lo básico.
        </>
      ),
      selector: "#tour-orders-board",
      side: "bottom",
      showControls: true,
      showSkip: true,
      pointerPadding: 8,
      pointerRadius: 12,
      nextRoute: "/dashboard/stock",
    },
    {
      key: "stock-categories-tab",
      icon: "📦",
      title: "Empecemos por el catálogo",
      content: (
        <>
          Primero cargas tus productos y los organizas en categorías. Empecemos
          por las <strong>categorías</strong>: esta es su pestaña.
        </>
      ),
      selector: "#tour-categories-tab",
      side: "bottom",
      showControls: true,
      showSkip: true,
      pointerPadding: 6,
      pointerRadius: 10,
      prevRoute: "/dashboard/orders",
    },
    {
      key: "add-category",
      icon: "🏷️",
      title: "Crea una categoría",
      content: (
        <>
          Las categorías agrupan tus productos (por ejemplo: Bebidas,
          Hamburguesas, Postres). Usa este botón para crear la primera.
        </>
      ),
      selector: "#tour-add-category",
      side: "left",
      showControls: true,
      showSkip: true,
      pointerPadding: 8,
      pointerRadius: 12,
    },
    {
      key: "create-category",
      icon: "✏️",
      title: "Ponle un nombre",
      content: (
        <>
          Escribe el nombre de la categoría y presiona <strong>Crear</strong>.
          Después puedes agregar todas las que necesites.
        </>
      ),
      selector: "#tour-category-dialog",
      side: "right",
      showControls: true,
      showSkip: true,
      pointerPadding: 6,
      pointerRadius: 16,
    },
    {
      key: "add-product",
      icon: "🍔",
      title: "Carga tu primer producto",
      content: (
        <>
          Ahora agrega un producto a tu catálogo. Haz clic en{" "}
          <strong>Agregar</strong> para empezar.
        </>
      ),
      selector: "#tour-add-product",
      side: "left",
      showControls: true,
      showSkip: true,
      pointerPadding: 8,
      pointerRadius: 12,
    },
    {
      key: "create-product",
      icon: "📝",
      title: "Completa el producto",
      content: (
        <>
          Ingresa el nombre, elige la categoría y el precio. Este es el producto
          que verán tus clientes.
        </>
      ),
      selector: "#tour-product-dialog",
      side: "right",
      showControls: true,
      showSkip: true,
      pointerPadding: 6,
      pointerRadius: 16,
      nextRoute: "/dashboard/menu",
    },
    {
      key: "menu",
      icon: "🍽️",
      title: "Agrega productos a tu carta",
      content: (
        <>
          En Menú gestionás la carta del cliente. Abrí{" "}
          <strong>Items ocultos</strong>, tocá <strong>+</strong> para publicar
          y reordená arrastrando en la carta.
        </>
      ),
      selector: "#tour-menu-first-add",
      side: "right",
      showControls: true,
      showSkip: true,
      pointerPadding: 8,
      pointerRadius: 12,
      prevRoute: "/dashboard/stock",
      nextRoute: "/dashboard/orders",
    },
    {
      key: "activate-orders",
      icon: "🟢",
      title: "Activa la recepción de pedidos",
      content: (
        <>
          Cuando estés listo, activa este interruptor para empezar a recibir
          pedidos. Puedes pausarlo cuando quieras.
        </>
      ),
      selector: "#tour-session-toggle",
      side: "top",
      showControls: true,
      showSkip: true,
      pointerPadding: 8,
      pointerRadius: 12,
      prevRoute: "/dashboard/menu",
    },
    {
      key: "ready",
      icon: "🎉",
      title: "¡Todo listo!",
      content: (
        <>
          Aquí en la barra superior verás el tiempo de tu sesión activa. Desde
          ahora ya puedes recibir pedidos. Comparte tu carta:
          <br />
          <strong className="text-foreground">{publicUrl}</strong>
        </>
      ),
      selector: "#tour-session-timer",
      side: "bottom",
      showControls: true,
      showSkip: false,
      pointerPadding: 8,
      pointerRadius: 12,
    },
  ];

  return [{ tour: LOCAL_TOUR, steps }];
}

/**
 * Returns the active local-tour step key (or null when the local tour is not
 * currently running). Lets pages drive UI state from the tour without coupling
 * to numeric step indices.
 */
export function useLocalOnboardingStep(): LocalStepKey | null {
  const { currentTour, currentStep, isNextStepVisible } = useNextStep();
  if (!isNextStepVisible || currentTour !== LOCAL_TOUR) return null;
  return LOCAL_STEP_KEYS[currentStep] ?? null;
}

/**
 * Like {@link useLocalOnboardingStep} but also exposes `goToStep`, so a user
 * action (e.g. clicking "Agregar") can advance the tour to a specific step.
 */
export function useLocalOnboardingControls() {
  const { currentTour, currentStep, setCurrentStep, isNextStepVisible } =
    useNextStep();
  const active = isNextStepVisible && currentTour === LOCAL_TOUR;
  const stepKey = active ? LOCAL_STEP_KEYS[currentStep] ?? null : null;

  const goToStep = useCallback(
    (key: LocalStepKey) => {
      if (currentTour !== LOCAL_TOUR) return;
      const idx = LOCAL_STEP_KEYS.indexOf(key);
      if (idx >= 0) setCurrentStep(idx);
    },
    [currentTour, setCurrentStep],
  );

  return { stepKey, goToStep };
}
