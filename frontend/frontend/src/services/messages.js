import api from './api'

// Fetch messages. Pass optional params: { candidateId, recruiterEmail }
export const getMessages = (params = {}) =>
  api.get('/messages', { params }).then((r) => r.data)

// Send a message between recruiter and candidate. Body must include candidateId, recruiterEmail,
// fromRole ("recruiter" or "candidate"), and text. The backend enforces that recruiters must
// send the first message.
export const sendMessage = (payload) =>
  api.post('/messages', payload).then((r) => r.data)
