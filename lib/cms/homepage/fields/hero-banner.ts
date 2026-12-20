import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/HeroBanner.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "backgroundImage", label: "Background image", kind: "image", hint: "Full-screen photo behind the headline. Leave empty to keep the original.", size: size(2560, 1440) },
  { key: "headingStart", label: "Headline line 1 — start", kind: "text", hint: "Bold text before the highlighted word (e.g. \"Study In\")." },
  { key: "headingAccent", label: "Headline line 1 — highlighted word", kind: "text", hint: "Shown in italic light cyan (e.g. \"Abroad\")." },
  { key: "headingEnd", label: "Headline line 1 — end", kind: "text", hint: "Bold text after the highlighted word (e.g. \"From\")." },
  { key: "headingLine2Accent", label: "Headline line 2 — highlighted part", kind: "text", hint: "Shown in italic cyan (e.g. \"12+\")." },
  { key: "headingLine2End", label: "Headline line 2 — end", kind: "text", hint: "Bold text after the highlighted part (e.g. \"Countries\")." },
  { key: "subtitle", label: "Subtitle", kind: "textarea" },
  { key: "primaryCtaLabel", label: "Main button text", kind: "text", hint: "Gradient button with an arrow." },
  { key: "primaryCtaHref", label: "Main button link", kind: "url", hint: "Leave empty to keep it as a plain button that goes nowhere." },
  { key: "secondaryCtaLabel", label: "Second button text", kind: "text", hint: "Outlined button." },
  { key: "secondaryCtaHref", label: "Second button link", kind: "url", hint: "Leave empty to keep it as a plain button that goes nowhere." },
];
