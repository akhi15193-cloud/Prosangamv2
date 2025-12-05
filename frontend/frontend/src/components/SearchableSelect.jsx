import { useMemo, useState } from 'react';

/**
 * SearchableSelect component
 *
 * A simple select input with search. The dropdown list only appears when the
 * input is focused or the user has typed a query. Selecting an option
 * updates both the input value and calls onChange with the selected value.
 */
export default function SearchableSelect({ options = [], value = null, onChange, placeholder = 'Select…' }) {
  const [q, setQ] = useState(value || '');
  const [open, setOpen] = useState(false);
  // Filter options by query. Always case-insensitive.
  const filtered = useMemo(
    () => options.filter((o) => o.toLowerCase().includes((q || '').toLowerCase())),
    [options, q],
  );

  // When the selected value prop changes externally, update the input
  // This allows controlled usage where value may be set from outside.
  // Only update q when not currently typing (open is false) to avoid
  // overwriting the query mid-typing.

  return (
    <div className="relative">
      <input
        type="text"
        className="w-full border rounded px-3 py-2"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          // Show dropdown as soon as user starts typing
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          // Delay closing to allow click events to register
          setTimeout(() => setOpen(false), 150);
        }}
      />
      {open && (
        <div className="absolute z-20 mt-1 w-full border rounded max-h-60 overflow-auto bg-white dark:bg-zinc-900">
          {filtered.length > 0 ? (
            filtered.map((opt) => (
              <div
                key={opt}
                className={`px-3 py-2 hover:bg-gray-50 dark:hover:bg-zinc-800 cursor-pointer ${
                  opt === value ? 'bg-gray-100 dark:bg-zinc-800' : ''
                }`}
                onMouseDown={(e) => {
                  // Prevent losing focus before click fires
                  e.preventDefault();
                }}
                onClick={() => {
                  setQ(opt);
                  setOpen(false);
                  if (onChange) onChange(opt);
                }}
              >
                {opt}
              </div>
            ))
          ) : (
            <div className="px-3 py-2 text-sm text-gray-500">No matches</div>
          )}
        </div>
      )}
    </div>
  );
}
