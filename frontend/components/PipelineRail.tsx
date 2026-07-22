"use client";

import { TraceRow } from "@/lib/api";

const STAGES = [
  { key: "Paper Analyzer", label: "Paper Analyzer", section: "analysis", desc: "Methodology & findings" },
  { key: "Summary Generator", label: "Summary Generator", section: "summary", desc: "150–200 word brief" },
  { key: "Citation Extractor", label: "Citation Extractor", section: "citations", desc: "References & related work" },
  { key: "Key Insights", label: "Key Insights", section: "insights", desc: "Takeaways & applications" },
];

function latestForAgent(trace: TraceRow[], agent: string): TraceRow | undefined {
  for (let i = trace.length - 1; i >= 0; i--) {
    if (trace[i].agent === agent) return trace[i];
  }
  return undefined;
}

function attemptsForAgent(trace: TraceRow[], agent: string): number {
  return trace.filter((t) => t.agent === agent && t.action === "running").length;
}

export default function PipelineRail({
  trace,
  reviewScores,
  currentNode,
  done,
}: {
  trace: TraceRow[];
  reviewScores: Record<string, number>;
  currentNode: string | null;
  done: boolean;
}) {
  const bossStarted = trace.length > 0;
  const bossDone = trace.some((t) => t.agent === "Boss Agent" && t.action === "approved");

  return (
    <div className="relative">
      {/* the spine */}
      <div
        className="absolute left-[15px] top-6 bottom-6 w-px"
        style={{ backgroundColor: "var(--paper-line)" }}
        aria-hidden
      />

      <RailNode
        active={bossStarted && !bossDone}
        complete={bossDone}
        label="Boss Agent"
        desc="Orchestrates the crew, delegates work"
        detail={bossStarted ? "Coordinating pipeline" : "Waiting for input"}
      />

      {STAGES.map((stage) => {
        const latest = latestForAgent(trace, stage.key);
        const score = reviewScores[stage.section];
        const attempts = attemptsForAgent(trace, stage.key);
        const isCurrent = currentNode?.toLowerCase().includes(stage.section) && !done;
        const approved = score !== undefined && score >= 7;
        const retried = attempts > 1;

        return (
          <RailNode
            key={stage.key}
            active={!!latest && !approved}
            complete={approved}
            label={stage.label}
            desc={stage.desc}
            detail={
              !latest
                ? "Queued"
                : approved
                ? `Approved · score ${score}/10${retried ? ` (after ${attempts - 1} retry)` : ""}`
                : latest.detail
            }
            score={score}
            flagged={attempts >= 3 && !approved}
          />
        );
      })}

      <RailNode
        active={false}
        complete={bossDone}
        label="Boss Agent"
        desc="Combines approved sections into the brief"
        detail={bossDone ? "Research brief assembled" : "Awaiting all approvals"}
        isLast
      />
    </div>
  );
}

function RailNode({
  active,
  complete,
  label,
  desc,
  detail,
  score,
  flagged,
  isLast,
}: {
  active: boolean;
  complete: boolean;
  label: string;
  desc: string;
  detail: string;
  score?: number;
  flagged?: boolean;
  isLast?: boolean;
}) {
  return (
    <div className="relative flex gap-4 pb-7 last:pb-0">
      <div
        className={`relative z-10 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 font-mono-tag text-xs transition-colors ${
          complete
            ? "border-[var(--good)] bg-[var(--good-soft)] text-[var(--good)]"
            : active
            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] animate-pulse"
            : "border-[var(--paper-line)] bg-[var(--paper)] text-[var(--ink-soft)]"
        }`}
      >
        {complete ? "✓" : active ? "●" : "·"}
      </div>
      <div className="flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-serif-display text-[15px]">{label}</span>
          {score !== undefined && (
            <span
              className="relative font-mono-tag text-xs px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: score >= 7 ? "var(--highlight-soft)" : "var(--retry-soft)",
                color: score >= 7 ? "#8a6400" : "var(--retry)",
              }}
            >
              {score}/10
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--ink-soft)] mt-0.5">{desc}</p>
        <p
          className={`text-xs mt-1 font-mono-tag ${
            flagged ? "text-[var(--retry)]" : "text-[var(--ink-soft)]"
          }`}
        >
          {flagged ? `⚠ proceeded after max retries — ${detail}` : detail}
        </p>
      </div>
    </div>
  );
}
