import api from './api'

export const fetchCandidates = (params = {}) =>
  api.get('/candidates', { params }).then(r => (r?.data?.results ?? r?.data ?? []));

export const fetchCandidate = (id) =>
  api.get('/candidates/' + id).then(r => r.data);

export const upsertCandidate = (payload) =>
  api.post('/candidates', payload).then(r => r.data);

export const addProject = (id, payload) =>
  api.post('/candidates/' + id + '/projects', payload).then(r => r.data);

export const deleteProject = (candId, projectId) =>
  api.delete('/candidates/' + candId + '/projects/' + projectId).then(r => r.data);

export const updateCandidate = (id, payload) =>
  api.put('/candidates/' + id, payload).then(r => r.data);

// Secure directory (requires JWT)
export const fetchSecureCandidates = (params = {}, token) => {
  return api
    .get('/secure-candidates', {
      params,
      headers: { Authorization: `Bearer ${token}` },
    })
    .then((r) => r.data);
};