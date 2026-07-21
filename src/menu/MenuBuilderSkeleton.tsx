export function MenuBuilderSkeleton() {
  return (
    <div
      className="flex flex-col gap-4 min-h-0 h-[calc(100vh-7rem)] animate-pulse motion-reduce:animate-none"
      role="status"
      aria-label="Cargando menú"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2 min-w-0">
          <div className="h-8 w-24 rounded-md bg-muted" />
          <div className="h-4 w-full max-w-md rounded-md bg-muted" />
          <div className="h-3 w-48 rounded-md bg-muted" />
        </div>
        <div className="flex gap-2">
          <div className="h-11 w-36 rounded-[10px] bg-muted" />
          <div className="h-11 w-40 rounded-[10px] bg-muted" />
        </div>
      </div>
      <div className="flex flex-col flex-1 min-h-0 rounded-[14px] border border-border bg-card p-4 gap-3">
        <div className="space-y-2 pb-3 border-b border-border">
          <div className="h-5 w-36 rounded-md bg-muted" />
          <div className="h-4 w-full max-w-lg rounded-md bg-muted" />
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[52px] rounded-[12px] bg-muted/80" />
        ))}
      </div>
    </div>
  );
}
