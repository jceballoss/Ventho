import * as React from "react"

import { cn } from "@/lib/utils"

function KpiCard({
  label,
  value,
  sub,
  critical = false,
  icon,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  /** Kicker label above the value, e.g. "Pedidos activos". */
  label: React.ReactNode
  /** The headline metric. */
  value: React.ReactNode
  /** Optional supporting line below the value. */
  sub?: React.ReactNode
  /** Highlights the card as a critical metric (e.g. "Demorados"). */
  critical?: boolean
  icon?: React.ReactNode
}) {
  return (
    <div
      data-slot="kpi-card"
      data-critical={critical}
      className={cn(
        "flex min-h-[112px] flex-col justify-between gap-2 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-rest",
        critical &&
          "border-status-cancelled/30 bg-status-cancelled-light/40",
        className
      )}
      {...props}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.7rem] font-medium tracking-[0.06em] text-muted-foreground uppercase">
          {label}
        </p>
        {icon ? (
          <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
        ) : null}
      </div>
      <p
        className={cn(
          "text-3xl leading-none font-bold tracking-tight tabular-nums",
          critical && "text-status-cancelled"
        )}
      >
        {value}
      </p>
      {sub ? <p className="text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  )
}

export { KpiCard }
