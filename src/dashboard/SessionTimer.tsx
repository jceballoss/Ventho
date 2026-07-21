import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/shared/ui/tooltip";

interface SessionTimerProps {
  active: boolean;
  startedAt?: number;
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function SessionTimer({ active, startedAt }: SessionTimerProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!active || startedAt == null) {
      setElapsed(0);
      return;
    }

    setElapsed(Date.now() - startedAt);
    const interval = setInterval(() => {
      setElapsed(Date.now() - startedAt);
    }, 1000);

    return () => clearInterval(interval);
  }, [active, startedAt]);

  const label = active
    ? "Sesión de pedidos activa"
    : "Sesión de pedidos inactiva";

  return (
    <TooltipProvider delay={300}>
      <Tooltip>
        <TooltipTrigger
          render={
            <div
              id="tour-session-timer"
              className="flex items-center gap-2"
              aria-label={label}
            />
          }
        >
          <span className="relative flex size-3">
            {active && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
            )}
            <span
              className={cn(
                "relative inline-flex size-3 rounded-full",
                active ? "bg-green-500" : "bg-red-500",
              )}
            />
          </span>
          {active && (
            <span className="w-16 tabular-nums text-sm font-medium text-foreground">
              {formatElapsed(elapsed)}
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent side="left" align="center" sideOffset={10}>
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
