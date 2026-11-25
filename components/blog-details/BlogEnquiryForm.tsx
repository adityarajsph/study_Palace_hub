"use client";

/**
 * Blog "Enquiry form" block. Submits through the existing Leads pipeline (POST /api/leads via useLeadSubmit,
 * form "free-counselling"): same validation, rate limiting, de-duplication and notifications as every other
 * site form. The article URL is recorded as the lead's source page (formPage). In the editor preview the form
 * is shown but cannot be submitted.
 */
import { useState, type FormEvent } from "react";
import { leadErrorText, useLeadSubmit } from "@/components/leads/useLeadSubmit";

const field = "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

export default function BlogEnquiryForm({ heading, text, buttonText, preview = false }: { heading: string; text: string; buttonText: string; preview?: boolean }) {
  const { submit, submitting } = useLeadSubmit("free-counselling");
  const [values, setValues] = useState({ name: "", phone: "", email: "", message: "" });
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (preview) { setStatus({ ok: false, text: "Preview only: the form sends enquiries on the published article." }); return; }
    const result = await submit(values);
    setStatus(result.ok ? { ok: true, text: `Thank you — your enquiry was received (reference ${result.reference}).` } : { ok: false, text: leadErrorText(result) });
    if (result.ok) setValues({ name: "", phone: "", email: "", message: "" });
  }
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => setValues((old) => ({ ...old, [key]: event.target.value }));
  return <form onSubmit={(event) => void onSubmit(event)} className="grid gap-3 sm:grid-cols-2" aria-label={heading || "Enquiry form"}>
    {heading && <h2 className="text-2xl font-bold text-slate-900 sm:col-span-2">{heading}</h2>}
    {text && <p className="leading-7 text-slate-600 sm:col-span-2">{text}</p>}
    <label className="text-sm font-semibold text-slate-700">Full name<input required value={values.name} onChange={set("name")} autoComplete="name" className={`${field} mt-1`} /></label>
    <label className="text-sm font-semibold text-slate-700">Phone<input required value={values.phone} onChange={set("phone")} autoComplete="tel" inputMode="tel" className={`${field} mt-1`} /></label>
    <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Email<input required type="email" value={values.email} onChange={set("email")} autoComplete="email" className={`${field} mt-1`} /></label>
    <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Message<textarea value={values.message} onChange={set("message")} rows={3} maxLength={2000} className={`${field} mt-1`} /></label>
    <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
      <button type="submit" disabled={submitting} className="rounded-xl bg-emerald-700 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">{submitting ? "Sending…" : buttonText || "Send enquiry"}</button>
      {status && <p role={status.ok ? "status" : "alert"} className={`text-sm ${status.ok ? "text-emerald-800" : "text-rose-700"}`}>{status.text}</p>}
    </div>
  </form>;
}
