/**
 * BenefitsGallery — Figma nodes 346:5860 (desktop) + 796:1713 (mobile)
 * Partner With Us page — 5th component
 *
 * Desktop: 3-column photo mosaic
 *   Left col:  2 stacked square images (260×260)
 *   Center:    1 tall image (541×542) — spans full height
 *   Right col: 2 stacked square images (260×260)
 *   Each photo: rounded-xl, dark gradient overlay, label at bottom-left
 *
 * Mobile: stacked single-column full-width images (240px tall each)
 *   Gradient heading + subtitle, 4 images, "Become a Partner" button
 */

import OptionalImage from "@/components/ui/OptionalImage";
import { Button, ButtonLink } from "@/components/ui/Button";

// ── Arrow icon ────────────────────────────────────────────────────────────────
function ArrowRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M3 8H13M13 8L9 4M13 8L9 12"
        stroke="white"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ── Photo card data ───────────────────────────────────────────────────────────
/** One desktop mosaic tile (CMS row). An empty `image` keeps the original photo of that tile. */
export type GalleryPhoto = { image: string; title: string; subtitle: string };
/** One phone photo (CMS row). An empty `image` keeps the original photo at that position. */
export type GalleryMobilePhoto = { image: string; title: string };

/** Original "Benefits of Partnership" content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  heading: "Benefits of Partnership",
  description:
    "Lorem ipsum dolor sit amet consectetur adipiscing eli mattis sit phasellus mollis sit aliquam sit nullam.",
  /**
   * Desktop mosaic, by position: 1–2 = left column, 3 = large centre tile, 4–5 = right column.
   * Tiles beyond the fifth are not shown.
   */
  desktopPhotos: [
    {
      image:    "https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=800&q=80",
      title:    "Shared Expertise",
      subtitle: "Leverage our knowledge and resources.",
    },
    {
      image:    "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800&q=80",
      title:    "Innovative Solutions",
      subtitle: "Co-create cutting-edge programs/services.",
    },
    {
      image:    "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=800&q=80",
      title:    "Skill Exchange",
      subtitle: "Celebrate individuals who have made a meaningful difference. Fill out the nomination form to bestow a prestigious title.",
    },
    {
      image:    "", // removed: remote file returns 404 (owner input)
      title:    "Expanded Reach",
      subtitle: "Access new audiences and markets.",
    },
    {
      image:    "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?w=800&q=80",
      title:    "Sustainable Impact",
      subtitle: "Drive meaningful change together.",
    },
  ] as GalleryPhoto[],
  /** Phone layout: stacked photos (separate, smaller assets). */
  mobilePhotos: [
    { image: "https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=600&q=80", title: "Shared Expertise" },
    { image: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=600&q=80", title: "Innovative Solutions" },
    { image: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=600&q=80", title: "Skill Exchange" },
    { image: "", title: "Expanded Reach" }, // removed: remote file returns 404 (owner input)
  ] as GalleryMobilePhoto[],
  /** Gradient button: one label on tablets / desktops, another on phones. */
  desktopCtaLabel: "Request Quote",
  mobileCtaLabel: "Become a Partner",
  /** "Request Quote" / "Become a Partner" open the partner form on this page; "" = non-navigating button. */
  ctaHref: "#partner-contact",
};

type BenefitsGalleryProps = {
  heading?: string;
  description?: string;
  desktopPhotos?: GalleryPhoto[];
  mobilePhotos?: GalleryMobilePhoto[];
  desktopCtaLabel?: string;
  mobileCtaLabel?: string;
  ctaHref?: string;
};

interface PhotoItem {
  src: string;
  title: string;
  subtitle?: string;
  /** Original photo of this tile, used when `src` is empty/invalid. */
  fallback?: string;
}

interface PhotoTileProps {
  photo: PhotoItem;
  height?: number;
  width?: number;
}

// ── Reusable photo tile ───────────────────────────────────────────────────────
function PhotoTile({ photo, height = 260, width }: PhotoTileProps) {
  return (
    <div
      className="relative overflow-hidden rounded-xl group shrink-0"
      style={{ width: width ?? "100%", height }}
    >
      {/* Image */}
      <OptionalImage
        src={photo.src}
        fallback={photo.fallback}
        alt={photo.title}
        fill
        className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
        unoptimized
        sizes="(max-width: 768px) 100vw, 33vw"
      />
      {/* Dark gradient overlay — bottom heavy */}
      <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 to-transparent rounded-xl" />

      {/* Label */}
      <div className="absolute bottom-3 left-3 flex flex-col gap-1">
        <p
          className="text-white font-bold text-base leading-snug"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          {photo.title}
        </p>
        {photo.subtitle && (
          <p
            className="text-[#b3b3b3] text-xs leading-normal font-normal"
            style={{ fontFamily: "'Open Sans', sans-serif" }}
          >
            {photo.subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function BenefitsGallery({
  heading = DEFAULT_CONTENT.heading,
  description = DEFAULT_CONTENT.description,
  desktopPhotos = DEFAULT_CONTENT.desktopPhotos,
  mobilePhotos = DEFAULT_CONTENT.mobilePhotos,
  desktopCtaLabel = DEFAULT_CONTENT.desktopCtaLabel,
  mobileCtaLabel = DEFAULT_CONTENT.mobileCtaLabel,
  ctaHref = DEFAULT_CONTENT.ctaHref,
}: BenefitsGalleryProps = {}) {
  // Desktop mosaic slots by position (see DEFAULT_CONTENT.desktopPhotos).
  const tile = (index: number): (GalleryPhoto & { fallback?: string }) | undefined => {
    const photo = desktopPhotos[index];
    return photo ? { ...photo, fallback: DEFAULT_CONTENT.desktopPhotos[index]?.image } : undefined;
  };
  const leftTiles = [tile(0), tile(1)].filter((photo) => photo !== undefined);
  const centreTile = tile(2);
  const rightTiles = [tile(3), tile(4)].filter((photo) => photo !== undefined);

  const ctaClassName = `h-14 sm:h-16 w-full sm:w-auto sm:px-8 rounded-xl text-white font-semibold text-base sm:text-lg transition-opacity hover:opacity-90 
          active:scale-[0.98] shadow-none`;
  const ctaStyle = {
    fontFamily: "Inter, sans-serif",
    backgroundImage:
      "linear-gradient(142deg, #00923F 12.704%, #3163FF 87.17%)",
  };

  return (
    <section className="w-full px-4 sm:px-8 lg:px-16 xl:px-20 py-12 lg:py-20">
      <div className="max-w-276.25 mx-auto flex flex-col items-center gap-14 lg:gap-17.5">

        {/* ── Header (both screens) ── */}
        <div className="flex flex-col items-center gap-6 text-center w-full">
          <h2
            className="font-extrabold bg-clip-text text-transparent w-full"
            style={{
              fontFamily: "Inter, sans-serif",
              fontSize: "clamp(28px, 3.33vw, 48px)",
              lineHeight: 1.3,
              backgroundImage:
                "linear-gradient(169.49deg, #00923F 12.704%, #3163FF 87.17%)",
            }}
          >
            {heading}
          </h2>
          <p
            className="text-[#6d758f] font-light leading-relaxed max-w-128.5"
            style={{
              fontFamily: "'Lexend', sans-serif",
              fontSize: "clamp(14px, 1.04vw, 18px)",
              lineHeight: "27px",
            }}
          >
            {description}
          </p>
        </div>

        {/* ══════════════════════════════════════════
            DESKTOP photo mosaic (hidden below sm)
        ══════════════════════════════════════════ */}
        {/* 3-column layout from lg: its two fixed 260px columns left the centre tile ~140px wide on tablets. */}
        <div className="hidden lg:flex gap-5.5 w-full items-stretch">

          {/* Left col — 2 stacked squares */}
          <div className="flex flex-col gap-5.5 shrink-0" style={{ width: 260 }}>
            {leftTiles.map((photo, i) => (
              <PhotoTile key={i} photo={{ src: photo.image, title: photo.title, subtitle: photo.subtitle, fallback: photo.fallback }} width={260} height={260} />
            ))}
          </div>

          {/* Center — tall image */}
          {centreTile && (
          <div className="relative overflow-hidden rounded-xl group flex-1" style={{ minHeight: 542 }}>
            <OptionalImage
              src={centreTile.image}
              fallback={centreTile.fallback}
              alt={centreTile.title}
              fill
              className="object-cover transition-transform duration-500 group-hover:scale-105"
              unoptimized
              sizes="541px"
            />
            <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/10 to-transparent rounded-xl" />
            <div className="absolute bottom-11 left-6 right-6 flex flex-col gap-2">
              <p
                className="text-white text-2xl leading-9"
                style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}
              >
                {centreTile.title}
              </p>
              <p
                className="text-white/80 text-base leading-snug font-normal line-clamp-3"
                style={{ fontFamily: "Inter, sans-serif" }}
              >
                {centreTile.subtitle}
              </p>
            </div>
          </div>
          )}

          {/* Right col — 2 stacked squares */}
          <div className="flex flex-col gap-5.5 shrink-0" style={{ width: 260 }}>
            {rightTiles.map((photo, i) => (
              <div
                key={i}
                className="relative overflow-hidden rounded-xl group shrink-0"
                style={{ width: 260, height: 260 }}
              >
                <OptionalImage
                  src={photo.image}
                  fallback={photo.fallback}
                  alt={photo.title}
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                  unoptimized
                  sizes="260px"
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 to-transparent rounded-xl" />
                <div className="absolute bottom-3 left-3 flex flex-col gap-1">
                  <p className="text-white font-bold text-base leading-snug" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                    {photo.title}
                  </p>
                  <p className="text-[#b3b3b3] text-xs leading-normal" style={{ fontFamily: "'Open Sans', sans-serif" }}>
                    {photo.subtitle}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ══════════════════════════════════════════
            MOBILE stacked images (hidden on sm+)
        ══════════════════════════════════════════ */}
        <div className="flex lg:hidden flex-col gap-4 w-full">
          {mobilePhotos.map((photo, i) => (
            <div
              key={i}
              className="relative w-full overflow-hidden rounded-xl"
              style={{ height: 240 }}
            >
              <OptionalImage
                src={photo.image}
                fallback={DEFAULT_CONTENT.mobilePhotos[i]?.image}
                alt={photo.title}
                fill
                className="object-cover object-center"
                unoptimized
                sizes="100vw"
              />
              {/* diagonal gradient from bottom-left */}
              <div
                className="absolute inset-0 rounded-xl"
                style={{
                  backgroundImage:
                    "linear-gradient(53.9deg, rgba(0,0,0,0.867) 33.333%, rgba(0,0,0,0) 53.333%)",
                }}
              />
              <div className="absolute bottom-4 left-4">
                <p
                  className="text-white font-bold text-base leading-relaxed"
                  style={{ fontFamily: "'Lexend', sans-serif" }}
                >
                  {photo.title}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* ── CTA button ── */}
        {/* Desktop: "Request Quote" / Mobile: "Become a Partner" — both gradient */}
        {ctaHref && ctaHref !== "#" ? (
          <ButtonLink href={ctaHref} variant="brand" className={ctaClassName} style={ctaStyle}>
            <span className="hidden sm:inline">{desktopCtaLabel}</span>
            <span className="sm:hidden">{mobileCtaLabel}</span>
            <ArrowRight />
          </ButtonLink>
        ) : (
        <Button variant="brand"
          rightIcon={<ArrowRight />}
          className={ctaClassName}
          style={ctaStyle}
        >
          <span className="hidden sm:inline">{desktopCtaLabel}</span>
          <span className="sm:hidden">{mobileCtaLabel}</span>
        </Button>
        )}

      </div>
    </section>
  );
}
