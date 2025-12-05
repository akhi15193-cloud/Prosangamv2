// Connections service — safe, token-aware
import api from './api'

export async function listConnections(userOrId) {
  try {
    const res = await api.get('/connections', { params: { user: userOrId } })
    const d = res.data || {}
    return {
      ok: d.ok ?? true,
      pendingSent: Array.isArray(d.pendingSent) ? d.pendingSent : [],
      pendingReceived: Array.isArray(d.pendingReceived) ? d.pendingReceived : [],
      accepted: Array.isArray(d.accepted) ? d.accepted : [],
    }
  } catch (e) {
    return {
      ok: false,
      pendingSent: [],
      pendingReceived: [],
      accepted: [],
      message: e?.response?.data?.message || e?.message || 'Failed to load connections',
    }
  }
}

export async function sendConnection(toId, note = '') {
  try {
    const auth = JSON.parse(localStorage.getItem('auth') || '{}')
    const token = auth?.token
    const fromId = auth?.user?._id || auth?.user?.id
    if (!fromId) throw new Error('Not logged in')

    const headers = token ? { Authorization: `Bearer ${token}` } : {}
    const res = await api.post('/connections', { fromId, toId, note }, { headers })
    return res.data
  } catch (err) {
    return {
      ok: false,
      message: err?.response?.data?.message || err?.message || 'Failed to send connection request',
    }
  }
}

export async function respondConnection(requestId, action, otherEmail, userEmail) {
  try {
    const auth = JSON.parse(localStorage.getItem('auth') || '{}')
    const token = auth?.token
    const headers = token ? { Authorization: `Bearer ${token}` } : {}
    const body = { action }
    if (otherEmail) body.otherEmail = otherEmail
    if (userEmail) body.userEmail = userEmail
    const res = await api.patch(`/connections/${requestId}`, body, { headers })
    return res.data
  } catch (err) {
    return {
      ok: false,
      message: err?.response?.data?.message || err?.message || 'Failed to update connection',
    }
  }
}
