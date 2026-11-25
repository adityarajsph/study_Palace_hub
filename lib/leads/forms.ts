/**
 * Website lead forms (pure; client- and server-safe). Every enquiry/application form on the public
 * site posts to POST /api/leads with one of these form keys; the server validates the fields with
 * lib/leads/schema.ts and stores a lead (lib/leads/store.ts).
 */
export const LEAD_TYPES = ["contact", "counselling", "application", "partnership", "newsletter"] as const;
export type LeadType = (typeof LEAD_TYPES)[number];
export const LEAD_TYPE_LABELS: Record<LeadType, string> = {
  contact: "Contact enquiry",
  counselling: "Counselling request",
  application: "Application",
  partnership: "Partnership enquiry",
  newsletter: "Newsletter sign-up",
};

export const LEAD_STATUSES = ["new", "contacted", "in_progress", "converted", "closed"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  in_progress: "In Progress",
  converted: "Converted",
  closed: "Closed",
};

export const NOTIFICATION_STATUSES = ["pending", "sending", "sent", "failed", "dead", "not_configured"] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];
export const NOTIFICATION_STATUS_LABELS: Record<NotificationStatus, string> = {
  pending: "Queued",
  sending: "Sending",
  sent: "Sent (accepted by mail server)",
  failed: "Failed — will retry",
  dead: "Failed — retries exhausted",
  not_configured: "Email not configured",
};

/** The forms that exist on the public site (inspected in their components). */
export const LEAD_FORMS = {
  /** Contact Us page — components/about-us/ContactSection.tsx */
  contact: { type: "contact", label: "Contact Us form" },
  /** "Book Free Counselling" card (homepage Expert Counselling, About Us) — components/ui/form.tsx */
  counselling: { type: "counselling", label: "Book Free Counselling form" },
  /** "Free Counselling" / "Submit Application" form on university, country and gallery album pages — components/images/EventContactForm.tsx */
  "free-counselling": { type: "application", label: "Free Counselling application form" },
  /** Event registration: the canonical registration row and this dashboard lead are saved atomically. */
  "event-registration": { type: "application", label: "Event registration form" },
  /** Partner With Us page — components/partner-with-us/PartnerContactSection.tsx */
  partner: { type: "partnership", label: "Partner With Us form" },
  /** Blog article newsletter — components/blog-details/NewsletterCTA.tsx */
  newsletter: { type: "newsletter", label: "Newsletter sign-up" },
} as const satisfies Record<string, { type: LeadType; label: string }>;
export type LeadFormKey = keyof typeof LEAD_FORMS;

export const formatLeadReference = (leadNumber: number) => `SPH-${String(leadNumber).padStart(6, "0")}`;
