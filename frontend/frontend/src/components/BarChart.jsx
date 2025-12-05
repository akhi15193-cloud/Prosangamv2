import React from 'react';

/**
 * BarChart component
 *
 * Simple self-contained bar chart for recruiter analytics. Takes an object
 * mapping labels to numeric counts and renders proportional bars. Uses
 * inline styles for both colour and height so it does NOT depend on any
 * Tailwind sizing/background classes.
 *
 * @param {Object} props
 * @param {Record<string, number>} props.data
 */
export default function BarChart({ data }) {
  const entries = Object.entries(data || {});
  const values = entries.map(([, v]) => Number(v) || 0);
  const max = values.length ? Math.max(...values) : 0;

  if (!entries.length || max === 0) {
    return (
      <div style={{ height: 160 }} className="flex items-center justify-center w-full text-sm text-gray-500">
        No data to display
      </div>
    );
  }

  return (
    <div
      className="flex items-end justify-around w-full"
      style={{ height: 220 }}  // fixed pixel height so bars are always visible
    >
      {entries.map(([label, count]) => {
        const safeCount = Number(count) || 0;
        const ratio = safeCount / max;
        // Bars between 20% and 90% of container height
        const height = 20 + ratio * 70;

        return (
          <div key={label} className="flex-1 flex flex-col items-center px-1">
            <div
              className="transition-all duration-500 rounded-t-md"
              style={{
                height: (height / 100) * 220,
                width: '60%',
                backgroundColor: '#22c55e', // emerald green
                border: '1px solid #16a34a',
              }}
            />
            <span className="text-xs mt-2 capitalize truncate w-full text-center">
              {label}
            </span>
            <span className="text-xs font-semibold">
              {safeCount}
            </span>
          </div>
        );
      })}
    </div>
  );
}
