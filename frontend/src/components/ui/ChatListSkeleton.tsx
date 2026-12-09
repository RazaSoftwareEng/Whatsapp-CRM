export function ChatListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-start gap-2.5 py-2.5 pl-3 pr-3">
          <div className="h-[38px] w-[38px] shrink-0 rounded-full" style={{ background: "var(--surface-2)" }} />
          <div className="min-w-0 flex-1 space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <div className="h-3 w-24 rounded" style={{ background: "var(--surface-2)" }} />
              <div className="h-2.5 w-8 rounded" style={{ background: "var(--surface-2)" }} />
            </div>
            <div className="h-2.5 w-36 rounded" style={{ background: "var(--surface-2)" }} />
          </div>
        </div>
      ))}
    </div>
  );
}
