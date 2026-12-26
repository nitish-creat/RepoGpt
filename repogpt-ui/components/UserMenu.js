"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, ShieldAlert } from "lucide-react";
import DataPrivacyDialog from "@/components/app/DataPrivacyDialog";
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

    Promise.resolve()
      .then(() => {
        const supabase = createClient();
        const { data: listener } = supabase.auth.onAuthStateChange(
          (_event, session) => {
            if (active) {
              setUser(session?.user ?? null);
              setLoading(false);
            }
          }
        );
        subscription = listener?.subscription ?? null;
        return supabase.auth.getUser();
      })
      .then(({ data }) => {
        if (active) {
          setUser(data?.user ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      subscription?.unsubscribe?.();
    };
  }, []);

  return { user, loading };
}

export async function signOutAccount(router) {
  try {
    const supabase = createClient();
    await supabase.auth.signOut();
  } catch {
    // Proceed to redirect even if signOut fails offline
  }
  router.push("/");
  router.refresh();
}

export default function UserMenu({
  variant = "header",
  onOpenPrivacy = null,
  onDataDeleted = null,
}) {
  const router = useRouter();
  const { user, loading } = useAuthUser();
  const [open, setOpen] = useState(false);
  const [localPrivacyOpen, setLocalPrivacyOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [imgError, setImgError] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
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
    setOpen(false);
    await signOutAccount(router);
  }

  function handleOpenPrivacy() {
    setOpen(false);
    if (onOpenPrivacy) {
      onOpenPrivacy();
    } else {
      setLocalPrivacyOpen(true);
    }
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
      className="w-8 h-8 rounded-full object-cover border border-white/[0.18] shrink-0"
    />
  ) : (
    <div
      className="w-8 h-8 rounded-full bg-[#1C2027] border border-white/[0.18] flex items-center justify-center text-xs font-mono font-semibold text-white shrink-0"
      aria-hidden="true"
    >
      {initials}
    </div>
  );

  if (variant === "sidebar") {
    return (
      <div className="pt-2 mt-2 border-t border-white/[0.10] flex items-center gap-2.5 px-2 py-2">
        {avatarEl}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-[#F4F4F5] truncate">
            {displayName}
          </p>
          {email && email !== displayName && (
            <p className="text-[11px] text-[#A1A1AA] truncate">{email}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          aria-label="Sign out"
          title="Sign out"
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-[#A1A1AA] hover:text-[#F87171] hover:bg-[#F87171]/10 transition-colors shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
        >
          <LogOut size={15} aria-hidden="true" />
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
        className="flex items-center gap-2.5 min-h-[44px] pl-1.5 pr-3 py-1 rounded-full bg-[#15181D] hover:bg-[#1C2027] border border-white/[0.10] hover:border-white/[0.18] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
      >
        {avatarEl}
        <span className="hidden sm:inline text-[13px] text-[#F4F4F5] max-w-[160px] truncate">
          {email || displayName}
        </span>
        <ChevronDown
          size={15}
          className={`text-[#A1A1AA] transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 rounded-[12px] border border-white/[0.14] bg-[#0E1013] shadow-[0_16px_48px_rgba(0,0,0,0.72)] py-1.5 z-50"
        >
          <div className="px-4 py-2.5 border-b border-white/[0.10]">
            <p className="text-[13px] font-medium text-white truncate">
              {displayName}
            </p>
            {email && (
              <p className="text-[12px] text-[#A1A1AA] truncate mt-0.5">{email}</p>
            )}
          </div>
          <div className="pt-1 px-1.5 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={handleOpenPrivacy}
              className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] text-[#F4F4F5] hover:bg-[#15181D] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              <ShieldAlert size={15} className="text-[#60A5FA]" aria-hidden="true" />
              <span>Data &amp; privacy</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              disabled={signingOut}
              className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] text-[#F87171] hover:bg-[#F87171]/10 transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F87171]"
            >
              <LogOut size={15} aria-hidden="true" />
              <span>{signingOut ? "Signing out…" : "Sign out"}</span>
            </button>
          </div>
        </div>
      )}

      {!onOpenPrivacy && (
        <DataPrivacyDialog
          open={localPrivacyOpen}
          onClose={() => setLocalPrivacyOpen(false)}
          onDataDeleted={onDataDeleted}
        />
      )}
    </div>
  );
}
