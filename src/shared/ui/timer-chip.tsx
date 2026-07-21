import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const timerChipVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums whitespace-nowrap",
  {
    variants: {
      tone: {
        ok: "border-status-ready/30 bg-status-ready-light text-status-ready",
        warn: "border-status-paid/30 bg-status-paid-light text-status-paid",
        danger:
          "border-status-cancelled/40 bg-status-cancelled-light text-status-cancelled",
      },
    },
    defaultVariants: {
      tone: "ok",
    },
  }
)

type Tone = NonNullable<VariantProps<typeof timerChipVariants>["tone"]>

function toneForMinutes(
  minutes: number,
  warnAt: number,
  dangerAt: number
): Tone {
  if (minutes >= dangerAt) return "danger"
  if (minutes >= warnAt) return "warn"
  return "ok"
}

function TimerChip({
  minutes,
  warnAt = 10,
  dangerAt = 20,
  tone: toneProp,
  label,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> &
  VariantProps<typeof timerChipVariants> & {
    /** Elapsed minutes; drives tone and the default label when no children. */
    minutes?: number
    /** Minutes at which the chip turns amber. */
    warnAt?: number
    /** Minutes at which the chip turns red. */
    dangerAt?: number
    /** Optional text prefix, e.g. "Demorado". */
    label?: string
    children?: React.ReactNode
  }) {
  const tone =
    toneProp ??
    (typeof minutes === "number"
      ? toneForMinutes(minutes, warnAt, dangerAt)
      : "ok")

  const text =
    children ?? (typeof minutes === "number" ? `${minutes} min` : null)

  return (
    <span
      data-slot="timer-chip"
      className={cn(timerChipVariants({ tone, className }))}
      {...props}
    >
      {label ? <span className="font-medium opacity-80">{label}</span> : null}
      {text}
    </span>
  )
}

export { TimerChip, timerChipVariants }
