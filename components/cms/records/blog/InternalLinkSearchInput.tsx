'use client';

/**
 * Internal link search input for use in the hyperlink modal.
 * Reuses the existing internal link search API.
 */
import { useEffect, useRef, useState } from 'react';
import { searchPublishedPages } from '@/lib/cms/blogs/internal-link-search';
import { Search, ChevronRight } from 'lucide-react';

interface InternalLinkSearchInputProps {
  value: string;
  onChange: (url: string) => void;
}

export default function InternalLinkSearchInput({
  value,
  onChange,
}: InternalLinkSearchInputProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Array<{ title: string; url: string; type: string }>>([]);
  const [searchedQuery, setSearchedQuery] = useState('');
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    if (!query.trim()) return;

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const pages = await searchPublishedPages(query);
        setResults(pages);
      } catch {
        setResults([]);
      }
      setSearchedQuery(query);
    }, 300);

    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [query]);

  const handleSelect = (url: string) => {
    onChange(url);
    setQuery('');
  };

  // Derived state: the dropdown is open whenever there is a query (cleared on selection).
  const hasQuery = query.trim().length > 0;
  const visibleResults = hasQuery ? results : [];
  const loading = hasQuery && searchedQuery !== query;

  return (
    <div className="relative">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search pages, countries, universities, blogs..."
          className="w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
        />
      </div>

      {/* Results dropdown */}
      {hasQuery && (
        <div className="absolute top-full left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-md z-50">
          {loading ? (
            <div className="p-3 text-center text-xs text-slate-500">Searching...</div>
          ) : visibleResults.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {visibleResults.map((result) => (
                <button
                  key={result.url}
                  onClick={() => handleSelect(result.url)}
                  className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-medium text-slate-900">{result.title}</div>
                    <div className="text-xs text-slate-500">{result.type}</div>
                  </div>
                  <ChevronRight size={16} className="text-slate-400" />
                </button>
              ))}
            </div>
          ) : (
            <div className="p-3 text-center text-xs text-slate-500">
              No results found for &quot;{query}&quot;
            </div>
          )}
        </div>
      )}

      {/* Show selected value if exists but not in search mode */}
      {value && !query && (
        <div className="mt-2 inline-block rounded-md bg-emerald-50 px-2 py-1 text-xs text-emerald-700 border border-emerald-200">
          {value}
        </div>
      )}
    </div>
  );
}
