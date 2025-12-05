import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import StatCard from '../components/StatCard.jsx';
import { useAuth } from '../store/auth';
// Use the shared API client for making HTTP requests. This avoids relying
// on VITE_API_URL which may not be defined and ensures consistent error handling.
import api from '../services/api';

/**
 * Admin dashboard showing high-level statistics about the platform. Only
 * accessible to users with the admin role.
 */
export default function AdminDashboard() {
  const { role } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        // Fetch the statistics from the backend using the API helper. The helper
        // returns a response object with a `data` property when using axios
        // (services/api.js). If a different client is used the fallback to
        // `response` ensures compatibility.
        const response = await api.get('/admin/stats');
        const data = response.data ?? response;
        setStats(data);
      } catch (e) {
        console.error('Failed to load admin stats', e);
        setError('Unable to load statistics');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (role !== 'admin') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">This page is only for admin users.</p>
      </div>
    );
  }

  if (loading) {
    // Show skeleton placeholders while stats are loading
    return (
      <div className="container py-10">
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-24"></div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="container py-10">
        <p className="text-red-600">{error || 'No statistics available'}</p>
      </div>
    );
  }

  return (
    <div className="container py-10 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Admin Dashboard</h1>
        <p className="mt-2 text-sm opacity-80">
          High‑level overview and shortcuts to common admin tasks.
        </p>
      </div>
      {/* Overall counts with mini bar charts using StatCard. Clicking a card navigates to its detailed list */}
      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-6">
        {(() => {
          const items = [
            { label: 'Candidates', value: stats.candidates, path: '/admin/list/candidates' },
            { label: 'Recruiters', value: stats.recruiters, path: '/admin/list/recruiters' },
            { label: 'Jobs', value: stats.jobs, path: '/admin/list/jobs' },
            { label: 'Projects', value: stats.projects, path: '/admin/list/projects' },
            { label: 'Applications', value: stats.applications, path: '/admin/list/applications' },
            { label: 'Messages', value: stats.messages, path: '/admin/list/messages' },
          ];
          const maxVal = Math.max(...items.map((i) => i.value || 0));
          return items.map((it) => (
            <Link
              key={it.label}
              to={it.path}
              className="block hover:shadow-lg transition-shadow"
            >
              <StatCard
                label={it.label}
                value={it.value}
                max={maxVal}
                barColor="bg-sky-500"
              />
            </Link>
          ));
        })()}
      </div>
      {/* Quick links to various admin tools */}
      <div className="space-y-4">
        <h2 className="text-lg md:text-xl font-semibold">Management &amp; Tools</h2>
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-6">
          {(() => {
            // Define the available admin tools with descriptive labels and paths. These
            // correspond to existing routes in the app. When adding new admin pages,
            // simply extend this array.
            const tools = [
              {
                label: 'Users',
                description: 'Manage candidates and recruiters',
                path: '/admin/users',
              },
              {
                label: 'Data',
                description: 'Edit skills and locations',
                path: '/admin/data',
              },
              {
                label: 'Connections',
                description: 'View all network connections',
                path: '/admin/connections',
              },
              {
                label: 'Post Job',
                description: 'Create a job on behalf of recruiters',
                path: '/admin/post',
              },
              {
                label: 'Subscriptions',
                description: 'View and manage plans',
                path: '/admin/subscriptions',
              },
              {
                label: 'Ads',
                description: 'Manage platform advertisements',
                path: '/admin/ads',
              },
              {
                label: 'Reports',
                description: 'Analytics and exports',
                path: '/admin/reports',
              },
            ];
            return tools.map((tool) => (
              <Link
                key={tool.label}
                to={tool.path}
                className="card p-4 border border-zinc-200 dark:border-zinc-800 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
              >
                <h3 className="font-semibold text-base mb-1">{tool.label}</h3>
                <p className="text-sm opacity-70">{tool.description}</p>
              </Link>
            ));
          })()}
        </div>
      </div>
      {/* Application status breakdown */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold mb-4">Application Status Breakdown</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">Count</th>
            </tr>
          </thead>
          <tbody>
            {stats.applicationStatusCounts &&
              Object.entries(stats.applicationStatusCounts).map(([status, count]) => (
                <tr key={status} className="border-b">
                  <td className="py-2 pr-4 capitalize">{status}</td>
                  <td className="py-2 pr-4 font-bold">{count}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}