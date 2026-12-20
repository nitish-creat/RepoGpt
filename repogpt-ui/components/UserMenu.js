"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function getInitials(user) {
  const source =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.user_name ||
    user?.email ||
    "RG";
  return source.slice(0, 2).toUpperCase();
}

export function useAuthUser() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let subscription = null;

    try {
      const supabase = createClient();
      supabase.auth
        .getUser()
        .then(({ data }) => {
          if (active) {
            setUser(data?.user ?? null);
            setLoading(false);
          }
        })
        .catch(() => {
          if (active) setLoading(false);
        });

      const { data: listener } = supabase.auth.onAuthStateChange(
        (_event, session) => {
          if (active) {
            setUser(session?.user ?? null);
            setLoading(false);
          }
        }
      );
      subscription = listener?.subscription ?? null;
    } catch {
      if (active) setLoading(false);
    }

    return () => {
      active = false;
      subscription?.unsubscribe?.();
    };
  }, []);

  return { user, loading };
}

export default function UserMenu({ variant = "header" }) {
  const router = useRouter();
  const { user, loading } = useAuthUser();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [imgError, setImgError] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEscape(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Proceed to redirect even if signOut fails offline
    }
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  const avatarUrl = !imgError ? user?.user_metadata?.avatar_url : null;
  const displayName =
    user?.user_metadata?.user_name ||
    user?.user_metadata?.full_name ||
    user?.email ||
    (loading ? "Loading…" : "Account");
  const email = user?.email || "";
  const initials = getInitials(user);

  const avatarEl = avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatarUrl}
      alt={displayName}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className="w-8 h-8 rounded-full object-cover border border-white/20 shrink-0"
    />
  ) : (
    <div
      className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/80 to-secondary/80 border border-white/20 flex items-center justify-center text-xs font-mono font-bold text-[#0a0e1a] shrink-0"
      aria-hidden="true"
    >
      {initials}
    </div>
  );

  if (variant === "sidebar") {
    return (
      <div className="pt-2 mt-2 border-t border-white/10 flex items-center gap-2.5 px-sm py-2">
        {avatarEl}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-on-surface truncate">
            {displayName}
          </p>
          {email && email !== displayName && (
            <p className="text-xs text-on-surface-variant truncate">{email}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          aria-label="Sign out"
          title="Sign out"
          className="p-2 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors shrink-0 disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <LogOut size={16} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {avatarEl}
        <span className="hidden sm:inline text-sm text-[#dfe2f3] max-w-[180px] truncate">
          {email || displayName}
        </span>
        <ChevronDown
          size={15}
          className={`text-[#cbc3d7] transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 rounded-xl border border-white/10 bg-[#171b28]/95 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.55)] py-2 z-50"
        >
          <div className="px-4 py-2.5 border-b border-white/10">
            <p className="text-sm font-medium text-white truncate">
              {displayName}
            </p>
            {email && (
              <p className="text-xs text-[#cbc3d7] truncate mt-0.5">{email}</p>
            )}
          </div>
          <div className="pt-1 px-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              disabled={signingOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-error hover:bg-error/10 transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <LogOut size={16} aria-hidden="true" />
              <span>{signingOut ? "Signing out…" : "Sign out"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
