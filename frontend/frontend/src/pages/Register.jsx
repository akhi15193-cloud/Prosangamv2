import Swal from 'sweetalert2'
import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useState } from 'react'
import { useAuth } from '../store/auth'

// Include all available roles for registration. Advertiser is now available.
const ROLE_OPTIONS = ['candidate','recruiter','advertiser'];

export default function Register(){
  const { register } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('candidate')

  const submit = async (e) => {
    e.preventDefault()
    try {
    await register(name, email, password, role)
    await Swal.fire({ title:'🎉 Account created', text:'Welcome aboard!', icon:'success', background:'#0b0f19', color:'#e5e7eb', confirmButtonColor:'#22c55e' })
  } catch (err) {
    const status = err?.response?.status;
    const msg = err?.response?.data?.message || err?.message || 'Registration failed';
    if (status === 409) {
      await Swal.fire({ title:'Email already exists', text:'Try logging in instead.', icon:'info', background:'#0b0f19', color:'#e5e7eb' })
    } else {
      await Swal.fire({ title:'Registration failed', text: msg, icon:'error', background:'#0b0f19', color:'#e5e7eb' })
    }
  }
  }

  return (
    <div className="container py-10 max-w-md">
      <h1 className="text-2xl md:text-3xl font-bold mb-4">Create Account</h1>
      <form className="card grid gap-4" onSubmit={submit}>
        <input value={name} onChange={e=>setName(e.target.value)} placeholder="Full Name" required className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2" />
        <input value={email} onChange={e=>setEmail(e.target.value)} type="email" placeholder="Email" required className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2" />
        <input value={password} onChange={e=>setPassword(e.target.value)} type="password" placeholder="Password" required className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2" />
        <select
          value={role}
          onChange={e => setRole(e.target.value)}
          className="rounded-xl border border-brand/30 dark:border-brand/50 bg-white dark:bg-zinc-900 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
        >
          <option value="candidate">Candidate</option>
          <option value="recruiter">Recruiter</option>
          <option value="advertiser">Advertiser</option>
        </select>
        <button className="btn btn-primary" type="submit">Create account</button>
      </form>
    </div>
  )
}
