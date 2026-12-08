"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  MessageCircle,
  MessagesSquare,
  RefreshCw,
  Radio,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatTime } from "@/lib/format";
import { usePolledLoad } from "@/lib/usePolledLoad";
import { CostSavingNote } from "@/components/ui/CostSavingNote";
import { LoadErrorBanner, StatSkeleton } from "@/components/ui/LoadErrorBanner";
import type { ChatStats, DashboardStats, ProposalActivity } from "@/types/companies";

const EMPTY_STATS: DashboardStats = {
  total: 0,
  pending_review: 0,
  approved: 0,
  rejected: 0,
  changes_requested: 0,
  today: 0,
};
const EMPTY_CHAT_STATS: ChatStats = { total: 0, active: 0, closed: 0, today: 0, new_today: 0 };

export default function ManagerDashboardPage() {
  const [stats, setStats] = useState<DashboardStats>(EMPTY_STATS);
  const [chatStats, setChatStats] = useState<ChatStats>(EMPTY_CHAT_STATS);
  const [activity, setActivity] = useState<ProposalActivity[]>([]);

  const loadData = useCallback(
    () =>
      Promise.all([
        api.get<DashboardStats>("/proposals/dashboard/").then((res) => setStats(res.data)),
        api.get<ChatStats>("/chats/stats/").then((res) => setChatStats(res.data)),
        api.get<ProposalActivity[]>("/proposals/activity/?limit=10").then((res) => setActivity(res.data)),
      ]),
    []
  );

  const { state: loadState, retry } = usePolledLoad(loadData);
  const show = (value: number) => (loadState === "loading" ? <StatSkeleton /> : loadState === "error" ? "—" : value);

  const cards = [
    {
      label: "Total proposals",
      value: stats.total,
      icon: FileText,
      color: "var(--indigo)",
      strong: "var(--indigo-strong)",
      soft: "var(--indigo-soft)",
    },
    {
      label: "Pending review",
      value: stats.pending_review,
      icon: Clock,
      color: "var(--warning)",
      strong: "var(--warning-strong)",
      soft: "var(--warning-soft)",
    },
    {
      label: "Approved",
      value: stats.approved,
      icon: CheckCircle2,
      color: "var(--success)",
      strong: "var(--success-strong)",
      soft: "var(--success-soft)",
    },
    {
      label: "Rejected",
      value: stats.rejected,
      icon: XCircle,
      color: "var(--danger)",
      strong: "var(--danger-strong)",
      soft: "var(--danger-soft)",
    },
    {
      label: "Changes requested",
      value: stats.changes_requested,
      icon: RefreshCw,
      color: "var(--orange)",
      strong: "var(--orange-strong)",
      soft: "var(--orange-soft)",
    },
    {
      label: "Today's proposals",
      value: stats.today,
      icon: CalendarDays,
      color: "var(--teal-strong)",
      strong: "var(--teal)",
      soft: "var(--teal-soft)",
    },
  ];

  const chatCards = [
    {
      label: "Total chats",
      value: chatStats.total,
      icon: MessageCircle,
      color: "var(--indigo)",
      strong: "var(--indigo-strong)",
      soft: "var(--indigo-soft)",
    },
    {
      label: "Active chats",
      value: chatStats.active,
      icon: Radio,
      color: "var(--warning)",
      strong: "var(--warning-strong)",
      soft: "var(--warning-soft)",
    },
    {
      label: "Closed chats",
      value: chatStats.closed,
      icon: CheckCircle2,
      color: "var(--success)",
      strong: "var(--success-strong)",
      soft: "var(--success-soft)",
    },
    {
      label: "Today's chats",
      value: chatStats.today,
      icon: CalendarDays,
      color: "var(--teal-strong)",
      strong: "var(--teal)",
      soft: "var(--teal-soft)",
    },
  ];

  return (
    <div>
      <div
        className="relative mb-6 overflow-hidden rounded-2xl border p-5"
        style={{
          borderColor: "var(--border)",
          background: "linear-gradient(135deg, var(--orange-soft) 0%, var(--surface) 55%)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <div
          className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full opacity-50 blur-3xl"
          style={{ background: "var(--orange-soft)" }}
        />
        <div className="relative border-l-4 pl-3" style={{ borderColor: "var(--orange)" }}>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: "var(--text)" }}>
            Manager Dashboard
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: "var(--text-muted)" }}>
            Track the proposals you have sent out for review.
          </p>
        </div>
      </div>

      {loadState === "error" && <LoadErrorBanner onRetry={retry} />}

      <CostSavingNote accent="var(--orange)" />

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-3">
        {cards.map((s) => (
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

      <div className="mb-3 flex items-center gap-2.5">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
          style={{ background: "linear-gradient(135deg, var(--teal-strong), var(--teal))", boxShadow: "var(--shadow-sm)" }}
        >
          <MessagesSquare size={16} />
        </div>
        <h2 className="text-[15px] font-semibold tracking-tight" style={{ color: "var(--text)" }}>
          Chats
        </h2>
      </div>
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {chatCards.map((s) => (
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
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
              style={{ background: "linear-gradient(135deg, var(--orange), var(--orange-strong))", boxShadow: "var(--shadow-sm)" }}
            >
              <Activity size={16} />
            </div>
            <h2 className="text-[15px] font-semibold tracking-tight" style={{ color: "var(--text)" }}>
              Recent activity
            </h2>
          </div>
          <Link
            href="/manager/proposals"
            className="flex items-center gap-1 text-xs font-medium"
            style={{ color: "var(--orange)" }}
          >
            View all proposals <ArrowRight size={13} />
          </Link>
        </div>

        {activity.length === 0 ? (
          <p className="py-6 text-center text-sm" style={{ color: "var(--text-faint)" }}>
            No activity yet.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {activity.map((a) => (
              <div key={a.id} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" style={{ color: "var(--text)" }}>
                    {a.proposal_title}
                  </p>
                  <p className="truncate text-xs" style={{ color: "var(--text-faint)" }}>
                    {a.action_display} {a.actor_username ? `by ${a.actor_username}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[11px]" style={{ color: "var(--text-faint)" }}>
                  {formatTime(a.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
