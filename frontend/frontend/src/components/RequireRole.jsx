import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../store/auth'

export default function RequireRole({ role }){
  const { user, role: currentRole } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (currentRole !== role) return <div className="container py-10"><h1 className="text-xl font-bold">403 — Not allowed</h1><p className="mt-2">This page is only for <b>{role}</b> users.</p></div>
  return <Outlet />
}
