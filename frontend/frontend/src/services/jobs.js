import api from "./api"; // axios instance

export async function listJobs(params = {}) {
  const { data } = await api.get("/jobs", { params });
  return data;
}

export async function fetchJobs(params = {}) {
  return listJobs(params);
}

// Retrieve jobs created by a recruiter identified by email.
//
// The backend now supports filtering the generic jobs listing by the
// `ownerEmail` query parameter (GET /api/jobs?ownerEmail=...). This
// keeps the implementation simple and avoids hard-coding an additional
// recruiter-specific route. If the email is missing, an empty array is
// returned.
export async function getRecruiterJobs(email) {
  if (!email) return [];
  const ownerEmail = String(email).trim();
  const { data } = await api.get('/jobs', { params: { ownerEmail } });
  return Array.isArray(data) ? data : [];
}

export async function createJob(job, token) {
  if (!token) throw new Error("Auth token required to create job");
  const { data } = await api.post("/jobs", job, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data;
}

export async function updateJob(jobId, payload, token) {
  if (!jobId) throw new Error("jobId required");
  const { data } = await api.put(`/jobs/${jobId}`, payload, token ? {
    headers: { Authorization: `Bearer ${token}` },
  } : undefined);
  return data;
}

export async function deleteJob(jobId, token) {
  if (!jobId) throw new Error("jobId required");
  const { data } = await api.delete(`/jobs/${jobId}`, token ? {
    headers: { Authorization: `Bearer ${token}` },
  } : undefined);
  return data;
}

export async function applyJob(jobId, payload = {}, token) {
  if (!jobId) throw new Error('jobId required');
  // Build the config object only when a token is supplied.  The backend
  // currently allows unauthenticated applications, so we do not require
  // callers to provide a JWT.  When provided, include the Authorization
  // header; otherwise omit the headers entirely.
  const config = token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : undefined;
  // Send the payload to the API.  The payload should include either
  // candidateId or candidateEmail as required by the backend.  If neither
  // property is present, the backend may still accept the application and
  // derive candidate info from the JWT or session.
  const { data } = await api.post(`/jobs/${jobId}/applications`, payload, config);
  return data;
}

export async function getJobApplications(jobId, token) {
  if (!jobId) throw new Error("jobId required");
  // This endpoint does not currently require authentication on the backend.
  // Token is optional; when provided, it will be sent for future-proofing.
  const config = token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : undefined;
  const { data } = await api.get(`/jobs/${jobId}/applications`, config);
  return data;
}

export async function updateApplicationStatus(jobId, applicationId, status, token) {
  if (!jobId) throw new Error("jobId required");
  if (!applicationId) throw new Error("applicationId required");
  // Updating an application status does not currently require auth on the backend,
  // but if a token is provided we'll include it.  When the backend implements
  // proper authorization checks this will continue to work.
  const config = token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : undefined;
  const { data } = await api.patch(
    `/jobs/${jobId}/applications/${applicationId}`,
    { status },
    config
  );
  return data;
}


// Feature/unfeature an existing job (Hot Jobs)
export async function featureJob(jobId, featured, token) {
  if (!token) throw new Error('Auth token required');
  const { data } = await api.patch(`/jobs/${jobId}/feature`, { featured }, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data;
}
