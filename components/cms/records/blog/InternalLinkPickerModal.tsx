'use client';

/**
 * Reusable modal for selecting internal pages to link within Blog content.
 * Used by all link-capable text editors to maintain consistent UX.
 */
import { useEffect, useRef, useState } from 'react';
import { searchPublishedPages } from '@/lib/cms/blogs/internal-link-search';
import { Search, X } from 'lucide-react';

export interface InternalLinkSelection {
  text: string;
  url: string;
  openNewTab?: boolean;
}

interface Props {
  selectedText: string;
  onSelect: (selection: InternalLinkSelection) => void;
  onCancel: () => void;
}

const field = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

export default function InternalLinkPickerModal({ selectedText, onSelect, onCancel }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Array<{ title: string; url: string; type: string }>>([]);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [linkText, setLinkText] = useState(selectedText);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    if (!query.trim()) return;

    searchTimeoutRef.current = setTimeout(async () => {
      const pages = await searchPublishedPages(query);
      setResults(pages);
      setSearchedQuery(query);
    }, 300);

    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [query]);

  // Derived state: an empty query shows no results; "Searching..." shows until the current query has been answered.
  const visibleResults = query.trim() ? results : [];
  const loading = query.trim() !== '' && searchedQuery !== query;

  const handleSelect = (url: string) => {
    onSelect({
      text: linkText || selectedText || 'link',
      url,
      openNewTab: false,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onCancel}
          className="absolute right-4 top-4 text-slate-500 hover:text-slate-700"
          aria-label="Close"
        >
          <X size={20} />
        </button>

        <h2 className="mb-4 text-lg font-bold text-slate-900">Insert Link</h2>

        <div className="space-y-4">
          {/* Link text input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Link text
            </label>
            <input
              type="text"
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
              placeholder="Text to display as link"
              className={field}
            />
          </div>

          {/* Search input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Search website pages
            </label>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by page name..."
                autoFocus
                className={`${field} pl-9`}
              />
            </div>
          </div>

          {/* Results */}
          <div className="space-y-2">
            {loading ? (
              <p className="text-sm text-slate-500">Searching...</p>
            ) : visibleResults.length === 0 && query ? (
              <p className="text-sm text-slate-500">No results found</p>
            ) : (
              visibleResults.slice(0, 12).map((page) => (
                <button
                  key={page.url}
                  type="button"
                  onClick={() => handleSelect(page.url)}
                  className="block w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-left hover:border-emerald-400 hover:bg-emerald-50 transition"
                >
                  <div className="font-semibold text-slate-900">{page.title}</div>
                  <div className="text-xs text-slate-500">{page.type} — {page.url}</div>
                </button>
              ))
            )}
          </div>

          {/* Manual URL entry */}
          <div className="border-t border-slate-200 pt-4">
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold text-slate-700 hover:text-emerald-800">
                Or enter path manually
              </summary>
              <input
                type="text"
                placeholder="/path or https://url"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                    handleSelect(e.currentTarget.value.trim());
                  }
                }}
                className={`${field} mt-2`}
              />
            </details>
          </div>

          {/* Actions */}
          <div className="flex gap-2 justify-end border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!linkText.trim() || !query.trim()}
              onClick={() => {
                const selected = visibleResults[0];
                if (selected) handleSelect(selected.url);
              }}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              Insert Link
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
