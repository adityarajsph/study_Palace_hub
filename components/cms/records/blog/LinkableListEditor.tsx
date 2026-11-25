'use client';

/**
 * List item editor for Blog checklist, bullet lists, etc.
 * Each item can contain hyperlinks.
 */
import { useRef, useState } from 'react';
import { Link2 } from 'lucide-react';
import InternalLinkPickerModal from './InternalLinkPickerModal';

interface LinkableListEditorProps {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  rows?: number;
  hint?: string;
}

const field = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100';

export default function LinkableListEditor({
  label,
  items,
  onChange,
  rows = 4,
  hint,
}: LinkableListEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(() => items.join('\n'));
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [selectionRange, setSelectionRange] = useState({ start: 0, end: 0 });

  const handleBlur = () => {
    const lines = text.split('\n');
    const normalized = lines.map(line => line.trim()).filter(Boolean);
    onChange(normalized);
  };

  const updateSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const content = text.slice(start, end);
    setSelectionRange({ start, end });
    setSelectedText(content);
  };

  const handleSelectionChange = () => {
    updateSelection();
  };

  const addLink = () => {
    if (selectedText.trim()) {
      setShowLinkPicker(true);
    }
  };

  const insertLink = (url: string, linkText: string) => {
    const { start, end } = selectionRange;
    const before = text.slice(0, start);
    const after = text.slice(end);
    const markdown = `[${linkText}](${url})`;
    const next = `${before}${markdown}${after}`;

    setText(next);
    setShowLinkPicker(false);

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const newPos = start + markdown.length;
        textareaRef.current.setSelectionRange(newPos, newPos);
        setTimeout(() => updateSelection(), 0);
      }
    }, 0);
  };

  const isLinkSelected = /^\[([^\]]+)\]\(([^)]+)\)$/.test(selectedText);
  const hasSelection = selectedText.trim().length > 0;

  return (
    <>
      <label className="block min-w-0 text-xs font-semibold text-slate-700">
        {label}
        {hint && <div className="mt-0.5 font-normal text-slate-500">{hint}</div>}

        {/* Toolbar */}
        <div className="mt-1.5 flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-200 bg-slate-50 p-1.5">
          <button
            type="button"
            onClick={addLink}
            disabled={!hasSelection}
            onMouseDown={(e) => e.preventDefault()}
            title="Add link to selected text"
            className="grid size-8 place-items-center rounded-md text-slate-600 hover:bg-white hover:text-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Link2 size={15} />
          </button>
        </div>

        {/* Editor */}
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onMouseUp={handleSelectionChange}
          onKeyUp={handleSelectionChange}
          onSelect={handleSelectionChange}
          onBlur={handleBlur}
          rows={rows}
          className={`${field} resize-y rounded-t-none border-t-0`}
          placeholder={hint ? '' : 'One item per line'}
        />
      </label>

      {/* Link picker modal */}
      {showLinkPicker && (
        <InternalLinkPickerModal
          selectedText={selectedText}
          onSelect={(selection) => insertLink(selection.url, selection.text)}
          onCancel={() => setShowLinkPicker(false)}
        />
      )}
    </>
  );
}
