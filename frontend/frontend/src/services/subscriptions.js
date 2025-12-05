// services/subscriptions.js
// Provides helpers to manage subscriptions via the backend API.

import api from './api';

// Create a subscription. payload should include email, plan, price, features (array), durationMonths.
export async function createSubscription(payload) {
  const res = await api.post('/subscriptions', payload);
  return res.data;
}

// Fetch subscriptions. If email provided, returns only that user's subscriptions; else returns all (admin).
export async function fetchSubscriptions(params = {}) {
  const res = await api.get('/subscriptions', { params });
  return res.data;
}

// Fetch subscription stats (admin only). Returns { plans: { planName: count }, revenue: total }.
export async function fetchSubscriptionStats() {
  const res = await api.get('/admin/subscriptions/stats');
  return res.data;
}

// Update a subscription (admin only). Accepts id and payload with months or status.
export async function updateSubscription(id, payload) {
  const res = await api.put(`subscriptions/${id}`, payload);
  return res.data;
}

// Delete a subscription (admin only). Removes the subscription record.
export async function deleteSubscription(id) {
  const res = await api.delete(`subscriptions/${id}`);
  return res.data;
}