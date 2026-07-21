import {
  ClipboardList,
  CreditCard,
  ChefHat,
  CheckCircle2,
  Package,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface StatusStepperProps {
  currentStatus: string;
}

const STEPS = [
  { key: "created", label: "Creado", icon: ClipboardList, colorVar: "--status-new" },
  { key: "paid", label: "Pagado", icon: CreditCard, colorVar: "--status-paid" },
  { key: "in_preparation", label: "Preparando", icon: ChefHat, colorVar: "--status-preparing" },
  { key: "ready", label: "Listo", icon: CheckCircle2, colorVar: "--status-ready" },
  { key: "picked_up", label: "Retirado", icon: Package, colorVar: "--foreground" },
];

export function StatusStepper({ currentStatus }: StatusStepperProps) {
  const isCancelled = currentStatus === "cancelled";
  // When picked up, the whole flow is done — show every step as completed.
  const allDone = currentStatus === "picked_up";

  if (isCancelled) {
    return (
      <div className="flex items-center justify-center gap-2 py-4">
        <div
          className="flex items-center justify-center size-8 rounded-full"
          style={{ backgroundColor: "var(--status-cancelled-light)", color: "var(--status-cancelled)" }}
        >
          <XCircle className="size-4" />
        </div>
        <span className="font-medium text-sm" style={{ color: "var(--status-cancelled)" }}>
          Pedido cancelado
        </span>
      </div>
    );
  }

  const activeIndex = STEPS.findIndex((s) => s.key === currentStatus);

  return (
    <div className="w-full py-2" role="list" aria-label="Estado del pedido">
      <div className="flex items-center justify-between">
        {STEPS.map((step, index) => {
          const isCompleted = index < activeIndex || allDone;
          const isCurrent = index === activeIndex && !allDone;
          const isFuture = index > activeIndex;
          const stepColor = `var(${step.colorVar})`;

          return (
            <div
              key={step.key}
              role="listitem"
              aria-current={isCurrent ? "step" : undefined}
              className="flex flex-col items-center gap-1.5 flex-1 relative"
            >
              {/* Connector line */}
              {index > 0 && (
                <div
                  className="absolute top-3.5 -left-1/2 w-full h-px -translate-y-1/2"
                  style={{
                    backgroundColor: isCompleted || isCurrent
                      ? stepColor
                      : "var(--border)",
                  }}
                />
              )}

              {/* Circle icon */}
              <div
                className={cn(
                  "relative z-10 flex items-center justify-center size-7 rounded-full text-xs transition-colors duration-150",
                  isCompleted && "border-2",
                  isCurrent && "border-2 ring-2 ring-offset-2",
                  isFuture && "border-2 border-border text-muted-foreground",
                )}
                style={
                  isCompleted
                    ? { backgroundColor: stepColor, color: "white", borderColor: stepColor }
                    : isCurrent
                      ? { backgroundColor: "var(--card)", borderColor: stepColor, color: stepColor, "--tw-ring-color": stepColor } as React.CSSProperties
                      : undefined
                }
              >
                <step.icon className="size-3.5" />
              </div>

              {/* Label */}
              <span
                className={cn(
                  "text-[0.75rem] text-center leading-tight max-w-16 tracking-[0.02em]",
                  (isCompleted || isCurrent) ? "font-medium" : "text-muted-foreground",
                )}
                style={
                  isCompleted || isCurrent ? { color: stepColor } : undefined
                }
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}