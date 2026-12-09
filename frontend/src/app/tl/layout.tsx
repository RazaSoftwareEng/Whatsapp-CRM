"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  UserPlus,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { CopyGuard } from "@/components/CopyGuard";
import { Logo } from "@/components/ui/Logo";
import { NewChatProvider, useNewChatRequest } from "@/context/NewChatContext";

const NAV_ITEMS = [
  { href: "/tl", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tl/chats", label: "Chats", icon: MessageCircle },
  { href: "/tl/groups", label: "Groups", icon: MessagesSquare },
];

export default function TLLayout({ children }: { children: ReactNode }) {
  return (
    <NewChatProvider>
      <TLLayoutInner>{children}</TLLayoutInner>
    </NewChatProvider>
  );
}

function TLLayoutInner({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { requestNewChat } = useNewChatRequest();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(
    () => typeof window !== "undefined" && localStorage.getItem("tl-sidebar-collapsed") === "1"
  );

  useEffect(() => {
    if (loading) return;
    if (!user) router.push("/login");
    else if (user.role !== "tl") router.push(user.role === "admin" ? "/admin" : "/agent");
  }, [loading, user, router]);

  function toggleDesktopCollapsed() {
    setDesktopCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("tl-sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  if (loading || !user || user.role !== "tl") return null;

  function startNewChat() {
    requestNewChat();
    setSidebarOpen(false);
    if (pathname !== "/tl/chats") router.push("/tl/chats");
  }

  return (
    <div className="flex min-h-screen" style={{ background: "var(--bg)" }}>
      <CopyGuard />
      <div
        className="fixed inset-x-0 top-0 z-30 flex items-center justify-between border-b px-4 py-3 lg:hidden"
        style={{ borderColor: "var(--border)", background: "var(--surface)" }}
      >
        <div className="flex items-center gap-2">
          <Logo size={26} />
          <span className="text-sm font-semibold" style={{ color: "var(--text)" }}>
            WhatsApp CRM
          </span>
        </div>
        <button
          onClick={() => setSidebarOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:opacity-70"
          style={{ color: "var(--text-muted)" }}
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
      </div>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {desktopCollapsed && (
        <button
          onClick={toggleDesktopCollapsed}
          title="Show sidebar"
          className="fixed left-3 top-4 z-30 hidden h-9 w-9 items-center justify-center rounded-lg border transition-colors hover:opacity-80 lg:flex"
          style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text-muted)", boxShadow: "var(--shadow-sm)" }}
        >
          <PanelLeftOpen size={17} />
        </button>
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto border-r px-3 py-4 transition-all duration-200 lg:sticky lg:top-0 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } ${desktopCollapsed ? "lg:w-0 lg:overflow-hidden lg:border-r-0 lg:px-0 lg:opacity-0" : "lg:w-64 lg:opacity-100"}`}
        style={{ borderColor: "var(--border)", background: "var(--surface)" }}
      >
        <div className="mb-6 flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <Logo size={30} />
            <div>
              <p className="text-sm font-semibold leading-tight" style={{ color: "var(--text)" }}>
                WhatsApp CRM
              </p>
              <p
                className="font-mono text-[10px] font-medium uppercase leading-tight tracking-[0.14em]"
                style={{ color: "var(--teal-strong)" }}
              >
                team lead console
              </p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:opacity-70 lg:hidden"
            style={{ color: "var(--text-faint)" }}
            aria-label="Close menu"
          >
            <X size={16} />
          </button>
          <button
            onClick={toggleDesktopCollapsed}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:opacity-70 lg:flex"
            style={{ color: "var(--text-faint)" }}
            title="Hide sidebar"
          >
            <PanelLeftClose size={16} />
          </button>
        </div>

        <button
          onClick={startNewChat}
          className="mb-3 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
          style={{ background: "var(--whatsapp-strong)" }}
        >
          <UserPlus size={15} />
          New chat
        </button>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all"
                style={
                  isActive
                    ? {
                        background: "linear-gradient(135deg, var(--teal-strong), var(--teal))",
                        color: "white",
                        boxShadow: "var(--shadow-sm)",
                      }
                    : { color: "var(--text-muted)" }
                }
              >
                <item.icon size={16} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 rounded-lg px-2 py-2" style={{ borderTop: "1px solid var(--border)" }}>
          <div className="relative shrink-0">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white"
              style={{ background: "linear-gradient(135deg, var(--teal-strong), var(--teal))" }}
            >
              {user.username.slice(0, 1).toUpperCase()}
            </div>
            <span
              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2"
              style={{ background: "var(--success)", borderColor: "var(--surface)" }}
              title="Online"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium" style={{ color: "var(--text)" }}>
              {user.username}
            </p>
            <p className="truncate text-[10px]" style={{ color: "var(--text-faint)" }}>
              Team Lead
            </p>
          </div>
          <button
            onClick={logout}
            className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:opacity-70"
            style={{ color: "var(--text-faint)" }}
            title="Sign out"
          >
            <LogOut size={14} />
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <main className="mx-auto max-w-5xl px-4 py-8 pt-20 sm:px-8 lg:pt-8">{children}</main>
      </div>
    </div>
  );
}
