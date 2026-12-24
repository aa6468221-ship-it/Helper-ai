import { useState } from 'react';
import { Bookmark, Check, Copy, Search, Trash2 } from 'lucide-react';
import type { SavedItem } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface SavedItemsViewProps {
  items: SavedItem[];
  onDelete: (id: string) => void;
}

export function SavedItemsView({ items, onDelete }: SavedItemsViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | SavedItem['kind']>('all');
  const [selected, setSelected] = useState<SavedItem | null>(items[0] ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = items.filter((item) => {
    const matchesKind = filter === 'all' || item.kind === filter;
    const q = query.trim().toLowerCase();
    const matchesText =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.subject.toLowerCase().includes(q) ||
      item.content.toLowerCase().includes(q);
    return matchesKind && matchesText;
  });

  const handleCopy = async (item: SavedItem) => {
    try {
      await navigator.clipboard.writeText(item.content);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Saved Items
            </h1>
            <p className="mt-1.5 text-[14.5px] text-slate-600 dark:text-slate-300">
              Important explanations, revision notes, and study answers bookmarked for quick review.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search saved..."
                aria-label="Search saved items"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141720] py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#181C26] p-1 text-xs">
              {(['all', 'answer', 'study-material'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab
                      ? 'bg-white dark:bg-[#0F1219] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'answer' ? 'Answers' : 'Study Notes'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-14 text-center space-y-2">
            <Bookmark className="mx-auto w-9 h-9 text-slate-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {items.length === 0 ? 'Nothing saved yet' : 'No matching items'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {items.length === 0
                ? 'Click Save on any HELPER answer or study guide to keep it handy here.'
                : 'Try adjusting your search or filter.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-2">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    selected?.id === item.id
                      ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {item.subject} · {item.kind === 'answer' ? 'Saved Answer' : 'Study Material'} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString()}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {item.content.replace(/[#*`]/g, '').slice(0, 140)}
                  </p>
                </button>
              ))}
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] overflow-hidden">
              {selected ? (
                <>
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#181C26] px-5 py-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {selected.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{selected.subject}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(selected)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === selected.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === selected.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(selected.id);
                          setSelected(null);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        aria-label={`Remove saved item ${selected.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="p-6 max-h-[65vh] overflow-y-auto custom-scrollbar">
                    <MarkdownRenderer content={selected.content} />
                  </div>
                </>
              ) : (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Select an item from the list to view it here.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
