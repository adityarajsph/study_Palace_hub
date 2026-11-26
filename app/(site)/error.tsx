"use client";

import Link from "next/link";

/**
 * Public-site error boundary (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md).
 * Shown when a page fails on the server, e.g. a database read throws PublicDataUnavailableError
 * (lib/cms/public-data.ts). The response keeps its 500 status (never cached or indexed as content); the Navbar and
 * Footer of app/(site)/layout.tsx stay visible. The reference is the error digest, which matches the server log line.
 */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <section role="alert" className="flex min-h-[60vh] items-center justify-center bg-slate-50 px-4 py-16">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">This page could not be loaded</h1>
        <p className="mt-3 text-slate-600">Something went wrong on our side. Please try again in a moment.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => retry()} className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">Try again</button>
          <Link href="/" className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">Go to homepage</Link>
        </div>
        {digest && <p className="mt-6 text-xs text-slate-400">Reference: {digest}</p>}
      </div>
    </section>
  );
}
