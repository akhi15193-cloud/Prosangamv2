import JSZip from 'jszip'

function toCSV(rows){
  const esc = v => `"${
    (v ?? '').toString().replace(/"/g, '""')
  }"`
  return rows.map(r => r.map(esc).join(',')).join('\n')
}

export async function exportCandidatesWithResumes(cands){
  const zip = new JSZip()
  const header = ['Name','Email','Skills','Location','YearsExperience','Headline']
  const rows = [header]
  const resumes = zip.folder('resumes')

  // Fetch resumes and build CSV
  await Promise.all((cands || []).map(async c => {
    rows.push([
      c.name || '',
      c.email || '',
      (c.skills || []).join('; '),
      c.location || '',
      c.yearsExperience || '',
      c.headline || ''
    ])
    if (c.resumeUrl){
      try {
        const url = c.resumeUrl.startsWith('http') ? c.resumeUrl : `${location.origin}${c.resumeUrl}`
        const resp = await fetch(url)
        const blob = await resp.blob()
        const filename = `${(c.name || 'candidate').replace(/[^a-z0-9_-]+/gi,'_')}.pdf`
        resumes.file(filename, blob)
      } catch (e){
        // ignore missing resume fetch failures
        console.warn('resume fetch failed for', c.id, e)
      }
    }
  }))

  zip.file('candidates.csv', toCSV(rows))
  const content = await zip.generateAsync({ type: 'blob' })
  const a = document.createElement('a')
  const url = URL.createObjectURL(content)
  a.href = url
  a.download = 'shortlist_export.zip'
  a.click()
  URL.revokeObjectURL(url)
}
