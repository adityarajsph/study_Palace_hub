"use client";

/**
 * Submits a website form as a lead (POST /api/leads). One idempotency key per form fill, so a
 * double click, a retry after a network error or a re-sent request never creates a second lead;
 * the key changes only after a successful submission (`reset`). The call-to-action that brought the
 * visitor here is attached when it is known (components/leads/LeadSourceTracker.tsx).
 */
import { useCallback, useRef, useState } from "react";
import type { LeadFormKey } from "@/lib/leads/forms";
import { readLeadCta } from "@/components/leads/leadCta";

export type LeadSubmitResult = { ok: boolean; reference: string; message: string; fieldErrors: Record<string, string> };

/** The message to show for a failed submission (first field problem, else the general message). */
export const leadErrorText = (result: LeadSubmitResult) => Object.values(result.fieldErrors)[0] ?? result.message;

export function useLeadSubmit(form: LeadFormKey) {
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const key = useRef<string | null>(null);

  const submit = useCallback(async (fields: Record<string, string | boolean>): Promise<LeadSubmitResult> => {
    if (busy.current) return { ok: false, reference: "", message: "Already sending — please wait.", fieldErrors: {} };
    busy.current = true; setSubmitting(true);
    key.current ??= crypto.randomUUID();
    const formPage = `${window.location.pathname}${window.location.search}`.slice(0, 500);
    const cta = readLeadCta(window.location.pathname);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form, idempotencyKey: key.current, formPage, fields, ...(cta ? { ctaLabel: cta.label, ctaPage: cta.page } : {}) }),
      });
      const payload = await response.json().catch(() => null);
      if (response.ok && payload?.data?.reference) {
        key.current = null; // the next form fill is a new enquiry
        return { ok: true, reference: String(payload.data.reference), message: "", fieldErrors: {} };
      }
      const fieldErrors = payload?.error?.fieldErrors && typeof payload.error.fieldErrors === "object" ? payload.error.fieldErrors as Record<string, string> : {};
      return { ok: false, reference: "", message: String(payload?.error?.message ?? "We could not send your details. Please try again."), fieldErrors };
    } catch {
      return { ok: false, reference: "", message: "We could not reach the server. Check your connection and try again.", fieldErrors: {} };
    } finally {
      busy.current = false; setSubmitting(false);
    }
  }, [form]);

  return { submit, submitting };
}
