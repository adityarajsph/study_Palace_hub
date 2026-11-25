/**
 * Safe JSON for an inline <script type="application/ld+json">: every character that could end or open markup inside a
 * script element (<, >, &) and the two line separators are written as unicode escapes (the six characters `\u003c`,
 * not the character itself). The result is still valid JSON and parses back to the same value.
 */
export function jsonLdText(value: unknown): string {
  return (JSON.stringify(value) ?? "null")
    .replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
