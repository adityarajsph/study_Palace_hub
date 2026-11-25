/**
 * Which call-to-action brought the visitor to a form (browser only, sessionStorage). Recorded by
 * LeadSourceTracker when an enquiry link is clicked, read by useLeadSubmit on the form's page.
 * Holds only a button label and page paths — no personal data.
 */
const KEY = "sph-lead-cta";
const MAX_AGE_MS = 60 * 60 * 1000;

export type LeadCta = { label: string; page: string; target: string; at: number };

export function writeLeadCta(cta: Omit<LeadCta, "at">) {
  try { window.sessionStorage.setItem(KEY, JSON.stringify({ ...cta, at: Date.now() })); } catch { /* storage unavailable: source stays the form page */ }
}

/** The CTA that led to `pathname` within the last hour, or null. */
export function readLeadCta(pathname: string): { label: string; page: string } | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as LeadCta | null;
    if (!value || typeof value.label !== "string" || typeof value.page !== "string" || value.target !== pathname || Date.now() - value.at > MAX_AGE_MS) return null;
    return { label: value.label.slice(0, 120), page: value.page.slice(0, 500) };
  } catch {
    return null;
  }
}
