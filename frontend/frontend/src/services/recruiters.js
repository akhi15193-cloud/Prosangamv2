import api from './api'

export const getShortlists = (email) =>
  api.get(`recruiters/${email}/shortlists`).then(r => r.data)

export const addToShortlist = (email, candidateId) =>
  api.post(`recruiters/${email}/shortlists`, { candidateId }).then(r => r.data)

export const removeFromShortlist = (email, candidateId) =>
  api.delete(`recruiters/${email}/shortlists/${candidateId}`).then(r => r.data)

export const getSavedSearches = (email) =>
  api.get(`recruiters/${email}/saved-searches`).then(r => r.data)

export const saveSearch = (email, payload) =>
  api.post(`recruiters/${email}/saved-searches`, payload).then(r => r.data)

export const deleteSavedSearch = (email, id) =>
  api.delete(`recruiters/${email}/saved-searches/${id}`).then(r => r.data)

export const getNotes = (email) =>
  api.get(`recruiters/${email}/notes`).then(r => r.data)

export const addNote = (email, note) =>
  api.post(`recruiters/${email}/notes`, note).then(r => r.data)

export const deleteNote = (email, id) =>
  api.delete(`recruiters/${email}/notes/${id}`).then(r => r.data)


export const getSearchLog = (email) =>
  api.get(`recruiters/${email}/search-log`).then(r=>r.data)

export const logSearch = (email, payload) =>
  api.post(`recruiters/${email}/search-log`, payload).then(r=>r.data)

// Create or update recruiter details. Only name and email are currently supported.
// Create or update recruiter details. Supports additional fields beyond name.
// Accepts an object with email and any updatable fields (e.g., name, company, location, phone, summary, website, linkedin).
export const upsertRecruiter = (payload) =>
  api.post('/recruiters/upsert', payload).then((r) => r.data);

// Fetch full recruiter details by email. Returns the recruiter record stored in recruiters.json
// including any custom fields (company, location, phone, summary, website, linkedin, etc.).
export const getRecruiter = (email) =>
  api.get(`recruiters/${encodeURIComponent(email)}`).then((r) => r.data);

// Fetch aggregated analytics report for a recruiter. Returns an object with
// jobApplications counts, generalShortlist counts, jobData (detailed rows),
// totalJobs and totalApplications. See backend /api/recruiters/:email/report.
export const getRecruiterReport = (email) =>
  api.get(`recruiters/${encodeURIComponent(email)}/report`).then((r) => r.data);
