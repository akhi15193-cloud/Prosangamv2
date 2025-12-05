import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';

/**
 * Logout page. When this component mounts it logs the user out and
 * redirects them to the login page. This prevents a 404 when users
 * click a /logout link.
 */
export default function Logout() {
  const navigate = useNavigate();
  const { logout } = useAuth();

  useEffect(() => {
    // Perform logout and redirect
    logout();
    navigate('/login', { replace: true });
  }, []);

  return null;
}