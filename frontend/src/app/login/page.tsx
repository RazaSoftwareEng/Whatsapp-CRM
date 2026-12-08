"use client";

import { Suspense, useState, type SubmitEvent } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, LogIn, MessageCircle, User } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Logo } from "@/components/ui/Logo";
import { PasswordInput } from "@/components/ui/PasswordInput";

const FEATURES = [
  "Every WhatsApp chat, lead and proposal in one dashboard",
  "Role-based access for admins, team leads, managers and agents",
  "Real-time delivery status, voice notes and attachments",
];

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const { login } = useAuth();
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState(() =>
    searchParams.get("expired") ? "Your session expired. Please sign in again." : ""
  );
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(username, password, remember);
    } catch {
      setError("Invalid username or password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen" style={{ background: "var(--bg)" }}>
      {/* Brand panel — desktop only */}
      <div
        className="relative hidden w-1/2 shrink-0 flex-col justify-between overflow-hidden p-12 lg:flex"
        style={{ background: "linear-gradient(135deg, var(--teal), var(--indigo))" }}
      >
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-black/10 blur-3xl" />

        <div className="relative flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <MessageCircle size={20} color="white" strokeWidth={2.2} />
          </div>
          <span className="text-sm font-semibold tracking-wide text-white">WhatsApp CRM</span>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-snug text-white">
            Manage every WhatsApp conversation in one place.
          </h2>
          <p className="mt-3 text-sm text-white/80">
            Built for Al Merak Tax Consultant LLC — chats, leads, proposals and your whole team, together.
          </p>
          <div className="mt-8 flex flex-col gap-3">
            {FEATURES.map((f) => (
              <div key={f} className="flex items-start gap-2.5">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-white/90" />
                <span className="text-sm text-white/90">{f}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-white/60">© {new Date().getFullYear()} Al Merak Tax Consultant LLC</p>
      </div>

      {/* Form panel */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-10">
        <div
          className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full opacity-40 blur-3xl lg:hidden"
          style={{ background: "radial-gradient(circle, var(--teal-soft), transparent 70%)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-40 right-1/3 h-[420px] w-[420px] rounded-full opacity-40 blur-3xl lg:hidden"
          style={{ background: "radial-gradient(circle, var(--indigo-soft), transparent 70%)" }}
        />

        <form
          onSubmit={handleSubmit}
          className="relative w-full max-w-sm rounded-2xl border p-8"
          style={{ background: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow-lg)" }}
        >
          <div className="mb-7 flex flex-col items-center text-center lg:items-start lg:text-left">
            <Logo size={44} />
            <p
              className="mt-4 font-mono text-[11px] font-medium uppercase tracking-[0.18em] lg:hidden"
              style={{ color: "var(--text-faint)" }}
            >
              WhatsApp CRM
            </p>
            <h1 className="mt-1 text-xl font-semibold" style={{ color: "var(--text)" }}>
              Welcome back
            </h1>
            <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
              Sign in to manage your conversations.
            </p>
          </div>

          {error && (
            <p
              className="mb-4 rounded-lg px-3 py-2 text-sm"
              style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
            >
              {error}
            </p>
          )}

          <label className="mb-1.5 block text-xs font-medium" style={{ color: "var(--text-muted)" }}>
            Username
          </label>
          <div className="relative mb-4">
            <User
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: "var(--text-faint)" }}
            />
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your username"
              className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none transition-colors focus:border-[var(--teal)]"
              style={{ background: "var(--surface-2)", borderColor: "var(--border)", color: "var(--text)" }}
              autoComplete="username"
              required
            />
          </div>

          <label className="mb-1.5 block text-xs font-medium" style={{ color: "var(--text-muted)" }}>
            Password
          </label>
          <PasswordInput
            icon
            className="mb-4"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            inputClassName="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none transition-colors focus:border-[var(--teal)]"
            inputStyle={{ background: "var(--surface-2)", borderColor: "var(--border)", color: "var(--text)" }}
            autoComplete="current-password"
            required
          />

          <label className="mb-7 flex cursor-pointer items-center gap-2 text-sm" style={{ color: "var(--text-muted)" }}>
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded accent-current"
              style={{ color: "var(--teal)" }}
            />
            Remember me
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, var(--teal), var(--indigo))", boxShadow: "var(--shadow-md)" }}
          >
            <LogIn size={16} />
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
