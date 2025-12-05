import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";

const Btn = ({ active, children, ...props }) => (
  <button
    {...props}
    className={`px-4 py-2 rounded-lg border transition
      ${active ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-100"}`}
  >
    {children}
  </button>
);

const RangeSelect = ({ value, onChange }) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-800"
  >
    <option value="all">All</option>
    <option value="today">Today</option>
    <option value="7d">Last 7 Days</option>
    <option value="this_month">This Month</option>
  </select>
);

const AllowedTypes = ['candidates','recruiters'];
export default function AdminList() {
  const [activeTab, setActiveTab] = useState("candidates");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState("all");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const esRef = useRef(null);
  const debounceRef = useRef(null);

  const endpoint = useMemo(
    () => (activeTab === "candidates" ? "/api/admin/candidates" : "/api/admin/recruiters"),
    [activeTab]
  );

  const fetchData = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.q = search.trim();
      if (range) params.range = range;
      const { data } = await axios.get(endpoint, { params });
      setRows(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("Fetch error:", e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [endpoint, range]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchData(), 400);
    return () => clearTimeout(debounceRef.current);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      esRef.current?.close?.();
      const es = new EventSource("/api/admin/stream");
      esRef.current = es;
      const onChange = () => fetchData();
      es.addEventListener("user_changed", onChange);
      es.addEventListener("connected", () => {});
      es.onerror = () => {};
      return () => es.close();
    } catch (e) {
      console.warn("SSE not available:", e);
    }
  }, [endpoint, range]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = setInterval(fetchData, 60000);
    return () => clearInterval(id);
  }, [endpoint, search, range]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center gap-3">
        <Btn active={activeTab === "candidates"} onClick={() => setActiveTab("candidates")}>
          Candidates
        </Btn>
        <Btn active={activeTab === "recruiters"} onClick={() => setActiveTab("recruiters")}>
          Recruiters
        </Btn>
      </div>

      <div className="flex items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${activeTab} by name or email...`}
          className="w-full md:w-80 px-3 py-2 rounded-lg border border-gray-300"
        />
        <RangeSelect value={range} onChange={setRange} />
        <button onClick={fetchData} className="px-4 py-2 rounded-lg border bg-white hover:bg-gray-100">
          Refresh
        </button>
      </div>

      <div className="bg-white rounded-xl shadow p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="bg-gray-50">
              <tr className="text-gray-700">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Created Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="px-4 py-4" colSpan="4">Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td className="px-4 py-4" colSpan="4">No records found.</td></tr>
              ) : (
                rows.map((u, i) => (
                  <tr key={u._id || i} className="border-t">
                    <td className="px-4 py-3">{u.name || "-"}</td>
                    <td className="px-4 py-3">{u.email || "-"}</td>
                    <td className="px-4 py-3">{u.role || "-"}</td>
                    <td className="px-4 py-3">{u.createdAt ? new Date(u.createdAt).toLocaleString() : "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}