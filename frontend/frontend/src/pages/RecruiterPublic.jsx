import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../store/auth";
import { fetchSubscriptions } from "../services/subscriptions";

export default function RecruiterPublic() {
  const { email } = useParams();
  const decodedEmail = decodeURIComponent(email || "");

  const { user, role } = useAuth();
  const navigate = useNavigate();

  const [recruiter, setRecruiter] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subCheckDone, setSubCheckDone] = useState(false);

  // Load recruiter profile + jobs
  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      setLoading(true);
      setError("");

      try {
        // 1) Recruiter profile
        const profRes = await api.get(`/recruiters/${decodedEmail}`);
        if (!cancelled) {
          setRecruiter(profRes.data || null);
        }

        // 2) Jobs posted by this recruiter
        const jobsRes = await api.get(
          `/jobs?ownerEmail=${encodeURIComponent(decodedEmail)}`
        );
        if (!cancelled) {
          const list = Array.isArray(jobsRes.data?.jobs)
            ? jobsRes.data.jobs
            : Array.isArray(jobsRes.data)
            ? jobsRes.data
            : [];
          setJobs(list);
        }
      } catch (err) {
        console.error("Failed to load recruiter public profile", err);
        if (!cancelled) {
          setError("Failed to load recruiter details");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (decodedEmail) {
      fetchData();
    }

    return () => {
      cancelled = true;
    };
  }, [decodedEmail]);

  // Check if current user is subscribed (for Contact Recruiter button)
  useEffect(() => {
    let cancelled = false;

    async function checkSub() {
      if (!user || !user.email) {
        setIsSubscribed(false);
        setSubCheckDone(true);
        return;
      }

      try {
        const data = await fetchSubscriptions({ email: user.email });
        const subs = Array.isArray(data?.subscriptions)
          ? data.subscriptions
          : Array.isArray(data)
          ? data
          : [];

        const active = subs.some((s) => s.active !== false);
        if (!cancelled) {
          setIsSubscribed(active);
          setSubCheckDone(true);
        }
      } catch (err) {
        console.error("Failed to fetch subscriptions", err);
        if (!cancelled) {
          setIsSubscribed(false);
          setSubCheckDone(true);
        }
      }
    }

    checkSub();

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <p>Loading recruiter...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  if (!recruiter) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <p>No recruiter data found.</p>
      </div>
    );
  }

  const displayName =
    recruiter.name ||
    recruiter.fullName ||
    (recruiter.user && recruiter.user.name) ||
    decodedEmail.split("@")[0];

  const companyName =
    recruiter.companyName ||
    recruiter.company ||
    (recruiter.recruiter && recruiter.recruiter.company) ||
    "";

  const location =
    recruiter.location ||
    (recruiter.recruiter && recruiter.recruiter.location) ||
    "";

  const summary =
    recruiter.summary ||
    recruiter.about ||
    (recruiter.recruiter &&
      (recruiter.recruiter.summary || recruiter.recruiter.about)) ||
    "";

  const website =
    recruiter.website ||
    (recruiter.recruiter && recruiter.recruiter.website) ||
    "";

  const linkedin =
    recruiter.linkedin ||
    (recruiter.recruiter && recruiter.recruiter.linkedin) ||
    "";

  const isCandidate = role === "candidate";

  const handleContactClick = () => {
    // Subscribed candidate: go to Messages with recruiterEmail query param
    // so that Messages page can auto-create/select a conversation with this recruiter.
    navigate(`/messages?recruiterEmail=${encodeURIComponent(decodedEmail)}`);
  };

  const handleSubscribeClick = () => {
    navigate("/subscription");
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 flex gap-8">
      {/* Left: Recruiter card */}
      <div className="w-full md:w-1/3 bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-semibold mb-4">Recruiter</h2>
        <div className="space-y-3 text-sm text-gray-700">
          <div>
            <div className="font-semibold text-base">{displayName}</div>
            {/* Email intentionally hidden for privacy */}
          </div>

          {companyName && (
            <div>
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Company
              </div>
              <div>{companyName}</div>
            </div>
          )}

          {location && (
            <div>
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Location
              </div>
              <div>{location}</div>
            </div>
          )}

          {summary && (
            <div>
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                About
              </div>
              <p className="text-gray-700 whitespace-pre-line text-sm leading-relaxed">
                {summary}
              </p>
            </div>
          )}

          {(website || linkedin) && (
            <div>
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                Links
              </div>
              <div className="flex flex-col gap-1">
                {website && (
                  <a
                    href={website.startsWith("http") ? website : `https://${website}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-600 hover:underline text-sm"
                  >
                    Company Website
                  </a>
                )}
                {linkedin && (
                  <a
                    href={linkedin}
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-600 hover:underline text-sm"
                  >
                    LinkedIn
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Contact / Subscribe button - only meaningful for candidates */}
          {isCandidate && subCheckDone && (
            <div className="pt-2">
              {isSubscribed ? (
                <button
                  onClick={handleContactClick}
                  className="w-full rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium py-2.5 transition-colors"
                >
                  Contact Recruiter
                </button>
              ) : (
                <button
                  onClick={handleSubscribeClick}
                  className="w-full rounded-xl border border-teal-600 text-teal-700 hover:bg-teal-50 text-sm font-medium py-2.5 transition-colors"
                >
                  Subscribe to Contact Recruiter
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Jobs posted */}
      <div className="flex-1">
        <h2 className="text-lg font-semibold mb-4">Jobs Posted</h2>
        {jobs.length === 0 ? (
          <p className="text-gray-600 text-sm">No jobs posted yet.</p>
        ) : (
          <div className="space-y-4">
            {jobs.map((job) => {
              const jid = job._id || job.id;
              return (
                <div
                  key={jid}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 hover:shadow-md transition-shadow cursor-pointer"
                  onClick={() => {
                    window.location.href = `/jobs/${jid}`;
                  }}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">
                        {job.title || "Untitled Role"}
                      </div>
                      <div className="text-sm text-gray-500">
                        {(job.company || companyName || "Unknown") +
                          (job.location ? ` • ${job.location}` : "")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      {job.type && (
                        <span className="px-2 py-1 rounded-full border border-gray-200">
                          {job.type}
                        </span>
                      )}
                      {job.domain && (
                        <span className="px-2 py-1 rounded-full border border-gray-200">
                          {job.domain}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 text-xs text-gray-500">
                    Posted{" "}
                    {job.createdAt
                      ? new Date(job.createdAt).toLocaleDateString()
                      : ""}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
