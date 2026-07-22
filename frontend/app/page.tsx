"use client";

import { useEffect, useRef, useState } from "react";
import UploadForm from "@/components/UploadForm";
import PipelineRail from "@/components/PipelineRail";
import ResearchBriefView from "@/components/ResearchBriefView";
import { JobStatus, pollJob, startAnalysis } from "@/lib/api";

export default function Home() {
  const [job, setJob] = useState<JobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  async function handleSubmit(fd: FormData) {
    setError(null);
    setJob(null);
    try {
      const started = await startAnalysis(fd);
      setJob(started);
      intervalRef.current = setInterval(async () => {
        try {
          const updated = await pollJob(started.job_id);
          setJob(updated);
          if (updated.status === "done" || updated.status === "error") {
            if (intervalRef.current) clearInterval(intervalRef.current);
          }
        } catch (e) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          setError(e instanceof Error ? e.message : "Polling failed");
        }
      }, 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start analysis");
    }
  }

  const running = job?.status === "queued" || job?.status === "running";

  return (
    <main className="min-h-screen max-w-5xl mx-auto px-6 py-12">
      <header className="mb-10">
        <p className="font-mono-tag text-xs text-[var(--accent)] mb-2">VILAMBO · AI AGENT DEVELOPER INTERN ASSIGNMENT</p>
        <h1 className="font-serif-display text-3xl">Research Paper Analyzer</h1>
        <p className="text-sm text-[var(--ink-soft)] mt-2 max-w-xl">
          A Boss Agent delegates to four specialist agents — Analyzer, Summarizer, Citation
          Extractor, and Key Insights — with a Review Agent scoring every output and
          triggering retries below a quality threshold of 7/10.
        </p>
      </header>

      <div className="grid md:grid-cols-[1fr_1.3fr] gap-10">
        <div>
          <div className="rounded-lg border p-5 mb-8" style={{ borderColor: "var(--paper-line)" }}>
            <UploadForm onSubmit={handleSubmit} disabled={running} />
            {error && <p className="text-sm text-[var(--retry)] mt-3">{error}</p>}
          </div>

          {job && (
            <div className="rounded-lg border p-5" style={{ borderColor: "var(--paper-line)" }}>
              <p className="font-mono-tag text-xs text-[var(--ink-soft)] mb-4">
                PIPELINE · {job.status.toUpperCase()}
              </p>
              <PipelineRail
                trace={job.trace}
                reviewScores={job.review_scores}
                currentNode={job.current_node}
                done={job.status === "done"}
              />
            </div>
          )}
        </div>

        <div>
          {job?.status === "error" && (
            <div
              className="rounded-lg border p-5 text-sm"
              style={{ borderColor: "var(--retry)", backgroundColor: "var(--retry-soft)", color: "var(--retry)" }}
            >
              Something went wrong: {job.error}
            </div>
          )}

          {job?.status === "done" && job.research_brief && (
            <div className="rounded-lg border p-6" style={{ borderColor: "var(--paper-line)" }}>
              <ResearchBriefView brief={job.research_brief} />
            </div>
          )}

          {!job && (
            <div
              className="rounded-lg border border-dashed p-10 text-center text-sm text-[var(--ink-soft)]"
              style={{ borderColor: "var(--paper-line)" }}
            >
              The finished research brief will appear here once the crew has worked through
              the paper.
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
