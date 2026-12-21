"use client";

import Link from "next/link";

/**
 * Admin-portal error boundary (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md).
 * Without it, a server-render failure in any admin page (for example a database read that throws while the database is
 * unavailable) reaches Next's built-in "This page couldn't load" screen, which replaces the whole document. This keeps
 * the admin layout, says what happened, and offers a retry that re-fetches the page; nothing is hidden: the failure is
 * still logged on the server and the reference shown is the digest of that log line. Unsaved editor input lives in the
 * page that failed and cannot be recovered here, so the message says so plainly.
 */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <section role="alert" className="flex min-h-[60vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">This admin page could not be loaded</h1>
        <p className="mt-3 text-sm text-slate-600">The server could not complete the request, usually because the database was briefly unavailable. Saved content is not affected. Try again in a moment.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => retry()} className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Try again</button>
          <Link href="/admin/dashboard" className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">Go to dashboard</Link>
        </div>
        {digest && <p className="mt-6 text-xs text-slate-400">Reference: {digest}</p>}
      </div>
    </section>
  );
}
