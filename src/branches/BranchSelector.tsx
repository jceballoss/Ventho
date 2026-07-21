import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import type { Id } from "../../convex/_generated/dataModel";
import { MapPin } from "lucide-react";

/**
 * Navbar selector for switching the active branch.
 * Visible only when the user has access to 2+ branches.
 */
export function BranchSelector({ compact }: { compact?: boolean }) {
  const { branch, branches, setActiveBranch } = useActiveBranch();

  if (!branches || branches.length < 2 || !branch) {
    return null;
  }

  const labels = Object.fromEntries(branches.map((b) => [b._id, b.name]));

  return (
    <Select
      value={branch._id}
      onValueChange={(value) => {
        if (value) setActiveBranch(value as Id<"branches">);
      }}
      items={labels}
    >
      <SelectTrigger
        size={compact ? "sm" : "default"}
        className={
          compact
            ? "h-8 max-w-[160px] gap-1.5 border-border bg-background px-2 text-xs"
            : "h-9 max-w-[220px] gap-2 border-border bg-background"
        }
        aria-label="Sucursal activa"
      >
        <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
        <SelectValue placeholder="Sucursal" />
      </SelectTrigger>
      <SelectContent align="start">
        {branches.map((b) => (
          <SelectItem key={b._id} value={b._id}>
            {b.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
