"use client";

import { useCallback, useState } from "react";
import { CalendarDays, Headset, Inbox, MessagesSquare, Users } from "lucide-react";
import { api } from "@/lib/api";
import { usePolledLoad } from "@/lib/usePolledLoad";
import { Avatar } from "@/components/ui/Avatar";
import { CostSavingNote } from "@/components/ui/CostSavingNote";
import { LoadErrorBanner, StatSkeleton } from "@/components/ui/LoadErrorBanner";
import { StatusPill } from "@/components/ui/StatusPill";
import type { ChatRow, UserRow } from "@/types/admin";
import type { ChatStats } from "@/types/companies";

const EMPTY_CHAT_STATS: ChatStats = { total: 0, active: 0, closed: 0, today: 0, new_today: 0 };

export default function TLDashboardPage() {
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [agents, setAgents] = useState<UserRow[]>([]);
  const [chatStats, setChatStats] = useState<ChatStats>(EMPTY_CHAT_STATS);

  const loadData = useCallback(
    () =>
      Promise.all([
        api.get<ChatRow[]>("/chats/").then((res) => setChats(res.data)),
        api.get<UserRow[]>("/agents/").then((res) => setAgents(res.data)),
        api.get<ChatStats>("/chats/stats/").then((res) => setChatStats(res.data)),
      ]),
    []
  );

  const { state: loadState, retry } = usePolledLoad(loadData);
  const show = (value: number) => (loadState === "loading" ? <StatSkeleton /> : loadState === "error" ? "—" : value);

  const unassigned = chats.filter((c) => c.status === "unassigned");
  const inProgress = chats.filter((c) => c.status === "in_progress");

  const stats = [
    {
      label: "Team chats",
      value: chats.length,
      icon: Inbox,
      color: "var(--teal-strong)",
      strong: "var(--teal)",
      soft: "var(--teal-soft)",
    },
    {
      label: "Unassigned",
      value: unassigned.length,
      icon: MessagesSquare,
      color: "var(--warning)",
      strong: "var(--warning-strong)",
      soft: "var(--warning-soft)",
    },
    {
      label: "Active",
      value: inProgress.length,
      icon: MessagesSquare,
      color: "var(--indigo)",
      strong: "var(--indigo-strong)",
      soft: "var(--indigo-soft)",
    },
    {
      label: "Agents",
      value: agents.length,
      icon: Headset,
      color: "var(--success)",
      strong: "var(--success-strong)",
      soft: "var(--success-soft)",
    },
    {
      label: "New chats today",
      value: chatStats.new_today,
      icon: CalendarDays,
      color: "var(--orange)",
      strong: "var(--orange-strong)",
      soft: "var(--orange-soft)",
    },
  ];

  const workload = agents.map((agent) => {
    const agentChats = chats.filter((c) => c.assigned_user === agent.id);
    return {
      agent,
      total: agentChats.length,
      inProgress: agentChats.filter((c) => c.status === "in_progress").length,
      closed: agentChats.filter((c) => c.status === "closed").length,
    };
  });

  return (
    <div>
      <div
        className="relative mb-6 overflow-hidden rounded-2xl border p-5"
        style={{
          borderColor: "var(--border)",
          background: "linear-gradient(135deg, var(--teal-soft) 0%, var(--surface) 55%)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <div
          className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full opacity-50 blur-3xl"
          style={{ background: "var(--teal-soft)" }}
        />
        <div className="relative border-l-4 pl-3" style={{ borderColor: "var(--teal-strong)" }}>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: "var(--text)" }}>
            Team dashboard
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: "var(--text-muted)" }}>
            Overview of your team&apos;s chat activity.
          </p>
        </div>
      </div>

      {loadState === "error" && <LoadErrorBanner onRetry={retry} />}

      <CostSavingNote accent="var(--teal-strong)" />

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className="group relative overflow-hidden rounded-2xl border p-4 pt-5"
            style={{ background: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow-md)" }}
          >
            <div
              className="absolute inset-x-0 top-0 h-1"
              style={{ background: `linear-gradient(90deg, ${s.color}, ${s.strong})` }}
            />
            <div
              className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-30 blur-2xl transition-opacity group-hover:opacity-70"
              style={{ background: s.soft }}
            />
            <div
              className="relative mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-white"
              style={{
                background: `linear-gradient(135deg, ${s.color}, ${s.strong})`,
                boxShadow: `0 6px 16px -4px ${s.strong}`,
              }}
            >
              <s.icon size={19} />
            </div>
            <p className="relative text-[26px] font-bold leading-tight tracking-tight" style={{ color: "var(--text)" }}>
              {show(s.value)}
            </p>
            <p className="relative text-xs font-medium" style={{ color: "var(--text-muted)" }}>
              {s.label}
            </p>
          </div>
        ))}
      </div>

      <div
        className="rounded-2xl border p-5"
        style={{ background: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow-md)" }}
      >
        <div className="mb-4 flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
            style={{ background: "linear-gradient(135deg, var(--success), var(--success-strong))", boxShadow: "var(--shadow-sm)" }}
          >
            <Users size={16} />
          </div>
          <h2 className="text-[15px] font-semibold tracking-tight" style={{ color: "var(--text)" }}>
            Agent status
          </h2>
        </div>
        {workload.length === 0 ? (
          <p className="py-6 text-center text-sm" style={{ color: "var(--text-faint)" }}>
            No agents assigned to your team yet.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {workload.map((w) => (
              <div key={w.agent.id} className="flex items-center gap-3">
                <Avatar name={w.agent.username} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" style={{ color: "var(--text)" }}>
                    {w.agent.username}
                  </p>
                  <p className="text-xs" style={{ color: "var(--text-faint)" }}>
                    {w.inProgress} active · {w.closed} closed
                  </p>
                </div>
                <StatusPill status={w.agent.status} />
                <p className="w-6 text-right text-sm font-semibold tabular-nums" style={{ color: "var(--text)" }}>
                  {w.total}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
