import api from './api'

// Fetch recruiter report summarising application and shortlist counts.
// Returns an object { jobApplications: {...}, generalShortlist: {...} }
export const getRecruiterReport = (email) => {
  if (!email) return Promise.resolve(null)
  return api.get(`recruiters/${encodeURIComponent(email)}/report`).then((r) => r.data)
}

// Fetch admin stats with aggregated metrics: candidates, jobs, recruiters, projects,
// applications, messages and applicationStatusCounts.
export const getAdminStats = () => {
  return api.get('/admin/stats').then((r) => r.data)
}

// Fetch admin report aggregating all recruiters' application and shortlist data. Returns
// an object with counts and detailed lists: { jobApplications, jobApplicationsData, generalShortlist, generalShortlistData }
export const getAdminReport = () => {
  return api.get('/admin/report').then((r) => r.data)
}