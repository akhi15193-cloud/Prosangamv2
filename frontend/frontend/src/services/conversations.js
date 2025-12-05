import api from './api'

/**
 * Fetch all conversations for a given user email.
 * Conversations include participant lists and last message details.
 *
 * @param {string} email - The logged-in user's email
 * @returns {Promise<Array>} List of conversations
 */
/**
 * Fetch all conversations for a given user. Optionally supply a candidateId
 * to match conversations where the candidate email is unknown but the ID is stored.
 * The API will return any conversation where either the email or candidateId
 * matches one of the participants.
 *
 * @param {string} email - The logged-in user's email
 * @param {string|undefined} candidateId - Optional candidate profile id
 * @returns {Promise<Array>} List of conversations
 */
export const fetchConversations = (email, candidateId) =>
  api
    .get('/conversations', {
      params: candidateId ? { email, candidateId } : { email },
    })
    .then((r) => r.data)

/**
 * Create a new conversation or return an existing one.
 * Provide an object with a `participants` array. Each participant
 * may include `email`, `candidateId` and `role`. Email values are
 * normalised to lowercase before being sent.
 *
 * @param {object} data
 * @returns {Promise<object>} The created or existing conversation
 */
export const createConversation = (data) =>
  api.post('/conversations', data).then((r) => r.data)

/**
 * Fetch all messages for a conversation by its ID.
 *
 * @param {string} conversationId
 * @returns {Promise<Array>} List of messages
 */
export const fetchConversationMessages = (conversationId) =>
  api.get(`/conversations/${conversationId}/messages`).then((r) => r.data)

/**
 * Send a message in a conversation.
 * Provide the conversation ID and a payload with text, fromRole and fromEmail.
 * Returns the created message document.
 *
 * @param {string} conversationId
 * @param {object} payload
 * @returns {Promise<object>} The created message
 */
export const sendConversationMessage = (conversationId, payload) =>
  api.post(`/conversations/${conversationId}/messages`, payload).then((r) => r.data)