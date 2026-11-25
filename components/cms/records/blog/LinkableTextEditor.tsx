'use client';

/**
 * Visual rich-text editor for Blog content fields.
 * Uses TipTap JSON format (not Markdown tokens) for structured formatting.
 * Supports bold, italic, links, and font sizes with full mark composition.
 */
import RichTextEditorV2 from './RichTextEditorV2';

interface LinkableTextEditorProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  rows?: number;
  error?: string;
  placeholder?: string;
}

export default function LinkableTextEditor({
  label,
  value,
  onChange,
  multiline = false,
  rows = 4,
  error,
  placeholder,
}: LinkableTextEditorProps) {
  return (
    <RichTextEditorV2
      label={label}
      value={value}
      onChange={onChange}
      error={error}
      placeholder={placeholder}
    />
  );
}
