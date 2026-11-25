"use client";

/**
 * Global Components › Navbar editor (/admin/dashboard/global/navbar): the shared global-component
 * editor configured for the site navbar (NAVBAR_COMPONENT, /api/admin/navbar).
 */
import { NAVBAR_DEFAULTS, type NavbarProps } from "@/components/ui/navbarContent";
import { NAVBAR_COMPONENT } from "@/lib/cms/homepage/registry";
import GlobalComponentEditor, { type GlobalComponentEditorConfig } from "@/components/cms/global/GlobalComponentEditor";
import NavbarPreview from "@/components/cms/global/NavbarPreview";

const CONFIG: GlobalComponentEditorConfig = {
  key: "navbar",
  noun: "Navbar",
  component: NAVBAR_COMPONENT,
  defaults: NAVBAR_DEFAULTS as Record<string, unknown>,
  mediaFolder: "/navbar/",
  description: "One shared navigation bar across the public website. Navbar changes publish independently of every page and of the Footer.",
  notice: "Saving a draft keeps the public Navbar unchanged. Until a Navbar is published (or after Unpublish) the original Navbar is shown. The Login button always opens the admin sign-in page, and the country list comes from Countries management.",
  renderPreview: (props) => <NavbarPreview {...(props as NavbarProps)} />,
  previewClassName: "bg-slate-100",
};

export default function GlobalNavbarEditorClient() {
  return <GlobalComponentEditor config={CONFIG} />;
}
