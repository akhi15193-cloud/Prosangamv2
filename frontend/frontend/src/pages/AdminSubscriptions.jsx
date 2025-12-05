import { useEffect, useState } from 'react';
import { fetchSubscriptions, fetchSubscriptionStats, updateSubscription, deleteSubscription } from '../services/subscriptions';

export default function AdminSubscriptions() {
  const [stats, setStats] = useState(null);
  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const s = await fetchSubscriptionStats();
        setStats(s);
        const all = await fetchSubscriptions();
        setSubs(Array.isArray(all) ? all : []);
      } catch (err) {
        console.error('Failed to load subscriptions for admin', err);
        setStats(null);
        setSubs([]);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return <div className="container py-10">Loading subscriptions…</div>;
  }

  return (
    <div className="container py-10 space-y-8">
      <h1 className="text-2xl md:text-3xl font-bold">Subscription Overview</h1>
      {stats && (
        <div className="card p-4">
          <h2 className="text-lg font-semibold mb-2">Summary</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm font-medium">Total Revenue</p>
              <p className="text-xl font-bold">₹{stats.revenue.toFixed(2)}</p>
            </div>
            <div>
              <p className="text-sm font-medium">Plans Breakdown</p>
              <ul className="mt-1 space-y-1 text-sm">
                {Object.entries(stats.plans || {}).map(([plan, count]) => (
                  <li key={plan}>{plan}: {count}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
      <div>
        <h2 className="text-lg font-semibold mb-3">All Subscriptions</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full border">
            <thead className="bg-gray-100 dark:bg-zinc-800">
              <tr>
                <th className="px-3 py-2 text-left text-sm font-medium">User Email</th>
                <th className="px-3 py-2 text-left text-sm font-medium">Plan</th>
                <th className="px-3 py-2 text-left text-sm font-medium">Price</th>
                <th className="px-3 py-2 text-left text-sm font-medium">Start</th>
                <th className="px-3 py-2 text-left text-sm font-medium">End</th>
                <th className="px-3 py-2 text-left text-sm font-medium">Status</th>
                <th className="px-3 py-2 text-left text-sm font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="px-3 py-2 text-sm">{s.email}</td>
                  <td className="px-3 py-2 text-sm">{s.plan}</td>
                  <td className="px-3 py-2 text-sm">{s.price ? `₹${s.price}` : 'Free'}</td>
                  <td className="px-3 py-2 text-sm">{new Date(s.startDate).toLocaleDateString()}</td>
                  <td className="px-3 py-2 text-sm">{new Date(s.endDate).toLocaleDateString()}</td>
                  <td className="px-3 py-2 text-sm capitalize">{s.status}</td>
                  <td className="px-3 py-2 text-sm space-x-2">
                    <button
                      className="px-2 py-1 bg-green-500 text-white rounded"
                      onClick={async () => {
                        // Extend subscription by 1 month
                        try {
                          await updateSubscription(s.id, { months: 1 });
                          const refreshed = await fetchSubscriptions();
                          setSubs(Array.isArray(refreshed) ? refreshed : []);
                        } catch (err) {
                          console.error('Failed to extend subscription', err);
                        }
                      }}
                    >
                      Extend
                    </button>
                    <button
                      className="px-2 py-1 bg-red-500 text-white rounded"
                      onClick={async () => {
                        if (!window.confirm('Are you sure you want to cancel this subscription?')) return;
                        try {
                          await deleteSubscription(s.id);
                          const refreshed = await fetchSubscriptions();
                          setSubs(Array.isArray(refreshed) ? refreshed : []);
                        } catch (err) {
                          console.error('Failed to delete subscription', err);
                        }
                      }}
                    >
                      Cancel
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}