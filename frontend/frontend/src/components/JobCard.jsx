import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { Link } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { fetchCandidates } from '../services/candidates'
import { saveJob } from '../services/saved'
import { applyJob } from '../services/jobs'

export default function JobCard({ job }){
  const { role, user } = useAuth()
  const email = user?.email || 'demo@prosangam.in'
  const onSave = async () => {
    if (role!=='candidate') { notifyInfo('Switch role to Candidate to save jobs.'); return }
    const list = await fetchCandidates({ q: email });
    const me = list.find(c=> (c.email||'').toLowerCase()===email.toLowerCase());
    if (!me) { notifyInfo('Create your profile via Upload Project first.'); return }
    await saveJob(me.id, job.id || job.title);
    notifyInfo('Saved!')
  }
  // Candidate apply handler: allow candidates to apply directly from the job card.
  const onApply = async () => {
    if (role !== 'candidate') {
      notifyInfo('Switch role to Candidate to apply for jobs.');
      return;
    }
    try {
      const candidates = await fetchCandidates({ q: email });
      const me = (Array.isArray(candidates) ? candidates : []).find(
        (c) => (c.email || '').toLowerCase() === email.toLowerCase(),
      );
      if (!me) {
        notifyInfo('Please complete your candidate profile before applying.');
        return;
      }
      await applyJob(job.id, me.id);
      notifyInfo('Applied successfully!');
    } catch (err) {
      console.error('Failed to apply from card', err);
      notifyInfo('Failed to apply for this job');
    }
  }
  return (
    <div className="card">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold">{job.title}</h3>
          <p className="text-sm opacity-80">{job.company} • {job.location}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(job.tags||[]).map(t => (
              <span key={t} className="text-xs px-2 py-1 rounded-full border border-zinc-300 dark:border-zinc-700">{t}</span>
            ))}
          </div>
        </div>
        <div className="text-right">
          <p className="font-medium">
            {job.salaryMin !== undefined && job.salaryMax !== undefined
              ? `${job.salaryMin} – ${job.salaryMax} L`
              : job.salary}
          </p>
          <p className="text-xs opacity-70">Posted {job.postedAt}</p>
        </div>
      </div>
      <p className="mt-3 line-clamp-3 opacity-90">{job.description}</p>
      <div className="mt-4 flex gap-3">
        <Link to={`/jobs/${job.id}`} className="btn btn-primary">View</Link>
        <button onClick={onSave} className="btn btn-outline">Save Job</button>
        {role === 'candidate' && (
          <button onClick={onApply} className="btn btn-secondary">Apply</button>
        )}
      </div>
    </div>
  )
}
