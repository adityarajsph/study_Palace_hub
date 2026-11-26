/**
 * Structured rich-text JSON format using TipTap's document model.
 *
 * Store: TipTap JSON directly (not Markdown, not HTML)
 * Render: JSON → semantic HTML (safe, validated)
 * Backward compatibility: Detect and handle legacy plain text
 */

import type { JSONContent } from '@tiptap/react';

/** Create empty paragraph */
export function createEmptyDocument(): JSONContent {
  return {
    type: 'doc',
    content: [{ type: 'paragraph' }],
  };
}

/** Create document from plain text (backward compatibility) */
export function plainTextToJson(text: string): JSONContent {
  if (!text?.trim()) return createEmptyDocument();

  const paragraphs = text
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((p) => ({
      type: 'paragraph' as const,
      content: [{ type: 'text', text: p.trim() }],
    }));

  return {
    type: 'doc',
    content: paragraphs.length ? paragraphs : [{ type: 'paragraph' }],
  };
}

/** Detect if content is JSON (new format) or plain text (legacy) */
export function isJsonContent(content: string): boolean {
  if (!content) return false;
  try {
    const parsed = JSON.parse(content);
    return parsed?.type === 'doc';
  } catch {
    return false;
  }
}

/** Load content: auto-detect format */
export function loadContent(content: string): JSONContent {
  if (isJsonContent(content)) {
    return JSON.parse(content);
  }
  // Legacy plain text
  return plainTextToJson(content);
}

/** Render JSON to safe HTML (block mode: wraps content in p tags) */
export function jsonToHtml(json: JSONContent): string {
  if (!json || !json.content) return '<p></p>';

  const renderNode = (node: JSONContent): string => {
    if (!node) return '';

    switch (node.type) {
      case 'doc':
        return node.content?.map(renderNode).join('') || '';

      case 'paragraph':
        return `<p>${node.content?.map(renderNode).join('') || ''}</p>`;

      case 'text': {
        let text = (node.text || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

        // Apply marks
        if (node.marks) {
          for (const mark of node.marks) {
            if (mark.type === 'bold') text = `<strong>${text}</strong>`;
            if (mark.type === 'italic') text = `<em>${text}</em>`;
            if (mark.type === 'underline') text = `<u>${text}</u>`;
            if (mark.type === 'link') text = `<a href="${mark.attrs?.href || ''}">${text}</a>`;
            if (mark.type === 'textStyle' && mark.attrs?.fontSize) {
              const size = mark.attrs.fontSize;
              if (/^\d{1,3}px$/.test(size)) {
                text = `<span style="font-size: ${size}">${text}</span>`;
              }
            }
          }
        }

        return text;
      }

      case 'hardBreak':
        return '<br>';

      default:
        return node.content?.map(renderNode).join('') || '';
    }
  };

  return json.content.map(renderNode).join('');
}

/** Render JSON to inline HTML (no p tag wrappers, only inline elements, paragraphs separated by <br>) */
export function jsonToInlineHtml(json: JSONContent): string {
  if (!json || !json.content) return '';

  const renderNode = (node: JSONContent): string => {
    if (!node) return '';

    switch (node.type) {
      case 'doc':
        // Join paragraphs with <br> for inline mode
        return node.content?.map(renderNode).filter(Boolean).join('<br>') || '';

      case 'paragraph': {
        const text = node.content?.map(renderNode).join('') || '';
        // Return the text content without p wrapper
        return text;
      }

      case 'text': {
        let text = (node.text || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

        // Apply marks
        if (node.marks) {
          for (const mark of node.marks) {
            if (mark.type === 'bold') text = `<strong>${text}</strong>`;
            if (mark.type === 'italic') text = `<em>${text}</em>`;
            if (mark.type === 'underline') text = `<u>${text}</u>`;
            if (mark.type === 'link') text = `<a href="${mark.attrs?.href || ''}">${text}</a>`;
            if (mark.type === 'textStyle' && mark.attrs?.fontSize) {
              const size = mark.attrs.fontSize;
              if (/^\d{1,3}px$/.test(size)) {
                text = `<span style="font-size: ${size}">${text}</span>`;
              }
            }
          }
        }

        return text;
      }

      case 'hardBreak':
        return '<br>';

      default:
        return node.content?.map(renderNode).join('') || '';
    }
  };

  return json.content.map(renderNode).filter(Boolean).join('<br>');
}

/** Validate JSON for safe rendering */
export function validateRichText(json: JSONContent): { valid: boolean; error?: string } {
  if (!json || json.type !== 'doc') {
    return { valid: false, error: 'Invalid document structure' };
  }

  const validateNode = (node: JSONContent): boolean => {
    // Allow only specific node types
    const allowedNodes = ['doc', 'paragraph', 'text', 'hardBreak'];
    if (!allowedNodes.includes(node.type)) return false;

    // Validate marks
    if (node.marks) {
      for (const mark of node.marks) {
        const allowedMarks = ['bold', 'italic', 'underline', 'link', 'textStyle'];
        if (!allowedMarks.includes(mark.type)) return false;

        // Validate mark attributes
        if (mark.type === 'link') {
          const href = mark.attrs?.href || '';
          // Allow only internal paths and HTTPS URLs
          if (href && !href.startsWith('/') && !href.startsWith('https://')) {
            return false;
          }
        }

        if (mark.type === 'textStyle' && mark.attrs?.fontSize) {
          // Only allow preset sizes
          const size = mark.attrs.fontSize;
          if (!/^(12|14|16|18|20|22|24|28|32)px$/.test(size)) {
            return false;
          }
        }
      }
    }

    // Recursively validate children
    if (node.content) {
      return node.content.every(validateNode);
    }

    return true;
  };

  return validateNode(json) ? { valid: true } : { valid: false, error: 'Invalid content' };
}
