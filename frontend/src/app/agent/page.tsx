"use client";

import { useCallback, useEffect, useMemo, useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { isAxiosError } from "axios";
import { LogOut, MessageCircle, Send } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { Logo } from "@/components/ui/Logo";
import { DeliveryIcon } from "@/components/ui/DeliveryIcon";
import { CopyGuard } from "@/components/CopyGuard";
import { NewContactForm } from "@/components/NewContactForm";
import { formatTime } from "@/lib/format";
import { MessageContent } from "@/components/ui/MessageContent";
import { JumpToLatestButton } from "@/components/ui/JumpToLatestButton";
import { ChatListControls, type ChatTab } from "@/components/ui/ChatListControls";
import { ChatListItem } from "@/components/ui/ChatListItem";
import { ChatListSkeleton } from "@/components/ui/ChatListSkeleton";
import { DateDivider } from "@/components/ui/DateDivider";
import { ChatHeaderTags } from "@/components/ui/ChatHeaderTags";
import { ChatComposerInput } from "@/components/ui/ChatComposerInput";
import { useAutoScroll } from "@/lib/useAutoScroll";
import { useAttachmentUpload } from "@/lib/useAttachmentUpload";
import { groupMessagesByDay } from "@/lib/groupMessagesByDay";
import type { ChatDetail, ChatRow as ChatSummary } from "@/types/admin";
import type { ChatStats } from "@/types/companies";

const EMPTY_CHAT_STATS: ChatStats = { total: 0, active: 0, closed: 0, today: 0, new_today: 0 };

export default function AgentPage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [activeChat, setActiveChat] = useState<ChatDetail | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<ChatTab>("all");
  const [chatStats, setChatStats] = useState<ChatStats>(EMPTY_CHAT_STATS);
  const { containerRef, showJump, scrollToBottom, onScroll } = useAutoScroll(
    activeChat?.messages.length ?? 0,
    activeId
  );

  useEffect(() => {
    if (!loading && !user) router.push("/login");
  }, [loading, user, router]);

  const loadChats = useCallback(() => {
    api
      .get<ChatSummary[]>("/chats/")
      .then((res) => setChats(res.data))
      .finally(() => setChatsLoading(false));
    api.get<ChatStats>("/chats/stats/").then((res) => setChatStats(res.data));
  }, []);

  const loadActive = useCallback((id: number) => {
    api.get<ChatDetail>(`/chats/${id}/`).then((res) => setActiveChat(res.data));
  }, []);

  const { attaching, upload } = useAttachmentUpload(activeId, () => activeId && loadActive(activeId));

  useEffect(() => {
    if (!user) return;
    loadChats();
    const t = setInterval(loadChats, 5000);
    return () => clearInterval(t);
  }, [user, loadChats]);

  useEffect(() => {
    if (activeId === null) return;
    loadActive(activeId);
    const t = setInterval(() => loadActive(activeId), 4000);
    return () => clearInterval(t);
  }, [activeId, loadActive]);

  const counts = useMemo(
    () => ({
      all: chats.length,
      assigned: chats.filter((c) => c.assigned_user).length,
      unassigned: chats.filter((c) => !c.assigned_user).length,
    }),
    [chats]
  );

  const filteredChats = useMemo(() => {
    let list = chats;
    if (tab === "assigned") list = list.filter((c) => c.assigned_user);
    if (tab === "unassigned") list = list.filter((c) => !c.assigned_user);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          (c.lead.name || "").toLowerCase().includes(q) ||
          c.lead.phone_number.toLowerCase().includes(q) ||
          (c.last_message_body || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [chats, tab, search]);

  const messageFeed = useMemo(() => groupMessagesByDay(activeChat?.messages ?? []), [activeChat?.messages]);

  async function sendReply(e: SubmitEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setSending(true);
    try {
      await api.post("/messages/", { chat: activeId, body: draft });
      setDraft("");
      loadActive(activeId);
      loadChats();
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined;
      alert(detail || "Could not send this message.");
      setActiveId(null);
      setActiveChat(null);
      loadChats();
    } finally {
      setSending(false);
    }
  }

  if (loading || !user) return null;

  return (
    <div className="flex h-screen" style={{ background: "var(--bg)" }}>
      <CopyGuard />
      <aside
        className="flex w-80 shrink-0 flex-col border-r"
        style={{ borderColor: "var(--border)", background: "var(--surface)" }}
      >
        <div className="flex items-center justify-between border-b px-4 py-4" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center gap-2.5">
            <Logo size={28} />
            <div>
              <p className="text-sm font-semibold leading-tight" style={{ color: "var(--text)" }}>
                {user.username}
              </p>
              <p
                className="font-mono text-[10px] font-medium uppercase leading-tight tracking-[0.12em]"
                style={{ color: "var(--teal)" }}
              >
                agent
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:opacity-70"
            style={{ color: "var(--text-faint)" }}
            title="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>

        <ChatListControls
          search={search}
          onSearchChange={setSearch}
          tab={tab}
          onTabChange={setTab}
          counts={counts}
          accent="var(--teal-strong)"
          accentStrong="var(--teal)"
        />

        <p className="px-4 pb-1 pt-2 text-[11px]" style={{ color: "var(--text-faint)" }}>
          {chatStats.new_today} new chat{chatStats.new_today === 1 ? "" : "s"} today
        </p>
        <p className="px-4 pb-2 text-[11px] leading-snug" style={{ color: "var(--text-faint)" }}>
          Tip: give new contacts <span className="font-semibold" style={{ color: "var(--text-muted)" }}>+971 56 538 4322</span> to
          message first — replies within 24h of their message are free.
        </p>

        <NewContactForm
          onCreated={(chat) => {
            setChats((prev) => [chat, ...prev.filter((c) => c.id !== chat.id)]);
            setActiveId(chat.id);
          }}
        />

        <div className="flex-1 overflow-y-auto">
          {chatsLoading ? (
            <ChatListSkeleton />
          ) : filteredChats.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm" style={{ color: "var(--text-faint)" }}>
              {chats.length === 0 ? "No chats yet." : "No chats match this filter."}
            </p>
          ) : null}
          {!chatsLoading && filteredChats.map((chat) => (
            <ChatListItem
              key={chat.id}
              chat={chat}
              isActive={activeId === chat.id}
              onClick={() => setActiveId(chat.id)}
              accent="var(--teal-strong)"
              activeBg="var(--teal-soft)"
              secondaryLine={chat.assigned_user ? undefined : "Unclaimed — reply to take it"}
            />
          ))}
        </div>
      </aside>

      <main className="flex flex-1 flex-col">
        {!activeChat ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <Logo size={40} />
            <p className="text-sm" style={{ color: "var(--text-faint)" }}>
              Select a chat to view the conversation.
            </p>
          </div>
        ) : (
          <>
            <div
              className="flex items-start gap-3 border-b px-6 py-3.5"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              <div className="relative shrink-0">
                <Avatar name={activeChat.lead.name || activeChat.lead.phone_number} size={38} />
                <span
                  className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2"
                  style={{ background: "var(--teal-strong)", borderColor: "var(--surface)" }}
                  title="WhatsApp"
                >
                  <MessageCircle size={9} color="white" strokeWidth={2.5} />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold" style={{ color: "var(--text)" }}>
                  {activeChat.lead.name || activeChat.lead.phone_number}
                </p>
                <p className="truncate text-xs" style={{ color: "var(--text-faint)" }}>
                  {activeChat.lead.phone_number}
                </p>
                <ChatHeaderTags status={activeChat.status} tags={activeChat.lead.tags} />
              </div>
            </div>

            <div className="relative flex-1 overflow-hidden">
              <div
                ref={containerRef}
                onScroll={onScroll}
                className="h-full space-y-1.5 overflow-y-auto px-6 py-3"
                style={{ background: "var(--bg)" }}
              >
                {messageFeed.length === 0 && (
                  <p className="text-center text-sm" style={{ color: "var(--text-faint)" }}>
                    No messages yet.
                  </p>
                )}
                {messageFeed.map((item) =>
                  item.kind === "divider" ? (
                    <DateDivider key={`divider-${item.label}`} label={item.label} />
                  ) : (
                    <div
                      key={item.message.id}
                      className={`flex items-end gap-1.5 ${item.message.direction === "out" ? "justify-end" : "justify-start"}`}
                    >
                      {item.message.direction === "in" && (
                        <Avatar name={activeChat.lead.name || activeChat.lead.phone_number} size={26} />
                      )}
                      <div
                        className="max-w-sm rounded-2xl px-3.5 py-2.5 text-sm"
                        style={
                          item.message.direction === "out"
                            ? { background: "var(--teal-strong)", color: "white" }
                            : { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-md)" }
                        }
                      >
                        <MessageContent body={item.message.body} mediaUrl={item.message.media_url} />
                        <div
                          className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-80"
                          style={item.message.direction === "in" ? { color: "var(--text-faint)" } : undefined}
                        >
                          {formatTime(item.message.sent_at)}
                          {item.message.direction === "out" && <DeliveryIcon status={item.message.delivery_status} />}
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>
              {showJump && <JumpToLatestButton onClick={() => scrollToBottom(true)} accent="var(--teal-strong)" />}
            </div>

            <form
              onSubmit={sendReply}
              className="flex gap-2 border-t px-4 py-3.5"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              <ChatComposerInput
                value={draft}
                onChange={setDraft}
                placeholder="Type a reply…"
                onAttach={upload}
                attaching={attaching}
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                style={{ background: "var(--teal-strong)" }}
              >
                <Send size={16} />
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
