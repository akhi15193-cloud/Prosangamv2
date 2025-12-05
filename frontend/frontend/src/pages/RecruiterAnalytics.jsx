import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { fetchSubscriptions } from '../services/subscriptions';
import { getRecruiterReport } from '../services/recruiters';
import BarChart from '../components/BarChart';

/**
 * RecruiterAnalytics page
 *
 * Provides statistics and insights for recruiters. Basic analytics (available
 * under the Recruiter Basic plan) show summary counts of jobs posted and
 * applications received. Advanced analytics (Recruiter Unlimited) display
 * charts detailing application status distributions and per‑job breakdowns.
 */
export default function RecruiterAnalytics() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [hasAdvanced, setHasAdvanced] = useState(false);

  // Load report and determine subscription level
  useEffect(() => {
    async function load() {
      if (!user?.email || user.role !== 'recruiter') {
        setLoading(false);
        return;
      }
      try {
        const [rep, subs] = await Promise.all([
          getRecruiterReport(user.email),
          fetchSubscriptions({ email: user.email }),
        ]);
        setReport(rep);
        // Determine if user has the unlimited plan for advanced analytics
        const hasAdv = Array.isArray(subs) && subs.some((s) => s.plan === 'Recruiter Unlimited');
        setHasAdvanced(hasAdv);
      } catch (err) {
        console.error('Failed to load recruiter analytics', err);
        setReport(null);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user?.email, user?.role]);

  if (!user || user.role !== 'recruiter') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p>This page is only available to recruiters.</p>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="container py-10">
        <p>Loading analytics…</p>
      </div>
    );
  }
  if (!report) {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">Analytics unavailable</h1>
        <p>We were unable to retrieve your analytics. Please try again later.</p>
      </div>
    );
  }

  // Extract counts from the report. The backend returns both aggregated
  // fields (`jobsPosted` and `applicationsReceived`) as well as
  // detailed rows (`jobApplicationsData` and `jobApplications`). Fall back
  // gracefully when the aggregated fields are missing (e.g. older API)
  const {
    jobApplications = {},
    generalShortlist = {},
    jobApplicationsData = [],
    generalShortlistData = [],
    jobsPosted,
    applicationsReceived,
  } = report;
  // Compute totals. Prefer the aggregated fields from the backend when
  // available; otherwise derive counts from jobApplicationsData.
  const uniqueJobIds = Array.from(new Set(jobApplicationsData.map((row) => row.jobId)));
  const totalJobs = typeof jobsPosted === 'number' ? jobsPosted : uniqueJobIds.length;
  const totalApplications = typeof applicationsReceived === 'number' ? applicationsReceived : jobApplicationsData.length;
  const avgApps = totalJobs ? (totalApplications / totalJobs).toFixed(1) : '0';

  // Build data for bar chart: Applications per status across jobs
  const statusData = {};
  Object.keys(jobApplications).forEach((k) => {
    statusData[k] = jobApplications[k] || 0;
  });
  // Extract labels for status table
  const statusLabels = Object.keys(statusData);
  // Build per job applications count
  const appsPerJob = {};
  jobApplicationsData.forEach((row) => {
    const id = row.jobId;
    appsPerJob[id] = (appsPerJob[id] || 0) + 1;
  });
  const jobDataObj = appsPerJob;

  // Compute total shortlisted candidates across all statuses
  const totalShortlisted = Object.values(generalShortlist).reduce((sum, val) => sum + (val || 0), 0);

  // Build chart data for general shortlist statuses (e.g. New, Contacted, Interviewing)
  const shortlistStatusData = {};
  Object.keys(generalShortlist).forEach((st) => {
    shortlistStatusData[st] = generalShortlist[st] || 0;
  });

  // Compute candidate location distribution for applications; fallback to 'Unknown'
  const locationCounts = {};
  jobApplicationsData.forEach((row) => {
    const loc = row.candidateLocation || 'Unknown';
    locationCounts[loc] = (locationCounts[loc] || 0) + 1;
  });

  return (
    <div className="container py-10 space-y-8">
      <h1 className="text-2xl md:text-3xl font-bold">Recruiter Analytics</h1>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded-lg p-4 bg-white dark:bg-zinc-900">
          <h3 className="font-semibold mb-2">Jobs Posted</h3>
          <p className="text-2xl">{totalJobs}</p>
        </div>
        <div className="border rounded-lg p-4 bg-white dark:bg-zinc-900">
          <h3 className="font-semibold mb-2">Applications Received</h3>
          <p className="text-2xl">{totalApplications}</p>
        </div>
        <div className="border rounded-lg p-4 bg-white dark:bg-zinc-900">
          <h3 className="font-semibold mb-2">Avg Applications / Job</h3>
          <p className="text-2xl">{avgApps}</p>
        </div>
        {/* Show total shortlisted candidates as part of basic analytics */}
        <div className="border rounded-lg p-4 bg-white dark:bg-zinc-900 md:col-span-3">
          <h3 className="font-semibold mb-2">Total Shortlisted Candidates</h3>
          <p className="text-2xl">{totalShortlisted}</p>
        </div>
      </div>
      {/* Basic analytics table */}
      <div>
        <h2 className="text-lg font-semibold mb-2">Applications by Status</h2>
        <table className="min-w-full border">
          <thead className="bg-gray-100 dark:bg-zinc-800">
            <tr>
              <th className="px-3 py-2 text-left text-sm font-medium">Status</th>
              <th className="px-3 py-2 text-left text-sm font-medium">Count</th>
            </tr>
          </thead>
          <tbody>
            {statusLabels.map((status) => (
              <tr key={status} className="border-t">
                <td className="px-3 py-2 text-sm">{status}</td>
                <td className="px-3 py-2 text-sm">{jobApplications[status] || 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Advanced analytics section */}
      {hasAdvanced ? (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold mb-2">Applications by Status (Chart)</h2>
            <BarChart data={statusData} />
          </div>
          <div>
            <h2 className="text-lg font-semibold mb-2">Applications per Job</h2>
            <BarChart data={jobDataObj} />
          </div>
          {/* Additional advanced analytics charts */}
          <div>
            <h2 className="text-lg font-semibold mb-2">Shortlisted Candidates by Status</h2>
            <BarChart data={shortlistStatusData} />
          </div>
          <div>
            <h2 className="text-lg font-semibold mb-2">Candidate Locations</h2>
            <BarChart data={locationCounts} />
          </div>
        </div>
      ) : (
        <div className="p-4 bg-yellow-100 text-yellow-800 rounded-md">
          <p>Upgrade to Recruiter Unlimited to view advanced charts and deeper insights.</p>
        </div>
      )}
    </div>
  );
}