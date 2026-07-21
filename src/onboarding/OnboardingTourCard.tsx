import type { CardComponentProps } from "nextstepjs";
import { Button } from "@/shared/ui/button";
import { X } from "lucide-react";

/**
 * Custom NextStep card matching Ventho's look. Replaces the library default so
 * all copy and controls are in Spanish and on-brand.
 */
export function OnboardingTourCard({
  step,
  currentStep,
  totalSteps,
  nextStep,
  prevStep,
  skipTour,
  arrow,
}: CardComponentProps) {
  const isFirst = currentStep === 0;
  const isLast = currentStep === totalSteps - 1;
  const showSkip = step.showSkip !== false && !isLast;

  return (
    <div className="relative w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-float">
      {arrow}

      {showSkip && skipTour && (
        <button
          type="button"
          onClick={skipTour}
          aria-label="Omitir tutorial"
          className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      )}

      <div className="flex items-start gap-3">
        {step.icon != null && (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg leading-none">
            {step.icon}
          </span>
        )}
        <div className="min-w-0 pr-5">
          <h3 className="text-base font-semibold leading-tight">{step.title}</h3>
        </div>
      </div>

      <div className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {step.content}
      </div>

      {/* Progress dots */}
      <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <span
            key={i}
            className={
              i === currentStep
                ? "h-1.5 w-5 rounded-full bg-primary transition-all"
                : "h-1.5 w-1.5 rounded-full bg-border transition-all"
            }
          />
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {currentStep + 1} de {totalSteps}
        </span>
        <div className="flex items-center gap-2">
          {!isFirst && (
            <Button variant="outline" size="sm" onClick={prevStep}>
              Atrás
            </Button>
          )}
          <Button size="sm" onClick={nextStep}>
            {isLast ? "Finalizar" : "Siguiente"}
          </Button>
        </div>
      </div>
    </div>
  );
}
