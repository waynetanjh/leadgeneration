"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useEffect, useState, useCallback, Suspense } from "react";
import { getCurrentUser, listEmails, fetchNewEmails, generateDraft, updateDraft, sendEmail } from "@/lib/api";
import type { User, Email } from "@/lib/api";

function DashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const userId = Number(searchParams.get("user_id"));

  const [user, setUser] = useState<User | null>(null);
  const [emails, setEmails] = useState<Email[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [draftText, setDraftText] = useState("");
  const [guidance, setGuidance] = useState("");
  const [loading, setLoading] = useState({ page: true, fetch: false, generate: false, send: false });
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  const loadEmails = useCallback(async () => {
    const data = await listEmails(userId);
    setEmails(data);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    (async () => {
      try {
        const u = await getCurrentUser(userId);
        setUser(u);
        await loadEmails();
      } catch {
        showToast("Failed to load data");
      } finally {
        setLoading((l) => ({ ...l, page: false }));
      }
    })();
  }, [userId, loadEmails]);

  async function handleFetchEmails() {
    setLoading((l) => ({ ...l, fetch: true }));
    try {
      const newEmails = await fetchNewEmails(userId);
      await loadEmails();
      showToast(`Fetched ${newEmails.length} new email(s)`);
    } catch {
      showToast("Failed to fetch emails from Gmail");
    } finally {
      setLoading((l) => ({ ...l, fetch: false }));
    }
  }

  async function handleGenerate(email: Email) {
    setLoading((l) => ({ ...l, generate: true }));
    try {
      const updated = await generateDraft(email.id, guidance);
      setSelectedEmail(updated);
      setDraftText(updated.draft_response || "");
      await loadEmails();
      showToast("Draft generated");
    } catch {
      showToast("Failed to generate draft");
    } finally {
      setLoading((l) => ({ ...l, generate: false }));
    }
  }

  async function handleSaveDraft() {
    if (!selectedEmail) return;
    try {
      const updated = await updateDraft(selectedEmail.id, draftText);
      setSelectedEmail(updated);
      await loadEmails();
      showToast("Draft saved");
    } catch {
      showToast("Failed to save draft");
    }
  }

  async function handleSend() {
    if (!selectedEmail) return;
    setLoading((l) => ({ ...l, send: true }));
    try {
      // Save any edits first
      if (draftText !== selectedEmail.draft_response) {
        await updateDraft(selectedEmail.id, draftText);
      }
      const updated = await sendEmail(selectedEmail.id, userId);
      setSelectedEmail(updated);
      await loadEmails();
      showToast("Email sent!");
    } catch {
      showToast("Failed to send email");
    } finally {
      setLoading((l) => ({ ...l, send: false }));
    }
  }

  function selectEmail(email: Email) {
    setSelectedEmail(email);
    setDraftText(email.draft_response || "");
  }

  function statusBadge(status: string) {
    const styles: Record<string, string> = {
      pending: "bg-yellow-100 text-yellow-700",
      drafted: "bg-blue-100 text-blue-700",
      sent: "bg-green-100 text-green-700",
    };
    return (
      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${styles[status] || "bg-gray-100 text-gray-600"}`}>
        {status}
      </span>
    );
  }

  if (loading.page) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full" />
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
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h1 className="text-lg font-semibold">EmailMCP</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500">{user?.email}</span>
            <button
              onClick={() => router.push(`/leads?user_id=${userId}`)}
              className="text-sm px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition font-medium"
            >
              Leads
            </button>
            <button
              onClick={() => router.push("/")}
              className="text-sm px-3 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition"
            >
              Log Out
            </button>
            <button
              onClick={handleFetchEmails}
              disabled={loading.fetch}
              className="bg-blue-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
            >
              {loading.fetch ? "Fetching..." : "Fetch Emails"}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Email List */}
          <div className="lg:col-span-1 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-700">
                Inbox ({emails.length})
              </h2>
            </div>
            <div className="divide-y divide-gray-100 max-h-[calc(100vh-200px)] overflow-y-auto">
              {emails.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-sm">
                  No emails yet. Click &quot;Fetch Emails&quot; to get started.
                </div>
              ) : (
                emails.map((email) => (
                  <button
                    key={email.id}
                    onClick={() => selectEmail(email)}
                    className={`w-full text-left p-4 hover:bg-gray-50 transition ${
                      selectedEmail?.id === email.id ? "bg-blue-50 border-l-2 border-blue-600" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="text-sm font-medium text-gray-900 truncate">
                        {email.sender?.split("<")[0]?.trim() || "Unknown"}
                      </span>
                      {statusBadge(email.status)}
                    </div>
                    <p className="text-sm text-gray-700 truncate">{email.subject || "(No Subject)"}</p>
                    <p className="text-xs text-gray-400 mt-1 truncate">{email.snippet}</p>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Email Detail & Draft */}
          <div className="lg:col-span-2 space-y-4">
            {selectedEmail ? (
              <>
                {/* Original Email */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900">
                        {selectedEmail.subject || "(No Subject)"}
                      </h2>
                      <p className="text-sm text-gray-500 mt-1">
                        From: {selectedEmail.sender}
                      </p>
                      {selectedEmail.received_at && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          {new Date(selectedEmail.received_at).toLocaleString()}
                        </p>
                      )}
                    </div>
                    {statusBadge(selectedEmail.status)}
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4 text-sm text-gray-700 whitespace-pre-wrap max-h-64 overflow-y-auto">
                    {selectedEmail.body || selectedEmail.snippet || "No content available."}
                  </div>
                </div>

                {/* Draft Response */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-gray-700">AI Draft Response</h3>
                    {selectedEmail.status === "sent" ? (
                      <span className="text-sm text-green-600 font-medium">Sent</span>
                    ) : (
                      <button
                        onClick={() => handleGenerate(selectedEmail)}
                        disabled={loading.generate}
                        className="text-sm text-blue-600 hover:text-blue-700 font-medium disabled:opacity-50"
                      >
                        {loading.generate ? "Generating..." : selectedEmail.draft_response ? "Regenerate" : "Generate Draft"}
                      </button>
                    )}
                  </div>

                  {/* Custom Instructions */}
                  {selectedEmail.status !== "sent" && (
                    <div className="mb-4">
                      <label className="block text-xs font-medium text-gray-500 mb-1.5">
                        Custom Instructions
                      </label>
                      <textarea
                        value={guidance}
                        onChange={(e) => setGuidance(e.target.value)}
                        placeholder="e.g. Reply in a friendly tone, keep it under 3 sentences, mention the meeting on Friday..."
                        rows={3}
                        className="w-full border border-gray-200 rounded-lg p-3 text-sm text-gray-700 resize-y focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder:text-gray-400"
                      />
                    </div>
                  )}

                  {selectedEmail.draft_response || draftText ? (
                    <>
                      <textarea
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        disabled={selectedEmail.status === "sent"}
                        rows={8}
                        className="w-full border border-gray-200 rounded-lg p-3 text-sm text-gray-700 resize-y focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50"
                      />
                      {selectedEmail.status !== "sent" && (
                        <div className="flex justify-end gap-3 mt-4">
                          <button
                            onClick={handleSaveDraft}
                            className="text-sm px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition"
                          >
                            Save Draft
                          </button>
                          <button
                            onClick={handleSend}
                            disabled={loading.send}
                            className="text-sm px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium disabled:opacity-50"
                          >
                            {loading.send ? "Sending..." : "Send Reply"}
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-8 text-gray-400 text-sm">
                      Click &quot;Generate Draft&quot; to create an AI-powered response.
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
                <svg className="w-12 h-12 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                </svg>
                <p className="text-gray-500 text-sm">Select an email to view details and generate a response.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full" />
      </div>
    }>
      <DashboardContent />
    </Suspense>
  );
}
