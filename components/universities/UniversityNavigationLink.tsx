"use client";

import Link, { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import type { ComponentProps } from "react";

type UniversityNavigationLinkProps = ComponentProps<typeof Link>;

function UniversityNavigationPending() {
  const { pending } = useLinkStatus();

  if (!pending || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-auto fixed inset-0 z-[9999] grid place-items-center bg-white"
    >
      <span className="flex items-center gap-3 rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 shadow-sm">
        <span
          aria-hidden="true"
          className="size-5 rounded-full border-2 border-emerald-700/25 border-t-emerald-700 motion-safe:animate-spin motion-reduce:animate-none"
        />
        Opening university page
      </span>
    </div>,
    document.body,
  );
}

/** A normal Next.js link with a page-covering status only while its route is pending. */
export default function UniversityNavigationLink(props: UniversityNavigationLinkProps) {
  return (
    <Link {...props}>
      {props.children}
      <UniversityNavigationPending />
    </Link>
  );
}
