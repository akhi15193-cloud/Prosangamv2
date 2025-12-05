
import React from 'react';

/**
 * Simple reusable pagination component.
 *
 * Props:
 * - page: current page (1-based)
 * - pageSize: items per page
 * - total: total number of items
 * - onPageChange: (nextPage: number) => void
 */
export default function Pagination({ page, pageSize, total, onPageChange }) {
  if (!total || total <= pageSize) return null;

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(page, 1), totalPages);

  const goTo = (p) => {
    if (p < 1 || p > totalPages || p === current) return;
    onPageChange(p);
  };

  // Build a compact set of page buttons: 1 ... current-1, current, current+1 ... last
  const pages = [];
  for (let p = 1; p <= totalPages; p += 1) {
    if (p === 1 || p === totalPages || Math.abs(p - current) <= 1) {
      pages.push(p);
    }
  }
  const normalized = [];
  let last = 0;
  for (const p of pages) {
    if (p > last + 1) normalized.push('ellipsis-' + p);
    normalized.push(p);
    last = p;
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 text-sm">
      <span className="mr-auto text-xs text-gray-500">
        Showing {(current - 1) * pageSize + 1}
        {'–'}
        {Math.min(current * pageSize, total)} of {total}
      </span>
      <button
        type="button"
        onClick={() => goTo(current - 1)}
        disabled={current === 1}
        className="px-2 py-1 rounded-md border border-gray-200 disabled:opacity-40 disabled:cursor-default hover:bg-gray-50"
      >
        Prev
      </button>
      {normalized.map((p) =>
        typeof p === 'string' ? (
          <span key={p} className="px-1">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => goTo(p)}
            className={`min-w-[2rem] px-2 py-1 rounded-md border text-xs ${
              p === current
                ? 'bg-black text-white border-black'
                : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        onClick={() => goTo(current + 1)}
        disabled={current === totalPages}
        className="px-2 py-1 rounded-md border border-gray-200 disabled:opacity-40 disabled:cursor-default hover:bg-gray-50"
      >
        Next
      </button>
    </div>
  );
}
