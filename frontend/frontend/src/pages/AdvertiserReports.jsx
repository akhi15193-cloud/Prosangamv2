import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { fetchAds } from '../services/ads';

/**
 * AdvertiserReports
 *
 * Displays performance metrics for an advertiser's campaigns. Shows total hits,
 * clicks and conversions across all ads and lists individual campaigns with
 * their own metrics. Only accessible to advertisers.
 */
export default function AdvertiserReports() {
  const { user } = useAuth();
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!user?.email || user.role !== 'advertiser') {
        setLoading(false);
        return;
      }
      try {
        const myAds = await fetchAds();
        setAds(Array.isArray(myAds) ? myAds : []);
      } catch (err) {
        console.error('Failed to load ads', err);
        setAds([]);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user?.email, user?.role]);

  if (!user || user.role !== 'advertiser') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p>This page is only available to advertisers.</p>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="container py-10">
        <p>Loading reports…</p>
      </div>
    );
  }
  // Aggregate totals
  let totalHits = 0;
  let totalClicks = 0;
  let totalConversions = 0;
  ads.forEach((ad) => {
    totalHits += ad.hits || 0;
    totalClicks += ad.clicks || 0;
    totalConversions += ad.conversions || 0;
  });

  return (
    <div className="container py-10 space-y-8">
      <h1 className="text-2xl md:text-3xl font-bold">Ad Performance</h1>
      {ads.length === 0 ? (
        <p>You have not created any ad campaigns yet.</p>
      ) : (
        <>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="border rounded-lg p-4 bg-white dark:bg-zinc-900">
              <h3 className="font-semibold mb-2">Total Impressions</h3>
              <p className="text-2xl">{totalHits}</p>
            </div>
            <div className="border rounded-lg p-4 bg-white dark:bg-zinc-900">
              <h3 className="font-semibold mb-2">Total Clicks</h3>
              <p className="text-2xl">{totalClicks}</p>
            </div>
            <div className="border rounded-lg p-4 bg-white dark:bg-zinc-900">
              <h3 className="font-semibold mb-2">Total Conversions</h3>
              <p className="text-2xl">{totalConversions}</p>
            </div>
          </div>
          <div>
            <h2 className="text-lg font-semibold mb-2">Campaign Breakdown</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full border">
                <thead className="bg-gray-100 dark:bg-zinc-800">
                  <tr>
                    <th className="px-3 py-2 text-left text-sm font-medium">Title</th>
                    <th className="px-3 py-2 text-left text-sm font-medium">Impressions</th>
                    <th className="px-3 py-2 text-left text-sm font-medium">Clicks</th>
                    <th className="px-3 py-2 text-left text-sm font-medium">Conversions</th>
                  </tr>
                </thead>
                <tbody>
                  {ads.map((ad) => (
                    <tr key={ad.id} className="border-t">
                      <td className="px-3 py-2 text-sm">{ad.title}</td>
                      <td className="px-3 py-2 text-sm">{ad.hits || 0}</td>
                      <td className="px-3 py-2 text-sm">{ad.clicks || 0}</td>
                      <td className="px-3 py-2 text-sm">{ad.conversions || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}