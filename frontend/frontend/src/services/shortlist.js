import api from './api'

export const getShortlist = (email) =>
  api.get(`recruiters/${encodeURIComponent(email)}/shortlist`).then(r => r.data)

export const addShortlist = (email, candidateId) =>
  api.post(`recruiters/${encodeURIComponent(email)}/shortlist`, { candidateId }).then(r => r.data)

export const updateShortlistStatus = (email, candidateId, status) =>
  api.patch(`recruiters/${encodeURIComponent(email)}/shortlist/${candidateId}`, { status }).then(r => r.data)

export const removeShortlist = (email, candidateId) =>
  api.delete(`recruiters/${encodeURIComponent(email)}/shortlist/${candidateId}`).then(r => r.data)
