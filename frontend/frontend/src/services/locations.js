// services/locations.js
// Provides helper to fetch available locations from the backend.

import api from './api';

/**
 * fetchLocations
 *
 * Fetch the list of available locations from the API. Returns an array of
 * strings representing the geographic locations that candidates or jobs may
 * specify. Use this to populate dropdowns or search inputs. Returns [] on
 * error.
 */
export async function fetchLocations() {
  try {
    const res = await api.get('/locations');
    // API returns an object { locations: [] }
    const data = res.data;
    if (Array.isArray(data)) {
      // Fallback for legacy response
      return data;
    }
    if (Array.isArray(data.locations)) {
      return data.locations;
    }
    return [];
  } catch (e) {
    console.error('Failed to load locations', e);
    return [];
  }
}