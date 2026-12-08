import { Search } from "lucide-react";

export type ChatTab = "all" | "unassigned" | "assigned";

const TABS: { value: ChatTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "assigned", label: "Assigned" },
  { value: "unassigned", label: "Unassigned" },
];

export function ChatListControls({
  search,
  onSearchChange,
  tab,
  onTabChange,
  counts,
  accent = "var(--whatsapp-strong)",
  accentStrong,
}: {
  search: string;
  onSearchChange: (v: string) => void;
  tab?: ChatTab;
  onTabChange?: (v: ChatTab) => void;
  counts?: Record<ChatTab, number>;
  accent?: string;
  /** Darker shade for the active-tab gradient; defaults to `accent` if omitted. */
  accentStrong?: string;
}) {
  return (
    <div className="border-b px-3 pb-2.5 pt-3" style={{ borderColor: "var(--border)" }}>
      <div className="relative mb-2.5">
        <Search
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
          style={{ color: "var(--text-faint)" }}
        />
        <input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search chats…"
          className="w-full rounded-full border py-1.5 pl-8 pr-3 text-xs outline-none transition-colors focus:border-[var(--focus-color)]"
          style={{ background: "var(--surface-2)", borderColor: "var(--border)", color: "var(--text)", ["--focus-color" as string]: accent }}
        />
      </div>

      {tab && onTabChange && counts && (
        <div className="flex gap-1">
          {TABS.map((t) => {
            const isActive = tab === t.value;
            return (
              <button
                key={t.value}
                onClick={() => onTabChange(t.value)}
                className="flex-1 rounded-full px-2 py-1 text-[11px] font-medium transition-all"
                style={
                  isActive
                    ? { background: `linear-gradient(135deg, ${accent}, ${accentStrong ?? accent})`, color: "white", boxShadow: "var(--shadow-sm)" }
                    : { background: "var(--surface-2)", color: "var(--text-muted)" }
                }
              >
                {t.label} · {counts[t.value]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
