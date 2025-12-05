import { NavLink } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { fetchSubscriptions } from '../services/subscriptions';

export default function Navbar() {
  const { user, role } = useAuth();
  const [activePlan, setActivePlan] = useState(null);

  // Base URL for API (used when constructing absolute URLs for avatars).  We
  // inline this in the component so that it is available in the markup
  // without importing env variables at the module root.
  const apiBaseUrl = import.meta.env.VITE_API_URL || '';

  // Fetch the current user's active subscription plan on mount or when email changes
  useEffect(() => {
    (async () => {
      try {
        if (!user?.email) {
          setActivePlan(null);
          return;
        }
        const subs = await fetchSubscriptions({ email: user.email });
        if (Array.isArray(subs) && subs.length > 0) {
          // Choose the most recent active subscription based on startDate
          const now = new Date();
          const active = subs
            .filter((s) => {
              if (String(s.status).toLowerCase() !== 'active') return false;
              try {
                const start = new Date(s.startDate);
                const end = new Date(s.endDate);
                return start <= now && end >= now;
              } catch {
                return true;
              }
            })
            .sort((a, b) => new Date(b.startDate) - new Date(a.startDate))[0];
          setActivePlan(active?.plan || null);
        } else {
          setActivePlan(null);
        }
      } catch (err) {
        console.error('Failed to fetch subscriptions', err);
        setActivePlan(null);
      }
    })();
  }, [user?.email]);

  /**
   * A helper that returns appropriate classes based on active state. It applies
   * the brand colour to active links and a subtle hover effect to inactive
   * links. This keeps the navigation consistent and emphasises the current
   * location.
   */
  const navClass = ({ isActive }) =>
    `transition-colors duration-200 ${isActive ? 'text-brand font-semibold' : 'text-zinc-700 dark:text-zinc-200 hover:text-brand'}`;

  return (
    <nav className="sticky top-0 z-50 bg-white/80 dark:bg-zinc-900/80 backdrop-blur border-b border-zinc-200/60 dark:border-zinc-800/60 shadow-sm">
      <div className="container flex items-center justify-between py-3">
        <NavLink to="/" className="font-bold text-lg text-brand">ProSangam</NavLink>

        <div className="flex items-center gap-4 flex-wrap text-sm md:text-base">
          {user ? (
            <>
              {/* Global search page available to authenticated users */}
              <NavLink to="/search" className={navClass}>Search</NavLink>
              {/* Global pages only visible when authenticated */}
              <NavLink to="/jobs" className={navClass}>Jobs</NavLink>
              {/* Candidate search is available only to recruiters or admins */}
              {(role === 'recruiter' || role === 'admin') && (
                <NavLink to="/candidates" className={navClass}>Search Candidates</NavLink>
              )}
              <NavLink to="/projects" className={navClass}>Projects</NavLink>

              {/* Candidate-only: link to their dashboard (My Profile), job applications and messages */}
              {role === 'candidate' && (
                <>
                  <div className="flex items-center gap-1">
                    <NavLink to="/dashboard" className={navClass}>My Profile</NavLink>
                    {activePlan && (
                      <span className="text-xs text-sky-500 dark:text-sky-400 font-medium ml-1">({activePlan})</span>
                    )}
                  </div>
                  <NavLink to="/myjobs" className={navClass}>My Jobs</NavLink>
                  <NavLink to="/connections" className={navClass}>Connections</NavLink>
                  <NavLink to="/messages" className={navClass}>Messages</NavLink>
                  <NavLink to="/subscription" className={navClass}>Subscription</NavLink>
                </>
              )}

              {/* Recruiter-only links */}
              {role === 'recruiter' && (
                <>
                  <div className="flex items-center gap-1">
                    <NavLink to="/recruiter" className={navClass}>Recruiter</NavLink>
                    {activePlan && (
                      <span className="text-xs text-sky-500 dark:text-sky-400 font-medium ml-1">({activePlan})</span>
                    )}
                  </div>
                  <NavLink to="/recruiter/profile" className={navClass}>My Profile</NavLink>
                  <NavLink to="/connections" className={navClass}>Network</NavLink>
                  <NavLink to="/messages" className={navClass}>Messages</NavLink>
                  <NavLink to="/post" className={navClass}>Post Job</NavLink>
                  <NavLink to="/recruiter/shortlist" className={navClass}>Shortlist</NavLink>
                  <NavLink to="/recruiter/reports" className={navClass}>Reports</NavLink>
                  <NavLink to="/recruiter/analytics" className={navClass}>Analytics</NavLink>
                  {/* Access to the candidate database for paid recruiters */}
                  <NavLink to="/candidate-db" className={navClass}>Candidate DB</NavLink>
                  <NavLink to="/subscription" className={navClass}>Subscription</NavLink>
                </>
              )}

              {/* Advertiser-only links */}
              {role === 'advertiser' && (
                <>
                  <div className="flex items-center gap-1">
                    <NavLink to="/advertiser" className={navClass}>Ads Dashboard</NavLink>
                    {activePlan && (
                      <span className="text-xs text-sky-500 dark:text-sky-400 font-medium ml-1">({activePlan})</span>
                    )}
                  </div>
                  <NavLink to="/advertiser/search" className={navClass}>Search Candidates</NavLink>
                  <NavLink to="/advertiser/reports" className={navClass}>Ads Reports</NavLink>
                  {/* Access to the candidate database for paid advertisers */}
                  <NavLink to="/candidate-db" className={navClass}>Candidate DB</NavLink>
                  <NavLink to="/subscription" className={navClass}>Subscription</NavLink>
                </>
              )}

              {/* Admin-only links */}
              {role === 'admin' && (
                <>
                  <NavLink to="/admin" className={navClass}>Admin</NavLink>
                  <NavLink to="/admin/reports" className={navClass}>Reports</NavLink>
                  {/* Admin users management page */}
                  <NavLink to="/admin/users" className={navClass}>Users</NavLink>
                  <NavLink to="/admin/data" className={navClass}>Data</NavLink>
                  <NavLink to="/admin/post" className={navClass}>Post Job</NavLink>
                  <NavLink to="/admin/connections" className={navClass}>Network</NavLink>
                  <NavLink to="/admin/subscriptions" className={navClass}>Subscriptions</NavLink>
                  <NavLink to="/admin/ads" className={navClass}>Ads</NavLink>
                  {/* Admins can access the candidate database */}
                  <NavLink to="/candidate-db" className={navClass}>Candidate DB</NavLink>
                </>
              )}

              {/* Change password for authenticated users */}
              <NavLink to="/change-password" className={navClass}>Change Password</NavLink>

              {/* Logout for authenticated users */}
              <NavLink to="/logout" className={navClass}>Logout</NavLink>

              {/* User avatar / profile indicator. Clicking navigates to the appropriate profile page. */}
              <NavLink
                to={role === 'candidate' ? '/dashboard' : role === 'recruiter' ? '/recruiter/profile' : role === 'advertiser' ? '/advertiser' : '/admin'}
                className="ml-2"
              >
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl.startsWith('http') ? user.avatarUrl : `${apiBaseUrl}${user.avatarUrl}` }
                    alt={user.name || 'Me'}
                    className="h-8 w-8 rounded-full object-cover border-2 border-brand shadow-sm"
                  />
                ) : (
                  <div className="h-8 w-8 rounded-full bg-brand/20 text-brand flex items-center justify-center font-semibold uppercase border-2 border-brand shadow-sm">
                    {user?.name ? user.name.charAt(0) : (user?.email ? user.email.charAt(0) : '?')}
                  </div>
                )}
              </NavLink>
            </>
          ) : (
            <>
              {/* Unauthenticated users see only home and auth links */}
              <NavLink to="/" className={navClass}>Home</NavLink>
              <NavLink to="/login" className={navClass}>Login</NavLink>
              <NavLink to="/register" className={navClass}>Register</NavLink>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
