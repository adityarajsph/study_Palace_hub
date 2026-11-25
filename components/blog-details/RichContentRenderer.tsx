/**
 * Universal Blog content renderer.
 * Handles both TipTap JSON and legacy Markdown/plain text formats.
 * Renders all formatting marks and content as semantic HTML.
 */

import { ReactNode } from 'react';
import { loadContent, jsonToHtml, isJsonContent } from '@/lib/cms/blogs/rich-text-json';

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

  try {
    // Check if it's TipTap JSON format
    if (isJsonContent(content)) {
      const json = JSON.parse(content);
      const html = jsonToHtml(json);
      return (
        <div
          className={`prose prose-sm max-w-none [&_a]:text-blue-600 [&_a]:underline hover:[&_a]:text-blue-700 [&_strong]:font-bold [&_em]:italic ${className}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    // Legacy plain text (no special rendering needed, just display)
    return <div className={className}>{content}</div>;
  } catch (err) {
    // Fallback to plain text if anything fails
    return <div className={className}>{content}</div>;
  }
}
