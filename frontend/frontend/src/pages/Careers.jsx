export default function Careers() {
  return (
    <div className="container py-16 space-y-8">
      <h1 className="text-3xl md:text-4xl font-bold">Careers at ProSangam</h1>
      <p className="text-lg leading-relaxed max-w-3xl">
        We’re always looking for passionate, driven individuals to join our growing team. At
        ProSangam you’ll help shape the future of hiring and talent discovery across India.
        Our culture values curiosity, collaboration and a relentless pursuit of excellence.
      </p>
      <p className="text-lg leading-relaxed max-w-3xl">
        If you’re excited about building innovative products, solving real world problems and
        making a positive impact on people’s careers, then we’d love to hear from you.
      </p>
      <div className="bg-gray-50 dark:bg-zinc-800 border rounded-lg p-6 max-w-lg">
        <h2 className="text-xl font-semibold mb-4">Current Openings</h2>
        <ul className="space-y-4 list-disc list-inside">
          <li>
            <strong>Full‑Stack Engineer</strong> – work across our React frontend and Node.js backend to
            deliver new features and improve performance.
          </li>
          <li>
            <strong>UX/UI Designer</strong> – craft intuitive, beautiful interfaces that make our users
            feel at home.
          </li>
          <li>
            <strong>Business Development Associate</strong> – help us grow our network of recruiters
            and partners across India.
          </li>
        </ul>
        <p className="mt-4">Interested? Send your resume to <a href="mailto:careers@prosangam.in" className="text-brand underline">careers@prosangam.in</a>.</p>
      </div>
    </div>
  );
}