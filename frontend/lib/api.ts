export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export interface TraceRow {
  agent: string;
  action: "running" | "reviewed" | "retrying" | "approved";
  detail: string;
  score: number | null;
}

export interface JobStatus {
  job_id: string;
  status: "queued" | "running" | "done" | "error";
  current_node: string | null;
  trace: TraceRow[];
  review_scores: Record<string, number>;
  research_brief: ResearchBrief | null;
  error: string | null;
}

export interface ResearchBrief {
  metadata: { title: string; authors: string[]; year: string | null; venue: string | null };
  research_analysis: {
    problem_statement: string;
    methodology: string;
    experiments: string;
    key_findings: string[];
  };
  executive_summary: string;
  citations: { text: string; context: string | null }[];
  key_insights: {
    takeaways: string[];
    practical_applications: string[];
    limitations: string[];
  };
  review_scores: Record<string, number>;
}

export async function startAnalysis(formData: FormData): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/api/analyze`, { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Request failed (${res.status})`);
  }
  return res.json();
}

export async function pollJob(jobId: string): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}`);
  if (!res.ok) throw new Error(`Job lookup failed (${res.status})`);
  return res.json();
}
