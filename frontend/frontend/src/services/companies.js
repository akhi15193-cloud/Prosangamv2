import api from './api';

/**
 * fetchCompanies
 *
 * Retrieve a list of unique company names from the backend. Companies are
 * derived from recruiter profiles and do not include empty values. This
 * helper returns an array of strings.
 */
export async function fetchCompanies() {
  const { data } = await api.get('/companies');
  return Array.isArray(data) ? data : [];
}

// Register a new company. Only admins may call this endpoint. Returns the
// added company name. This helper sends a POST request to
// /api/admin/companies.
export async function createCompany(name) {
  if (!name) throw new Error('Company name is required');
  const res = await api.post('/admin/companies', { name });
  return res.data;
}