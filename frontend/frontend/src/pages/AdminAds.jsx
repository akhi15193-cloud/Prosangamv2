import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { fetchAds, fetchAdsStats } from '../services/ads';

/**
 * AdminAds
 *
 * This page is available to admins and provides visibility into all
 * advertisement campaigns on the platform. It displays overall statistics
 * (number of ads, total impressions and clicks) as well as a detailed list
 * of each ad with advertiser email, title, targets, start/end dates and
 * performance metrics. Only admin users can view this page.
 */
export default function AdminAds() {
  const { role } = useAuth();
  const [stats, setStats] = useState(null);
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [summary, allAds] = await Promise.all([
          fetchAdsStats(),
          fetchAds(),
        ]);
        setStats(summary);
        setAds(Array.isArray(allAds) ? allAds : []);
      } catch (err) {
        console.error('Failed to load ad stats', err);
        setStats(null);
        setAds([]);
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
        <p>This page is only for admins.</p>
      </div>
    );
  }

  if (loading) {
    return <div className="container py-10">Loading ad statistics…</div>;
  }

  return (
    <div className="container py-10 space-y-8">
      <h1 className="text-2xl md:text-3xl font-bold">Advertising Overview</h1>
      {stats && (
        <div className="card p-4">
          <h2 className="text-lg font-semibold mb-2">Summary</h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <p className="text-sm font-medium">Total Ads</p>
              <p className="text-xl font-bold">{stats.totalAds}</p>
            </div>
            <div>
              <p className="text-sm font-medium">Total Impressions</p>
              <p className="text-xl font-bold">{stats.totalHits}</p>
            </div>
            <div>
              <p className="text-sm font-medium">Total Clicks</p>
              <p className="text-xl font-bold">{stats.totalClicks}</p>
            </div>
          </div>
          <div className="mt-4">
            <h3 className="font-semibold">Per Advertiser</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {Object.entries(stats.advertisers || {}).map(([adv, v]) => (
                <li key={adv}>{adv}: {v.ads} ads, {v.hits} hits, {v.clicks} clicks</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div>
        <h2 className="text-lg font-semibold mb-3">All Ads</h2>
        {ads.length === 0 ? (
          <p className="opacity-70">No ads available.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border">
              <thead className="bg-gray-100 dark:bg-zinc-800">
                <tr>
                  <th className="px-3 py-2 text-left text-sm font-medium">Advertiser</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">Title</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">Targets</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">Start</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">End</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">Hits</th>
                  <th className="px-3 py-2 text-left text-sm font-medium">Clicks</th>
                </tr>
              </thead>
              <tbody>
                {ads.map((ad) => (
                  <tr key={ad.id} className="border-t">
                    <td className="px-3 py-2 text-sm">{ad.advertiser}</td>
                    <td className="px-3 py-2 text-sm">{ad.title}</td>
                    <td className="px-3 py-2 text-sm">
                      {ad.targetSkills.join(', ')}{ad.targetSkills.length && ad.targetLocations.length ? '; ' : ''}{ad.targetLocations.join(', ')}
                    </td>
                    <td className="px-3 py-2 text-sm">{new Date(ad.startDate).toLocaleDateString()}</td>
                    <td className="px-3 py-2 text-sm">{ad.endDate ? new Date(ad.endDate).toLocaleDateString() : '-'}</td>
                    <td className="px-3 py-2 text-sm">{ad.hits}</td>
                    <td className="px-3 py-2 text-sm">{ad.clicks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}