'use client';

/**
 * Visual rich-text editor using TipTap JSON format.
 *
 * Key difference from V1: Store TipTap JSON directly, not Markdown tokens.
 * This eliminates serialization failures and supports all formatting marks simultaneously.
 *
 * Features:
 * - Bold, Italic
 * - Hyperlinks (blue, underlined, internal/external, with advanced settings)
 * - Font size (12px - 32px, with Default option)
 * - All marks work together
 * - Backward compatible with plain text
 */

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import { TextStyle } from '@tiptap/extension-text-style';
import { Extension } from '@tiptap/core';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link2, Trash2, Bold, Italic } from 'lucide-react';
import HyperlinkModal, { HyperlinkData } from './HyperlinkModal';
import { loadContent, jsonToHtml } from '@/lib/cms/blogs/rich-text-json';
import type { JSONContent } from '@tiptap/react';

const FontSize = Extension.create({
  name: 'fontSize',
  addOptions() {
    return { types: ['textStyle'] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.style.fontSize || null,
            renderHTML: (attributes) => {
              if (!attributes.fontSize) return {};
              return { style: `font-size: ${attributes.fontSize}` };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setFontSize: (fontSize: string) => ({ commands }: MarkCommandProps) => {
        return commands.setMark('textStyle', { fontSize });
      },
      unsetFontSize: () => ({ commands }: MarkCommandProps) => commands.unsetMark('textStyle'),
    };
  },
});

/** Subset of the Tiptap command props used by the FontSize extension. */
type MarkCommandProps = {
  commands: {
    setMark: (name: string, attributes?: Record<string, unknown>) => boolean;
    unsetMark: (name: string) => boolean;
  };
};

/** No external store: useSyncExternalStore is used only to know whether we are past hydration. */
const subscribeNoop = () => () => {};

interface RichTextEditorV2Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
}

const FONT_SIZES = ['Default', '12px', '14px', '16px', '18px', '20px', '22px', '24px', '26px', '28px', '30px', '32px'];

export default function RichTextEditorV2({
  label,
  value,
  onChange,
  placeholder = 'Enter text...',
  error,
}: RichTextEditorV2Props) {
  const [showHyperlinkModal, setShowHyperlinkModal] = useState(false);
  const [hyperlinkMode, setHyperlinkMode] = useState<'insert' | 'edit'>('insert');
  const [currentSelection, setCurrentSelection] = useState('');
  // false during SSR and hydration, true on the client afterwards (no setState in an effect).
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        code: false,
        horizontalRule: false,
        link: false,
      }),
      Link.configure({
        openOnClick: false,
        autolink: false,
        linkOnPaste: false,
      }),
      TextStyle,
      FontSize,
    ],
    content: jsonToHtml(loadContent(value)),
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      onChange(JSON.stringify(json));
    },
    onSelectionUpdate: ({ editor }) => {
      const { empty, $from, $to } = editor.state.selection;
      if (!empty) {
        const text = editor.state.doc.textBetween($from.pos, $to.pos);
        setCurrentSelection(text);
      } else {
        setCurrentSelection('');
      }
    },
  });

  useEffect(() => {
    if (editor && mounted && value) {
      const html = jsonToHtml(loadContent(value));
      if (html !== editor.getHTML()) {
        editor.commands.setContent(html);
      }
    }
  }, [value, editor, mounted]);

  if (!editor || !mounted) return null;

  const handleLinkClick = () => {
    // Check actual editor selection state, not stale React state
    const { empty } = editor.state.selection;
    const isInLink = editor.getAttributes('link').href;

    // Only open modal if text is selected or cursor is in an existing link
    if (empty && !isInLink) {
      return;
    }

    const attrs = editor.getAttributes('link');
    if (attrs.href) {
      // Edit existing link
      setHyperlinkMode('edit');
    } else {
      // Insert new link
      setHyperlinkMode('insert');
    }
    setShowHyperlinkModal(true);
  };

  const handleHyperlinkInsert = (data: HyperlinkData) => {
    const rel = data.rel?.join(' ') || undefined;

    editor
      .chain()
      .focus()
      .toggleLink({
        href: data.url,
        target: data.openInNewTab ? '_blank' : undefined,
        rel: rel,
      })
      .run();

    setShowHyperlinkModal(false);
  };

  const handleUnlink = () => {
    editor.chain().focus().unsetLink().run();
  };

  const getCurrentFontSize = () => {
    return editor.getAttributes('textStyle').fontSize || null;
  };

  const handleFontSizeChange = (size: string) => {
    if (size === 'Default') {
      editor.chain().focus().unsetFontSize().run();
    } else {
      editor.chain().focus().setFontSize(size).run();
    }
  };

  return (
    <div className="block min-w-0">
      <label className="text-xs font-semibold text-slate-700">
        {label}
        {error && <span className="ml-2 font-normal text-rose-700">{error}</span>}
      </label>

      {/* Toolbar - 5 controls only: Bold, Italic, Link, Unlink, Font-size */}
      <div className="mt-1.5 flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-200 bg-slate-50 p-1.5 flex-wrap">
        {/* Bold */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBold().run()}
          disabled={!editor.can().chain().focus().toggleBold().run()}
          className={`grid size-8 place-items-center rounded-md text-slate-600 ${
            editor.isActive('bold')
              ? 'bg-emerald-100 text-emerald-800'
              : 'hover:bg-white hover:text-emerald-800'
          }`}
          title="Bold (Ctrl+B)"
        >
          <Bold size={16} />
        </button>

        {/* Italic */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          disabled={!editor.can().chain().focus().toggleItalic().run()}
          className={`grid size-8 place-items-center rounded-md text-slate-600 ${
            editor.isActive('italic')
              ? 'bg-emerald-100 text-emerald-800'
              : 'hover:bg-white hover:text-emerald-800'
          }`}
          title="Italic (Ctrl+I)"
        >
          <Italic size={16} />
        </button>

        <div className="h-6 w-px bg-slate-300" />

        {/* Link */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleLinkClick}
          disabled={editor.state.selection.empty && !editor.isActive('link')}
          className={`grid size-8 place-items-center rounded-md ${
            editor.isActive('link')
              ? 'bg-emerald-100 text-emerald-800'
              : !editor.state.selection.empty
                ? 'text-slate-600 hover:bg-white hover:text-emerald-800'
                : 'text-slate-400 cursor-not-allowed opacity-50'
          }`}
          title={!editor.state.selection.empty || editor.isActive('link') ? 'Insert or Edit Link' : 'Select text to add a link'}
        >
          <Link2 size={15} />
        </button>

        {/* Unlink */}
        {editor.isActive('link') && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleUnlink}
            className="grid size-8 place-items-center rounded-md text-slate-600 hover:bg-white hover:text-rose-700"
            title="Remove Link"
          >
            <Trash2 size={15} />
          </button>
        )}

        <div className="h-6 w-px bg-slate-300" />

        {/* Font Size Dropdown */}
        <select
          value={getCurrentFontSize() || 'Default'}
          onChange={(e) => {
            const size = e.target.value;
            // Apply font size while preserving selection
            if (size === 'Default') {
              editor.chain().unsetFontSize().run();
            } else {
              editor.chain().setFontSize(size).run();
            }
          }}
          className="text-xs rounded border border-slate-200 px-2 py-1 bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-400 cursor-pointer"
          title="Font Size"
        >
          {FONT_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </div>

      {/* Editor */}
      <div className="rounded-b-lg border border-t-0 border-slate-200 bg-white overflow-hidden">
        <EditorContent
          editor={editor}
          className="prose prose-sm max-w-none p-3 text-slate-800 focus-visible:outline-none [&_a]:text-blue-600 [&_a]:underline [&_strong]:font-bold [&_em]:italic min-h-[100px]"
        />
      </div>

      {/* Hyperlink Modal - Insert or Edit */}
      {showHyperlinkModal && (
        <HyperlinkModal
          initialText={currentSelection}
          initialUrl={editor?.getAttributes('link')?.href || ''}
          initialOpenInNewTab={editor?.getAttributes('link')?.target === '_blank'}
          initialRel={editor?.getAttributes('link')?.rel?.split(' ') || []}
          onInsert={handleHyperlinkInsert}
          onCancel={() => setShowHyperlinkModal(false)}
          isEditing={hyperlinkMode === 'edit'}
        />
      )}
    </div>
  );
}
