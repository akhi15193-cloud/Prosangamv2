import Swal from 'sweetalert2'
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import api from '../services/api';
import bgNetwork from '../assets/bg-network.png';

/**
 * Login page with support for password authentication, OTP-based login and
 * password reset, and Google Sign-In. Inline error messages are displayed
 * next to the relevant controls rather than using alerts. When Google
 * Sign-In is configured via VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID on
 * the backend, users can authenticate with their Google account. Password
 * reset uses the same OTP mechanism as login: request an OTP, then
 * provide the OTP along with a new password to reset.
 */
export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  // Standard login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // OTP login state
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');

  // Forgot password state
  const [forgot, setForgot] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);
  // SweetAlert2 helpers (glass style)
  function showGlass({title, text, icon='info', confirmText='OK', timer=null}){
    Swal.fire({
      title, text, icon,
      background: '#0b0f19', color: '#e5e7eb',
      confirmButtonColor: icon==='success' ? '#22c55e' : icon==='error' ? '#ef4444' : '#38bdf8',
      confirmButtonText: confirmText,
      showConfirmButton: !timer,
      timer: timer || undefined,
      customClass: { popup: 'rounded-2xl shadow-2xl' }
    })
  }


  /**
   * Handle password-based login. On success the user is redirected based
   * on their role. Errors are displayed inline.
   */
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError('Enter your email and password');
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
      const saved = JSON.parse(localStorage.getItem('auth') || '{}');
      const role = saved.role || 'candidate';
      // Redirect based on role
      if (role === 'recruiter') navigate('/recruiter', { replace: true });
      else if (role === 'admin') navigate('/admin', { replace: true });
      else if (role === 'advertiser') navigate('/advertiser', { replace: true });
      else navigate('/dashboard', { replace: true });
    } catch (err) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message || err?.message || 'Login failed';
      setError(msg);
      if (status === 401) showGlass({ title:'Incorrect password', text:'Please try again.', icon:'error' });
      else if (status === 404) showGlass({ title:'No account found', text:'Please register to continue.', icon:'warning' });
      else showGlass({ title:'Login failed', text: msg, icon:'error' });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Request an OTP for either login or password reset. The email must be
   * provided. The same endpoint is used for both flows.
   */
  const requestOtp = async () => {
    setOtpError('');
    setResetError('');
    setError('');
    if (!email) {
      setOtpError('Enter your email address');
      return;
    }
    try {
      await api.post('/auth/request-otp', { email });
      setOtpSent(true);
      showGlass({ title:'OTP sent', text:'Check your email for the 6-digit code.', icon:'info' });
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to send OTP';
      setOtpError(msg);
      showGlass({ title:'OTP not sent', text: msg, icon:'error' });
    }
  };

  /**
   * Verify the OTP for login. This logs the user in and redirects based on
   * role. On failure an error message is shown.
   */
  const verifyOtp = async (e) => {
    e.preventDefault();
    setOtpError('');
    if (!email || !otp) {
      setOtpError('Enter your email and the OTP');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/login-otp', { email, otp });
      const { token, user: u } = res.data;
      localStorage.setItem('auth', JSON.stringify({ user: u, token, role: u.role || 'candidate' }));
      // Redirect based on role
      const role = u.role || 'candidate';
      if (role === 'recruiter') navigate('/recruiter', { replace: true });
      else if (role === 'admin') navigate('/admin', { replace: true });
      else if (role === 'advertiser') navigate('/advertiser', { replace: true });
      else navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg = err?.response?.data?.message || 'Invalid OTP';
      setOtpError(msg);
      showGlass({ title:'Invalid OTP', text: msg, icon:'error' });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Reset the user's password using the provided OTP and new password. On
   * success the form returns to login mode and a success message is shown.
   */
  const resetPassword = async (e) => {
    e.preventDefault();
    setResetError('');
    if (!email || !otp || !newPassword) {
      setResetError('Enter your email, the OTP and a new password');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { email, otp, newPassword });
      setResetSuccess(true);
      // Clear OTP state and switch back to login
      setForgot(false);
      setOtpSent(false);
      setOtp('');
      setNewPassword('');
    } catch (err) {
      const msg = err?.response?.data?.message || 'Password reset failed';
      setResetError(msg);
      showGlass({ title:'Reset failed', text: msg, icon:'error' });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handle credential response from Google Sign-In. Exchanges the ID token
   * with the backend to obtain a JWT and user profile. On success the
   * appropriate redirection occurs. On failure an error is displayed.
   */
  const handleGoogleCredentialResponse = async (response) => {
    if (!response?.credential) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/google', { credential: response.credential });
      localStorage.setItem('auth', JSON.stringify({ user: data.user, token: data.token, role: data.user?.role || 'candidate' }));
      const role = data.user?.role || 'candidate';
      if (role === 'recruiter') navigate('/recruiter', { replace: true });
      else if (role === 'admin') navigate('/admin', { replace: true });
      else if (role === 'advertiser') navigate('/advertiser', { replace: true });
      else navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg = err?.response?.data?.message || 'Google sign-in failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Load the Google Sign-In script and render the button once the component
  // mounts. The button is rendered only if a client ID is configured in
  // VITE_GOOGLE_CLIENT_ID. The script is only appended once.
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;
    // Avoid loading the script multiple times
    if (document.getElementById('gsi-script')) return;
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.id = 'gsi-script';
    script.onload = () => {
      if (window.google && window.google.accounts) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleGoogleCredentialResponse,
        });
        window.google.accounts.id.renderButton(
          document.getElementById('googleButton'),
          { theme: 'outline', size: 'large', width: '100%' }
        );
      }
    };
    document.body.appendChild(script);
  }, []);

  return (
    <div className="min-h-screen grid md:grid-cols-2 relative">
      {/* Left panel with network background and welcome text */}
      <div className="hidden md:flex flex-col justify-center items-center p-8 bg-gray-50 dark:bg-zinc-900">
        <img src={bgNetwork} alt="background network" className="absolute inset-0 w-full h-full object-cover opacity-20 dark:opacity-40" />
        <div className="relative z-10 text-center max-w-md">
          <h2 className="text-3xl font-extrabold mb-4 dark:text-white">Welcome Back to ProSangam</h2>
          <p className="text-sm opacity-80 dark:text-zinc-300">Log in to continue discovering talent and opportunities, manage your connections and track your hiring pipeline.</p>
        </div>
      </div>
      {/* Right panel containing the login or password reset form */}
      <div className="flex justify-center items-center p-8">
        <div className="card w-full max-w-md space-y-6 animate-slideUp">
          <div className="flex items-baseline justify-between">
            <h1 className="text-2xl font-bold">{forgot ? 'Reset Password' : 'Login'}</h1>
            {!forgot && <Link to="/register" className="text-sm text-brand underline">Register for free</Link>}
            {forgot && (
              <button type="button" className="text-sm text-brand underline" onClick={() => { setForgot(false); setOtpSent(false); setResetSuccess(false); setOtp(''); setNewPassword(''); setResetError(''); }}>Back to login</button>
            )}
          </div>

          {!forgot && (
            <form onSubmit={submit} className="grid gap-4">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email ID / Username"
                className="rounded-xl border border-brand/30 dark:border-brand/50 bg-white dark:bg-zinc-900 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
              />
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-xl border border-brand/30 dark:border-brand/50 bg-white dark:bg-zinc-900 px-4 py-2 pr-16 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute inset-y-0 right-3 flex items-center text-sm opacity-70 hover:opacity-100"
                >
                  {showPwd ? 'Hide' : 'Show'}
                </button>
              </div>
              {/* Display login error if any */}
              {error && <p className="text-red-600 text-sm">{error}</p>}
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  className="text-brand underline"
                  onClick={requestOtp}
                >
                  {otpSent ? 'Resend OTP' : 'Use OTP to Login'}
                </button>
                <button
                  type="button"
                  className="text-brand underline"
                  onClick={() => {
                    setForgot(true);
                    setOtpSent(false);
                    setOtp('');
                    setNewPassword('');
                    setResetSuccess(false);
                    setResetError('');
                  }}
                >
                  Forgot Password?
                </button>
              </div>
              {/* OTP login section */}
              {otpSent && !forgot && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter OTP"
                    className="rounded-xl border border-brand/30 dark:border-brand/50 bg-white dark:bg-zinc-900 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={verifyOtp}
                    disabled={loading}
                    className="btn btn-secondary w-full"
                  >
                    {loading ? 'Verifying…' : 'Verify OTP'}
                  </button>
                  {otpError && (
                    <p className="text-red-600 text-sm">{otpError}</p>
                  )}
                </div>
              )}
              {/* Submit login button */}
              <button type="submit" disabled={loading} className="btn btn-primary w-full">
                {loading ? 'Signing in…' : 'Login'}
              </button>
              {/* Google Sign-In button placeholder */}
              {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                <div id="googleButton" className="flex justify-center"></div>
              )}
            </form>
          )}

          {/* Password reset form */}
          {forgot && (
            <form onSubmit={resetPassword} className="grid gap-4">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email ID / Username"
                className="rounded-xl border border-brand/30 dark:border-brand/50 bg-white dark:bg-zinc-900 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
              />
              <div className="flex items-start gap-2">
                <button type="button" className="text-brand underline text-sm" onClick={requestOtp}>
                  {otpSent ? 'Resend OTP' : 'Send OTP'}
                </button>
                {otpSent && <span className="text-xs opacity-70">Check console for the OTP</span>}
              </div>
              {otpSent && (
                <>
                  <input
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter OTP"
                    className="rounded-xl border border-brand/30 dark:border-brand/50 bg-white dark:bg-zinc-900 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New Password"
                    className="rounded-xl border border-brand/30 dark:border-brand/50 bg-white dark:bg-zinc-900 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
                  />
                </>
              )}
              {resetError && <p className="text-red-600 text-sm">{resetError}</p>}
              {resetSuccess && <p className="text-green-600 text-sm">Password reset successfully. Please login.</p>}
              <button type="submit" disabled={loading} className="btn btn-primary w-full">
                {loading ? 'Resetting…' : 'Reset Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}