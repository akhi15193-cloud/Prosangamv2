export default function CandidateCard({ c }) {
  return (
    <div className="card flex flex-col justify-between space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold">{c.name}</h3>
          <p className="text-sm opacity-80">{c.headline}</p>
          <p className="text-sm opacity-70">{c.location}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(c.skills || []).slice(0, 3).map((s) => (
              <span
                key={s}
                className="text-xs px-2 py-1 rounded-full border border-zinc-300 dark:border-zinc-700"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
        {/* Email hidden for privacy. Once connection is accepted you can view it on the profile page. */}
      </div>
      {/* Prefer candidate summary; fall back to first project description */}
      {c.summary && (
        <p className="text-sm opacity-90">
          {c.summary.slice(0, 140)}
          {c.summary.length > 140 ? '…' : ''}
        </p>
      )}
      {!c.summary && c.projects?.[0]?.description && (
        <p className="text-sm opacity-90">
          {c.projects[0].description.slice(0, 140)}
          {c.projects[0].description.length > 140 ? '…' : ''}
        </p>
      )}
      <a
        href={`/candidates/${c.id}`}
        className="btn btn-primary mt-2 inline-block self-start"
      >
        View Profile
      </a>
    </div>
  );
}
