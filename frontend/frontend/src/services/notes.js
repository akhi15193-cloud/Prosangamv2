import api from './api'

export const listNotes = (candidateId, ownerEmail) =>
  api.get(`candidates/${candidateId}/notes`, { params: { ownerEmail } }).then(r => r.data)

export const addNote = (candidateId, payload) =>
  api.post(`candidates/${candidateId}/notes`, payload).then(r => r.data)

export const deleteNote = (candidateId, noteId) =>
  api.delete(`candidates/${candidateId}/notes/${noteId}`).then(r => r.data)
