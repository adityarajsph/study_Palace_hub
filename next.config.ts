import type { NextConfig } from "next";
import { cloudinaryApiOrigin } from "./lib/cms/cloudinary-url";

function cmsStorageImagePattern() {
  const base = process.env.CMS_S3_PUBLIC_BASE_URL;
  if (!base) return undefined;
  try {
    const parsed = new URL(base);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return undefined;
    const prefix = parsed.pathname.replace(/\/$/, "");
    return { protocol: "https" as const, hostname: parsed.hostname, port: "", pathname: `${prefix}/**` };
  } catch { return undefined; }
}

/**
 * Cloudinary media (CMS_STORAGE_DRIVER=cloudinary, lib/cms/storage-cloudinary.ts): res.cloudinary.com is shared by
 * every Cloudinary account, so only this account's public image path is allowed. Set whenever the cloud name is
 * configured, so already-stored Cloudinary images keep rendering if the upload driver is later switched.
 */
const cloudinaryCloud = /^[a-z0-9_-]{1,64}$/i.test(process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "") ? process.env.CLOUDINARY_CLOUD_NAME!.trim() : undefined;
/** Admin screens upload straight to Cloudinary (signed, lib/cms/cloudinary-direct.ts): only then may connect-src name its API origin. */
const cloudinaryDirectUploads = process.env.CMS_STORAGE_DRIVER === "cloudinary" && Boolean(cloudinaryCloud);
const cloudinaryImagePattern = cloudinaryCloud
  ? { protocol: "https" as const, hostname: "res.cloudinary.com", port: "", pathname: `/${cloudinaryCloud}/image/upload/**` }
  : undefined;

/** Origin of an optional absolute URL from the environment, or undefined. */
function originOf(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:" ? url.origin : undefined; } catch { return undefined; }
}

const isDev = process.env.NODE_ENV === "development";
/** HTTPS-only protections are sent only when the configured public site is HTTPS (read when the app is built/started). */
const httpsSite = process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ?? false;

/**
 * Content-Security-Policy without nonces (node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md,
 * "Without Nonces"): Next.js injects inline bootstrap scripts and the site uses inline styles, so scripts and
 * styles need 'unsafe-inline'. Nonces would force dynamic rendering of every page; not adopted. Every other
 * source is listed explicitly:
 *  - images: this site, data:/blob: (editor previews), the approved CMS image hosts (lib/cms/validation.ts
 *    #isSafeCountryImage: Unsplash, flagcdn, Figma, the S3 public base, this account's Cloudinary image path)
 *    and YouTube still images;
 *  - fonts/styles: Google Fonts (app/globals.css @import);
 *  - frames: the embed hosts the CMS accepts (YouTube, youtube-nocookie, Vimeo player) and the About Us Google
 *    Maps embed (components/about-us/LocationMap.tsx: maps.google.com, which redirects to www.google.com/maps/embed);
 *  - connections: this site only (development adds the hot-reload websocket and eval).
 */
function contentSecurityPolicy(frameAncestors: "'self'" | "'none'", adminUploads = false) {
  const storage = originOf(process.env.CMS_S3_PUBLIC_BASE_URL);
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://www.youtube.com/iframe_api https://www.youtube.com/s/player/${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    `img-src 'self' data: blob: https://images.unsplash.com https://flagcdn.com https://www.figma.com https://img.youtube.com https://i.ytimg.com${storage ? ` ${storage}` : ""}${cloudinaryCloud ? ` https://res.cloudinary.com/${cloudinaryCloud}/image/upload/` : ""}`,
    "media-src 'self'",
    "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://maps.google.com https://www.google.com/maps/embed",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}${adminUploads && cloudinaryDirectUploads ? ` ${cloudinaryApiOrigin()}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
    ...(httpsSite ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

/** Features no page uses are switched off; autoplay, fullscreen and picture-in-picture stay available to video embeds. */
const PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=(), usb=()";
// browsing-topics(()) was removed: no target browser recognizes the directive (it logs
// "Unrecognized feature: 'browsing-topics'"), so it enforces nothing. The remaining
// directives keep camera/microphone/geolocation/payment/usb disabled.

/** Every route. HSTS only for an HTTPS site, without includeSubDomains/preload (a domain-wide decision for the owner). */
const SITE_SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy("'self'") },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
  ...(httpsSite ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

/**
 * Admin screens (including Publish/Unpublish) must never be framed by any site (clickjacking). The complete header
 * set for admin paths: the site-wide rule excludes them rather than relying on a later rule overriding it.
 */
const ADMIN_SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy("'none'", true) },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
  ...(httpsSite ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  /* config options here */
  // The isolated test server (npm run test:server) builds into its own directory so it never
  // shares the development server's build cache. Unset everywhere else, so production uses .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The test server registers its generated types in its own tsconfig, never the project's.
  ...(process.env.NEXT_DIST_DIR ? { typescript: { tsconfigPath: "tsconfig.test.json" } } : {}),
  // No "X-Powered-By: Next.js" (needless fingerprinting).
  poweredByHeader: false,
  // Dev only: lets a browser on the LAN (e.g. a phone) load the dev server's /_next resources and HMR socket.
  // Without it Next 16 rejects the HMR WebSocket for this origin and the page never hydrates.
  allowedDevOrigins: ["192.168.1.5"],
  async headers() {
    return [
      // Admin paths are excluded so they get only the admin set: some hosts (AWS Amplify) do not let a later rule
      // override an earlier one, so the site CSP (connect-src 'self') blocked direct Cloudinary uploads.
      { source: "/:path((?!admin(?:/|$)|api/admin(?:/|$)).*)", headers: SITE_SECURITY_HEADERS },
      { source: "/admin/:path*", headers: ADMIN_SECURITY_HEADERS },
      { source: "/admin", headers: ADMIN_SECURITY_HEADERS },
      { source: "/api/admin/:path*", headers: ADMIN_SECURITY_HEADERS },
      // Uploaded CMS files (optimised images and PDF brochures) are served exactly as stored. Names are unique
      // UUIDs and never overwritten (a replacement is a new file), so browsers may cache them for a year.
      {
        source: "/uploads/cms/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      // An uploaded SVG opened directly (not through <img>) runs no script and makes no request: a second layer
      // behind the upload-time SVG sanitising. Not applied to PDFs, whose built-in viewers refuse sandboxing.
      {
        source: "/uploads/cms/:path(.+\\.svg)",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox" }],
      },
    ];
  },
  // Legacy nested address of a university that is now served at its root URL (verified: root returns 200).
  // The nested route cannot resolve it (no China post or CMS page links it), so it would 404 without this.
  async redirects() {
    return [
      {
        source: "/mbbs-abroad/mbbs-in-china/peking-university-health-science-center",
        destination: "/peking-university-health-science-center",
        permanent: true, // Next.js sends 308 for permanent redirects
      },
    ];
  },
  images: {
    remotePatterns: [
      // unsplash.com
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**', 
      },
      // flagcdn.com
      {
        protocol: 'https',
        hostname: 'flagcdn.com',
        port: '',
        pathname: '/**',
      },
            {
        protocol: 'https',
        hostname: 'www.figma.com',
        port: '',
        pathname: '/**',
      },
      ...(cmsStorageImagePattern() ? [cmsStorageImagePattern()!] : []),
      ...(cloudinaryImagePattern ? [cloudinaryImagePattern] : []),
    ],
  },
  devIndicators: false
};

export default nextConfig;
