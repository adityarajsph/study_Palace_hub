import type { HomeField, HomeLinkKind } from "@/lib/cms/homepage-fields";

/** Editable content of components/career/RecruitmentGrid.tsx (keys match its DEFAULT_CONTENT). */
const NAV: HomeLinkKind[] = ["path", "https", "mailto", "tel"];

export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text" },
  { key: "description", label: "Subheading", kind: "text" },
  {
    key: "jobs",
    label: "Job openings",
    kind: "rows",
    itemLabel: "Opening",
    titleKey: "title",
    maxItems: 60,
    hint: 'Shown 3 per row in this order; phones show the first 3 until "View all" is tapped.',
    fields: [
      // JOB DETAILS
      { key: "title", label: "Job profile/title", kind: "text" },
      { key: "experience", label: "Experience (optional)", kind: "text", hint: "e.g., Fresher, 2-5 years, etc." },
      { key: "location", label: "Location (optional)", kind: "text", hint: "e.g., Delhi, Mumbai, Remote" },
      { key: "employmentType", label: "Employment type (optional)", kind: "select", options: [
        { value: "", label: "Not specified" },
        { value: "Full Time", label: "Full Time" },
        { value: "Part Time", label: "Part Time" },
        { value: "Internship", label: "Internship" },
        { value: "Contract", label: "Contract" }
      ] },
      { key: "workMode", label: "Work mode (optional)", kind: "select", options: [
        { value: "", label: "Not specified" },
        { value: "On-site", label: "On-site" },
        { value: "Hybrid", label: "Hybrid" },
        { value: "Remote", label: "Remote" }
      ] },
      { key: "vacancies", label: "Number of vacancies (optional)", kind: "number", hint: "Leave empty if not applicable" },

      // SALARY (text fields for flexibility)
      { key: "salary_type", label: "Salary type (optional)", kind: "select", options: [
        { value: "", label: "Not specified" },
        { value: "Fixed", label: "Fixed" },
        { value: "Range", label: "Range" },
        { value: "Negotiable", label: "Negotiable" },
        { value: "Not Disclosed", label: "Not Disclosed" }
      ] },
      { key: "salary_min", label: "Salary minimum (optional)", kind: "number", hint: "For Fixed or Range" },
      { key: "salary_max", label: "Salary maximum (optional)", kind: "number", hint: "For Range" },
      { key: "salary_currency", label: "Salary currency (optional)", kind: "text", hint: "e.g., INR, USD, EUR" },
      { key: "salary_period", label: "Salary period (optional)", kind: "text", hint: "e.g., per month, per year" },

      // REQUIREMENTS
      { key: "qualification", label: "Qualification (optional)", kind: "textarea", hint: "e.g., B.Tech in Computer Science" },
      { key: "requirements", label: "Job requirements (optional)", kind: "strings", itemLabel: "Requirement", hint: "Each line is one requirement point." },
      { key: "responsibilities", label: "Job responsibilities (optional)", kind: "strings", itemLabel: "Responsibility", hint: "Each line is one responsibility point." },

      // HIRING & APPLICATION
      { key: "joiningWithin", label: "Joining within (optional)", kind: "text", hint: "e.g., Immediate, Within 15 days" },
      { key: "postingDate", label: "Posting date (optional, YYYY-MM-DD)", kind: "text", hint: "ISO date format. Defaults to today for new openings." },
      { key: "applicationDeadline", label: "Application deadline (optional, YYYY-MM-DD)", kind: "text", hint: "ISO date format. Empty = no deadline." },
      { key: "hiringStatus", label: "Hiring status (optional)", kind: "select", options: [
        { value: "", label: "Not specified" },
        { value: "Hiring", label: "Hiring" },
        { value: "Closed", label: "Closed" }
      ], hint: "Closed positions do not accept applications" },
      { key: "applyHref", label: "Apply button link (this opening)", kind: "url", allow: NAV, hint: "e.g mailto:hr@... or an application form. Empty = the shared apply link below." },
      { key: "archived", label: "Archived (hidden from visitors)", kind: "boolean" },

      // Legacy fields for backward compatibility
      { key: "subRole", label: "Role line (legacy, optional)", kind: "text", hint: "Kept for backward compatibility." },
      { key: "body", label: "Description (legacy, optional)", kind: "textarea", hint: "Kept for backward compatibility. Use Requirements above if possible." },
    ],
  },
  { key: "applyLabel", label: "Apply button text", kind: "text", hint: "Same on every opening." },
  { key: "applyHref", label: "Apply button link (all openings)", kind: "url", allow: NAV, hint: "Used by openings without their own link. Empty = the original button that goes nowhere." },
  { key: "viewAllLabel", label: '"View all" button text (phones)', kind: "text" },
];
