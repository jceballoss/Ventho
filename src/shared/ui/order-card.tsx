import * as React from "react"

import { StatusBadge, type OrderStatus } from "@/shared/ui/status-badge"
import { TimerChip } from "@/shared/ui/timer-chip"
import { cn } from "@/lib/utils"

function OrderCard({
  orderNumber,
  pickupName,
  summary,
  itemsCount,
  total,
  status,
  elapsedMinutes,
  warnAt = 10,
  dangerAt = 20,
  timerLabel,
  className,
  onClick,
  ...props
}: Omit<React.ComponentProps<"div">, "onClick"> & {
  /** Order identifier, rendered tabular and bold. Pass with or without leading #. */
  orderNumber: React.ReactNode
  pickupName: React.ReactNode
  /** Short order summary line. */
  summary?: React.ReactNode
  itemsCount: number
  /** Pre-formatted total, e.g. "$ 18.400". */
  total: React.ReactNode
  status: OrderStatus
  /** Elapsed minutes; drives the timer chip tone. */
  elapsedMinutes?: number
  warnAt?: number
  dangerAt?: number
  /** Optional timer prefix, e.g. "Demorado". */
  timerLabel?: string
  onClick?: React.MouseEventHandler<HTMLDivElement>
}) {
  const isDelayed =
    typeof elapsedMinutes === "number" && elapsedMinutes >= dangerAt
  const interactive = typeof onClick === "function"

  return (
    <div
      data-slot="order-card"
      data-status={status}
      data-delayed={isDelayed}
      onClick={onClick}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      className={cn(
        "flex min-h-[132px] flex-col gap-2.5 rounded-[10px] border border-border bg-card p-3 text-card-foreground shadow-rest transition-shadow",
        interactive &&
        "cursor-pointer hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        isDelayed && "border-status-cancelled/40",
        className
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xl leading-none font-bold tracking-tight tabular-nums">
          {orderNumber}
        </span>
        {typeof elapsedMinutes === "number" ? (
          <TimerChip
            minutes={elapsedMinutes}
            warnAt={warnAt}
            dangerAt={dangerAt}
            label={timerLabel}
          />
        ) : null}
      </div>

      <p className="text-sm font-medium">{pickupName}</p>

      {summary ? (
        <p className="text-xs leading-snug text-muted-foreground">{summary}</p>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="text-xs text-muted-foreground tabular-nums">
          {itemsCount} {itemsCount === 1 ? "ítem" : "ítems"}
        </span>
        <span className="text-sm font-semibold tabular-nums">{total}</span>
      </div>

      <StatusBadge status={status} />
    </div>
  )
}

export { OrderCard }
