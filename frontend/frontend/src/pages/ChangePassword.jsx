import { useState } from 'react'
import { api } from '../lib/api'

export default function ChangePassword() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setStatus('')

    if (!currentPassword || !newPassword || !confirmPassword) {
      setStatus('Please fill all the fields.')
      return
    }
    if (newPassword !== confirmPassword) {
      setStatus('New password and confirm password do not match.')
      return
    }

    setLoading(true)
    try {
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      })

      const msg =
        (res && res.message) || 'Password changed successfully.'
      setStatus(msg)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      const message = err?.message || 'Failed to change password.'

      if (err?.status === 401 && /missing token|unauthorized/i.test(message)) {
        setStatus(
          'Your session seems to have expired. Please log in again and then try changing your password.'
        )
      } else if (err?.status === 401) {
        setStatus('Current password is incorrect.')
      } else {
        setStatus(message)
      }
      console.error('Change password error:', err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-6 sm:p-8">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 text-center mb-2">
          Change Password
        </h1>
        <p className="text-slate-500 text-sm text-center mb-6">
          Update your account password. You must enter your current password.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Current Password
            </label>
            <input
              type="password"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              New Password
            </label>
            <input
              type="password"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex justify-center items-center rounded-lg px-4 py-2.5 text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Changing…' : 'Change Password'}
          </button>
        </form>

        {status && (
          <p className="text-sm text-center text-slate-700 mt-3 whitespace-pre-line">
            {status}
          </p>
        )}
      </div>
    </div>
  )
}
