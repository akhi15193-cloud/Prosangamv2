import { useEffect, useState } from 'react';
import { getAdminConnections } from '../services/admin';

/**
 * AdminConnections displays a table of all social connection requests on the
 * platform. Admins can search by user email, name or status to quickly
 * locate specific connections. This view is read-only but could be extended
 * to support moderation actions in the future.
 */
export default function AdminConnections() {
  const [connections, setConnections] = useState([]);
  const [search, setSearch] = useState('');
  useEffect(() => {
    getAdminConnections().then(setConnections).catch((err) => {
      console.error('Failed to load connections', err);
    });
  }, []);
  const norm = (s) => String(s || '').toLowerCase();
  const filtered = connections.filter((c) => {
    const hay = `${c.fromName} ${c.fromEmail} ${c.toName} ${c.toEmail} ${c.status}`.toLowerCase();
    return hay.includes(search.toLowerCase());
  });
  return (
    <div className="container mx-auto py-8">
      <h1 className="text-2xl font-bold mb-4">All Connections</h1>
      <input
        type="text"
        className="border rounded px-3 py-2 w-full max-w-md mb-4"
        placeholder="Search by name, email or status..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-zinc-700">
          <thead>
            <tr className="bg-gray-50 dark:bg-zinc-900">
              <th className="px-4 py-2 text-left text-sm font-medium">From</th>
              <th className="px-4 py-2 text-left text-sm font-medium">To</th>
              <th className="px-4 py-2 text-left text-sm font-medium">Status</th>
              <th className="px-4 py-2 text-left text-sm font-medium">Created</th>
              <th className="px-4 py-2 text-left text-sm font-medium">Updated</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr key={c.id} className="border-b border-gray-200 dark:border-zinc-700">
                <td className="px-4 py-2 text-sm">
                  <div className="font-medium">{c.fromName}</div>
                  <div className="text-xs text-gray-500">{c.fromEmail} ({c.fromRole})</div>
                </td>
                <td className="px-4 py-2 text-sm">
                  <div className="font-medium">{c.toName}</div>
                  <div className="text-xs text-gray-500">{c.toEmail} ({c.toRole})</div>
                </td>
                <td className="px-4 py-2 text-sm capitalize">{c.status}</td>
                <td className="px-4 py-2 text-sm">{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ''}</td>
                <td className="px-4 py-2 text-sm">{c.updatedAt ? new Date(c.updatedAt).toLocaleDateString() : ''}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td className="px-4 py-4 text-sm" colSpan={5}>No connections found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}