"use client";

/**
 * Global Components › Footer editor (/admin/dashboard/global/footer): the shared global-component
 * editor configured for the site footer (FOOTER_COMPONENT, /api/admin/footer).
 */
import Footer from "@/components/ui/Footer";
import { FOOTER_DEFAULTS } from "@/components/ui/footerContent";
import { FOOTER_COMPONENT } from "@/lib/cms/homepage/registry";
import GlobalComponentEditor, { type GlobalComponentEditorConfig } from "@/components/cms/global/GlobalComponentEditor";

const CONFIG: GlobalComponentEditorConfig = {
  key: "footer",
  noun: "Footer",
  component: FOOTER_COMPONENT,
  defaults: FOOTER_DEFAULTS as Record<string, unknown>,
  mediaFolder: "/footer/",
  description: "One shared Footer across the public website. Footer changes publish independently of the homepage.",
  notice: "Saving a draft keeps the public Footer unchanged. Publishing here updates the shared Footer only; it does not publish Main Page changes.",
  renderPreview: (props) => <Footer {...props} />,
  // Desktop footer layout needs ~960px; narrower preview panes (1024–1600px screens) scroll instead of squeezing it.
  previewDesktopMinWidth: 960,
};

export default function GlobalFooterEditorClient() {
  return <GlobalComponentEditor config={CONFIG} />;
}
