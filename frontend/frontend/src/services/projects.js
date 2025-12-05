import api from './api';

/**
 * Fetch a list of projects.
 *
 * Calls the backend /api/projects endpoint and returns the array of projects.
 * Optional query parameters can be passed to filter by candidateId, q, category, etc.
 * Only approved projects are returned by default.
 *
 * @param {Object} params Optional query parameters
 * @returns {Promise<Array>} Array of project objects
 */
export async function fetchProjects(params = {}) {
  const usp = new URLSearchParams(params);
  const qs = usp.toString() ? `?${usp.toString()}` : '';
  const res = await api.get(`projects${qs}`);
  // The API returns { items: [...], total, page, limit }
  return Array.isArray(res.data?.items) ? res.data.items : [];
}

/**
 * Fetch a single project by its ID.
 *
 * Calls GET /api/projects/:id and returns the project object enriched with candidate fields.
 * @param {string} id The project ID
 * @returns {Promise<Object>} Project object or null if not found
 */
export async function fetchProject(id) {
  if (!id) return null;
  const res = await api.get(`projects/${id}`);
  return res.data;
}

/**
 * Create a new project.
 *
 * Calls POST /api/projects with the provided payload. Requires candidateId and title.
 * Returns the created project object.
 * @param {Object} payload The project data to create
 * @returns {Promise<Object>} The created project
 */
export async function createProject(payload) {
  const res = await api.post('/projects', payload);
  return res.data;
}

/**
 * Upload a proof file for a project.
 *
 * Calls POST /api/projects/:id/proofs with a FormData containing the file. Returns { url }.
 * @param {string} projectId The project ID
 * @param {File|Blob} file The file to upload
 * @returns {Promise<Object>} Response containing uploaded file URL
 */
export async function uploadProjectProof(projectId, file) {
  if (!projectId || !file) throw new Error('projectId and file are required');
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post(`projects/${projectId}/proofs`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

/**
 * Delete a project by its ID.
 *
 * Calls DELETE /api/projects/:id and returns the result. Note: This is different from
 * deleting a project under a candidate (handled in candidates service). Use this when
 * removing a project entirely from the platform.
 * @param {string} id The project ID
 * @returns {Promise<any>} Response from the API
 */
export async function deleteProject(id) {
  if (!id) return null;
  const res = await api.delete(`projects/${id}`);
  return res.data;
}