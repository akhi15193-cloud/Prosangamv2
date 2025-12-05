import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api from "../services/api";

export default function AdminRecruiterDetail() {
  const { email } = useParams();
  const [recruiter, setRecruiter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await api.get(
          `/admin/recruiters/${encodeURIComponent(email)}`
        );
        const data = res.data || {};
        setRecruiter(data.recruiter || data.user || data || null);
      } catch (e) {
        console.error("Admin recruiter detail error", e);
        setError("Failed to load recruiter details.");
      } finally {
        setLoading(false);
      }
    };

    if (email) fetchDetail();
  }, [email]);


  const handleToggleStatus = async () => {
    if (!recruiter || !recruiter.email) return;
    const emailToUse = recruiter.email;
    const nextIsActive = recruiter.isActive === false ? true : false;

    try {
      setUpdating(true);
      await api.patch(
        `/admin/recruiters/${encodeURIComponent(emailToUse)}/status`,
        { isActive: nextIsActive }
      );
      setRecruiter((prev) =>
        prev ? { ...prev, isActive: nextIsActive } : prev
      );
    } catch (e) {
      console.error("toggle recruiter detail status error", e);
      alert("Failed to update status. Please try again.");
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-sm text-gray-600">Loading recruiter details…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-sm text-red-600">{error}</p>
      </div>
    );
  }

  if (!recruiter) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-sm text-gray-600">Recruiter not found.</p>
      </div>
    );
  }

  const {
    name,
    email: recEmail,
    company,
    companyName,
    location,
    phone,
    website,
    summary,
    linkedin,
    isActive,
    active,
    createdAt,
    numJobs,
    numActiveJobs,
    numClosedJobs,
    numApplications,
    recentJobs = [],
  } = recruiter;

  const statusFlag = isActive ?? active ?? true;
  const displayCompany = companyName || company || "-";

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">
          Recruiter: {name || recEmail}
        </h1>
        <Link
          to="/admin/users"
          className="text-sm text-blue-600 hover:underline"
        >
          ← Back to Users
        </Link>
      </div>

      {/* Summary card */}
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Name
            </p>
            <p className="text-sm font-medium">
              {name || "-"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Email
            </p>
            <p className="text-sm font-medium break-all">
              {recEmail}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Company
            </p>
            <p className="text-sm font-medium">
              {displayCompany}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Location
            </p>
            <p className="text-sm font-medium">
              {location || "-"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Phone
            </p>
            <p className="text-sm font-medium">
              {phone || "-"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Website
            </p>
            <p className="text-sm font-medium">
              {website ? (
                <a
                  href={
                    website.startsWith("http")
                      ? website
                      : `https://${website}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  {website}
                </a>
              ) : (
                "-"
              )}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              LinkedIn
            </p>
            <p className="text-sm font-medium">
              {linkedin || "-"}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Status
            </p>
            <p className="mt-1">
              {statusFlag ? (
              <button
                type="button"
                onClick={handleToggleStatus}
                disabled={updating}
                className="focus:outline-none"
                title="Click to toggle status"
              >
                <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                  {updating ? "Updating…" : "Active"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleStatus}
                disabled={updating}
                className="focus:outline-none"
                title="Click to toggle status"
              >
                <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                  {updating ? "Updating…" : "Inactive"}
                </span>
              </button>
            )}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Joined
            </p>
            <p className="text-sm font-medium">
              {createdAt
                ? new Date(createdAt).toLocaleDateString()
                : "-"}
            </p>
          </div>
        </div>

        {summary && (
          <div className="mt-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">
              About / Summary
            </p>
            <p className="mt-1 text-sm text-gray-700 whitespace-pre-line">
              {summary}
            </p>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="mb-6 grid gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-gray-500">Total Jobs</p>
          <p className="mt-1 text-xl font-semibold">{numJobs ?? 0}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-gray-500">Active Jobs</p>
          <p className="mt-1 text-xl font-semibold">{numActiveJobs ?? 0}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-gray-500">Closed Jobs</p>
          <p className="mt-1 text-xl font-semibold">{numClosedJobs ?? 0}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-gray-500">Total Applications</p>
          <p className="mt-1 text-xl font-semibold">
            {numApplications ?? 0}
          </p>
        </div>
      </div>

      {/* Recent jobs table */}
      <h2 className="mb-2 text-lg font-semibold">Recent Jobs</h2>
      <div className="overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="p-3 text-left font-semibold">Title</th>
              <th className="p-3 text-left font-semibold">Location</th>
              <th className="p-3 text-left font-semibold">Type</th>
              <th className="p-3 text-left font-semibold">Status</th>
              <th className="p-3 text-left font-semibold">Applications</th>
              <th className="p-3 text-left font-semibold">Posted On</th>
            </tr>
          </thead>
          <tbody>
            {recentJobs.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-4 text-center text-gray-500"
                >
                  No jobs posted yet.
                </td>
              </tr>
            ) : (
              recentJobs.map((job) => (
                <tr key={job.id} className="border-t hover:bg-gray-50">
                  <td className="p-3">{job.title}</td>
                  <td className="p-3">{job.location || "-"}</td>
                  <td className="p-3">{job.jobType || "-"}</td>
                  <td className="p-3">{job.status || "-"}</td>
                  <td className="p-3">
                    {job.applicationsCount != null
                      ? job.applicationsCount
                      : 0}
                  </td>
                  <td className="p-3">
                    {job.createdAt
                      ? new Date(job.createdAt).toLocaleDateString()
                      : "-"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
