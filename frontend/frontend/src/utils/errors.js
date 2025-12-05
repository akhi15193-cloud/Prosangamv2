export function friendlyMessage(status, fallback) {
  if (status === 401) return "Please log in to continue";
  if (status === 403) return "You don't have permission for this action";
  if (status === 404) return "Endpoint not found";
  if (status === 409) return "Request already sent";
  if (status >= 500) return "Server error, try again later";
  return fallback || "Something went wrong";
}
