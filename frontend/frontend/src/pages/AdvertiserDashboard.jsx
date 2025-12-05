import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { createAd, fetchAds } from '../services/ads';
import { fetchSkills } from '../services/skills';
import { fetchLocations } from '../services/locations';
import SearchableMultiSelect from '../components/SearchableMultiSelect';

/**
 * AdvertiserDashboard
 *
 * This page allows advertisers to create and manage advertisement campaigns. A
 * form lets the user specify the ad title, description, URL, banner image,
 * target skills and locations, and the campaign start/end dates. Below the
 * form, a list of existing ads displays key metrics such as impressions
 * (hits) and clicks. Only users with the advertiser role can access this
 * page.
 */
export default function AdvertiserDashboard() {
  const { user } = useAuth();
  const [ads, setAds] = useState([]);
  const [skillsOptions, setSkillsOptions] = useState([]);
  const [locationOptions, setLocationOptions] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    url: '',
    targetSkills: [],
    targetLocations: [],
    startDate: '',
    endDate: '',
    image: '', // base64 encoded banner image
  });
  const [message, setMessage] = useState('');

  // Load existing ads and dropdown options on mount
  useEffect(() => {
    async function load() {
      try {
        const [adList, skillsData, locs] = await Promise.all([
          fetchAds(),
          fetchSkills(),
          fetchLocations(),
        ]);
        setAds(Array.isArray(adList) ? adList : []);
        const combined = [];
        if (Array.isArray(skillsData.tech)) combined.push(...skillsData.tech);
        if (Array.isArray(skillsData.nonTech)) combined.push(...skillsData.nonTech);
        // Deduplicate
        const unique = Array.from(new Set(combined)).sort((a,b) => a.localeCompare(b));
        setSkillsOptions(unique);
        setLocationOptions(Array.isArray(locs) ? locs : []);
      } catch (err) {
        console.error('Failed to load ads or options', err);
        setAds([]);
      }
    }
    load();
  }, []);

  // Only advertisers can access this dashboard
  if (!user || user.role !== 'advertiser') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p>This page is only for advertisers.</p>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title || !form.url) {
      setMessage('Please provide a title and URL for your ad');
      return;
    }
    try {
      const payload = {
        title: form.title,
        description: form.description,
        url: form.url,
        targetSkills: form.targetSkills,
        targetLocations: form.targetLocations,
        startDate: form.startDate,
        endDate: form.endDate,
        image: form.image,
      };
      await createAd(payload);
      // Reload ads list
      const updated = await fetchAds();
      setAds(Array.isArray(updated) ? updated : []);
      setForm({ title: '', description: '', url: '', targetSkills: [], targetLocations: [], startDate: '', endDate: '', image: '' });
      setMessage('Ad created successfully');
    } catch (err) {
      console.error('Failed to create ad', err);
      // Extract error message if provided by API
      if (err?.response?.data?.message) {
        setMessage(`Failed to create ad: ${err.response.data.message}`);
      } else {
        setMessage('Failed to create ad');
      }
    }
  };

  return (
    <div className="container py-10 space-y-8">
      <h1 className="text-2xl md:text-3xl font-bold">Advertise on ProSangam</h1>
      <p className="opacity-70 max-w-prose">
        Create advertising campaigns to promote your company or job postings. Target specific skills and locations
        to reach the right audience. Track impressions and clicks for each campaign below.
      </p>
      {message && (
        <div
          className={`p-3 rounded-md ${message.toLowerCase().includes('fail') ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}
        >
          {message}
        </div>
      )}
      <form className="card p-6 space-y-4" onSubmit={handleSubmit}>
        <div className="grid md:grid-cols-2 gap-4">
          <input
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Ad Title (required)"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            required
          />
          <input
            value={form.url}
            onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
            placeholder="Destination URL (required)"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            required
          />
        </div>
        {/* Banner image upload */}
        <div>
          <label className="text-sm opacity-70 block mb-1">Banner Image (optional)</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) {
                setForm((f) => ({ ...f, image: '' }));
                return;
              }
              const reader = new FileReader();
              reader.onload = (event) => {
                const dataUrl = event.target?.result;
                if (typeof dataUrl === 'string') {
                  setForm((f) => ({ ...f, image: dataUrl }));
                }
              };
              reader.readAsDataURL(file);
            }}
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
          />
        </div>
        <textarea
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          placeholder="Ad description or content"
          rows={4}
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm opacity-70 block mb-1">Target Skills</label>
            <SearchableMultiSelect
              options={skillsOptions}
              value={form.targetSkills}
              onChange={(vals) => setForm((f) => ({ ...f, targetSkills: vals }))}
              placeholder="Select skills (optional)"
            />
          </div>
          <div>
            <label className="text-sm opacity-70 block mb-1">Target Locations</label>
            <SearchableMultiSelect
              options={locationOptions}
              value={form.targetLocations}
              onChange={(vals) => setForm((f) => ({ ...f, targetLocations: vals }))}
              placeholder="Select locations (optional)"
            />
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm opacity-70 block mb-1">Start Date</label>
            <input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
          </div>
          <div>
            <label className="text-sm opacity-70 block mb-1">End Date</label>
            <input
              type="date"
              value={form.endDate}
              onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
          </div>
        </div>
        <button className="btn btn-primary" type="submit">Create Ad</button>
      </form>
      <div>
        <h2 className="text-lg font-semibold mb-3">Your Ads</h2>
        {ads.length === 0 ? (
          <p className="opacity-70">No ads created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border">
              <thead className="bg-gray-100 dark:bg-zinc-800">
                <tr>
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