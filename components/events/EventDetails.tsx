/**
 * Public Event Details renderer (also the basis of the Admin preview). Renders the saved component list in order:
 * the 25 Event components with their own professional designs, and the shared general components through the
 * existing Blog renderer. Components with no content render nothing on the public page.
 */
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { EVENT_BLOCK_LABELS as BLOCK_LABELS_EVENT } from "@/lib/cms/events/blocks";
import OptionalImage from "@/components/ui/OptionalImage";
import { ArticleBlocks } from "@/components/blog-details/ArticleBlocks";
import { ImageGrid, gridConfig } from "@/components/blog-details/ArticleImageGrid";
import { CalendarDays, Clock, MapPin, Ticket, Users, Phone, Mail, FileText, Share2 } from "lucide-react";
import EventCountdown from "@/components/events/EventCountdown";
import EventRegistrationForm from "@/components/events/EventRegistrationForm";
import { bodyOf } from "@/lib/cms/blogs/public";
import { eventLifecycle, formatEventWhen, LIFECYCLE_LABELS, DEFAULT_EVENT_TIMEZONE } from "@/lib/cms/events/dates";
import type { EventBlock, EventRecord } from "@/lib/cms/events/public";
import type { BlogPostRecord } from "@/lib/cms/site-pages/blog";

export type RelatedEventCard = { slug: string; title: string; city: string; venue: string; when: string; image: string; imageAlt: string };

const SITE_URL = "https://studypalacehub.com";
const str = (value: unknown) => typeof value === "string" ? value : "";
const list = (value: unknown) => Array.isArray(value) ? value : [];
const rows = (value: unknown) => list(value).map((item) => (item && typeof item === "object" ? item as Record<string, unknown> : {}));
const safeHref = (url: string) => url.startsWith("/") && !url.startsWith("//") ? url : /^https:\/\/[^\s]+$/i.test(url) ? url : "";
const section = "mx-auto w-full max-w-[1200px] px-4 py-12 sm:px-8 lg:px-10";
const card = "rounded-2xl border border-slate-200 bg-white";
const heading = "text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl";

function Head({ text, eyebrow }: { text: string; eyebrow?: string }) {
  if (!text && !eyebrow) return null;
  return <div className="mb-8">{eyebrow && <p className="text-xs font-semibold uppercase tracking-[.16em] text-emerald-800">{eyebrow}</p>}{text && <h2 className={`${heading} ${eyebrow ? "mt-2" : ""}`}>{text}</h2>}</div>;
}

/** Shared Blog renderer for general components (gallery, video, rich text, tables, …), with the Event block type mapped where needed. */
function general(block: EventBlock, index: number, event: EventRecord, editing: boolean) {
  const type = block.type === "event-videos" ? "video" : block.type === "event-gallery" ? "gallery" : block.type;
  const body = bodyOf([{ ...block, type, visible: true }]);
  const ctx = { related: [], toc: [], post: { body: [], title: event.title, subtitle: event.subtitle, author: event.organizer, authorImg: "", date: "", readTime: 0, coverImg: "", tags: [], slug: event.slug, category: event.category, toc: undefined } as unknown as BlogPostRecord };
  return <ArticleBlocks key={block.id || index} blocks={body} ctx={{ ...ctx, editor: editing ? { selectedId: null, onSelect: () => undefined } : undefined }} />;
}

export type EventDetailsProps = {
  event: EventRecord; slug: string; lifecycle: ReturnType<typeof eventLifecycle>; related: RelatedEventCard[];
  /** Admin preview: no live registration submissions and no live public links. */
  preview?: boolean;
  breadcrumbs?: Array<{ label: string; href?: string }>;
  /** Page Builder editor view: every component is shown (hidden ones dimmed), empty ones as clickable placeholders. */
  editing?: boolean;
  selectedId?: string | null;
  onSelectBlock?: (id: string) => void;
};

export default function EventDetails({ event, slug, lifecycle, related, preview = false, breadcrumbs, editing = false, selectedId = null, onSelectBlock }: EventDetailsProps) {
  const hero = (event.components ?? []).find((block) => block.type === "event-hero" && (editing || block.visible !== false));
  const heroContent = hero?.content ?? {};
  const overlay = typeof heroContent.overlay === "number" ? Math.min(80, Math.max(0, heroContent.overlay)) : 55;
  const centred = heroContent.align !== "left";
  const zone = event.timezone || DEFAULT_EVENT_TIMEZONE;
  const when = event.startAt ? formatEventWhen(event.startAt, zone) : "";
  const crumbs = breadcrumbs ?? [{ label: "Home", href: "/" }, { label: "Upcoming Events", href: "/collections/upcoming-event" }, { label: event.title }];
  const visible = (event.components ?? []).filter((block) => editing || block.visible !== false);
  /** Wraps one component: public = its node; editor = a selectable frame, or a clickable placeholder when empty. */
  const frame = (block: EventBlock, index: number, render: () => ReactNode) => {
    const node = render();
    if (!editing) return node === null ? null : <Fragment key={block.id || index}>{node}</Fragment>;
    const id = block.id || `block-${index}`;
    const selected = selectedId === id;
    return <div key={id} data-builder-block={id} data-builder-type={block.type} onClickCapture={(event) => { event.preventDefault(); onSelectBlock?.(id); }}
      className={`relative cursor-pointer ${selected ? "outline outline-[3px] -outline-offset-[3px] outline-emerald-500" : "hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-emerald-300"} ${block.visible === false ? "opacity-50" : ""}`}>
      {node ?? <div className="mx-auto my-8 w-[calc(100%-2rem)] max-w-[1200px] rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">{BLOCK_LABELS_EVENT[block.type] ?? block.type}: add its content in the settings panel</div>}
    </div>;
  };
  const shareUrl = `${SITE_URL}/${slug}`;

  return <div className="min-h-screen bg-white text-slate-900">
    {/* Compact banner: the event's own image behind its title (no fixed decorative photo). */}
    <header className="relative overflow-hidden bg-emerald-950 pt-28 text-white sm:pt-32">
      {event.featuredImage && <OptionalImage src={event.featuredImage} alt="" fill className="object-cover" style={{ opacity: (100 - overlay) / 100 }} sizes="100vw" loading="eager" />}
      <div className={`relative mx-auto max-w-[1200px] px-4 pb-12 sm:px-8 lg:px-10 ${centred ? "text-center" : ""}`}>
        <nav aria-label="Breadcrumb" className="text-sm text-emerald-100/80"><ol className="flex flex-wrap items-center gap-1.5">{crumbs.map((crumb, n) => <li key={n} className="min-w-0 break-words">{n > 0 && <span aria-hidden className="mx-1.5">/</span>}{crumb.href ? <Link href={crumb.href} className="hover:underline">{crumb.label}</Link> : <span aria-current="page">{crumb.label}</span>}</li>)}</ol></nav>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {event.category && <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide">{event.category}</span>}
          <span className="rounded-full bg-emerald-400/25 px-3 py-1 text-xs font-semibold">{LIFECYCLE_LABELS[lifecycle]}</span>
        </div>
        <h1 className="mt-4 max-w-3xl break-words text-[1.75rem] font-bold leading-[1.2] sm:text-4xl sm:leading-[1.15] lg:text-[2.6rem]">{event.title}</h1>
        {event.subtitle && <p className="mt-4 max-w-2xl text-base leading-7 text-white/85 sm:text-lg">{event.subtitle}</p>}
        <div className="mt-6 flex flex-col items-start gap-3 text-sm text-white/90 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-2">
          {when && <span className="inline-flex items-start gap-2 sm:items-center"><CalendarDays size={16} aria-hidden className="mt-0.5 shrink-0 sm:mt-0" /><span className="text-left">{when}<span className="block text-white/60 sm:ml-2 sm:inline">({zone})</span></span></span>}
          {(event.city || event.venueName) && <span className="inline-flex items-start gap-2 sm:items-center"><MapPin size={16} aria-hidden className="mt-0.5 shrink-0 sm:mt-0" /><span className="min-w-0 break-words">{[event.venueName, event.city].filter(Boolean).join(", ")}</span></span>}
        </div>
        {!preview && (heroContent.primaryButton || heroContent.secondaryButton) && <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{heroContent.primaryButton && <a href="#register" className="rounded-xl bg-white px-5 py-2.5 text-center text-sm font-semibold text-emerald-900 hover:bg-emerald-50">{str(heroContent.primaryButton)}</a>}{heroContent.secondaryButton && <a href="#contact" className="rounded-xl border border-white/60 px-5 py-2.5 text-center text-sm font-semibold text-white hover:bg-white/10">{str(heroContent.secondaryButton)}</a>}</div>}
      </div>
    </header>

    {visible.map((block, index) => frame(block, index, () => {
      const content = block.content ?? {};
      switch (block.type) {
        case "event-quick-info": {
          const items = [
            when && { icon: CalendarDays, label: "Date and time", value: when },
            (event.venueName || event.city) && { icon: MapPin, label: "Venue", value: [event.venueName, event.venueAddress, event.city].filter(Boolean).join(", ") },
            { icon: Users, label: "Format", value: event.eventMode === "online" ? "Online" : event.eventMode === "hybrid" ? "Online and in person" : "In person" },
            { icon: Ticket, label: "Entry", value: event.entryType === "paid" ? `${event.currency} ${event.entryFee.toLocaleString("en-IN")}` : "Free" },
          ].filter(Boolean) as Array<{ icon: typeof CalendarDays; label: string; value: string }>;
          if (!items.length) return null;
          return <section key={block.id || index} className={section} aria-label="Event quick information"><dl className={`grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 ${card}`}>{items.map((item) => <div key={item.label} className="flex gap-3"><item.icon size={18} aria-hidden className="mt-0.5 shrink-0 text-emerald-700" /><div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt><dd className="mt-1 text-sm font-semibold leading-6 text-slate-900">{item.value}</dd></div></div>)}</dl></section>;
        }
        case "event-hero":
          return editing ? <div className="h-4" /> : null; // the banner above is the hero (its settings apply there)
        case "event-countdown":
          return lifecycle === "upcoming" && event.startAt ? <section key={block.id || index} className={section} aria-label="Countdown"><div className="mx-auto max-w-md"><EventCountdown startAt={event.startAt} label="The event has started" /></div></section> : null;
        case "event-overview": {
          const text = str(content.text) || event.shortDescription;
          const image = str(content.image);
          if (!text && !image) return null;
          return <section key={block.id || index} className={section}><div className={`grid items-center gap-10 ${image ? "md:grid-cols-2" : ""}`}><div className={image && content.alignImage === "left" ? "md:order-2" : ""}><Head text={str(content.heading) || "Overview"} />{text && <p className="whitespace-pre-line text-[17px] leading-8 text-slate-700">{text}</p>}</div>{image && <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100"><OptionalImage src={image} alt={str(content.imageAlt) || event.title} fill className="object-cover" sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 767px) calc(100vw - 64px), (max-width: 1023px) calc((100vw - 104px) / 2), (max-width: 1199px) calc((100vw - 120px) / 2), 540px" loading="lazy" /></div>}</div></section>;
        }
        case "event-highlights":
        case "event-why-attend":
        case "event-who-should-attend": {
          const items = list(content.items).filter((item): item is string => typeof item === "string" && item.trim() !== "");
          if (!items.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || (block.type === "event-highlights" ? "Highlights" : block.type === "event-why-attend" ? "Why attend this event" : "Who should attend")} /><ul className="grid gap-3 sm:grid-cols-2">{items.map((item, n) => <li key={n} className={`${card} flex gap-3 p-5 text-[15px] leading-7 text-slate-700`}><span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-emerald-600" />{item}</li>)}</ul></section>;
        }
        case "event-agenda": {
          const sessions = rows(content.sessions).filter((item) => str(item.title));
          if (!sessions.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "Agenda and schedule"} /><ol className="space-y-3">{sessions.map((item, n) => <li key={n} className={`${card} grid gap-2 p-5 sm:grid-cols-[140px_1fr] sm:gap-6`}><p className="inline-flex items-center gap-2 text-sm font-semibold text-blue-800"><Clock size={15} aria-hidden />{str(item.time)}</p><div><p className="font-semibold text-slate-900">{str(item.title)}</p>{str(item.text) && <p className="mt-1 text-sm leading-6 text-slate-600">{str(item.text)}</p>}</div></li>)}</ol></section>;
        }
        case "event-speakers": {
          const speakers = rows(content.speakers).filter((item) => str(item.name));
          if (!speakers.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "Speakers and experts"} /><ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{speakers.map((item, n) => <li key={n} className={`${card} p-5`}><div className="flex items-center gap-4">{str(item.image) && <div className="relative size-16 shrink-0 overflow-hidden rounded-full bg-slate-100"><OptionalImage src={str(item.image)} alt={str(item.name)} fill className="object-cover" sizes="64px" /></div>}<div><p className="font-semibold text-slate-900">{str(item.name)}</p>{str(item.role) && <p className="text-sm text-emerald-800">{str(item.role)}</p>}</div></div>{str(item.bio) && <p className="mt-3 text-sm leading-6 text-slate-600">{str(item.bio)}</p>}</li>)}</ul></section>;
        }
        case "event-universities":
        case "event-countries": {
          const items = rows(content.items).filter((item) => str(item.name));
          if (!items.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || (block.type === "event-universities" ? "Participating universities" : "Participating countries")} /><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((item, n) => <li key={n} className={`${card} p-5`}><p className="font-semibold text-slate-900">{str(item.name)}</p>{str(item.note) && <p className="mt-1 text-sm leading-6 text-slate-600">{str(item.note)}</p>}</li>)}</ul></section>;
        }
        case "event-services": {
          const items = rows(content.items).filter((item) => str(item.title));
          if (!items.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "Admission and counselling services"} /><ul className="grid gap-4 sm:grid-cols-2">{items.map((item, n) => <li key={n} className={`${card} p-5`}><p className="font-semibold text-slate-900">{str(item.title)}</p>{str(item.text) && <p className="mt-2 text-sm leading-6 text-slate-600">{str(item.text)}</p>}</li>)}</ul></section>;
        }
        case "event-venue": {
          const mapUrl = safeHref(event.mapUrl);
          if (!event.venueName && !event.venueAddress && !event.city) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "Venue and location"} /><div className={`${card} grid gap-5 p-6 sm:grid-cols-[1fr_auto] sm:items-center`}><div className="space-y-1"><p className="font-semibold text-slate-900">{event.venueName}</p><p className="text-sm leading-6 text-slate-600">{[event.venueAddress, event.city, event.state, event.postalCode].filter(Boolean).join(", ")}</p></div>{mapUrl && !preview && <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex justify-center rounded-xl border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">Open in maps</a>}</div></section>;
        }
        case "event-gallery":
        case "event-image-grid": {
          const images = rows(content.images).map((item) => ({ image: str(item.image), alt: str(item.alt), caption: str(item.caption), decorative: item.decorative === true })).filter((item) => item.image);
          if (!images.length) return null;
          if (block.type === "event-image-grid") {
            return <section key={block.id || index} className={section}><ImageGrid cfg={gridConfig(content)} images={images} blockId={block.id || `event-${index}`} editing={false} outerClass="" style={{}} selectable={{}} /></section>;
          }
          return <section key={block.id || index} className={section}><div className="grid grid-cols-2 gap-4 md:grid-cols-3">{images.map((item, n) => <figure key={n}><div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100"><OptionalImage src={item.image} alt={item.decorative ? "" : item.alt} fill className="object-cover" sizes="(max-width: 639px) calc((100vw - 48px) / 2), (max-width: 767px) calc((100vw - 80px) / 2), (max-width: 1023px) calc((100vw - 96px) / 3), (max-width: 1199px) calc((100vw - 112px) / 3), 363px" loading="lazy" /></div>{item.caption && <figcaption className="mt-2 text-xs text-slate-500">{item.caption}</figcaption>}</figure>)}</div></section>;
        }
        case "event-videos":
          return <section key={block.id || index} className={section}>{general(block, index, event, Boolean(preview))}</section>;
        case "registration-cta": {
          if (!event.registrationOpen && !preview) return null;
          return <section key={block.id || index} className={`${section}`}><div className="rounded-3xl bg-gradient-to-r from-emerald-800 to-blue-800 px-6 py-10 text-white sm:px-10"><h2 className="text-2xl font-bold sm:text-3xl">{str(content.heading) || "Reserve your place"}</h2>{str(content.text) && <p className="mt-3 max-w-2xl leading-7 text-white/85">{str(content.text)}</p>}<a href="#register" className="mt-6 inline-flex rounded-xl bg-white px-6 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">{str(content.buttonLabel) || event.registration.buttonLabel}</a></div></section>;
        }
        case "event-registration-form": {
          if (!event.registrationOpen && !preview) return <section key={block.id || index} className={section} id="register"><p className="rounded-2xl bg-slate-100 p-6 text-sm text-slate-700">Registration for this event is closed.</p></section>;
          return <section key={block.id || index} className={section} id="register"><div className={`${card} p-6 sm:p-8`}><Head text={event.registration.heading} />{event.registration.description && <p className="mb-6 text-sm leading-6 text-slate-600">{event.registration.description}</p>}<EventRegistrationForm slug={slug} preview={preview} settings={event.registration} /></div></section>;
        }
        case "event-fees": {
          const included = event.includedServices.filter(Boolean);
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "Entry and fees"} /><div className={`${card} p-6`}><p className="text-lg font-semibold text-slate-900">{event.entryType === "paid" ? `${event.currency} ${event.entryFee.toLocaleString("en-IN")}` : "Free entry"}</p>{event.entryDescription && <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{event.entryDescription}</p>}{included.length > 0 && <ul className="mt-4 grid gap-2 sm:grid-cols-2">{included.map((item, n) => <li key={n} className="text-sm text-slate-700">✓ {item}</li>)}</ul>}</div></section>;
        }
        case "event-brochures": {
          const documents = rows(content.documents).filter((item) => str(item.title) && safeHref(str(item.fileUrl)));
          if (!documents.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "Brochures and downloads"} /><ul className="grid gap-3 sm:grid-cols-2">{documents.map((item, n) => <li key={n}><a href={safeHref(str(item.fileUrl))} target="_blank" rel="noopener noreferrer" className={`${card} flex items-center gap-3 p-5 font-semibold text-slate-900 hover:border-emerald-400`}><FileText size={18} aria-hidden className="text-emerald-700" />{str(item.title)}</a></li>)}</ul></section>;
        }
        case "event-testimonials": {
          const items = rows(content.testimonials).filter((item) => str(item.quote));
          if (!items.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "What students say"} /><ul className="grid gap-5 md:grid-cols-2">{items.map((item, n) => <li key={n} className={`${card} p-6`}><p className="text-[15px] leading-7 text-slate-700">“{str(item.quote)}”</p><p className="mt-4 text-sm font-semibold text-slate-900">{str(item.name)}{str(item.role) && <span className="font-normal text-slate-500"> · {str(item.role)}</span>}</p></li>)}</ul></section>;
        }
        case "event-faq": {
          const panels = rows(content.panels).filter((item) => str(item.heading));
          if (!panels.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "Frequently asked questions"} /><div className="space-y-3">{panels.map((item, n) => <details key={n} className={`group ${card} px-5 py-4`}><summary className="cursor-pointer list-none font-semibold text-slate-900">{str(item.heading)}</summary><p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-700">{str(item.text)}</p></details>)}</div></section>;
        }
        case "event-contact": {
          const c = event.contact;
          const items = [c.person, c.phone && { href: `tel:${c.phone.replace(/\s/g, "")}`, label: c.phone }, c.email && { href: `mailto:${c.email}`, label: c.email }, c.whatsapp, c.officeAddress, c.workingHours].filter(Boolean);
          if (!items.length) return null;
          return <section key={block.id || index} className={section} id="contact"><Head text={str(content.heading) || "Contact"} /><ul className={`${card} grid gap-3 p-6 text-sm text-slate-700 sm:grid-cols-2`}>{items.map((item, n) => <li key={n} className="flex items-center gap-2">{typeof item === "string" ? item : <a href={(item as { href: string }).href} className="inline-flex items-center gap-2 hover:underline">{(item as { href: string }).href.startsWith("tel") ? <Phone size={15} aria-hidden /> : <Mail size={15} aria-hidden />}{(item as { label: string }).label}</a>}</li>)}</ul></section>;
        }
        case "related-events": {
          const cards = related.slice(0, Math.min(6, Math.max(1, Number(content.size) || 3)));
          if (!cards.length) return null;
          return <section key={block.id || index} className={section}><Head text={str(content.heading) || "Related and upcoming events"} /><ul className="mx-auto flex max-w-[1000px] flex-wrap justify-center gap-6">{cards.map((item) => <li key={item.slug} className="w-full sm:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)]"><Link href={`/${item.slug}`} className={`group block overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-emerald-300 hover:shadow-md`}><div className="relative aspect-[16/9] bg-slate-100">{item.image && <OptionalImage src={item.image} alt={item.imageAlt} fill className="object-cover transition duration-500 group-hover:scale-[1.03]" sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc((100vw - 88px) / 2), 317px" />}</div><div className="space-y-2 p-5"><p className="line-clamp-2 font-semibold leading-snug text-slate-900">{item.title}</p><p className="text-xs text-slate-500">{item.when}{item.city && ` · ${item.city}`}</p></div></Link></li>)}</ul></section>;
        }
        case "social-share": {
          const text = encodeURIComponent(event.title);
          const url = encodeURIComponent(shareUrl);
          if (preview) return null;
          return <section key={block.id || index} className={section} aria-label="Share this event"><div className="flex flex-wrap items-center gap-3 border-y border-slate-200 py-6"><Share2 size={18} aria-hidden className="text-emerald-700" /><span className="text-sm font-semibold text-slate-700">Share:</span><a className="text-sm text-emerald-800 hover:underline" href={`https://wa.me/?text=${text}%20${url}`} rel="noopener noreferrer" target="_blank">WhatsApp</a><a className="text-sm text-emerald-800 hover:underline" href={`https://www.facebook.com/sharer/sharer.php?u=${url}`} rel="noopener noreferrer" target="_blank">Facebook</a><a className="text-sm text-emerald-800 hover:underline" href={`https://www.linkedin.com/sharing/share-offsite/?url=${url}`} rel="noopener noreferrer" target="_blank">LinkedIn</a></div></section>;
        }
        default:
          // The shared general components (headings, paragraphs, rich text, lists, tables, FAQ, buttons, …).
          return <section key={block.id || index} className={section}>{general(block, index, event, Boolean(preview))}</section>;
      }
    }))}
    {lifecycle === "cancelled" && <p role="status" className="mx-auto max-w-[1200px] px-4 pb-10 text-sm font-semibold text-rose-700 sm:px-8">This event has been cancelled.</p>}
  </div>;
}
