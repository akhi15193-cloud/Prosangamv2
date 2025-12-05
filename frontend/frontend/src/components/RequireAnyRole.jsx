import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../store/auth'

/**
 * RequireAnyRole protects routes by allowing access when the current user role is
 * included in the allowed roles array. If no user is logged in it redirects
 * to the login page. Otherwise it renders a 403 message specifying that the
 * route is reserved for the supplied roles.
 *
 * Usage:
 *   <Route element={<RequireAnyRole roles={["recruiter", "admin"]} />}>
 *     <Route path="/candidates" element={<Candidates />} />
 *   </Route>
 */
export default function RequireAnyRole({ roles = [] }) {
  const { user, role } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  // If no allowed roles provided just pass through
  if (roles.length === 0) return <Outlet />;
  if (!roles.includes(role)) {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">
          This page is only for <b>{roles.join(' / ')}</b> users.
        </p>
      </div>
    );
  }
  return <Outlet />;
}