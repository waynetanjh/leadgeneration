"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useEffect, useState, useCallback, useRef, Suspense } from "react";
import {
  getCurrentUser,
  startLeadSearch,
  listSearches,
  getSearch,
  listLeads,
  generateOutreachEmail,
  updateOutreachEmail,
  sendOutreachEmail,
} from "@/lib/api";
import type { User, Lead, LeadSearch, LeadSearchWithLeads } from "@/lib/api";

function LeadsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const userId = Number(searchParams.get("user_id"));

  const [user, setUser] = useState<User | null>(null);
  const [searches, setSearches] = useState<LeadSearch[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [subjectText, setSubjectText] = useState("");
  const [emailText, setEmailText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [outreachContext, setOutreachContext] = useState("");
  const [loading, setLoading] = useState({
    page: true,
    search: false,
    generate: false,
    send: false,
  });
  const [toast, setToast] = useState<string | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  const loadData = useCallback(async () => {
    const [searchesData, leadsData] = await Promise.all([
      listSearches(userId),
      listLeads(userId),
    ]);
    setSearches(searchesData);
    setLeads(leadsData);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    (async () => {
      try {
        const u = await getCurrentUser(userId);
        setUser(u);
        await loadData();
      } catch {
        showToast("Failed to load data");
      } finally {
        setLoading((l) => ({ ...l, page: false }));
      }
    })();
  }, [userId, loadData]);

  // Poll for active searches
  useEffect(() => {
    const hasActiveSearch = searches.some((s) => s.status === "searching");
    if (hasActiveSearch && !pollingRef.current) {
      pollingRef.current = setInterval(async () => {
        await loadData();
      }, 4000);
    } else if (!hasActiveSearch && pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [searches, loadData]);

  async function handleSearch() {
    if (!searchQuery.trim()) return;
    setLoading((l) => ({ ...l, search: true }));
    try {
      await startLeadSearch(userId, searchQuery.trim());
      setSearchQuery("");
      await loadData();
      showToast("Search started — TinyFish is finding leads...");
    } catch {
      showToast("Failed to start search");
    } finally {
      setLoading((l) => ({ ...l, search: false }));
    }
  }

  async function handleGenerate(lead: Lead) {
    setLoading((l) => ({ ...l, generate: true }));
    try {
      const updated = await generateOutreachEmail(lead.id, outreachContext);
      setSelectedLead(updated);
      setSubjectText(updated.outreach_subject || "");
      setEmailText(updated.outreach_email || "");
      await loadData();
      showToast("Outreach email generated");
    } catch {
      showToast("Failed to generate email");
    } finally {
      setLoading((l) => ({ ...l, generate: false }));
    }
  }

  async function handleSaveDraft() {
    if (!selectedLead) return;
    try {
      const updated = await updateOutreachEmail(selectedLead.id, subjectText, emailText);
      setSelectedLead(updated);
      await loadData();
      showToast("Draft saved");
    } catch {
      showToast("Failed to save draft");
    }
  }

  async function handleSend() {
    if (!selectedLead) return;
    setLoading((l) => ({ ...l, send: true }));
    try {
      if (
        subjectText !== selectedLead.outreach_subject ||
        emailText !== selectedLead.outreach_email
      ) {
        await updateOutreachEmail(selectedLead.id, subjectText, emailText);
      }
      const updated = await sendOutreachEmail(selectedLead.id, userId);
      setSelectedLead(updated);
      await loadData();
      showToast("Outreach email sent!");
    } catch {
      showToast("Failed to send email");
    } finally {
      setLoading((l) => ({ ...l, send: false }));
    }
  }

  function selectLead(lead: Lead) {
    setSelectedLead(lead);
    setSubjectText(lead.outreach_subject || "");
    setEmailText(lead.outreach_email || "");
  }

  function statusBadge(status: string) {
    const styles: Record<string, string> = {
      searching: "bg-amber-100 text-amber-700",
      completed: "bg-green-100 text-green-700",
      failed: "bg-red-100 text-red-700",
      pending: "bg-yellow-100 text-yellow-700",
      drafted: "bg-blue-100 text-blue-700",
      sent: "bg-green-100 text-green-700",
    };
    return (
      <span
        className={`text-xs font-medium px-2 py-0.5 rounded-full ${styles[status] || "bg-gray-100 text-gray-600"}`}
      >
        {status}
      </span>
    );
  }

  if (loading.page) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-gray-900 text-white px-4 py-2 rounded-lg shadow-lg text-sm animate-pulse">
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-purple-600 rounded-lg flex items-center justify-center">
              <svg
                className="w-4 h-4 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
            </div>
            <h1 className="text-lg font-semibold">Leads</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500">{user?.email}</span>
            <button
              onClick={() => router.push(`/dashboard?user_id=${userId}`)}
              className="text-sm px-3 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition"
            >
              Dashboard
            </button>
            <button
              onClick={() => router.push("/")}
              className="text-sm px-3 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition"
            >
              Log Out
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Search Bar */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">
            Find New Leads
          </h2>
          <div className="flex gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              placeholder="Describe the leads you want, e.g. 'SaaS startup founders in San Francisco'"
              className="flex-1 border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent placeholder:text-gray-400"
            />
            <button
              onClick={handleSearch}
              disabled={loading.search || !searchQuery.trim()}
              className="bg-purple-600 text-white text-sm font-medium px-6 py-2.5 rounded-lg hover:bg-purple-700 transition disabled:opacity-50 whitespace-nowrap"
            >
              {loading.search ? (
                <span className="flex items-center gap-2">
                  <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  Searching...
                </span>
              ) : (
                "Find Leads"
              )}
            </button>
          </div>
        </div>

        {/* Search History */}
        {searches.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-sm font-semibold text-gray-700 mb-3">
              Search History
            </h2>
            <div className="space-y-2">
              {searches.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {s.status === "searching" && (
                      <div className="animate-spin w-4 h-4 border-2 border-purple-600 border-t-transparent rounded-full flex-shrink-0" />
                    )}
                    <span className="text-sm text-gray-700 truncate">
                      {s.query}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    {s.status === "completed" && (
                      <span className="text-xs text-gray-500">
                        {s.leads_found} lead{s.leads_found !== 1 ? "s" : ""}
                      </span>
                    )}
                    {statusBadge(s.status)}
                    <span className="text-xs text-gray-400">
                      {new Date(s.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Main Content: Leads Table + Detail Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Leads Table */}
          <div className="lg:col-span-1 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-700">
                Leads ({leads.length})
              </h2>
            </div>
            <div className="divide-y divide-gray-100 max-h-[calc(100vh-420px)] overflow-y-auto">
              {leads.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-sm">
                  No leads yet. Search for leads above to get started.
                </div>
              ) : (
                leads.map((lead) => (
                  <button
                    key={lead.id}
                    onClick={() => selectLead(lead)}
                    className={`w-full text-left p-4 hover:bg-gray-50 transition ${
                      selectedLead?.id === lead.id
                        ? "bg-purple-50 border-l-2 border-purple-600"
                        : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="text-sm font-medium text-gray-900 truncate">
                        {lead.name || "Unknown"}
                      </span>
                      {statusBadge(lead.outreach_status)}
                    </div>
                    <p className="text-sm text-gray-600 truncate">
                      {lead.job_title && lead.company
                        ? `${lead.job_title} at ${lead.company}`
                        : lead.company || lead.job_title || ""}
                    </p>
                    {lead.email && (
                      <p className="text-xs text-gray-400 mt-1 truncate">
                        {lead.email}
                      </p>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Lead Detail & Outreach */}
          <div className="lg:col-span-2 space-y-4">
            {selectedLead ? (
              <>
                {/* Lead Details */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900">
                        {selectedLead.name || "Unknown Lead"}
                      </h2>
                      {selectedLead.job_title && (
                        <p className="text-sm text-gray-600 mt-0.5">
                          {selectedLead.job_title}
                          {selectedLead.company
                            ? ` at ${selectedLead.company}`
                            : ""}
                        </p>
                      )}
                    </div>
                    {statusBadge(selectedLead.outreach_status)}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedLead.email && (
                      <div className="bg-gray-50 rounded-lg px-4 py-2.5">
                        <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Email
                        </span>
                        <p className="text-sm text-gray-800 mt-0.5">
                          {selectedLead.email}
                        </p>
                      </div>
                    )}
                    {selectedLead.phone && (
                      <div className="bg-gray-50 rounded-lg px-4 py-2.5">
                        <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Phone
                        </span>
                        <p className="text-sm text-gray-800 mt-0.5">
                          {selectedLead.phone}
                        </p>
                      </div>
                    )}
                    {selectedLead.company && (
                      <div className="bg-gray-50 rounded-lg px-4 py-2.5">
                        <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Company
                        </span>
                        <p className="text-sm text-gray-800 mt-0.5">
                          {selectedLead.company}
                        </p>
                      </div>
                    )}
                    {selectedLead.website && (
                      <div className="bg-gray-50 rounded-lg px-4 py-2.5">
                        <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Website
                        </span>
                        <a
                          href={
                            selectedLead.website.startsWith("http")
                              ? selectedLead.website
                              : `https://${selectedLead.website}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-purple-600 hover:text-purple-700 mt-0.5 block truncate"
                        >
                          {selectedLead.website}
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* Outreach Email */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-gray-700">
                      Outreach Email
                    </h3>
                    {selectedLead.outreach_status === "sent" ? (
                      <span className="text-sm text-green-600 font-medium">
                        Sent
                      </span>
                    ) : (
                      <button
                        onClick={() => handleGenerate(selectedLead)}
                        disabled={loading.generate || !selectedLead.email}
                        className="text-sm text-purple-600 hover:text-purple-700 font-medium disabled:opacity-50"
                      >
                        {loading.generate
                          ? "Generating..."
                          : selectedLead.outreach_email
                            ? "Regenerate"
                            : "Generate Email"}
                      </button>
                    )}
                  </div>

                  {/* Custom context */}
                  {selectedLead.outreach_status !== "sent" && (
                    <div className="mb-4">
                      <label className="block text-xs font-medium text-gray-500 mb-1.5">
                        Context / Instructions
                      </label>
                      <textarea
                        value={outreachContext}
                        onChange={(e) => setOutreachContext(e.target.value)}
                        placeholder="e.g. We offer a CRM tool, mention their recent funding round, keep it casual..."
                        rows={2}
                        className="w-full border border-gray-200 rounded-lg p-3 text-sm text-gray-700 resize-y focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent placeholder:text-gray-400"
                      />
                    </div>
                  )}

                  {selectedLead.outreach_email || emailText ? (
                    <>
                      <div className="mb-3">
                        <label className="block text-xs font-medium text-gray-500 mb-1.5">
                          Subject
                        </label>
                        <input
                          type="text"
                          value={subjectText}
                          onChange={(e) => setSubjectText(e.target.value)}
                          disabled={selectedLead.outreach_status === "sent"}
                          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent disabled:bg-gray-50"
                        />
                      </div>
                      <textarea
                        value={emailText}
                        onChange={(e) => setEmailText(e.target.value)}
                        disabled={selectedLead.outreach_status === "sent"}
                        rows={8}
                        className="w-full border border-gray-200 rounded-lg p-3 text-sm text-gray-700 resize-y focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent disabled:bg-gray-50"
                      />
                      {selectedLead.outreach_status !== "sent" && (
                        <div className="flex justify-end gap-3 mt-4">
                          <button
                            onClick={handleSaveDraft}
                            className="text-sm px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition"
                          >
                            Save Draft
                          </button>
                          <button
                            onClick={handleSend}
                            disabled={loading.send || !selectedLead.email}
                            className="text-sm px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium disabled:opacity-50"
                          >
                            {loading.send ? "Sending..." : "Send Email"}
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-8 text-gray-400 text-sm">
                      {selectedLead.email
                        ? 'Click "Generate Email" to create a personalized outreach email.'
                        : "This lead has no email address — outreach is unavailable."}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
                <svg
                  className="w-12 h-12 text-gray-300 mx-auto mb-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                  />
                </svg>
                <p className="text-gray-500 text-sm">
                  Select a lead to view details and generate an outreach email.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Leads() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full" />
        </div>
      }
    >
      <LeadsContent />
    </Suspense>
  );
}
