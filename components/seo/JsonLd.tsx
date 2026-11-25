"use client";

import { useEffect, useSyncExternalStore } from "react";
import { jsonLdText } from "@/lib/seo/jsonld";

const subscribe = () => () => undefined;

/**
 * Structured data (JSON-LD) for one node. The tag is written into the server HTML (crawlers and first load) and then
 * managed by this component's effect on client navigations. React never creates a <script> element while rendering on
 * the client, which is what triggered "Encountered a script tag while rendering React component". Duplicates are
 * prevented: there is one element per `id`, replaced when the data changes and removed on unmount.
 */
export default function JsonLd({ id, data }: { id: string; data: unknown }) {
  const text = jsonLdText(data);
  // Server render and hydration read `true` (the tag is part of the HTML). Later client renders read `false`.
  const inServerHtml = useSyncExternalStore(subscribe, () => false, () => true);
  useEffect(() => {
    if (inServerHtml) return;
    const element = document.createElement("script");
    element.type = "application/ld+json";
    element.id = id;
    element.textContent = text;
    document.getElementById(id)?.remove();
    document.head.appendChild(element);
    return () => { element.remove(); };
  }, [id, text, inServerHtml]);
  return inServerHtml ? <script id={id} type="application/ld+json" dangerouslySetInnerHTML={{ __html: text }} /> : null;
}
