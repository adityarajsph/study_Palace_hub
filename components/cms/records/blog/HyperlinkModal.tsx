'use client';

/**
 * Comprehensive hyperlink modal for Blog editor.
 * Supports both internal (pages, countries, universities, blogs) and external (HTTPS/HTTP) links.
 * Preserves text selection and applies proper link styling and security attributes.
 */

import { useState } from 'react';
import { X } from 'lucide-react';
import InternalLinkSearchInput from './InternalLinkSearchInput';

export interface HyperlinkData {
  text: string;
  url: string;
  openInNewTab?: boolean;
  rel?: string[];
}

interface HyperlinkModalProps {
  initialText?: string;
  initialUrl?: string;
  initialOpenInNewTab?: boolean;
  initialRel?: string[];
  onInsert: (data: HyperlinkData) => void;
  onCancel: () => void;
  isEditing?: boolean;
}

export default function HyperlinkModal({
  initialText = '',
  initialUrl = '',
  initialOpenInNewTab = false,
  initialRel = [],
  onInsert,
  onCancel,
  isEditing = false,
}: HyperlinkModalProps) {
  const [mode, setMode] = useState<'internal' | 'external'>(initialUrl.startsWith('/') ? 'internal' : 'external');
  const [text, setText] = useState(initialText);
  const [externalUrl, setExternalUrl] = useState(initialUrl.startsWith('/') ? '' : initialUrl);
  const [internalUrl, setInternalUrl] = useState(initialUrl.startsWith('/') ? initialUrl : '');
  const [openInNewTab, setOpenInNewTab] = useState(initialOpenInNewTab);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [nofollow, setNofollow] = useState(initialRel.includes('nofollow'));
  const [sponsored, setSponsored] = useState(initialRel.includes('sponsored'));
  const [ugc, setUgc] = useState(initialRel.includes('ugc'));
  const [urlError, setUrlError] = useState('');
  const [textError, setTextError] = useState('');

  const validateExternalUrl = (testUrl: string): boolean => {
    if (!testUrl.trim()) {
      setUrlError('URL is required');
      return false;
    }

    // Reject dangerous protocols
    if (testUrl.startsWith('javascript:') || testUrl.startsWith('data:')) {
      setUrlError('Invalid URL protocol');
      return false;
    }

    // Require https:// or http://
    if (!testUrl.startsWith('https://') && !testUrl.startsWith('http://')) {
      setUrlError('URL must start with https:// or http://');
      return false;
    }

    try {
      new URL(testUrl);
      setUrlError('');
      return true;
    } catch {
      setUrlError('Invalid URL format');
      return false;
    }
  };

  const handleInsert = () => {
    if (!text.trim()) {
      setTextError('Enter the text visitors will click.');
      return;
    }

    if (mode === 'external') {
      if (!validateExternalUrl(externalUrl)) return;
    } else {
      if (!internalUrl.trim()) {
        setUrlError('Select an internal link destination');
        return;
      }
    }

    const finalUrl = mode === 'external' ? externalUrl : internalUrl;
    const rel: string[] = [];

    if (nofollow) rel.push('nofollow');
    if (sponsored) rel.push('sponsored');
    if (ugc) rel.push('ugc');

    // Add noopener for external links opening in new tab
    if (mode === 'external' && openInNewTab && !rel.includes('noopener')) {
      rel.push('noopener');
    }

    onInsert({
      text,
      url: finalUrl,
      openInNewTab,
      rel: rel.length > 0 ? rel : undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {isEditing ? 'Edit Link' : 'Insert Link'}
          </h2>
          <button
            onClick={onCancel}
            className="rounded-md p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Link Text */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Link Text
          </label>
          <input
            type="text"
            value={text}
            aria-invalid={Boolean(textError)}
            aria-describedby={textError ? "blog-link-text-error" : undefined}
            onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) setTextError(''); }}
            placeholder="Text to display"
            className={`w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${textError ? "border-rose-500" : "border-slate-200"}`}
          />
          {textError && <p id="blog-link-text-error" className="mt-1 text-xs text-rose-700">{textError}</p>}
        </div>

        {/* Tabs */}
        <div className="mb-4 flex gap-2 border-b border-slate-200">
          <button
            onClick={() => setMode('internal')}
            className={`px-3 py-2 text-sm font-medium transition-colors ${
              mode === 'internal'
                ? 'border-b-2 border-emerald-600 text-emerald-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Internal Link
          </button>
          <button
            onClick={() => setMode('external')}
            className={`px-3 py-2 text-sm font-medium transition-colors ${
              mode === 'external'
                ? 'border-b-2 border-emerald-600 text-emerald-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            External Link
          </button>
        </div>

        {/* Internal Link Tab */}
        {mode === 'internal' && (
          <div className="mb-4">
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Select Destination
            </label>
            <InternalLinkSearchInput
              value={internalUrl}
              onChange={setInternalUrl}
            />
            {internalUrl && (
              <p className="mt-2 text-xs text-slate-600">
                Selected: <code className="text-emerald-700">{internalUrl}</code>
              </p>
            )}
          </div>
        )}

        {/* External Link Tab */}
        {mode === 'external' && (
          <div className="mb-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Website URL
            </label>
            <input
              type="url"
              value={externalUrl}
              onChange={(e) => {
                setExternalUrl(e.target.value);
                setUrlError('');
              }}
              placeholder="https://www.example.com"
              className={`w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 ${
                urlError
                  ? 'border-red-300 focus-visible:ring-red-400'
                  : 'border-slate-200 focus-visible:ring-emerald-400'
              }`}
            />
            {urlError && (
              <p className="mt-1 text-xs text-red-600">{urlError}</p>
            )}
          </div>
        )}

        {/* Open in New Tab */}
        <div className="mb-4 flex items-center gap-2">
          <input
            type="checkbox"
            id="openInNewTab"
            checked={openInNewTab}
            onChange={(e) => setOpenInNewTab(e.target.checked)}
            className="rounded border-slate-300"
          />
          <label
            htmlFor="openInNewTab"
            className="text-sm text-slate-700"
          >
            Open in new tab
          </label>
        </div>

        {/* Advanced Settings */}
        <div className="mb-4 border-t border-slate-200 pt-4">
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"
          >
            <span>{showAdvanced ? '▼' : '▶'}</span>
            Advanced Settings
          </button>

          {showAdvanced && (
            <div className="mt-3 space-y-2 pl-4">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="nofollow"
                  checked={nofollow}
                  onChange={(e) => setNofollow(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <label htmlFor="nofollow" className="text-xs text-slate-700">
                  Nofollow (does not pass search engine credit)
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="sponsored"
                  checked={sponsored}
                  onChange={(e) => setSponsored(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <label htmlFor="sponsored" className="text-xs text-slate-700">
                  Sponsored (paid link)
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="ugc"
                  checked={ugc}
                  onChange={(e) => setUgc(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <label htmlFor="ugc" className="text-xs text-slate-700">
                  UGC (user-generated content)
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Buttons */}
        <div className="flex gap-3 pt-4 border-t border-slate-200">
          <button
            onClick={onCancel}
            className="flex-1 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={handleInsert}
            className="flex-1 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
          >
            {isEditing ? 'Update Link' : 'Insert Link'}
          </button>
        </div>
      </div>
    </div>
  );
}
