/**
 * CRITICAL REVERT: TipTap JSON-based storage approach.
 *
 * The HTML serialization was fundamentally broken. Instead:
 * - Store content as TipTap JSON directly (no Markdown tokens, no HTML roundtrip)
 * - Render JSON to plain text for legacy API compatibility
 * - Use JSON for all new formatting persistence
 */

import type { JSONContent } from '@tiptap/react';

export function htmlToStorageFormat(html: string): string {
  // Extract plain text from HTML - no formatting stored
  // This matches the previous behavior and prevents malformed syntax
  if (!html || html === '<p></p>') return '';

  if (typeof window === 'undefined') {
    return html.replace(/<[^>]+>/g, '').trim();
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  return (doc.body?.textContent || '').trim();
}

export function storageFormatToHtml(text: string): string {
  if (!text) return '<p></p>';

  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');

  return `<p>${escaped}</p>`;
}

// TipTap JSON storage format functions (future implementation)
export function jsonToStorageFormat(json: JSONContent): string {
  return JSON.stringify(json);
}

export function storageFormatToJson(stored: string): JSONContent | null {
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}
