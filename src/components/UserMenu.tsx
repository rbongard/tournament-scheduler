"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/** Top-right user dropdown: profile + sign out. */
export function UserMenu({
  name,
  email,
  isAdmin,
  signOutAction,
}: {
  name: string;
  email: string;
  isAdmin: boolean;
  signOutAction: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initial = (name || email).trim().charAt(0).toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm hover:bg-gray-100"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-royal text-xs font-semibold text-white">
          {initial}
        </span>
        <span className="hidden max-w-[10rem] truncate text-gray-700 sm:inline">
          {name || email}
        </span>
        <span className="text-xs text-gray-400">▾</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg"
        >
          <div className="border-b border-gray-100 px-4 py-2">
            <p className="truncate text-sm font-medium text-ink">{name || "—"}</p>
            <p className="truncate text-xs text-gray-500">{email}</p>
          </div>
          <Link
            href="/profile"
            onClick={() => setOpen(false)}
            className="block px-4 py-2 text-sm text-ink hover:bg-gray-50"
            role="menuitem"
          >
            Profile
          </Link>
          <Link
            href="/help"
            onClick={() => setOpen(false)}
            className="block px-4 py-2 text-sm text-ink hover:bg-gray-50"
            role="menuitem"
          >
            Help
          </Link>
          {isAdmin && (
            <Link
              href="/settings"
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm text-ink hover:bg-gray-50"
              role="menuitem"
            >
              Settings
            </Link>
          )}
          <form action={signOutAction} className="border-t border-gray-100">
            <button
              type="submit"
              className="block w-full px-4 py-2 text-left text-sm text-gray-600 hover:bg-gray-50"
              role="menuitem"
            >
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
