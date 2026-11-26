/**
 * Inline Blog content renderer for use inside p, span, div and other elements.
 * Handles both TipTap JSON and legacy Markdown/plain text formats.
 * Renders only inline formatting marks (no p tags, no block-level elements).
 */

import { ReactNode } from 'react';
import { jsonToInlineHtml, isJsonContent } from '@/lib/cms/blogs/rich-text-json';

interface RichContentInlineProps {
  content: string;
  className?: string;
}

/**
 * Render Blog content (TipTap JSON or legacy plain text/Markdown) as inline elements.
 * Safe for use inside p, span, div or other inline containers.
 * Auto-detects format and renders appropriately without wrapping in block elements.
 */
export default function RichContentInline({
  content,
  className = '',
}: RichContentInlineProps): ReactNode {
  if (!content?.trim()) return null;

  // Compute HTML outside JSX so the try/catch guards only parsing and conversion.
  // A null result means plain-text display (legacy content or any parse failure).
  let html: string | null = null;
  try {
    if (isJsonContent(content)) {
      html = jsonToInlineHtml(JSON.parse(content));
    }
  } catch {
    html = null;
  }

  if (html !== null) {
    return (
      <span
        className={`[&_a]:text-blue-600 [&_a]:underline hover:[&_a]:text-blue-700 [&_strong]:font-bold [&_em]:italic ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  // Legacy plain text, or fallback when parsing fails
  return <span className={className}>{content}</span>;
}
