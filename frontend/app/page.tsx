"use client";

import { useEffect, useRef, useState } from "react";
import UploadForm from "@/components/UploadForm";
import PipelineRail from "@/components/PipelineRail";
import ResearchBriefView from "@/components/ResearchBriefView";
import { JobStatus, pollJob, startAnalysis } from "@/lib/api";
import { friendlyError } from "@/lib/errors";

export default function Home() {
  const [job, setJob] = useState<JobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);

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
          console.error(e);
          setError("Lost connection while checking progress. Refresh and try again.");
        }
      }, 1500);
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? friendlyError(e.message) : friendlyError(null));
    }
  }

  function scrollToWorkspace() {
    workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const running = job?.status === "queued" || job?.status === "running";

  return (
    <main>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="min-h-[92vh] flex flex-col justify-center px-6">
        <div className="max-w-3xl mx-auto text-center">
          <p className="font-mono-tag text-xs tracking-widest text-[var(--accent)] mb-5">
            LANGGRAPH · GROQ · MULTI-AGENT SYSTEM
          </p>
          <h1 className="font-serif-display text-5xl md:text-6xl leading-[1.08] mb-7">
            Welcome to Multi-Agent
            <br />
            Paper Analyzer
          </h1>
          <p className="text-base leading-relaxed text-[var(--ink-soft)] mb-4 max-w-2xl mx-auto">
            Drop in a research paper — a PDF, a link, or pasted text — and a crew of
            specialist AI agents reads it for you. A <strong className="text-[var(--ink)]">Boss Agent</strong> orchestrates
            the whole run: it delegates to a <strong className="text-[var(--ink)]">Paper Analyzer</strong> (methodology,
            experiments, key findings), a <strong className="text-[var(--ink)]">Summary Generator</strong> (a tight
            150–200 word executive summary), a <strong className="text-[var(--ink)]">Citation Extractor</strong> (references
            and related work), and a <strong className="text-[var(--ink)]">Key Insights</strong> agent (practical
            takeaways and applications) — then assembles everything into one research brief.
          </p>
          <p className="text-base leading-relaxed text-[var(--ink-soft)] mb-10 max-w-2xl mx-auto">
            Nothing ships unchecked. A <strong className="text-[var(--ink)]">Review Agent</strong> scores every section
            from 1–10 on accuracy, completeness, and clarity; anything under 7/10 gets sent
            back with specific feedback and re-generated, up to two retries per section —
            and you can watch it work agent-by-agent, live.
          </p>
          <button
            onClick={scrollToWorkspace}
            className="inline-flex items-center gap-2 rounded-full px-7 py-3.5 font-mono-tag text-sm text-white transition-transform hover:scale-[1.03]"
            style={{ backgroundColor: "var(--accent)" }}
          >
            Try it out
            <span aria-hidden>↓</span>
          </button>
        </div>
      </section>

      {/* ── Workspace ────────────────────────────────────────── */}
      <section ref={workspaceRef} className="px-6 pb-20 pt-6 scroll-mt-6">
        <div className="max-w-4xl mx-auto mb-10 text-center">
          <p className="font-mono-tag text-xs tracking-widest text-[var(--accent)] mb-3">START HERE</p>
          <h2 className="font-serif-display text-3xl">Give it a paper</h2>
        </div>

        <div className="max-w-2xl mx-auto">
          <div
            className="rounded-xl border p-8 mb-10"
            style={{ borderColor: "var(--paper-line)", backgroundColor: "rgba(255,255,255,0.4)" }}
          >
            <UploadForm onSubmit={handleSubmit} disabled={running} />
            {error && (
              <p className="text-sm text-[var(--retry)] mt-4 text-center">{error}</p>
            )}
          </div>
        </div>

        <div className="grid lg:grid-cols-[1fr_1.3fr] gap-10 max-w-6xl mx-auto">
          <div>
            <div
              key={job?.job_id ?? "idle"}
              className="rounded-lg border p-5 animate-fade-in-up"
              style={{ borderColor: "var(--paper-line)" }}
            >
              <div className="flex items-center justify-between mb-2">
                <p className="font-mono-tag text-xs text-[var(--ink-soft)]">PIPELINE</p>
                <StatusPill status={job?.status ?? "idle"} />
              </div>
              <p className="text-xs text-[var(--ink-soft)] mb-4 leading-relaxed">
                Each stage is scored by the Review Agent (1–10). A score of 7+ moves on
                automatically; anything lower gets sent back with feedback, up to two
                retries, before the pipeline proceeds regardless.
              </p>
              <PipelineRail
                trace={job?.trace ?? []}
                reviewScores={job?.review_scores ?? {}}
                currentNode={job?.current_node ?? null}
                done={job?.status === "done"}
              />
            </div>
          </div>

          <div>
            {job?.status === "error" && (
              <div
                className="rounded-lg border p-6 animate-fade-in-up"
                style={{ borderColor: "var(--retry)", backgroundColor: "var(--retry-soft)" }}
              >
                <p className="font-serif-display text-lg mb-1" style={{ color: "var(--retry)" }}>
                  This run didn't complete
                </p>
                <p className="text-sm" style={{ color: "var(--retry)" }}>
                  {friendlyError(job.error)}
                </p>
              </div>
            )}

            {job?.status === "done" && job.research_brief && (
              <div
                className="rounded-lg border p-6 md:p-8 animate-fade-in-up"
                style={{ borderColor: "var(--paper-line)" }}
              >
                <ResearchBriefView brief={job.research_brief} />
              </div>
            )}

            {!job && (
              <div
                className="rounded-lg border border-dashed p-12 text-center h-full flex flex-col items-center justify-center"
                style={{ borderColor: "var(--paper-line)" }}
              >
                <p className="font-serif-display text-lg mb-2">The research brief lands here</p>
                <p className="text-sm text-[var(--ink-soft)] max-w-sm mx-auto">
                  Upload a paper and this panel fills in once the crew has worked
                  through every section — analysis, summary, citations, and insights,
                  each reviewed and scored.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function StatusPill({ status }: { status: JobStatus["status"] | "idle" }) {
  const styles: Record<string, { bg: string; fg: string; label: string }> = {
    idle: { bg: "var(--paper)", fg: "var(--ink-soft)", label: "AWAITING INPUT" },
    queued: { bg: "var(--accent-soft)", fg: "var(--accent)", label: "QUEUED" },
    running: { bg: "var(--accent-soft)", fg: "var(--accent)", label: "RUNNING" },
    done: { bg: "var(--good-soft)", fg: "var(--good)", label: "DONE" },
    error: { bg: "var(--retry-soft)", fg: "var(--retry)", label: "ERROR" },
  };
  const s = styles[status] ?? styles.idle;
  return (
    <span
      className="font-mono-tag text-[10px] px-2 py-1 rounded-full border"
      style={{ backgroundColor: s.bg, color: s.fg, borderColor: s.fg }}
    >
      {s.label}
    </span>
  );
}
