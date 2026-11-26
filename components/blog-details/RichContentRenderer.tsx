/**
 * Universal Blog content renderer.
 * Handles both TipTap JSON and legacy Markdown/plain text formats.
 * Renders all formatting marks and content as semantic HTML.
 */

import { ReactNode } from 'react';
import { jsonToHtml, isJsonContent } from '@/lib/cms/blogs/rich-text-json';

interface RichContentProps {
  content: string;
  className?: string;
}

/**
 * Render Blog content (TipTap JSON or legacy plain text/Markdown).
 * Auto-detects format and renders appropriately.
 */
export default function RichContentRenderer({
  content,
  className = '',
}: RichContentProps): ReactNode {
  if (!content?.trim()) return null;

  // Compute HTML outside JSX so the try/catch guards only parsing and conversion.
  // A null result means plain-text display (legacy content or any parse failure).
  let html: string | null = null;
  try {
    if (isJsonContent(content)) {
      html = jsonToHtml(JSON.parse(content));
    }
  } catch {
    html = null;
  }

  if (html !== null) {
    return (
      <div
        className={`prose prose-sm max-w-none [&_a]:text-blue-600 [&_a]:underline hover:[&_a]:text-blue-700 [&_strong]:font-bold [&_em]:italic ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  // Legacy plain text, or fallback when parsing fails
  return <div className={className}>{content}</div>;
}
