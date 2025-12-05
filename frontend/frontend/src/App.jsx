import { Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import Footer from './components/Footer.jsx'
import Home from './pages/Home.jsx'
import Jobs from './pages/Jobs.jsx'
import Candidates from './pages/Candidates.jsx'
import Projects from './pages/Projects.jsx'
import ProjectDetails from './pages/ProjectDetails.jsx'
import CandidateDetails from './pages/CandidateDetails.jsx'
import UploadProject from './pages/UploadProject.jsx'
import PostJob from './pages/PostJob.jsx'
import EditJob from './pages/EditJob.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import JobDetails from './pages/JobDetails.jsx'
import RequireRole from './components/RequireRole.jsx'
import RequireAnyRole from './components/RequireAnyRole.jsx'
import UserDashboard from './pages/UserDashboard.jsx'
import RecruiterDashboard from './pages/RecruiterDashboard.jsx'
import RecruiterShortlist from './pages/RecruiterShortlist.jsx';
import RecruiterProfile from './pages/RecruiterProfile.jsx';
import RecruiterReports from './pages/RecruiterReports.jsx';
import RecruiterPublic from './pages/RecruiterPublic.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import AdminList from './pages/AdminList.jsx';
import AdminJobs from './pages/AdminJobs.jsx';
import AdminProjects from './pages/AdminProjects.jsx';
import AdminApplications from './pages/AdminApplications.jsx';
import AdminRecruiterDetail from './pages/AdminRecruiterDetail.jsx';
import AdminReports from './pages/AdminReports.jsx';
import AdminConnections from './pages/AdminConnections.jsx';
import AdminData from './pages/AdminData.jsx';
import AdminPostJob from './pages/AdminPostJob.jsx';
import AdminCandidateDetail from './pages/AdminCandidateDetail.jsx';
import Subscription from './pages/Subscription.jsx';
import AdminSubscriptions from './pages/AdminSubscriptions.jsx';
import AdvertiserDashboard from './pages/AdvertiserDashboard.jsx';
import AdvertiserReports from './pages/AdvertiserReports.jsx';
import AdminAds from './pages/AdminAds.jsx';
import RecruiterAnalytics from './pages/RecruiterAnalytics.jsx';
import AdvertiserSearch from './pages/AdvertiserSearch.jsx';
import CandidateDatabase from './pages/CandidateDatabase.jsx';
import Payment from './pages/Payment.jsx';
import Logout from './pages/Logout.jsx';
import Messages from './pages/Messages.jsx';
import CandidateJobs from './pages/CandidateJobs.jsx';
import Connections from './pages/Connections.jsx';
import SearchAll from './pages/SearchAll.jsx';
import About from './pages/About.jsx';
import Contact from './pages/Contact.jsx';
import Careers from './pages/Careers.jsx';
import ChangePassword from './pages/ChangePassword.jsx';

// Admin users management pages
import AdminUsers from './pages/AdminUsers.jsx';
import AdminAddRecruiter from './pages/AdminAddRecruiter.jsx';

export default function App() {
  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100">
      <Navbar />
      {/* Apply a subtle fade animation to the main content */}
      <main className="flex-1 animate-fade">
        <Routes>
  <Route path="/" element={<Home />} />
  <Route path="/jobs" element={<Jobs />} />
  <Route path="/jobs/:id" element={<JobDetails />} />
  {/* Recruiter-only job posting */}
  <Route element={<RequireRole role="recruiter" />}>
    <Route path="/post" element={<PostJob />} />
    {/* Editing an existing job. Only recruiters who own the job (or admins) may edit. */}
    <Route path="/jobs/:id/edit" element={<EditJob />} />
  </Route>
  {/* Candidate search accessible to recruiters and admins */}
  <Route element={<RequireAnyRole roles={["recruiter", "admin"]} />}>
    <Route path="/candidates" element={<Candidates />} />
  </Route>
  <Route path="/candidates/:id" element={<CandidateDetails />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:id" element={<ProjectDetails />} />
  <Route path="/upload" element={<UploadProject />} />
  <Route path="/login" element={<Login />} />
  <Route path="/register" element={<Register />} />

  {/* Logout route to handle sign-out without 404 */}
  <Route path="/logout" element={<Logout />} />

  <Route element={<RequireAnyRole roles={['candidate','recruiter','admin','advertiser']} />}>
    <Route path="/change-password" element={<ChangePassword />} />
  </Route>

  {/* Candidate-only routes */}
  <Route element={<RequireRole role="candidate" />}>
    <Route path="/dashboard" element={<UserDashboard />} />
    <Route path="/myjobs" element={<CandidateJobs />} />
  </Route>

  {/* Shared connections page for candidates and recruiters */}
  <Route element={<RequireAnyRole roles={["candidate", "recruiter"]} />}>
    <Route path="/connections" element={<Connections />} />
  </Route>

  {/* Recruiter-only routes */}
  <Route element={<RequireRole role="recruiter" />}>
    <Route path="/recruiter" element={<RecruiterDashboard />} />
    <Route path="/recruiter/profile" element={<RecruiterProfile />} />
    <Route path="/recruiter/reports" element={<RecruiterReports />} />
    <Route path="/recruiter/analytics" element={<RecruiterAnalytics />} />
  </Route>

  {/* Advertiser-only routes */}
  <Route element={<RequireRole role="advertiser" />}>
    <Route path="/advertiser" element={<AdvertiserDashboard />} />
    <Route path="/advertiser/reports" element={<AdvertiserReports />} />
    <Route path="/advertiser/search" element={<AdvertiserSearch />} />
  </Route>
        <Route path="/recruiter/shortlist" element={<RecruiterShortlist />} />

  {/* Admin-only */}
  <Route element={<RequireRole role="admin" />}>
    <Route path="/admin" element={<AdminDashboard />} />
    <Route path="/admin/reports" element={<AdminReports />} />
    <Route path="/admin/connections" element={<AdminConnections />} />
    <Route path="/admin/list/projects" element={<AdminProjects />} />
<Route path="/admin/list/jobs" element={<AdminJobs />} />
<Route path="/admin/list/applications" element={<AdminApplications />} />
<Route path="/admin/list/:type" element={<AdminList />} />
        <Route path="/admin/list/recruiters" element={<AdminList type="recruiters" />} />
        <Route path="/admin/list/candidates" element={<AdminList type="candidates" />} />
    <Route path="/admin/data" element={<AdminData />} />
    <Route path="/admin/post" element={<AdminPostJob />} />
    {/* Detailed views for candidates and recruiters */}
    <Route path="/admin/candidates/:email" element={<AdminCandidateDetail />} />
    <Route path="/admin/recruiters/:email" element={<AdminRecruiterDetail />} />
    {/* Unified users page for admins listing recruiters and candidates */}
    <Route path="/admin/users" element={<AdminUsers />} />
    {/* Form for admins to create new recruiters/companies */}
    <Route path="/admin/recruiters/new" element={<AdminAddRecruiter />} />
  <Route path="/admin/subscriptions" element={<AdminSubscriptions />} />
    <Route path="/admin/ads" element={<AdminAds />} />
  </Route>

  {/* Messaging page: available to candidates and recruiters */}
  <Route path="/messages" element={<Messages />} />

  {/* Subscription page accessible by any authenticated user */}
  <Route element={<RequireAnyRole roles={["candidate", "recruiter", "advertiser"]} />}>
    <Route path="/subscription" element={<Subscription />} />
    <Route path="/payment" element={<Payment />} />
  </Route>

  {/* Global search across jobs, candidates and projects */}
  <Route path="/search" element={<SearchAll />} />

  {/* Candidate DB page: accessible only to recruiters, advertisers and admins */}
  <Route element={<RequireAnyRole roles={["recruiter", "advertiser", "admin"]} />}>
    <Route path="/candidate-db" element={<CandidateDatabase />} />
  </Route>

        {/* Public informational pages */}
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/careers" element={<Careers />} />

        {/* Public recruiter profile accessible by anyone */}
        <Route path="/recruiters/:email" element={<RecruiterPublic />} />

  <Route path="*" element={<div className="container py-10"><h1 className="text-3xl font-bold">404</h1><p>Page not found.</p></div>} />
</Routes>

      </main>
      <Footer />
    </div>
  )
}