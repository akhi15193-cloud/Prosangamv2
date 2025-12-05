import api from './api'

/**
 * Fetch a list of entities for admin management. Supported types:
 * candidates, recruiters, jobs, projects, applications, messages.
 * Returns an array of objects appropriate to the type.
 */
/**
 * Fetch a list of entities for admin management. Supported types:
 * candidates, recruiters, jobs, projects, applications, messages.
 * An optional search string filters candidates or recruiters by name or email.
 * Returns an array of objects appropriate to the type.
 *
 * @param {string} type One of the supported entity types
 * @param {string} [search] Optional search term to filter names/emails
 */
export const getAdminList = (type, search) => {
  if (!type) return Promise.resolve([]);
  let url = `/admin/${encodeURIComponent(type)}`;
  if (search) {
    const params = new URLSearchParams();
    params.set('search', search);
    url += `?${params.toString()}`;
  }
  return api.get(url).then((res) => res.data);
};

/**
 * Fetch all connections on the platform for admin view.
 * Returns an array of { id, fromEmail, fromName, fromRole, toEmail, toName, toRole, status, createdAt, updatedAt }.
 */
export const getAdminConnections = () => {
  return api.get('/admin/connections').then((res) => res.data)
}

/**
 * Update a user’s active status. Only admins should call this. Returns the updated user.
 * @param {string} email The user’s email (id)
 * @param {boolean} isActive Whether the user should be active or not
 */
export const updateUserStatus = (email, isActive) => {
  return api
    .patch(`/admin/users/${encodeURIComponent(email)}`, { isActive })
    .then((res) => res.data)
}

/**
 * Fetch detailed information about a specific candidate including projects
 * and applications. Returns the candidate object with `numProjects`,
 * `numApplications` and an `applications` array.
 * @param {string} id Candidate id
 */
export const getAdminCandidate = (id) => {
  return api.get(`/admin/candidates/${encodeURIComponent(id)}`).then((res) => {
    const data = res?.data;
    // The backend may wrap the candidate object under a `candidate` or `user` key.
    if (data && typeof data === 'object') {
      return data.candidate || data.user || data;
    }
    return data;
  });
};

/**
 * Update a candidate with the provided fields. Only the fields present
 * in the payload will be updated. Returns the updated candidate.
 * @param {string} id Candidate id
 * @param {object} data Candidate fields to update
 */
export const updateAdminCandidate = (id, data) => {
  return api
    .put(`/admin/candidates/${encodeURIComponent(id)}`, data)
    .then((res) => res.data);
};

/**
 * Delete a candidate by id. Returns a confirmation object.
 * @param {string} id Candidate id
 */
export const deleteAdminCandidate = (id) => {
  return api
    .delete(`/admin/candidates/${encodeURIComponent(id)}`)
    .then((res) => res.data);
};

/**
 * Fetch detailed information about a recruiter including their jobs and
 * applications. Returns the recruiter object with `numJobs`,
 * `numApplications`, a `jobs` array and an `applications` array.
 * @param {string} email Recruiter email
 */
export const getAdminRecruiter = (email) => {
  return api
    .get(`/admin/recruiters/${encodeURIComponent(email)}`)
    .then((res) => res.data);
};

/**
 * Update recruiter details. Accepts partial fields such as name, company,
 * location, phone, summary, website and linkedin. Returns the updated
 * recruiter.
 * @param {string} email Recruiter email
 * @param {object} data Fields to update
 */
export const updateAdminRecruiter = (email, data) => {
  return api
    .put(`/admin/recruiters/${encodeURIComponent(email)}`, data)
    .then((res) => res.data);
};

/**
 * Delete a recruiter by email. Removes all their jobs and related applications.
 * Returns a confirmation object with number of jobs removed.
 * @param {string} email Recruiter email
 */
export const deleteAdminRecruiter = (email) => {
  return api
    .delete(`/admin/recruiters/${encodeURIComponent(email)}`)
    .then((res) => res.data);
};

/**
 * Create a new recruiter on behalf of the admin. Accepts a payload with
 * fields: name, email, password, company, location, phone, summary,
 * website and linkedin. Returns the created recruiter object.
 *
 * @param {object} data Recruiter registration data
 */
export const createAdminRecruiter = (data) => {
  return api
    .post('/admin/recruiters', data)
    .then((res) => res.data);
};

/**
 * Retrieve the current skills (tech and nonTech) for administration.
 */
export const getAdminSkills = () => {
  return api.get('/admin/skills').then((res) => res.data);
};

/**
 * Update the skills (tech and nonTech). Pass an object with arrays
 * of tech and nonTech. Returns the updated skills object.
 * @param {{tech: string[], nonTech: string[]}} data
 */
export const updateAdminSkills = (data) => {
  return api.put('/admin/skills', data).then((res) => res.data);
};

/**
 * Retrieve the current list of locations for administration.
 */
export const getAdminLocations = () => {
  return api.get('/admin/locations').then((res) => res.data);
};

/**
 * Update the locations list. Pass an object with a `locations` array. Returns the
 * updated locations list.
 * @param {{locations: string[]}} data
 */
export const updateAdminLocations = (data) => {
  return api.put('/admin/locations', data).then((res) => res.data);
};

/**
 * Create a job on behalf of a recruiter. Accepts the same fields as the
 * recruiter job posting form plus an `ownerEmail`. Returns the created job.
 * @param {object} payload Job data including ownerEmail
 */
export const createAdminJob = (payload) => {
  return api.post('/admin/jobs', payload).then((res) => res.data);
};

/**
 * Get analytical counts of skills across candidates and jobs.
 */
export const getAdminAnalysisSkills = () => {
  return api.get('/admin/analysis/skills').then((res) => res.data);
};

/**
 * Get analytical counts of locations across candidates, recruiters and jobs.
 */
export const getAdminAnalysisLocations = () => {
  return api.get('/admin/analysis/locations').then((res) => res.data);
};

/**
 * Get analytical breakdown per recruiter. Returns an array of objects
 * containing recruiter name, email, number of jobs, number of applications
 * and counts of application statuses.
 */
export const getAdminAnalysisRecruiters = () => {
  return api.get('/admin/analysis/recruiters').then((res) => res.data);
};

/**
 * Get analytical breakdown per job. Returns an array of objects containing
 * job id, title, company, ownerEmail, number of applications and status
 * counts.
 */
export const getAdminAnalysisJobs = () => {
  return api.get('/admin/analysis/jobs').then((res) => res.data);
};

/**
 * Approve or reject a job posting. Only admins should call this. Returns the updated job.
 * @param {string} id The job id
 * @param {boolean} approved Whether the job is approved
 */
export const updateJobApproval = (id, approved) => {
  return api
    .patch(`/admin/jobs/${encodeURIComponent(id)}`, { approved })
    .then((res) => res.data)
}

/**
 * Reset a user's password. Only admins may call this. Accepts the user's
 * email and the new plain‑text password. Returns a confirmation message.
 * @param {string} email The user’s email
 * @param {string} password The new password
 */
export const resetUserPassword = (email, password) => {
  return api
    .post('/admin/reset-password', { email, password })
    .then((res) => res.data);
};

/**
 * Fetch aggregated data across all entity types. This endpoint returns
 * candidates, recruiters, jobs, projects, applications, ads, skills and locations.
 * Only admins can call this endpoint.
 */
export const fetchAdminAllData = () => {
  return api.get('/admin/alldata').then((res) => res.data);
};

/**
 * Approve or reject a project. Only admins should call this. Returns the updated project.
 * @param {string} id The project id
 * @param {boolean} approved Whether the project is approved
 */
export const updateProjectApproval = (id, approved) => {
  return api
    .patch(`/admin/projects/${encodeURIComponent(id)}`, { approved })
    .then((res) => res.data)
}