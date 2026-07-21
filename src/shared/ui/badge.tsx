import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tracking-[0.02em] whitespace-nowrap [&_svg]:pointer-events-none [&_svg]:size-3",
  {
    variants: {
      variant: {
        // Brand / generic
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        outline: "border border-border text-foreground",
        neutral: "bg-muted text-muted-foreground",
        destructive:
          "bg-status-cancelled-light text-status-cancelled",
        // Status vocabulary — light tint background, saturated text
        new: "bg-status-new-light text-status-new",
        paid: "bg-status-paid-light text-status-paid",
        preparing: "bg-status-preparing-light text-status-preparing",
        ready: "bg-status-ready-light text-status-ready",
        cancelled: "bg-status-cancelled-light text-status-cancelled",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant, className }))}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
