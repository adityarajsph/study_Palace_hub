"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * An inline script that belongs to the server HTML only (for example a listener that must exist before hydration).
 * It is emitted with the server HTML and on hydration; later client renders do not create a script element, so React
 * never warns about a script inside a component on client navigation.
 */
export default function ServerScript({ code }: { code: string }) {
  const inServerHtml = useSyncExternalStore(subscribe, () => false, () => true);
  return inServerHtml ? <script dangerouslySetInnerHTML={{ __html: code }} /> : null;
}
