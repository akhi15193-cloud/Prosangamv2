import { useEffect, useState } from 'react';
import { fetchAdminAllData } from '../services/admin';

/**
 * AdminAllData
 *
 * This page provides an aggregated view of all primary datasets in the system. It
 * fetches candidates, recruiters, jobs, projects, applications, ads, skills
 * and locations from the backend and displays them in separate tables. Only
 * administrators can access this page (enforced via RequireRole in App routes).
 */
export default function AdminAllData() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await fetchAdminAllData();
        setData(res);
        setError(null);
      } catch (e) {
        console.error('Failed to fetch admin data', e);
        setError('Failed to load data');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const renderTable = (items, title) => {
    if (!Array.isArray(items) || items.length === 0) return null;
    const columns = Object.keys(items[0] || {});
    return (
      <div className="mb-12 overflow-x-auto">
        <h3 className="text-xl font-semibold mb-3">{title}</h3>
        <table className="min-w-full text-sm border-collapse">
          <thead>
            <tr className="bg-sky-800 text-white">
              {columns.map((col) => (
                <th key={col} className="px-3 py-2 border border-sky-800 whitespace-nowrap">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item, rowIdx) => (
              <tr key={rowIdx} className={rowIdx % 2 === 0 ? 'bg-blue-50' : 'bg-blue-100'}>
                {columns.map((col) => (
                  <td
                    key={col}
                    className="px-3 py-1 border border-sky-200 max-w-xs overflow-hidden text-ellipsis"
                  >
                    {typeof item[col] === 'object' && item[col] !== null
                      ? JSON.stringify(item[col])
                      : String(item[col] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  if (loading) {
    return <p className="p-6">Loading data...</p>;
  }
  if (error) {
    return <p className="p-6 text-red-500">{error}</p>;
  }
  if (!data) {
    return null;
  }

  return (
    <div className="p-6 space-y-8">
      <h1 className="text-2xl font-bold mb-4">Platform Data Overview</h1>
      {renderTable(data.candidates, 'Candidates')}
      {renderTable(data.recruiters, 'Recruiters')}
      {renderTable(data.jobs, 'Jobs')}
      {renderTable(data.projects, 'Projects')}
      {renderTable(data.applications, 'Applications')}
      {renderTable(data.ads, 'Advertisements')}
      {/* Skills and locations can be displayed in raw JSON for quick reference */}
      <div>
        <h3 className="text-xl font-semibold mb-2">Skills (tech & non-tech)</h3>
        <pre className="bg-blue-50 p-3 rounded border border-blue-200 overflow-x-auto text-xs">
{JSON.stringify(data.skills, null, 2)}
        </pre>
      </div>
      <div className="mt-4">
        <h3 className="text-xl font-semibold mb-2">Locations</h3>
        <pre className="bg-blue-50 p-3 rounded border border-blue-200 overflow-x-auto text-xs">
{JSON.stringify(data.locations, null, 2)}
        </pre>
      </div>
    </div>
  );
}