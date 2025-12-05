import React from 'react';

/**
 * StatCard
 *
 * A compact card used to display a labelled statistic with a mini bar
 * visualisation. You can specify the maximum value for scaling the bar
 * width as well as a custom bar colour class (e.g. 'bg-green-500'). If
 * max is 0 or undefined the bar will take the full width.
 */
export default function StatCard({ label, value, max = 0, barColor = 'bg-brand' }) {
  // Determine bar width percentage relative to max. When max is 0 or
  // negative, show full bar to avoid division by zero.
  const width = max > 0 ? Math.min(100, (value / max) * 100) : 100;
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium opacity-70">{label}</span>
        <span className="text-2xl font-semibold">{value}</span>
      </div>
      <div className="mt-2 h-1.5 w-full rounded-full bg-gray-200 dark:bg-zinc-700 overflow-hidden">
        <div
          className={`h-full ${barColor}`}
          style={{ width: `${width}%` }}
        ></div>
      </div>
    </div>
  );
}