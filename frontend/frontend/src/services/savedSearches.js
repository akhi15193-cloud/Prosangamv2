import api from './api'

export const listSavedSearches = (ownerEmail) =>
  api.get('/saved-searches', { params: { ownerEmail } }).then(r => r.data)

export const createSavedSearch = (payload) =>
  api.post('/saved-searches', payload).then(r => r.data)

export const deleteSavedSearch = (id) =>
  api.delete(`saved-searches/${id}`).then(r => r.data)
