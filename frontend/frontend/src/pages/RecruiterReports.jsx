import { useEffect, useState } from 'react'
// framer-motion removed; report container will not animate on mount.
import { useAuth } from '../store/auth'
import { getRecruiterReport } from '../services/report'
import { Link } from 'react-router-dom'
import BarChart from '../components/BarChart'

/**
 * RecruiterReports
 *
 * Displays an overview of a recruiter's hiring funnel including the counts of
 * job application statuses (Applied, Shortlisted, Rejected, Selected) and the
 * statuses of candidates in their general shortlist (New, Contacted,
 * Interviewing, Offered, Hired, Rejected). Automatically fetches the
 * aggregated report on mount. Only accessible to recruiter users.
 */
export default function RecruiterReports() {
  const { user, role } = useAuth()
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // Track the selected status filters for the two report tables. When non-null
  // these values are used to filter the respective candidate lists. Clicking
  // an already selected status will reset the filter.
  const [selectedJobStatus, setSelectedJobStatus] = useState(null)
  const [selectedGeneralStatus, setSelectedGeneralStatus] = useState(null)

  useEffect(() => {
    async function load() {
      if (role !== 'recruiter' || !user?.email) {
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const data = await getRecruiterReport(user.email)
        setReport(data)
      } catch (e) {
        console.error('Failed to fetch recruiter report', e)
        setError('Unable to load report')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [user?.email, role])

  // Restrict access: only recruiters can view this page
  if (role !== 'recruiter') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">This page is only for recruiters.</p>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="container py-10">
        <p>Loading report…</p>
      </div>
    )
  }

  if (error || !report) {
    return (
      <div className="container py-10">
        <p className="text-red-600">{error || 'No report available'}</p>
      </div>
    )
  }

  return (
    // Use a regular div for the report container instead of motion.div.
    <div className="container py-10 space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Reports</h1>
        <p className="mt-1 text-sm opacity-70">
          Overview of your candidate pipeline and shortlist.
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {/* Job applications overview and detailed list */}
        <div className="card p-6 space-y-4 overflow-x-auto">
          <div>
            <h2 className="text-lg font-semibold mb-2">Job Application Statuses</h2>
            {/* Simple bar chart visualising counts of job application statuses */}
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
                const isSelected = selectedJobStatus === status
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
                )
              })}
            </ul>
          </div>
          {/* Detailed table of applications */}
          {Array.isArray(report.jobApplicationsData) && report.jobApplicationsData.length > 0 && (
            <div>
              <h3 className="text-md font-medium mb-2">
                {selectedJobStatus ? `${selectedJobStatus} Applications` : 'Applications'}
              </h3>
              {(() => {
                // Filter rows based on selected job status
                const rows = selectedJobStatus
                  ? report.jobApplicationsData.filter(
                      (row) => row.status === selectedJobStatus,
                    )
                  : report.jobApplicationsData
                if (!rows.length) {
                  return <p className="text-sm opacity-70">No applications with this status.</p>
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
                    <tr key={idx} className="odd:bg-white even:bg-gray-50">
                      <td className="px-2 py-1">{row.candidateName || '-'}</td>
                      <td className="px-2 py-1">{row.candidateEmail || '-'}</td>
                      <td className="px-2 py-1">{row.candidateLocation || '-'}</td>
                      <td className="px-2 py-1">{row.candidateHeadline || '-'}</td>
                      <td className="px-2 py-1">
                        {row.jobTitle
                          ? `${row.jobTitle}${row.jobCompany ? ' @ ' + row.jobCompany : ''}`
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
                )
              })()}
            </div>
          )}
        </div>
        {/* General shortlist overview and detailed list */}
        <div className="card p-6 space-y-4 overflow-x-auto">
          <div>
            <h2 className="text-lg font-semibold mb-2">General Shortlist Statuses</h2>
            {/* Bar chart for general shortlist statuses */}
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
              {Object.entries(report.generalShortlist || {}).map(([status, count]) => {
                const isSelected = selectedGeneralStatus === status
                return (
                  <li
                    key={status}
                    onClick={() =>
                      setSelectedGeneralStatus((prev) => (prev === status ? null : status))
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
                )
              })}
            </ul>
          </div>
          {Array.isArray(report.generalShortlistData) && report.generalShortlistData.length > 0 && (
            <div>
              <h3 className="text-md font-medium mb-2">
                {selectedGeneralStatus
                  ? `${selectedGeneralStatus} Candidates`
                  : 'Shortlisted Candidates'}
              </h3>
              {(() => {
                const rows = selectedGeneralStatus
                  ? report.generalShortlistData.filter(
                      (row) => row.status === selectedGeneralStatus,
                    )
                  : report.generalShortlistData
                if (!rows.length) {
                  return <p className="text-sm opacity-70">No candidates with this status.</p>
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
                    <tr key={idx} className="odd:bg-white even:bg-gray-50">
                      <td className="px-2 py-1">{row.candidateName || '-'}</td>
                      <td className="px-2 py-1">{row.candidateEmail || '-'}</td>
                      <td className="px-2 py-1">{row.candidateLocation || '-'}</td>
                      <td className="px-2 py-1">{row.candidateHeadline || '-'}</td>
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
                )
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}