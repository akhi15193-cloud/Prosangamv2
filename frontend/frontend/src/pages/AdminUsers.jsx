import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import Pagination from "../components/Pagination.jsx";

export default function AdminUsers() {
  const [recruiters, setRecruiters] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("recruiters"); // "recruiters" | "candidates"
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [statusUpdatingEmail, setStatusUpdatingEmail] = useState("");

  const [pageRecruiters, setPageRecruiters] = useState(1);
  const [pageCandidates, setPageCandidates] = useState(1);
  const PAGE_SIZE = 20;

  const normalizeArray = (resp) => {
    const d = resp?.data;
    if (Array.isArray(d)) return d;
    if (Array.isArray(d?.users)) return d.users;
    if (Array.isArray(d?.data)) return d.data;
    if (Array.isArray(d?.rows)) return d.rows;
    return [];
  };

  const fetchAll = async () => {
    setLoading(true);
    setError("");
    try {
      // Use enriched admin endpoints so we get counts, location, etc.
      const [r, c] = await Promise.all([
        api.get("/admin/recruiters"),
        api.get("/admin/candidates"),
      ]);

      setRecruiters(normalizeArray(r));
      setCandidates(normalizeArray(c));
    } catch (e) {
      console.error("AdminUsers fetch error", e);
      setError("Failed to load users. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const filteredRecruiters = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return recruiters;

    return recruiters.filter((r) =>
      [
        r.name || "",
        r.email || "",
        r.company || "",
        r.location || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [q, recruiters]);

  const filteredCandidates = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return candidates;

    return candidates.filter((c) =>
      [
        c.name || "",
        c.email || "",
        c.location || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [q, candidates]);
  const pagedRecruiters = useMemo(() => {
    const start = (pageRecruiters - 1) * PAGE_SIZE;
    return filteredRecruiters.slice(start, start + PAGE_SIZE);
  }, [filteredRecruiters, pageRecruiters]);

  const pagedCandidates = useMemo(() => {
    const start = (pageCandidates - 1) * PAGE_SIZE;
    return filteredCandidates.slice(start, start + PAGE_SIZE);
  }, [filteredCandidates, pageCandidates]);

  // Reset pagination when filters or tab change
  useEffect(() => {
    setPageRecruiters(1);
    setPageCandidates(1);
  }, [q, tab]);



  const handleToggleRecruiterStatus = async (item) => {
    const email = item.email;
    if (!email) return;

    const nextIsActive = item.isActive === false ? true : false;

    try {
      setStatusUpdatingEmail(email);
      await api.patch(
        `/admin/recruiters/${encodeURIComponent(email)}/status`,
        { isActive: nextIsActive }
      );

      setRecruiters((prev) =>
        prev.map((r) =>
          r.email === email ? { ...r, isActive: nextIsActive } : r
        )
      );
    } catch (e) {
      console.error("toggle recruiter status error", e);
      alert("Failed to update recruiter status. Please try again.");
    } finally {
      setStatusUpdatingEmail("");
    }
  };

  const renderTable = (items, type) => {
    return (
      <div className="mt-4 max-h-[60vh] overflow-auto rounded-lg border border-gray-200 shadow-sm">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-50">
              {type === "recruiters" ? (
                <>
                  <th className="p-3 text-left font-semibold">Name</th>
                  <th className="p-3 text-left font-semibold">Email</th>
                  <th className="p-3 text-left font-semibold">Company</th>
                  <th className="p-3 text-left font-semibold">Location</th>
                  <th className="p-3 text-left font-semibold">Jobs</th>
                  <th className="p-3 text-left font-semibold">Applications</th>
                  <th className="p-3 text-left font-semibold">Status</th>
                </>
              ) : (
                <>
                  <th className="p-3 text-left font-semibold">Name</th>
                  <th className="p-3 text-left font-semibold">Email</th>
                  <th className="p-3 text-left font-semibold">Location</th>
                  <th className="p-3 text-left font-semibold">Projects</th>
                  <th className="p-3 text-left font-semibold">Applications</th>
                  <th className="p-3 text-left font-semibold">Status</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={type === "recruiters" ? 7 : 6}
                  className="p-4 text-center text-gray-500"
                >
                  No users found.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const recLink = `/admin/recruiters/${encodeURIComponent(
                  item.email || ""
                )}`;
                const canLink = `/admin/candidates/${encodeURIComponent(
                  item.email || ""
                )}`;
                const isRecruiter = type === "recruiters";

                return (
                  <tr
                    key={(item.email || item._id || Math.random()).toString()}
                    className="border-t hover:bg-gray-50 transition-colors"
                  >
                    <td className="p-3">
                      {item.email ? (
                        <Link
                          to={isRecruiter ? recLink : canLink}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {item.name || "-"}
                        </Link>
                      ) : (
                        <span>{item.name || "-"}</span>
                      )}
                    </td>
                    <td className="p-3">{item.email || "-"}</td>

                    {isRecruiter ? (
                      <>
                        <td className="p-3">{item.company || "-"}</td>
                        <td className="p-3">{item.location || "-"}</td>
                        <td className="p-3">{item.numJobs ?? 0}</td>
                        <td className="p-3">{item.numApplications ?? 0}</td>
                      </>
                    ) : (
                      <>
                        <td className="p-3">{item.location || "-"}</td>
                        <td className="p-3">{item.numProjects ?? 0}</td>
                        <td className="p-3">{item.numApplications ?? 0}</td>
                      </>
                    )}

                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => isRecruiter && handleToggleRecruiterStatus(item)}
                        disabled={statusUpdatingEmail === item.email || !isRecruiter}
                        className="focus:outline-none"
                        title={isRecruiter ? "Click to toggle status" : ""}
                      >
                        {item.isActive === false ? (
                          <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                            {statusUpdatingEmail === item.email ? "Updating…" : "Inactive"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                            {statusUpdatingEmail === item.email ? "Updating…" : "Active"}
                          </span>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    );
  };

  const tabButtonBase =
    "px-3 py-2 rounded text-sm font-medium border transition-colors";
  const recruiterBtnClass =
    tab === "recruiters"
      ? `${tabButtonBase} bg-black text-white border-black`
      : `${tabButtonBase} bg-gray-100 text-gray-800 border-gray-200`;
  const candidateBtnClass =
    tab === "candidates"
      ? `${tabButtonBase} bg-black text-white border-black`
      : `${tabButtonBase} bg-gray-100 text-gray-800 border-gray-200`;

  return (
    <div className="container mx-auto px-4 py-6">
      <h1 className="text-2xl font-semibold mb-4">Users</h1>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, email, company or location"
          className="px-3 py-2 border rounded w-80 max-w-full text-sm"
        />
        <button
          type="button"
          onClick={() => setTab("recruiters")}
          className={recruiterBtnClass}
        >
          Recruiters
        </button>
        <button
          type="button"
          onClick={() => setTab("candidates")}
          className={candidateBtnClass}
        >
          Candidates
        </button>
      </div>

      {error && (
        <p className="mt-4 text-sm text-red-600">
          {error}
        </p>
      )}

      {loading ? (
        <p className="mt-6 text-sm text-gray-600">Loading...</p>
      ) : tab === "recruiters" ? (
        renderTable(filteredRecruiters, "recruiters")
      ) : (
        renderTable(filteredCandidates, "candidates")
      )}
    </div>
  );
}
