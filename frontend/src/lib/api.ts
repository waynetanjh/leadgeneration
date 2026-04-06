const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface User {
  id: number;
  email: string;
  name: string | null;
  created_at: string;
}

export interface Email {
  id: number;
  gmail_id: string;
  thread_id: string | null;
  subject: string | null;
  sender: string | null;
  snippet: string | null;
  body: string | null;
  draft_response: string | null;
  status: string;
  received_at: string | null;
  created_at: string;
}

export async function getLoginUrl(): Promise<string> {
  const res = await fetch(`${API_URL}/api/auth/login`);
  const data = await res.json();
  return data.auth_url;
}

export async function getCurrentUser(userId: number): Promise<User> {
  const res = await fetch(`${API_URL}/api/auth/me?user_id=${userId}`);
  if (!res.ok) throw new Error("Failed to get user");
  return res.json();
}

export async function listEmails(userId: number): Promise<Email[]> {
  const res = await fetch(`${API_URL}/api/emails/?user_id=${userId}`);
  if (!res.ok) throw new Error("Failed to list emails");
  return res.json();
}

export async function fetchNewEmails(userId: number): Promise<Email[]> {
  const res = await fetch(`${API_URL}/api/emails/fetch?user_id=${userId}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to fetch emails");
  return res.json();
}

export async function generateDraft(emailId: number, guidance: string = ""): Promise<Email> {
  const params = guidance ? `?guidance=${encodeURIComponent(guidance)}` : "";
  const res = await fetch(`${API_URL}/api/emails/${emailId}/generate${params}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to generate draft");
  return res.json();
}

export async function updateDraft(emailId: number, draftResponse: string): Promise<Email> {
  const res = await fetch(`${API_URL}/api/emails/${emailId}/draft`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ draft_response: draftResponse }),
  });
  if (!res.ok) throw new Error("Failed to update draft");
  return res.json();
}

export async function sendEmail(emailId: number, userId: number): Promise<Email> {
  const res = await fetch(`${API_URL}/api/emails/${emailId}/send?user_id=${userId}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to send email");
  return res.json();
}

// --- Leads ---

export interface LeadSearch {
  id: number;
  user_id: number;
  query: string;
  status: string;
  tinyfish_run_id: string | null;
  leads_found: number;
  error_message: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface Lead {
  id: number;
  user_id: number;
  search_id: number | null;
  name: string | null;
  email: string | null;
  company: string | null;
  job_title: string | null;
  website: string | null;
  phone: string | null;
  source_url: string | null;
  outreach_subject: string | null;
  outreach_email: string | null;
  outreach_status: string;
  created_at: string;
  updated_at: string | null;
}

export interface LeadSearchWithLeads extends LeadSearch {
  leads: Lead[];
}

export async function startLeadSearch(userId: number, query: string): Promise<LeadSearch> {
  const res = await fetch(`${API_URL}/api/leads/search?user_id=${userId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error("Failed to start lead search");
  return res.json();
}

export async function listSearches(userId: number): Promise<LeadSearch[]> {
  const res = await fetch(`${API_URL}/api/leads/searches?user_id=${userId}`);
  if (!res.ok) throw new Error("Failed to list searches");
  return res.json();
}

export async function getSearch(searchId: number): Promise<LeadSearchWithLeads> {
  const res = await fetch(`${API_URL}/api/leads/searches/${searchId}`);
  if (!res.ok) throw new Error("Failed to get search");
  return res.json();
}

export async function listLeads(userId: number): Promise<Lead[]> {
  const res = await fetch(`${API_URL}/api/leads/?user_id=${userId}`);
  if (!res.ok) throw new Error("Failed to list leads");
  return res.json();
}

export async function generateOutreachEmail(leadId: number, context: string = ""): Promise<Lead> {
  const params = context ? `?context=${encodeURIComponent(context)}` : "";
  const res = await fetch(`${API_URL}/api/leads/${leadId}/generate-email${params}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to generate outreach email");
  return res.json();
}

export async function updateOutreachEmail(
  leadId: number,
  outreachSubject: string,
  outreachEmail: string,
): Promise<Lead> {
  const res = await fetch(`${API_URL}/api/leads/${leadId}/outreach-email`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ outreach_subject: outreachSubject, outreach_email: outreachEmail }),
  });
  if (!res.ok) throw new Error("Failed to update outreach email");
  return res.json();
}

export async function sendOutreachEmail(leadId: number, userId: number): Promise<Lead> {
  const res = await fetch(`${API_URL}/api/leads/${leadId}/send?user_id=${userId}`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to send outreach email");
  return res.json();
}
