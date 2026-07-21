import * as React from "react"
import type { VariantProps } from "class-variance-authority"

import { Badge, type badgeVariants } from "@/shared/ui/badge"
import { cn } from "@/lib/utils"

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>

export type OrderStatus =
  | "created"
  | "paid"
  | "in_preparation"
  | "ready"
  | "picked_up"
  | "cancelled"

const STATUS_MAP: Record<
  OrderStatus,
  { label: string; variant: BadgeVariant }
> = {
  created: { label: "Nuevo", variant: "new" },
  paid: { label: "Pagado", variant: "paid" },
  in_preparation: { label: "En preparación", variant: "preparing" },
  ready: { label: "Listo", variant: "ready" },
  picked_up: { label: "Retirado", variant: "neutral" },
  cancelled: { label: "Cancelado", variant: "cancelled" },
}

function StatusBadge({
  status,
  label,
  showDot = true,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Badge>, "variant"> & {
  status: OrderStatus
  /** Override the default Spanish label for this status. */
  label?: string
  /** Show the leading saturated dot. Defaults to true. */
  showDot?: boolean
}) {
  const config = STATUS_MAP[status]

  return (
    <Badge variant={config.variant} className={cn(className)} {...props}>
      {showDot ? (
        <span
          aria-hidden
          className="size-1.5 rounded-full bg-current"
        />
      ) : null}
      {label ?? config.label}
    </Badge>
  )
}

export { StatusBadge, STATUS_MAP }
