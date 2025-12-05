import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { getAdminReport } from '../services/report';
import {
  getAdminConnections,
  getAdminAnalysisSkills,
  getAdminAnalysisLocations,
  getAdminAnalysisRecruiters,
  getAdminAnalysisJobs,
} from '../services/admin';
import { Link } from 'react-router-dom';
import BarChart from '../components/BarChart';

/**
 * AdminReports
 *
 * Provides an aggregated view of all job applications and general shortlist statuses
 * across the entire platform. Allows filtering by status for both applications and
 * general shortlist. Only accessible to users with the admin role.
 */
export default function AdminReports() {
  const { role } = useAuth();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedJobStatus, setSelectedJobStatus] = useState(null);
  const [selectedGeneralStatus, setSelectedGeneralStatus] = useState(null);
  // Connection status counts (e.g. pending, accepted)
  const [connCounts, setConnCounts] = useState(null);
  // Additional analytical reports
  const [skillsReport, setSkillsReport] = useState(null);
  const [locationsReport, setLocationsReport] = useState(null);
  const [recruitersReport, setRecruitersReport] = useState(null);
  const [jobsReport, setJobsReport] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await getAdminReport();
        setReport(data);
        // Also fetch all connections to compute connection status counts
        const connections = await getAdminConnections();
        if (Array.isArray(connections)) {
          const counts = connections.reduce(
            (acc, c) => {
              const s = String(c.status || '').toLowerCase();
              acc[s] = (acc[s] || 0) + 1;
              return acc;
            },
            {});
          setConnCounts(counts);
        }
        // Fetch analytical reports for skills, locations, recruiters and jobs
        const [sRep, lRep, recRep, jobRep] = await Promise.all([
          getAdminAnalysisSkills(),
          getAdminAnalysisLocations(),
          getAdminAnalysisRecruiters(),
          getAdminAnalysisJobs(),
        ]);
        setSkillsReport(sRep);
        setLocationsReport(lRep);
        setRecruitersReport(recRep);
        setJobsReport(jobRep);
      } catch (e) {
        console.error('Failed to fetch admin report', e);
        setError('Unable to load report');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Only admins can view this page
  if (role !== 'admin') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">This page is only for admin users.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container py-10">
        <p>Loading report…</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="container py-10">
        <p className="text-red-600">{error || 'No report available'}</p>
      </div>
    );
  }

  // Helper to export an array of objects to CSV. Accepts an array of items,
  // a filename for the downloaded file, and an optional header order array.
  // If no header order is provided, it uses the keys of the first item.
  const exportArrayToCsv = (items, filename, headerOrder) => {
    if (!Array.isArray(items) || items.length === 0) return;
    const cols = headerOrder || Object.keys(items[0]);
    const csvRows = [];
    csvRows.push(cols.join(','));
    items.forEach((item) => {
      const row = cols.map((col) => {
        const val = item[col];
        let v;
        if (typeof val === 'object' && val !== null) {
          v = JSON.stringify(val);
        } else {
          v = String(val ?? '');
        }
        return '"' + v.replace(/"/g, '""') + '"';
      });
      csvRows.push(row.join(','));
    });
    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container py-10 space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Platform Reports</h1>
        <p className="mt-1 text-sm opacity-70">
          Aggregated view of applications and shortlist statuses across all recruiters.
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {/* Job applications summary and details */}
        <div className="card p-6 space-y-4 overflow-x-auto">
          <div>
            <h2 className="text-lg font-semibold mb-2">Job Application Statuses</h2>
            {/* Visualise application status counts with a bar chart */}
            {report.jobApplications && (
              <BarChart
                data={report.jobApplications}
                colors={{
                  applied: 'bg-emerald-500',
                  shortlisted: 'bg-emerald-400',
                  rejected: 'bg-red-500',
                  selected: 'bg-indigo-500',
                }}
              />
            )}
            <ul className="space-y-2 mb-4">
              {Object.entries(report.jobApplications || {}).map(([status, count]) => {
                const isSelected = selectedJobStatus === status;
                return (
                  <li
                    key={status}
                    onClick={() =>
                      setSelectedJobStatus((prev) => (prev === status ? null : status))
                    }
                    className={`flex justify-between items-center p-2 rounded-md cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-200 dark:bg-emerald-700'
                        : 'bg-emerald-50 dark:bg-emerald-900'
                    }`}
                    title="Click to filter applications by this status"
                  >
                    <span className="capitalize">{status}</span>
                    <span className="font-bold">{count}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          {Array.isArray(report.jobApplicationsData) &&
            report.jobApplicationsData.length > 0 && (
              <div>
                <h3 className="text-md font-medium mb-2">
                  {selectedJobStatus
                    ? `${selectedJobStatus} Applications`
                    : 'Applications'}
                </h3>
                {/* Export button for job applications */}
                <div className="flex justify-end mb-2">
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      const items = report.jobApplicationsData || [];
                      const header = [
                        'candidateName',
                        'candidateEmail',
                        'candidateLocation',
                        'candidateHeadline',
                        'jobTitle',
                        'jobCompany',
                        'status',
                        'candidateId',
                        'jobId',
                      ];
                      exportArrayToCsv(items, 'job_applications.csv', header);
                    }}
                  >
                    Export CSV
                  </button>
                </div>
                {(() => {
                  const rows = selectedJobStatus
                    ? report.jobApplicationsData.filter(
                        (row) => row.status === selectedJobStatus,
                      )
                    : report.jobApplicationsData;
                  if (!rows.length) {
                    return (
                      <p className="text-sm opacity-70">
                        No applications with this status.
                      </p>
                    );
                  }
                  return (
                    <table className="min-w-full text-sm border">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="px-2 py-1 text-left">Candidate</th>
                          <th className="px-2 py-1 text-left">Email</th>
                          <th className="px-2 py-1 text-left">Location</th>
                          <th className="px-2 py-1 text-left">Headline</th>
                          <th className="px-2 py-1 text-left">Job</th>
                          <th className="px-2 py-1 text-left">Status</th>
                          <th className="px-2 py-1 text-left">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, idx) => (
                          <tr
                            key={idx}
                            className="odd:bg-white even:bg-gray-50"
                          >
                            <td className="px-2 py-1">{row.candidateName || '-'}</td>
                            <td className="px-2 py-1">{row.candidateEmail || '-'}</td>
                            <td className="px-2 py-1">
                              {row.candidateLocation || '-'}
                            </td>
                            <td className="px-2 py-1">
                              {row.candidateHeadline || '-'}
                            </td>
                            <td className="px-2 py-1">
                              {row.jobTitle
                                ? `${row.jobTitle}${
                                    row.jobCompany
                                      ? ' @ ' + row.jobCompany
                                      : ''
                                  }`
                                : '-'}
                            </td>
                            <td className="px-2 py-1">{row.status}</td>
                            <td className="px-2 py-1">
                              {row.candidateId && (
                                <Link
                                  to={`/candidates/${row.candidateId}`}
                                  className="text-xs underline"
                                >
                                  View profile
                                </Link>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            )}
        </div>
        {/* General shortlist summary and details */}
        <div className="card p-6 space-y-4 overflow-x-auto">
          <div>
            <h2 className="text-lg font-semibold mb-2">
              General Shortlist Statuses
            </h2>
            {/* Bar chart for overall shortlist status distribution */}
            {report.generalShortlist && (
              <BarChart
                data={report.generalShortlist}
                colors={{
                  new: 'bg-blue-500',
                  contacted: 'bg-blue-400',
                  interviewing: 'bg-yellow-500',
                  offered: 'bg-purple-500',
                  hired: 'bg-green-500',
                  rejected: 'bg-red-500',
                }}
              />
            )}
            <ul className="space-y-2 mb-4">
              {Object.entries(report.generalShortlist || {}).map(
                ([status, count]) => {
                  const isSelected = selectedGeneralStatus === status;
                  return (
                    <li
                      key={status}
                      onClick={() =>
                        setSelectedGeneralStatus((prev) =>
                          prev === status ? null : status,
                        )
                      }
                      className={`flex justify-between items-center p-2 rounded-md cursor-pointer ${
                        isSelected
                          ? 'bg-blue-200 dark:bg-blue-700'
                          : 'bg-blue-50 dark:bg-blue-900'
                      }`}
                      title="Click to filter shortlist by this status"
                    >
                      <span className="capitalize">{status}</span>
                      <span className="font-bold">{count}</span>
                    </li>
                  );
                },
              )}
            </ul>
          </div>
          {Array.isArray(report.generalShortlistData) &&
            report.generalShortlistData.length > 0 && (
              <div>
                <h3 className="text-md font-medium mb-2">
                  {selectedGeneralStatus
                    ? `${selectedGeneralStatus} Candidates`
                    : 'Shortlisted Candidates'}
                </h3>
                {/* Export button for general shortlist */}
                <div className="flex justify-end mb-2">
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      const items = report.generalShortlistData || [];
                      const header = [
                        'candidateName',
                        'candidateEmail',
                        'candidateLocation',
                        'candidateHeadline',
                        'status',
                        'candidateId',
                      ];
                      exportArrayToCsv(items, 'shortlist_candidates.csv', header);
                    }}
                  >
                    Export CSV
                  </button>
                </div>
                {(() => {
                  const rows = selectedGeneralStatus
                    ? report.generalShortlistData.filter(
                        (row) => row.status === selectedGeneralStatus,
                      )
                    : report.generalShortlistData;
                  if (!rows.length) {
                    return (
                      <p className="text-sm opacity-70">
                        No candidates with this status.
                      </p>
                    );
                  }
                  return (
                    <table className="min-w-full text-sm border">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="px-2 py-1 text-left">Candidate</th>
                          <th className="px-2 py-1 text-left">Email</th>
                          <th className="px-2 py-1 text-left">Location</th>
                          <th className="px-2 py-1 text-left">Headline</th>
                          <th className="px-2 py-1 text-left">Status</th>
                          <th className="px-2 py-1 text-left">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, idx) => (
                          <tr
                            key={idx}
                            className="odd:bg-white even:bg-gray-50"
                          >
                            <td className="px-2 py-1">
                              {row.candidateName || '-'}
                            </td>
                            <td className="px-2 py-1">
                              {row.candidateEmail || '-'}
                            </td>
                            <td className="px-2 py-1">
                              {row.candidateLocation || '-'}
                            </td>
                            <td className="px-2 py-1">
                              {row.candidateHeadline || '-'}
                            </td>
                            <td className="px-2 py-1">{row.status}</td>
                            <td className="px-2 py-1">
                              {row.candidateId && (
                                <Link
                                  to={`/candidates/${row.candidateId}`}
                                  className="text-xs underline"
                                >
                                  View profile
                                </Link>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            )}
        </div>
      </div>
      {/* Additional analytical insights */}
      {skillsReport && (
        <div className="card p-6">
          <h2 className="text-lg font-semibold mb-4">Skills Distribution</h2>
          {/* Export buttons for skills */}
          <div className="flex gap-2 mb-4">
            <button
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (!skillsReport || !skillsReport.candidateSkills) return;
                const rows = Object.entries(skillsReport.candidateSkills).map(([skill, count]) => ({ skill, count }));
                exportArrayToCsv(rows, 'candidate_skills.csv', ['skill', 'count']);
              }}
            >
              Export Candidate Skills
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (!skillsReport || !skillsReport.jobSkills) return;
                const rows = Object.entries(skillsReport.jobSkills).map(([skill, count]) => ({ skill, count }));
                exportArrayToCsv(rows, 'job_skills.csv', ['skill', 'count']);
              }}
            >
              Export Job Skills
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-medium mb-2">Candidate Skills</h3>
              <table className="min-w-full text-xs border">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-2 py-1 text-left">Skill</th>
                    <th className="px-2 py-1 text-left">Candidates</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(skillsReport.candidateSkills || {})
                    .sort((a, b) => b[1] - a[1])
                    .map(([skill, count]) => (
                      <tr key={skill} className="odd:bg-white even:bg-gray-50">
                        <td className="px-2 py-1">{skill}</td>
                        <td className="px-2 py-1">{count}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="font-medium mb-2">Job Skills</h3>
              <table className="min-w-full text-xs border">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-2 py-1 text-left">Skill</th>
                    <th className="px-2 py-1 text-left">Jobs</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(skillsReport.jobSkills || {})
                    .sort((a, b) => b[1] - a[1])
                    .map(([skill, count]) => (
                      <tr key={skill} className="odd:bg-white even:bg-gray-50">
                        <td className="px-2 py-1">{skill}</td>
                        <td className="px-2 py-1">{count}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {locationsReport && (
        <div className="card p-6">
          <h2 className="text-lg font-semibold mb-4">Locations Distribution</h2>
          {/* Export button for combined location data */}
          <div className="mb-4">
            <button
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (!locationsReport) return;
                const rows = [];
                Object.entries(locationsReport.candidateLocations || {}).forEach(([loc, count]) => rows.push({ type: 'candidate', location: loc, count }));
                Object.entries(locationsReport.recruiterLocations || {}).forEach(([loc, count]) => rows.push({ type: 'recruiter', location: loc, count }));
                Object.entries(locationsReport.jobLocations || {}).forEach(([loc, count]) => rows.push({ type: 'job', location: loc, count }));
                exportArrayToCsv(rows, 'locations_distribution.csv', ['type', 'location', 'count']);
              }}
            >
              Export Locations
            </button>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <h3 className="font-medium mb-2">Candidates</h3>
              <table className="min-w-full text-xs border">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-2 py-1 text-left">Location</th>
                    <th className="px-2 py-1 text-left">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(locationsReport.candidateLocations || {})
                    .sort((a, b) => b[1] - a[1])
                    .map(([loc, count]) => (
                      <tr key={loc} className="odd:bg-white even:bg-gray-50">
                        <td className="px-2 py-1">{loc}</td>
                        <td className="px-2 py-1">{count}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="font-medium mb-2">Recruiters</h3>
              <table className="min-w-full text-xs border">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-2 py-1 text-left">Location</th>
                    <th className="px-2 py-1 text-left">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(locationsReport.recruiterLocations || {})
                    .sort((a, b) => b[1] - a[1])
                    .map(([loc, count]) => (
                      <tr key={loc} className="odd:bg-white even:bg-gray-50">
                        <td className="px-2 py-1">{loc}</td>
                        <td className="px-2 py-1">{count}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="font-medium mb-2">Jobs</h3>
              <table className="min-w-full text-xs border">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-2 py-1 text-left">Location</th>
                    <th className="px-2 py-1 text-left">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(locationsReport.jobLocations || {})
                    .sort((a, b) => b[1] - a[1])
                    .map(([loc, count]) => (
                      <tr key={loc} className="odd:bg-white even:bg-gray-50">
                        <td className="px-2 py-1">{loc}</td>
                        <td className="px-2 py-1">{count}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {/* Recruiter overview section */}
      {Array.isArray(recruitersReport) && recruitersReport.length > 0 && (
        <div className="card p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold">Recruiter Overview</h2>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => {
                const rows = recruitersReport.map((r) => ({
                  name: r.name,
                  email: r.email,
                  jobs: r.numJobs,
                  applications: r.numApplications,
                  statusCounts: r.statusCounts,
                }));
                exportArrayToCsv(rows, 'recruiter_overview.csv', ['name', 'email', 'jobs', 'applications', 'statusCounts']);
              }}
            >
              Export Recruiters
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs border">
              <thead className="bg-gray-100">
                <tr>
                  <th className="px-2 py-1 text-left">Name</th>
                  <th className="px-2 py-1 text-left">Email</th>
                  <th className="px-2 py-1 text-left">Jobs</th>
                  <th className="px-2 py-1 text-left">Applications</th>
                  <th className="px-2 py-1 text-left">Status Breakdown</th>
                </tr>
              </thead>
              <tbody>
                {recruitersReport.map((r, idx) => (
                  <tr key={idx} className="odd:bg-white even:bg-gray-50">
                    <td className="px-2 py-1">
                      <Link to={`/admin/recruiters/${encodeURIComponent(r.email)}`} className="underline text-blue-600 dark:text-blue-400">
                        {r.name || '-'}
                      </Link>
                    </td>
                    <td className="px-2 py-1">{r.email || '-'}</td>
                    <td className="px-2 py-1">{r.numJobs ?? 0}</td>
                    <td className="px-2 py-1">{r.numApplications ?? 0}</td>
                    <td className="px-2 py-1">
                      {(() => {
                        const parts = [];
                        Object.entries(r.statusCounts || {}).forEach(([status, count]) => {
                          parts.push(`${status}: ${count}`);
                        });
                        return parts.join(', ');
                      })() || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* Job overview section */}
      {Array.isArray(jobsReport) && jobsReport.length > 0 && (
        <div className="card p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold">Job Overview</h2>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => {
                const rows = jobsReport.map((j) => ({
                  id: j.id,
                  title: j.title,
                  company: j.company,
                  location: j.location,
                  ownerEmail: j.ownerEmail,
                  applications: j.numApplications,
                  statusCounts: j.statusCounts,
                }));
                exportArrayToCsv(rows, 'job_overview.csv', ['id', 'title', 'company', 'location', 'ownerEmail', 'applications', 'statusCounts']);
              }}
            >
              Export Jobs
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs border">
              <thead className="bg-gray-100">
                <tr>
                  <th className="px-2 py-1 text-left">Title</th>
                  <th className="px-2 py-1 text-left">Company</th>
                  <th className="px-2 py-1 text-left">Location</th>
                  <th className="px-2 py-1 text-left">Owner</th>
                  <th className="px-2 py-1 text-left">Applications</th>
                  <th className="px-2 py-1 text-left">Status Breakdown</th>
                </tr>
              </thead>
              <tbody>
                {jobsReport.map((j, idx) => (
                  <tr key={idx} className="odd:bg-white even:bg-gray-50">
                    <td className="px-2 py-1">
                      <Link to={`/jobs/${j.id}`} className="underline text-blue-600 dark:text-blue-400">
                        {j.title || '-'}
                      </Link>
                    </td>
                    <td className="px-2 py-1">{j.company || '-'}</td>
                    <td className="px-2 py-1">{j.location || '-'}</td>
                    <td className="px-2 py-1">{j.ownerEmail || '-'}</td>
                    <td className="px-2 py-1">{j.numApplications ?? 0}</td>
                    <td className="px-2 py-1">
                      {(() => {
                        const parts = [];
                        Object.entries(j.statusCounts || {}).forEach(([status, count]) => {
                          parts.push(`${status}: ${count}`);
                        });
                        return parts.join(', ');
                      })() || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Connections summary */}
      {connCounts && (
        <div className="card p-6 space-y-4 overflow-x-auto md:col-span-2">
          <h2 className="text-lg font-semibold mb-2">Connection Statuses</h2>
          {/* Bar chart for connections (pending vs accepted) */}
          <BarChart
            data={connCounts}
            colors={{
              pending: 'bg-yellow-500',
              accepted: 'bg-green-500',
              rejected: 'bg-red-500',
            }}
          />
          <p className="text-sm opacity-70 mt-2">
            Connections represent social relationships between candidates and recruiters. Only
            accepted connections allow candidate-to-candidate messaging.
          </p>
        </div>
      )}
    </div>
  );
}