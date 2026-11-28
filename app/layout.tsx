import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import type { ReactNode } from "react";
import { siteOrigin } from "@/lib/cms/blogs/seo";

// ─────────────────────────────────────────────────────────────────────────────
// ALL project fonts loaded once here via next/font (zero render-blocking).
// Do NOT use @import url(...) inside <style> tags in any component — that
// causes duplicate network requests and blocks compilation + rendering.
// ─────────────────────────────────────────────────────────────────────────────

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  // Resolves relative Open Graph / canonical URLs to absolute ones.
  metadataBase: new URL(siteOrigin()),

  title: "Study Palace Hub | MBBS Abroad Consultants in India",

  description:
    "Study MBBS abroad with Study Palace Hub. Explore medical universities, affordable fees, admission guidance, expert counselling and visa assistance.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased scrollbar-thin`}
    >
      <body className="min-h-full w-full flex flex-col scrollbar-thin">
        {children}
      </body>
    </html>
  );
}
