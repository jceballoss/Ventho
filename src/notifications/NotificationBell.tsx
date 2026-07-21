import { useState } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { useNavigate } from "react-router";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Bell, Check } from "lucide-react";

type NotificationItem = {
  _id: Id<"notifications">;
  _creationTime: number;
  title: string;
  body: string;
  readAt?: number;
  licitacionId?: Id<"licitaciones">;
};

function relativeTime(epochMs: number): string {
  const minutes = Math.floor((Date.now() - epochMs) / 60000);
  if (minutes < 1) return "Recién";
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Hace ${days} d`;
}

export function NotificationBell() {
  const navigate = useNavigate();
  const notifications = useQuery(api.notifications.listByUser, {}) as
    | NotificationItem[]
    | undefined;
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const [open, setOpen] = useState(false);

  const items = notifications ?? [];
  const unread = items.reduce((acc, n) => (n.readAt == null ? acc + 1 : acc), 0);

  const handleItemClick = (n: NotificationItem) => {
    setOpen(false);
    if (n.readAt == null) {
      void markRead({ notificationId: n._id });
    }
    if (n.licitacionId) {
      navigate(`/dashboard/licitaciones?applications=${n.licitacionId}`);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Notificaciones"
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-[14px] border border-border bg-card shadow-(--shadow-float)">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <span className="text-sm font-semibold">Notificaciones</span>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead({})}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <Check className="size-3.5" />
                  Marcar todas
                </button>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto">
              {notifications === undefined ? (
                <div className="flex items-center justify-center py-10">
                  <div className="size-6 animate-spin rounded-full border-2 border-border border-b-primary" />
                </div>
              ) : items.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No tienes notificaciones.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {items.map((n) => (
                    <li key={n._id}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(n)}
                        className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-secondary ${n.readAt == null ? "bg-primary/5" : ""
                          }`}
                      >
                        <span className="flex items-center gap-2">
                          {n.readAt == null && (
                            <span className="size-1.5 shrink-0 rounded-full bg-primary" />
                          )}
                          <span className="text-sm font-medium">{n.title}</span>
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {n.body}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {relativeTime(n._creationTime)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
