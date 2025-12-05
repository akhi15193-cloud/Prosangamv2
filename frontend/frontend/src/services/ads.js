// services/ads.js
// Helper functions for interacting with the ads API. Advertisers can create
// campaigns, list their ads, and record impressions or clicks. Admins can
// fetch aggregated statistics about all ads.

import api from './api';

/**
 * createAd
 * Create a new ad campaign. Requires recruiter authentication. Accepts an
 * object with { title, description, url, targetSkills, targetLocations, startDate, endDate }.
 */
export async function createAd(payload) {
  const res = await api.post('/ads', payload);
  return res.data;
}

/**
 * fetchAds
 * Fetch ads for the current user (recruiter) or all ads if called by an admin.
 */
export async function fetchAds() {
  const res = await api.get('/ads');
  return res.data;
}

/**
 * recordAdHit
 * Increment the hit count for an ad. Can be used by public pages when an ad is displayed.
 */
export async function recordAdHit(id) {
  await api.post(`ads/${id}/hit`);
}

/**
 * recordAdClick
 * Increment the click count for an ad. Call this when a user clicks on the ad.
 */
export async function recordAdClick(id) {
  await api.post(`ads/${id}/click`);
}

/**
 * fetchAdsStats
 * Fetch aggregated ad statistics (admin only).
 */
export async function fetchAdsStats() {
  const res = await api.get('/admin/ads/stats');
  return res.data;
}

/**
 * fetchPublicAds
 * Fetch all active advertisement campaigns. Public pages use this to
 * display ads. Returns an array of ads.
 */
export async function fetchPublicAds() {
  const res = await api.get('/public/ads');
  return res.data;
}

/**
 * recordAdConversion
 * Increment the conversion count for an ad. Can be called by the
 * advertiser's destination site to record conversions such as sign ups or
 * purchases.
 */
export async function recordAdConversion(id) {
  await api.post(`ads/${id}/convert`);
}