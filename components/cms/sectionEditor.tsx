"use client";

/**
 * Generic page-section list editor used by the CMS dashboard (country and content pages).
 * University pages use the dedicated builder (components/cms/records/UniversityPageBuilderClient
 * with UniversitySectionSettings), which owns all university-specific fields.
 */
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, GripVertical, Plus, Search, Trash2, X } from "lucide-react";
import { Card, Field } from "./smallerComponents";
import { SECTION_OPTIONS, blankTypedSection, getSectionOption, type SectionFieldConfig } from "./sectionOptions";
import type { ContentType, Section } from "@/types/types";

export { isEmptySectionData } from "@/lib/cms/section-content";

type SectionEditorProps = {
  sections: Section[];
  onChange: (next: Section[]) => void;
  active: ContentType;
};

const COUNTRY_TYPES = new Set([
  "content", "country-intro", "why-russia", "country-eligibility",
  "country-documents", "country-admission-process", "about-country",
]);
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

export default function SectionEditor({ sections, onChange, active }: SectionEditorProps) {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [category, setCategory] = useState("All components");
  const [search, setSearch] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const options = active === "countries" ? SECTION_OPTIONS.filter((item) => COUNTRY_TYPES.has(item.type)) : SECTION_OPTIONS;
  const categories = ["All components", ...Array.from(new Set(options.map((item) => item.category)))];
  const visibleOptions = useMemo(() => options.filter((item) =>
    (category === "All components" || item.category === category) &&
    `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(search.toLowerCase()),
  ), [category, options, search]);

  const patch = (index: number, value: Partial<Section>) => onChange(sections.map((section, i) => i === index ? { ...section, ...value } : section));
  const patchData = (index: number, value: Record<string, unknown>) => onChange(sections.map((section, i) => i === index ? { ...section, data: { ...section.data, ...value } } : section));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= sections.length || from === to) return;
    const next = [...sections];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  const duplicate = (index: number) => {
    const original = sections[index];
    if (original.type === "hero") return;
    const copy = { ...original, id: crypto.randomUUID(), label: `${original.label} copy`, data: structuredClone(original.data) };
    const next = [...sections];
    next.splice(index + 1, 0, copy);
    onChange(next);
  };
  const add = (type: (typeof options)[number]["type"]) => {
    onChange([...sections, blankTypedSection(type)]);
    setLibraryOpen(false);
    setSearch("");
  };
  return (
    <>
      <Card title="Page components" action={
        <button type="button" onClick={() => setLibraryOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-800">
          <Plus size={15} /> Add component
        </button>
      }>
        <p className="-mt-2 text-xs leading-5 text-slate-500">Build this page from reusable, pre-designed sections. Drag to reorder or use the arrow controls.</p>
        {sections.length === 0 ? (
          <button type="button" onClick={() => setLibraryOpen(true)} className="flex w-full flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center transition hover:border-emerald-500 hover:bg-emerald-50/50">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-emerald-700 shadow-sm"><Plus size={20} /></span>
            <span className="mt-3 text-sm font-semibold text-slate-800">Start with a component</span>
            <span className="mt-1 text-xs text-slate-500">Choose a section from the component library.</span>
          </button>
        ) : (
          <div className="space-y-3">
            {sections.map((section, index) => {
              const option = getSectionOption(section.type);
              const fields: SectionFieldConfig = option?.fields ?? { heading: "heading", body: "body" };
              return (
                <article
                  key={section.id}
                  draggable
                  onDragStart={() => setDragging(section.id)}
                  onDragEnd={() => setDragging(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    const from = sections.findIndex((item) => item.id === dragging);
                    move(from, index);
                    setDragging(null);
                  }}
                  className={`rounded-2xl border bg-white transition ${section.visible ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50/70"} ${dragging === section.id ? "opacity-50" : ""}`}
                >
                  <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                    <button type="button" aria-label={`Drag ${section.label} to reorder`} className="cursor-grab touch-none text-slate-400 active:cursor-grabbing"><GripVertical size={17} /></button>
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-800">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">{option?.category ?? "Content"}</span>
                      <span className="block truncate text-sm font-semibold text-slate-800">{option?.name ?? section.label}</span>
                    </span>
                    <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0} aria-label="Move component up" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ArrowUp size={15} /></button>
                    <button type="button" onClick={() => move(index, index + 1)} disabled={index === sections.length - 1} aria-label="Move component down" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ArrowDown size={15} /></button>
                    {section.type !== "hero" && <button type="button" onClick={() => duplicate(index)} aria-label={`Duplicate ${section.label}`} title="Duplicate" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Copy size={15} /></button>}
                    <label className="hidden items-center gap-2 text-xs font-medium text-slate-500 sm:flex">
                      <input type="checkbox" checked={section.visible} onChange={(event) => patch(index, { visible: event.target.checked })} className="accent-emerald-700" />
                      Visible
                    </label>
                    <button type="button" onClick={() => onChange(sections.filter((_, i) => i !== index))} aria-label={`Remove ${section.label}`} title="Remove" className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15} /></button>
                  </div>
                  <div className="grid gap-4 p-4 md:grid-cols-2">
                    <Field label="Component label"><input value={section.label} onChange={(event) => patch(index, { label: event.target.value })} className={inputClass} /></Field>
                    {fields.heading && <Field label="Heading"><input aria-label={`${section.label} heading`} value={String(section.data.heading ?? "")} onChange={(event) => patchData(index, { heading: event.target.value })} placeholder="Use the component default" className={inputClass} /></Field>}
                    {fields.body && <div className="md:col-span-2"><Field label={fields.bodyList ? "Copy (one paragraph per line)" : "Body copy"}><textarea aria-label={`${section.label} body`} rows={4} value={String(section.data.body ?? "")} onChange={(event) => patchData(index, { body: event.target.value })} placeholder="Use the component default" className={`${inputClass} resize-y`} /></Field></div>}
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-600 sm:hidden"><input type="checkbox" checked={section.visible} onChange={(event) => patch(index, { visible: event.target.checked })} className="accent-emerald-700" /> Show on page</label>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Card>

      {libraryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="component-library-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setLibraryOpen(false); }}>
          <div className="flex max-h-[min(800px,92dvh)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-7 sm:py-5">
              <div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-700">Page builder</p><h2 id="component-library-title" className="mt-1 text-xl font-bold tracking-tight text-slate-900">Component library</h2><p className="mt-1 text-sm text-slate-500">Add a designed section, then customize its content in the editor.</p></div>
              <button type="button" onClick={() => setLibraryOpen(false)} aria-label="Close component library" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"><X size={19} /></button>
            </header>
            <div className="grid min-h-0 flex-1 md:grid-cols-[210px_minmax(0,1fr)]">
              <aside className="flex gap-2 overflow-x-auto border-b border-slate-200 p-3 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-4">
                {categories.map((item) => <button type="button" key={item} onClick={() => setCategory(item)} className={`shrink-0 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${category === item ? "bg-emerald-50 text-emerald-800" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>{item}</button>)}
              </aside>
              <div className="min-h-0 overflow-y-auto p-4 sm:p-6">
                <div className="mb-5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-emerald-600 focus-within:bg-white"><Search size={16} className="text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a component" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></div>
                {visibleOptions.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">No matching components in this category.</p> : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {visibleOptions.map((option) => <article key={option.type} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
                      <div className="p-4"><span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">{option.category}</span><h3 className="mt-1 text-sm font-semibold text-slate-900">{option.name}</h3><p className="mt-1 min-h-10 text-xs leading-5 text-slate-500">{option.description}</p><button type="button" onClick={() => add(option.type)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"><Plus size={14} /> Add component</button></div>
                    </article>)}
                  </div>
                )}
              </div>
            </div>
            <footer className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-500 sm:px-7"><span>{visibleOptions.length} components available</span><button type="button" onClick={() => setLibraryOpen(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50">Done</button></footer>
          </div>
        </div>
      )}
    </>
  );
}
