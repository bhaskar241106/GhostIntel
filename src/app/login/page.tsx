"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { AlertTriangle, ArrowRight, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { isConfigured } = getSupabaseEnv();
  const [mode, setMode] = React.useState<"signin" | "signup">("signin");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const supabase = createClient();
    if (!supabase) {
      setError(
        "Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local."
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        router.push("/dashboard");
        router.refresh();
      } else {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: displayName.trim() || email.split("@")[0],
            },
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        setNotice(
          "Account initialized. If email confirmation is enabled on your Supabase project, verify your inbox before signing in."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg text-text-primary cad-grid-bg flex flex-col justify-between p-4 sm:p-8">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            className="text-text-primary"
            aria-hidden="true"
          >
            <path
              d="M12 2.5C7.85786 2.5 4.5 5.85786 4.5 10V19.5L7.5 17.5L10 19.5L12 17.5L14 19.5L16.5 17.5L19.5 19.5V10C19.5 5.85786 16.1421 2.5 12 2.5Z"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle cx="12" cy="9.5" r="1.75" fill="var(--accent-telemetry)" />
          </svg>
          <div>
            <div className="font-display text-sm font-semibold tracking-[0.14em]">
              GHOST INTEL
            </div>
            <div className="cad-label">SYS.00 // OPERATOR AUTHENTICATION</div>
          </div>
        </div>
        <ThemeToggle />
      </div>

      <div className="max-w-md w-full mx-auto my-8 border border-border bg-surface p-6 sm:p-8">
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div>
            <div className="cad-label">ACCESS CONTROL</div>
            <h1 className="font-display text-xl font-semibold mt-1 tracking-tight">
              {mode === "signin" ? "Authenticate Operator" : "Initialize Operator"}
            </h1>
          </div>
          <ShieldCheck className="w-5 h-5 text-telemetry" />
        </div>

        {!isConfigured && (
          <div className="mt-4 border border-unknown bg-unknown/10 p-3 text-xs text-text-primary flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-unknown shrink-0 mt-0.5" />
            <div>
              <div className="font-mono font-medium uppercase tracking-wider text-[11px]">
                Supabase Not Configured
              </div>
              <p className="text-text-secondary mt-1 leading-relaxed">
                Configure <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
                <code className="font-mono">.env.local</code> to enable persistent
                multi-device authentication and telemetry storage.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === "signup" && (
            <div>
              <label htmlFor="displayName" className="cad-label block mb-1.5">
                OPERATOR CALLSIGN
              </label>
              <input
                id="displayName"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="RECON-01"
                className="w-full h-11 px-3 bg-bg border border-border text-sm font-mono text-text-primary focus:outline-none focus:border-telemetry"
              />
            </div>
          )}

          <div>
            <label htmlFor="email" className="cad-label block mb-1.5">
              OPERATOR EMAIL
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@domain.org"
              className="w-full h-11 px-3 bg-bg border border-border text-sm font-mono text-text-primary focus:outline-none focus:border-telemetry"
            />
          </div>

          <div>
            <label htmlFor="password" className="cad-label block mb-1.5">
              PASSPHRASE
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full h-11 px-3 bg-bg border border-border text-sm font-mono text-text-primary focus:outline-none focus:border-telemetry"
            />
          </div>

          {error && (
            <div className="border border-exposure bg-exposure/10 p-3 text-xs font-mono text-exposure">
              {error}
            </div>
          )}

          {notice && (
            <div className="border border-protected bg-protected/10 p-3 text-xs font-mono text-protected">
              {notice}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-telemetry text-white font-mono text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <span>
              {loading
                ? "VERIFYING..."
                : mode === "signin"
                ? "ENTER WORKSTATION"
                : "CREATE WORKSPACE"}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-border flex items-center justify-between text-xs">
          <span className="text-text-secondary">
            {mode === "signin" ? "No operator account?" : "Already registered?"}
          </span>
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError(null);
              setNotice(null);
            }}
            className="font-mono text-telemetry hover:underline uppercase tracking-wider"
          >
            {mode === "signin" ? "Initialize" : "Sign In"}
          </button>
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-text-muted">
        <span>GHOST INTEL // GEOSPATIAL WI-FI INTELLIGENCE</span>
        <span>CANONICAL SOURCE: SUPABASE POSTGRESQL + RLS</span>
      </div>
    </div>
  );
}
