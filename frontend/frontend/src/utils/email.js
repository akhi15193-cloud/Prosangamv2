export const encodeEmail = (email) => encodeURIComponent(String(email || '')); 
export const decodeEmail = (value) => decodeURIComponent(String(value || ''));