import CoordinatedVideoFrame from "@/components/ui/CoordinatedVideoFrame";
import Image from "next/image";
import Link from "next/link";
import UniversityNavigationLink from "@/components/universities/UniversityNavigationLink";
import type { JSONContent } from "@tiptap/core";
import { getPublishedPost } from "@/lib/cms/posts";
import StructuredContent from "@/components/cms/records/StructuredContent";
import { isSafeCountryImage } from "@/lib/cms/validation";

type PublishedPost = NonNullable<Awaited<ReturnType<typeof getPublishedPost>>>;
type Section = { sectionType: string; sectionName: string | null; content: Record<string, unknown> };
const stringValue = (value: unknown) => typeof value === "string" ? value : "";
function safePathOrHttps(value: string) {
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? value : null; } catch { return null; }
}
function safeVideoEmbed(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["youtube.com","www.youtube.com","youtu.be","youtube-nocookie.com","www.youtube-nocookie.com","vimeo.com","www.vimeo.com","player.vimeo.com"].includes(url.hostname)) return null;
    if (url.hostname.includes("youtube") || url.hostname === "youtu.be") {
      const id = url.hostname === "youtu.be" ? url.pathname.split("/").filter(Boolean)[0] : url.searchParams.get("v") ?? url.pathname.match(/\/embed\/([^/]+)/)?.[1];
      return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?playsinline=1` : null;
    }
    const id = url.pathname.split("/").filter(Boolean).at(-1);
    return id && /^\d{3,20}$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
  } catch { return null; }
}

function PostSection({ section, post }: { section: Section; post: PublishedPost }) {
  const content = section.content;
  const heading = stringValue(content.heading) || section.sectionName || "";
  const body = stringValue(content.body);
  const items = Array.isArray(content.items) ? content.items.filter((item): item is string => typeof item === "string") : [];
  const faqs = Array.isArray(content.faqs) ? content.faqs.filter((entry): entry is { question: string; answer: string } => typeof entry === "object" && entry !== null && typeof (entry as { question?: unknown }).question === "string" && typeof (entry as { answer?: unknown }).answer === "string") : [];
  const selectedUniversityIds = Array.isArray(content.universityIds) ? content.universityIds.filter((id): id is string => typeof id === "string") : [];
  const displayedUniversities = selectedUniversityIds.length ? post.universities.filter((university) => selectedUniversityIds.includes(university.id)) : post.universities;
  const columnClasses: Record<number, string> = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" };
  const columns = Math.max(1, Math.min(4, Number(content.columns) || 2));

  if (section.sectionType === "top-universities" || section.sectionType === "university-cards") { const layout = content.layout === "list" ? "grid-cols-1" : columnClasses[columns]; return <section key={section.sectionType + heading} className="my-9"><h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{heading || "Universities"}</h2><div className={`mt-4 grid gap-3 ${layout}`}>{displayedUniversities.map((university)=><UniversityNavigationLink key={university.id} href={`/mbbs-abroad/${post.slug}/${university.slug}`} className="rounded-xl border border-slate-200 bg-white p-4 font-semibold text-slate-800 transition hover:border-emerald-300 hover:text-emerald-800"><span>{university.name}</span>{university.city&&<span className="mt-1 block text-sm font-normal text-slate-500">{university.city}</span>}</UniversityNavigationLink>)}</div></section>; }
  if (section.sectionType === "image" && typeof content.imageUrl === "string" && isSafeCountryImage(content.imageUrl)) return <figure key={section.sectionType + heading} className="my-8"><Image src={content.imageUrl} alt={stringValue(content.imageAlt)} width={1200} height={800} sizes="(max-width: 768px) 100vw, 900px" className="max-h-[620px] w-full rounded-2xl object-cover"/>{content.caption&&<figcaption className="mt-2 text-center text-sm text-slate-500">{stringValue(content.caption)}</figcaption>}</figure>;
  if (section.sectionType === "video") { const embed = safeVideoEmbed(stringValue(content.videoUrl)); return embed ? <section key={section.sectionType + heading} className="my-8"><h2 className="text-2xl font-bold">{heading}</h2><div className="mt-4 aspect-video overflow-hidden rounded-2xl bg-slate-950"><CoordinatedVideoFrame src={embed} title={heading || "Study destination video"} className="h-full w-full" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/></div></section> : null; }
  if (section.sectionType === "cta") { const href = safePathOrHttps(stringValue(content.buttonUrl)); return <section key={section.sectionType + heading} className="my-8 rounded-2xl bg-gradient-to-r from-emerald-700 to-blue-700 p-6 text-white sm:p-8"><h2 className="text-2xl font-bold">{heading}</h2>{body&&<p className="mt-3 max-w-3xl leading-7 text-white/90">{body}</p>}{href&&<Link href={href} className="mt-5 inline-flex rounded-xl bg-white px-5 py-3 font-bold text-emerald-800">{stringValue(content.buttonText)||"Learn more"}</Link>}</section>; }
  if (section.sectionType === "quote") return <blockquote key={section.sectionType + heading} className="my-8 border-l-4 border-emerald-500 bg-emerald-50 p-5 text-lg italic leading-8 text-slate-700">“{stringValue(content.quote)||body}”{content.attribution&&<cite className="mt-3 block text-sm not-italic">{stringValue(content.attribution)}</cite>}</blockquote>;
  if (section.sectionType === "callout") return <aside key={section.sectionType + heading} className="my-8 rounded-xl border-l-4 border-blue-500 bg-blue-50 p-5"><h2 className="font-bold text-slate-900">{heading}</h2>{body&&<p className="mt-2 leading-7 text-slate-700">{body}</p>}</aside>;
  if (section.sectionType === "table") { const rows = Array.isArray(content.rows) ? content.rows.filter((row): row is string[] => Array.isArray(row) && row.every((cell)=>typeof cell==="string")) : []; return <section key={section.sectionType+heading} className="my-8"><h2 className="text-2xl font-bold">{heading}</h2>{rows.length>0&&<div className="mt-4 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full border-collapse text-left"><tbody>{rows.map((row,index)=><tr key={index} className="border-b last:border-0">{row.map((cell,column)=><td key={column} className={`p-3 ${index===0?"font-semibold text-slate-900":"text-slate-700"}`}>{cell}</td>)}</tr>)}</tbody></table></div>}</section>; }
  if (section.sectionType === "country-info") { const facts = Array.isArray(content.facts) ? content.facts.filter((fact): fact is {label:string;value:string}=>typeof fact==="object"&&fact!==null&&typeof (fact as {label?:unknown}).label==="string"&&typeof (fact as {value?:unknown}).value==="string") : []; return <section key={section.sectionType+heading} className="my-8 rounded-2xl bg-slate-100 p-5"><h2 className="text-2xl font-bold">{heading}</h2><dl className="mt-4 grid gap-3 sm:grid-cols-2">{facts.map((fact,index)=><div key={index} className="rounded-lg bg-white p-3"><dt className="text-xs uppercase text-slate-500">{fact.label}</dt><dd className="mt-1 font-semibold text-slate-900">{fact.value}</dd></div>)}</dl></section>; }
  const related = section.sectionType === "related-posts" && Array.isArray(content.postSlugs) ? content.postSlugs.filter((slug):slug is string=>typeof slug==="string"&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) : [];
  return <section key={section.sectionType+heading} className="my-8"><h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{heading}</h2>{body&&<p className="mt-4 whitespace-pre-wrap leading-8 text-slate-700">{body}</p>}{items.length>0&&<ul className="mt-4 space-y-3">{items.map((item,index)=><li key={index} className="flex gap-3 leading-7 text-slate-700"><span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-600"/>{item}</li>)}</ul>}{faqs.length>0&&<div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4">{faqs.map((faq,index)=><details key={index} className="py-4"><summary className="cursor-pointer font-semibold text-slate-900">{faq.question}</summary><p className="mt-3 whitespace-pre-wrap leading-7 text-slate-600">{faq.answer}</p></details>)}</div>}{related.length>0&&<ul className="mt-3 space-y-2">{related.map((slug)=><li key={slug}><Link href={`/mbbs-abroad/${slug}`} className="text-blue-700 underline">{slug.replaceAll("-"," ")}</Link></li>)}</ul>}</section>;
}

export default function PostPublicView({ post }: { post: PublishedPost }) {
  const sections=post.sections as Section[];
  const hasUniversitySection=sections.some((section)=>["top-universities","university-cards"].includes(section.sectionType));
  return <main className="min-h-screen bg-white"><header className="relative isolate flex min-h-[360px] items-end overflow-hidden bg-slate-950 px-5 py-12 text-white sm:min-h-[460px] sm:px-10">{post.featuredImage&&<><Image src={post.featuredImage} alt="" fill priority sizes="100vw" className="-z-20 object-cover"/><div className="absolute inset-0 -z-10 bg-slate-950/65"/></>}<div className="mx-auto w-full max-w-6xl"><Link href={`/countries/${post.countrySlug}`} className="text-sm font-semibold text-emerald-300 hover:underline">{post.countryName}</Link><h1 className="mt-3 max-w-4xl text-3xl font-bold leading-tight sm:text-5xl">{post.title}</h1>{post.shortDescription&&<p className="mt-4 max-w-3xl text-base leading-7 text-white/85 sm:text-lg">{post.shortDescription}</p>}</div></header><div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:py-14"><article className="min-w-0">{post.mainContent&&<div className="mb-6 whitespace-pre-wrap text-base leading-8 text-slate-700">{post.mainContent}</div>}<StructuredContent content={post.contentDocument as JSONContent|null}/>{sections.map((section)=><PostSection key={`${section.sectionType}-${section.sectionName}`} section={section} post={post}/>)}{!hasUniversitySection&&post.universities.length>0&&<PostSection section={{sectionType:"top-universities",sectionName:"Universities to explore",content:{}}} post={post}/>}</article><aside className="h-fit rounded-2xl border border-slate-200 bg-slate-50 p-5"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Study destination</p><Link href={`/countries/${post.countrySlug}`} className="mt-2 block text-lg font-bold text-emerald-800 hover:underline">{post.countryName}</Link><p className="mt-4 text-sm text-slate-600">{post.universities.length} associated universities</p><Link href={`/universities?country=${encodeURIComponent(post.countrySlug)}`} className="mt-4 inline-block text-sm font-semibold text-blue-700 hover:underline">Browse universities</Link></aside></div></main>;
}
