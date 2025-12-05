import api from './api'
export const getSaved = (candId) => api.get(`candidates/${candId}/saved`).then(r=>r.data)
export const saveJob = (candId, jobId) => api.post(`candidates/${candId}/save-job`, { jobId }).then(r=>r.data)
export const unsaveJob = (candId, jobId) => api.delete(`candidates/${candId}/save-job/${jobId}`).then(r=>r.data)
export const saveProject = (candId, targetCandId, projectId) => api.post(`candidates/${candId}/save-project`, { candidateId: targetCandId, projectId }).then(r=>r.data)
export const unsaveProject = (candId, targetCandId, projectId) => api.delete(`candidates/${candId}/save-project/${targetCandId}/${projectId}`).then(r=>r.data)
