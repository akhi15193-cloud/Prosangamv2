// services/skills.js
// Provides helper to fetch available skills (tech and non-tech) from the backend.

import api from './api';

/**
 * fetchSkills
 *
 * Fetch the list of available skills from the API. The backend returns an object
 * with two arrays: `tech` and `nonTech`. Each contains strings representing
 * possible skills a candidate may choose. Use this to populate dropdowns
 * or search inputs in the frontend. Returns an object of the shape
 * { tech: string[], nonTech: string[] }.
 */
export async function fetchSkills() {
  /**
   * Fetch skills from the API and normalise the response.
   *
   * The backend has evolved over time and may return skills in a number of
   * different shapes depending on the deployment:
   *   1. An array of strings (legacy public API) -> treat as tech skills.
   *   2. An object with `tech` and `nonTech` arrays.
   *   3. An object with an `all` array containing all skills.
   *   4. An object with a nested `data` property which holds one of the above.
   *   5. An object with `skills` array (used in lookups API).
   *
   * To make the candidate and recruiter dashboards consistent, this helper
   * attempts to extract an `all` list of skills when available, falling
   * back to concatenating `tech` and `nonTech` arrays. If only a flat
   * array is returned, it is assumed to represent all/tech skills. The
   * returned object always includes `tech`, `nonTech` and `all` keys for
   * predictable consumption by components.
   */
  const { data } = await api.get('/skills');
  // Unwrap nested `data` objects (e.g. axios v1 responses or custom wrappers)
  const payload = data && typeof data === 'object' && 'data' in data ? data.data : data;
  // If payload itself is an array, treat it as all skills (legacy)
  if (Array.isArray(payload)) {
    return { tech: payload, nonTech: [], all: payload };
  }
  // Extract possible arrays
  const all = Array.isArray(payload?.all)
    ? payload.all
    : Array.isArray(payload?.skills)
    ? payload.skills
    : [];
  const tech = Array.isArray(payload?.tech) ? payload.tech : [];
  const nonTech = Array.isArray(payload?.nonTech) ? payload.nonTech : [];
  // If no explicit all list, derive it from tech/nonTech
  const combined = all && all.length ? all : [...tech, ...nonTech];
  return {
    tech: tech.length ? tech : combined,
    nonTech: nonTech.length ? nonTech : [],
    all: combined,
  };
}
