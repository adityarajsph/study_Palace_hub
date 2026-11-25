"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { SECTION_OPTIONS, getSectionOption, type SectionTypeKey } from "@/components/cms/sectionOptions";
import { UNIVERSITY_SECTIONS } from "@/components/cms/universitySectionRegistry";
import type { ComponentTemplate } from "@/components/cms/records/UniversitySectionSettings";

const TEMPLATE_CATEGORY = "Approved templates";
/** Component types a university page can hold (the 13 registry designs plus hero, testimonials, FAQ and gallery). */
export const UNIVERSITY_COMPONENT_OPTIONS = SECTION_OPTIONS.filter((item) => Boolean(UNIVERSITY_SECTIONS[item.type]) || ["hero", "testimonials", "faq", "image-gallery"].includes(item.type));

type Props = {
  hasHero: boolean;
  templates: ComponentTemplate[];
  onClose: () => void;
  onAdd: (type: SectionTypeKey) => void;
  onAddTemplate: (template: ComponentTemplate) => void;
  onDeleteTemplate?: (template: ComponentTemplate) => void;
};

/** Modal library of designed components and approved templates. A page can hold only one Hero. */
export default function UniversityComponentLibrary({ hasHero, templates, onClose, onAdd, onAddTemplate, onDeleteTemplate }: Props) {
  const [category, setCategory] = useState("All components");
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const options = UNIVERSITY_COMPONENT_OPTIONS.filter((item) => item.type !== "hero" || !hasHero);
  const categories = ["All components", ...Array.from(new Set(options.map((item) => item.category))), TEMPLATE_CATEGORY];
  const query = search.toLowerCase();
  const visibleOptions = useMemo(() => category === TEMPLATE_CATEGORY ? [] : options.filter((item) =>
    (category === "All components" || item.category === category) && `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(query)), [category, options, query]);
  const visibleTemplates = category === "All components" || category === TEMPLATE_CATEGORY
    ? templates.filter((template) => `${template.name} ${template.label} ${getSectionOption(template.type)?.name ?? ""}`.toLowerCase().includes(query))
    : [];
  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/45 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="component-library-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[min(800px,92dvh)] sm:rounded-3xl">
      <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-7 sm:py-5">
        <div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-700">Page builder</p><h2 id="component-library-title" className="mt-1 text-xl font-bold tracking-tight text-slate-900">Component library</h2><p className="mt-1 text-sm text-slate-500">Add a designed section, then edit its content in the settings panel.</p></div>
        <button type="button" onClick={onClose} aria-label="Close component library" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"><X size={19} /></button>
      </header>
      <div className="grid min-h-0 flex-1 md:grid-cols-[210px_minmax(0,1fr)]">
        <nav aria-label="Component categories" className="flex gap-2 overflow-x-auto border-b border-slate-200 p-3 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-4">
          {categories.map((item) => <button type="button" key={item} aria-pressed={category === item} onClick={() => setCategory(item)} className={`shrink-0 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${category === item ? "bg-emerald-50 text-emerald-800" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>{item}</button>)}
        </nav>
        <div className="min-h-0 overflow-y-auto p-4 sm:p-6">
          <label className="mb-5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-emerald-600 focus-within:bg-white"><Search size={16} className="text-slate-400" /><span className="sr-only">Find a component</span><input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a component" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
          {visibleOptions.length === 0 && visibleTemplates.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">{category === TEMPLATE_CATEGORY ? "No approved templates yet. Use “Save as template” in a component’s settings to create one." : "No matching components in this category."}</p> : <>
            {visibleTemplates.length > 0 && <section aria-label="Approved templates" className="mb-5"><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Approved templates</h3><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{visibleTemplates.map((template) => {
              const blockedHero = template.type === "hero" && hasHero;
              return <article key={template.id} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4"><span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">{getSectionOption(template.type)?.name ?? template.type}</span><h4 className="mt-1 text-sm font-semibold text-slate-900">{template.name}</h4><p className="mt-1 text-xs text-slate-500">Adds an editable copy to this page only.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={blockedHero} onClick={() => onAddTemplate(template)} aria-label={`Add template ${template.name}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-emerald-700 hover:text-emerald-800 disabled:opacity-40"><Plus size={14} /> Add copy</button>{onDeleteTemplate && <button type="button" onClick={() => onDeleteTemplate(template)} aria-label={`Delete template ${template.name}`} className="rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50">Delete</button>}</div></article>;
            })}</div></section>}
            {visibleOptions.length > 0 && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleOptions.map((option) => <article key={option.type} className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-emerald-300 hover:shadow-md">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">{option.category}</span>
                <h3 className="mt-1 text-sm font-semibold text-slate-900">{option.name}</h3>
                <p className="mt-1 min-h-10 text-xs leading-5 text-slate-500">{option.description}</p>
                <button type="button" onClick={() => onAdd(option.type)} aria-label={`Add ${option.name}`} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"><Plus size={14} /> Add component</button>
              </article>)}
            </div>}
          </>}
        </div>
      </div>
      <footer className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-500 sm:px-7"><span>{visibleOptions.length} components · {visibleTemplates.length} approved templates available</span><button type="button" onClick={onClose} className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50">Done</button></footer>
    </div>
  </div>;
}
