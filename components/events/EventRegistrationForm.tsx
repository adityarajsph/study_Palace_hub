"use client";

import { useState, type FormEvent } from "react";

type Settings = { heading: string; description: string; buttonLabel: string; requireCourseInterest: boolean; requireMessage: boolean; successMessage: string; privacyNote: string };
const field = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

/**
 * Public registration form of one event. Posts to /api/events/<slug>/register (server validation, consent, rate
 * limit, idempotency). The idempotency key is created once per form, so a double click creates one registration.
 */
export default function EventRegistrationForm({ slug, settings, preview = false }: { slug: string; settings: Settings; preview?: boolean }) {
  const [key] = useState(() => globalThis.crypto.randomUUID());
  const [state, setState] = useState<{ status: "idle" | "sending" | "done" | "error"; message: string; errors: Record<string, string> }>({ status: "idle", message: "", errors: {} });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview || state.status === "sending") return;
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    setState({ status: "sending", message: "", errors: {} });
    try {
      const response = await fetch(`/api/events/${encodeURIComponent(slug)}/register`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, consent: payload.consent === "on", idempotencyKey: key }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) { setState({ status: "error", message: data?.error?.message ?? "Registration failed. Please try again.", errors: data?.error?.fieldErrors ?? {} }); return; }
      setState({ status: "done", message: settings.successMessage || `Thank you. Your reference is ${data?.data?.reference ?? ""}. Our team will contact you.`, errors: {} });
    } catch {
      setState({ status: "error", message: "Network error. Please check your connection and try again.", errors: {} });
    }
  }

  if (state.status === "done") return <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm leading-6 text-emerald-900">{state.message}</div>;
  return <form onSubmit={submit} noValidate className="space-y-4" aria-label={settings.heading}>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-semibold text-slate-700">Full name *<input name="fullName" required autoComplete="name" className={field} />{state.errors.fullName && <span className="mt-1 block text-xs text-rose-700">{state.errors.fullName}</span>}</label>
      <label className="block text-sm font-semibold text-slate-700">Email *<input name="email" type="email" required autoComplete="email" className={field} />{state.errors.email && <span className="mt-1 block text-xs text-rose-700">{state.errors.email}</span>}</label>
      <label className="block text-sm font-semibold text-slate-700">Phone *<input name="phone" type="tel" required autoComplete="tel" className={field} />{state.errors.phone && <span className="mt-1 block text-xs text-rose-700">{state.errors.phone}</span>}</label>
      <label className="block text-sm font-semibold text-slate-700">City<input name="city" autoComplete="address-level2" className={field} /></label>
      <label className="block text-sm font-semibold text-slate-700 sm:col-span-2">Course of interest{settings.requireCourseInterest ? " *" : ""}<input name="courseInterest" required={settings.requireCourseInterest} className={field} />{state.errors.courseInterest && <span className="mt-1 block text-xs text-rose-700">{state.errors.courseInterest}</span>}</label>
      <label className="block text-sm font-semibold text-slate-700 sm:col-span-2">Message{settings.requireMessage ? " *" : ""}<textarea name="message" rows={3} required={settings.requireMessage} className={field} />{state.errors.message && <span className="mt-1 block text-xs text-rose-700">{state.errors.message}</span>}</label>
    </div>
    {/* Honeypot: hidden from people and screen readers; bots that fill it are ignored. */}
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    <label className="flex items-start gap-3 text-xs leading-5 text-slate-600"><input name="consent" type="checkbox" required className="mt-1 size-4 accent-emerald-700" /><span>{settings.privacyNote || "I agree that Study Palace Hub may contact me about this event and my enquiry."} *</span></label>
    {state.errors.consent && <p role="alert" className="text-xs text-rose-700">{state.errors.consent}</p>}
    {state.status === "error" && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{state.message}</p>}
    <button type="submit" disabled={preview || state.status === "sending"} className="inline-flex rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{state.status === "sending" ? "Sending…" : settings.buttonLabel}</button>
    {preview && <p className="text-xs text-slate-500">Registration is available on the published page only.</p>}
  </form>;
}
