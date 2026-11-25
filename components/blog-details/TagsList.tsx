import Link from "next/link";

/**
 * TagsList — Pill-style tags sidebar widget.
 *
 * Matches Figma node 634:2286 (Tags section in right sidebar).
 * Each tag renders as a bordered rounded pill with the project's
 * primary blue (#0039ea) text on white background.
 *
 * Props
 * ─────────────────────────────────────────────────────────────
 * @param {string[]} tags – Array of tag labels (with or without leading #)
 */
export default function TagsList({ tags = [] }: { tags?: string[] }) {
  const visibleTags = tags.filter((tag) => typeof tag === "string" && tag.trim() !== "");
  if (visibleTags.length === 0) return null;
  return (
    <aside aria-label="Post tags" className="w-full flex flex-col gap-4">
      {/* Section heading */}
      <h2
        className="text-black text-xl font-semibold leading-tight capitalize"
        style={{ fontFamily: "'Raleway', sans-serif" }}
      >
        Tags
      </h2>

      {/* Tag pills */}
      <div className="flex flex-wrap gap-2">
        {visibleTags.map((tag) => {
          const label = tag.startsWith("#") ? tag : `#${tag}`;
          const slug = tag
            .replace(/^#/, "")
            .toLowerCase()
            .replace(/\s+/g, "-");

          return (
            <Link
              key={tag}
              href={`/collections/blog?tag=${slug}`}
              className="
                inline-flex items-center justify-center
                px-2.5 py-1
                bg-white
                border border-brand-sky
                rounded-[20px]
                text-brand-royal text-xs font-medium leading-normal capitalize
                transition-colors hover:bg-[#f0f4ff] whitespace-nowrap
              "
              style={{ fontFamily: "'Poppins', sans-serif" }}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </aside>
  );
}
