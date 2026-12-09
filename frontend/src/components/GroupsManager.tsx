"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Copy, Loader2, MessagesSquare, Plus, RefreshCw, Send, Trash2, Users } from "lucide-react";
import { api } from "@/lib/api";
import { ChatComposerInput } from "@/components/ui/ChatComposerInput";
import { DateDivider } from "@/components/ui/DateDivider";
import { DeliveryIcon } from "@/components/ui/DeliveryIcon";
import { MessageContent } from "@/components/ui/MessageContent";
import { dayLabel, formatTime } from "@/lib/format";
import { useGroupAttachmentUpload } from "@/lib/useGroupAttachmentUpload";
import type { GroupMessage, WhatsAppGroup } from "@/types/admin";

function groupFeed(messages: GroupMessage[]) {
  const items: ({ kind: "divider"; label: string } | { kind: "message"; message: GroupMessage })[] = [];
  let lastLabel = "";
  for (const message of messages) {
    const label = dayLabel(message.sent_at);
    if (label !== lastLabel) {
      items.push({ kind: "divider", label });
      lastLabel = label;
    }
    items.push({ kind: "message", message });
  }
  return items;
}

export function GroupsManager({
  accent = "var(--whatsapp-strong)",
  accentSoft = "var(--whatsapp-soft)",
}: {
  accent?: string;
  accentSoft?: string;
}) {
  const [groups, setGroups] = useState<WhatsAppGroup[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [showNewForm, setShowNewForm] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const activeGroup = useMemo(() => groups.find((g) => g.id === activeId) ?? null, [groups, activeId]);
  const feed = useMemo(() => groupFeed(messages), [messages]);

  const loadGroups = useCallback(() => {
    api
      .get<WhatsAppGroup[]>("/whatsapp-groups/")
      .then((res) => setGroups(res.data))
      .finally(() => setGroupsLoading(false));
  }, []);

  const loadMessages = useCallback((id: number) => {
    api.get<GroupMessage[]>(`/whatsapp-groups/${id}/messages/`).then((res) => setMessages(res.data));
  }, []);

  const { attaching, upload } = useGroupAttachmentUpload(activeId, () => activeId && loadMessages(activeId));

  useEffect(() => {
    loadGroups();
    const t = setInterval(loadGroups, 10000);
    return () => clearInterval(t);
  }, [loadGroups]);

  useEffect(() => {
    if (activeId === null) return;
    loadMessages(activeId);
    const t = setInterval(() => loadMessages(activeId), 5000);
    return () => clearInterval(t);
  }, [activeId, loadMessages]);

  async function createGroup(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim()) return;
    setCreating(true);
    try {
      const res = await api.post<WhatsAppGroup>("/whatsapp-groups/", {
        subject: subject.trim(),
        description: description.trim(),
      });
      setGroups((prev) => [res.data, ...prev]);
      setActiveId(res.data.id);
      setSubject("");
      setDescription("");
      setShowNewForm(false);
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined;
      alert(detail || "Could not create this group.");
    } finally {
      setCreating(false);
    }
  }

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setSending(true);
    try {
      await api.post(`/whatsapp-groups/${activeId}/send-message/`, { body: draft });
      setDraft("");
      loadMessages(activeId);
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined;
      alert(detail || "Could not send this message.");
    } finally {
      setSending(false);
    }
  }

  async function resetInviteLink(id: number) {
    try {
      const res = await api.post<WhatsAppGroup>(`/whatsapp-groups/${id}/reset-invite-link/`);
      setGroups((prev) => prev.map((g) => (g.id === id ? res.data : g)));
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined;
      alert(detail || "Could not reset the invite link.");
    }
  }

  async function deleteGroup(id: number) {
    if (!window.confirm("Delete this WhatsApp group? This removes everyone from it and cannot be undone.")) return;
    await api.delete(`/whatsapp-groups/${id}/`);
    setGroups((prev) => prev.filter((g) => g.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
  }

  function copyInviteLink(link: string) {
    navigator.clipboard.writeText(link);
  }

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="mb-1 text-xl font-semibold" style={{ color: "var(--text)" }}>
            WhatsApp Groups
          </h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Max 8 members per group, joined only via invite link — WhatsApp doesn&apos;t allow adding people directly.
          </p>
        </div>
        <button
          onClick={() => setShowNewForm((prev) => !prev)}
          className="flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
          style={{ background: accent }}
        >
          <Plus size={16} />
          New group
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={createGroup}
          className="mb-6 flex flex-col gap-3 rounded-2xl border p-4"
          style={{ background: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow-md)" }}
        >
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Group name (e.g. VIP Client Support)"
            maxLength={128}
            required
            className="rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ background: "var(--surface-2)", borderColor: "var(--border)", color: "var(--text)" }}
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            maxLength={2048}
            rows={2}
            className="resize-none rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ background: "var(--surface-2)", borderColor: "var(--border)", color: "var(--text)" }}
          />
          <button
            type="submit"
            disabled={creating || !subject.trim()}
            className="flex items-center justify-center gap-1.5 self-start rounded-full px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ background: accent }}
          >
            {creating ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            Create on WhatsApp
          </button>
        </form>
      )}

      <div
        className="flex overflow-hidden rounded-2xl border"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-md)",
          height: "calc(100vh - 340px)",
          minHeight: 380,
        }}
      >
        <div className="flex w-80 shrink-0 flex-col overflow-y-auto border-r" style={{ borderColor: "var(--border)" }}>
          {groupsLoading && (
            <p className="px-4 py-8 text-center text-sm" style={{ color: "var(--text-faint)" }}>
              Loading groups…
            </p>
          )}
          {!groupsLoading && groups.length === 0 && (
            <p className="px-4 py-8 text-center text-sm" style={{ color: "var(--text-faint)" }}>
              No groups yet — create one above.
            </p>
          )}
          {groups.map((group) => (
            <button
              key={group.id}
              onClick={() => setActiveId(group.id)}
              className="relative flex w-full flex-col gap-1 border-b px-4 py-3 text-left transition-colors hover:bg-[var(--surface-2)]"
              style={{ borderColor: "var(--border)", background: activeId === group.id ? accentSoft : "transparent" }}
            >
              {activeId === group.id && (
                <span className="absolute inset-y-1 left-0 w-1 rounded-r-full" style={{ background: accent }} />
              )}
              <div className="flex items-center gap-2">
                <MessagesSquare size={14} style={{ color: accent }} />
                <span className="truncate text-sm font-medium" style={{ color: "var(--text)" }}>
                  {group.subject}
                </span>
              </div>
              <span className="truncate text-xs" style={{ color: "var(--text-faint)" }}>
                {group.whatsapp_number_name}
                {!group.wa_group_id && " · setting up…"}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-col">
          {!activeGroup ? (
            <div className="flex flex-1 items-center justify-center text-sm" style={{ color: "var(--text-faint)" }}>
              Select a group to view it.
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3 border-b px-5 py-3.5" style={{ borderColor: "var(--border)" }}>
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                  style={{ background: accentSoft }}
                >
                  <MessagesSquare size={16} style={{ color: accent }} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold" style={{ color: "var(--text)" }}>
                    {activeGroup.subject}
                  </p>
                  <p className="truncate text-xs" style={{ color: "var(--text-faint)" }}>
                    {activeGroup.description || "No description"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {activeGroup.invite_link && (
                    <button
                      onClick={() => copyInviteLink(activeGroup.invite_link)}
                      title="Copy invite link"
                      className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:opacity-70"
                      style={{ color: accent }}
                    >
                      <Copy size={15} />
                    </button>
                  )}
                  <button
                    onClick={() => resetInviteLink(activeGroup.id)}
                    title="Reset invite link"
                    className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:opacity-70"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <RefreshCw size={15} />
                  </button>
                  <button
                    onClick={() => deleteGroup(activeGroup.id)}
                    title="Delete group"
                    className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:opacity-70"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {activeGroup.invite_link && (
                <div
                  className="flex items-center gap-2 border-b px-5 py-2 text-xs"
                  style={{ borderColor: "var(--border)", color: "var(--text-faint)" }}
                >
                  <Users size={12} />
                  <span className="truncate">{activeGroup.invite_link}</span>
                </div>
              )}

              <div className="flex-1 space-y-1.5 overflow-y-auto px-5 py-3" style={{ background: "var(--bg)" }}>
                {feed.length === 0 && (
                  <p className="text-center text-sm" style={{ color: "var(--text-faint)" }}>
                    No messages yet.
                  </p>
                )}
                {feed.map((item) =>
                  item.kind === "divider" ? (
                    <DateDivider key={`divider-${item.label}`} label={item.label} />
                  ) : (
                    <div key={item.message.id} className="flex justify-end">
                      <div
                        className="max-w-sm rounded-2xl px-3.5 py-2.5 text-sm text-white"
                        style={{ background: accent }}
                      >
                        <MessageContent body={item.message.body} mediaUrl={item.message.media_url} />
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-80">
                          {item.message.sender_username && <span>{item.message.sender_username} ·</span>}
                          {formatTime(item.message.sent_at)}
                          <DeliveryIcon status={item.message.delivery_status} />
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>

              <form onSubmit={sendMessage} className="flex gap-2 border-t px-4 py-3" style={{ borderColor: "var(--border)" }}>
                <ChatComposerInput
                  value={draft}
                  onChange={setDraft}
                  placeholder="Message this group…"
                  focusColor={accent}
                  onAttach={upload}
                  attaching={attaching}
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                  style={{ background: accent }}
                >
                  <Send size={16} />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
