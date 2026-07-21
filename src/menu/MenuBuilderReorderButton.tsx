import { ChevronDown, ChevronUp } from "lucide-react";

interface MenuBuilderReorderButtonProps {
  direction: "up" | "down";
  label: string;
  disabled: boolean;
  onClick: () => void;
}

export function MenuBuilderReorderButton({
  direction,
  label,
  disabled,
  onClick,
}: MenuBuilderReorderButtonProps) {
  const Icon = direction === "up" ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="hidden md:inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:opacity-40 disabled:pointer-events-none motion-reduce:transition-none"
    >
      <Icon className="size-4" />
    </button>
  );
}
