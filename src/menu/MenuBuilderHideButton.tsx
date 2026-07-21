import { EyeOff } from "lucide-react";

interface MenuBuilderHideButtonProps {
  label: string;
  onClick: () => void;
}

export function MenuBuilderHideButton({ label, onClick }: MenuBuilderHideButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title="Sacar de la carta"
      className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 motion-reduce:transition-none"
    >
      <EyeOff className="size-[18px] shrink-0" />
      <span className="hidden xl:inline text-xs font-medium whitespace-nowrap">Sacar</span>
    </button>
  );
}
