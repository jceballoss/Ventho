"use client"

import { useState, type KeyboardEvent } from "react"
import { Check, ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/shared/ui/popover"

// ─── Types ───────────────────────────────────────────────────────

export interface MultiSelectOption {
  value: string
  label: string
}

export interface MultiSelectProps {
  options: MultiSelectOption[]
  value: string[]
  onChange: (value: string[]) => void
  placeholder?: string
  label?: string
  className?: string
}

// ─── Helpers ─────────────────────────────────────────────────────

function triggerLabel(
  selectedValues: string[],
  options: MultiSelectOption[],
  placeholder: string,
): string {
  if (selectedValues.length === 0) return placeholder

  if (selectedValues.length <= 2) {
    return selectedValues
      .map((v) => options.find((o) => o.value === v)?.label ?? v)
      .join(", ")
  }

  return `${selectedValues.length} seleccionados`
}

// ─── Component ───────────────────────────────────────────────────

export function MultiSelect({
  options,
  value,
  onChange,
  placeholder = "Seleccionar...",
  label,
  className,
}: MultiSelectProps) {
  const [open, setOpen] = useState(false)

  const toggleOption = (optionValue: string) => {
    if (value.includes(optionValue)) {
      onChange(value.filter((v) => v !== optionValue))
    } else {
      onChange([...value, optionValue])
    }
  }

  function handleItemKeyDown(
    e: KeyboardEvent<HTMLDivElement>,
    optionValue: string,
  ) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      toggleOption(optionValue)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        className={cn(
          "flex w-fit min-w-[180px] items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none select-none min-h-[44px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-placeholder:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
          className,
        )}
      >
        <span
          className={cn(
            "line-clamp-1 text-left",
            value.length === 0 && "text-muted-foreground",
          )}
        >
          {triggerLabel(value, options, placeholder)}
        </span>
        <ChevronDown className="pointer-events-none size-4 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        className="w-(--anchor-width) min-w-36 p-0"
        sideOffset={4}
      >
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={label}
          className="flex flex-col py-1"
        >
          {options.map((option) => {
            const isSelected = value.includes(option.value)
            return (
              <div
                key={option.value}
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                onClick={() => toggleOption(option.value)}
                onKeyDown={(e) => handleItemKeyDown(e, option.value)}
                className={cn(
                  "flex items-center gap-2 cursor-default py-1.5 pr-2 pl-2 text-sm outline-none min-h-[36px]",
                  "hover:bg-accent hover:text-accent-foreground",
                  "focus-visible:bg-accent focus-visible:text-accent-foreground",
                )}
              >
                <span className="flex size-4 shrink-0 items-center justify-center">
                  {isSelected ? (
                    <Check className="size-4" />
                  ) : (
                    <span aria-hidden="true" className="size-4" />
                  )}
                </span>
                <span className="flex-1 truncate">{option.label}</span>
              </div>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
