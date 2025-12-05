export default function Footer(){
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-900">
      <div className="container py-10 text-sm grid md:grid-cols-4 gap-8">
        <div>
          <p className="font-semibold mb-2">About</p>
          <p className="opacity-80 text-justify">
            ProSangam connects talented candidates with top recruiters across India, showcasing
            real projects and resumés to help you find your next role or hire faster.
          </p>
        </div>
        <div>
          <p className="font-semibold mb-2">Quick Links</p>
          <ul className="space-y-1">
            <li><a href="/about" className="hover:text-sky-600">About Us</a></li>
            <li><a href="/contact" className="hover:text-sky-600">Contact Us</a></li>
            <li><a href="/careers" className="hover:text-sky-600">Careers</a></li>
            <li><a href="/privacy" className="hover:text-sky-600">Privacy</a></li>
            <li><a href="/terms" className="hover:text-sky-600">Terms</a></li>
          </ul>
        </div>
        <div>
          <p className="font-semibold mb-2">Contact</p>
          <p>ProSangam</p>
          <p>Near GD Goenka School</p>
          <p>Sheeshambara, Dehradun 248197</p>
          <p>Uttarakhand, India</p>
          <p className="mt-2"><a href="mailto:info@prosangam.com" className="hover:text-sky-600">info@prosangam.com</a></p>
        </div>
        <div>
          <p className="font-semibold mb-2">Follow Us</p>
          <div className="flex gap-4 text-lg">
            <a href="https://www.linkedin.com" target="_blank" rel="noopener noreferrer" className="hover:text-sky-600" title="LinkedIn">
              LinkedIn
            </a>
            <a href="https://www.facebook.com" target="_blank" rel="noopener noreferrer" className="hover:text-sky-600" title="Facebook">
              Facebook
            </a>
            <a href="https://www.instagram.com" target="_blank" rel="noopener noreferrer" className="hover:text-sky-600" title="Instagram">
              Instagram
            </a>
          </div>
        </div>
      </div>
      <div className="border-t border-zinc-200 dark:border-zinc-800 text-center py-4 text-xs bg-gray-100 dark:bg-zinc-800">
        &copy; {new Date().getFullYear()} ProSangam. All rights reserved.
      </div>
    </footer>
  )
}
