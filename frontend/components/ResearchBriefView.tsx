"use client";

import { ResearchBrief } from "@/lib/api";

export default function ResearchBriefView({ brief }: { brief: ResearchBrief }) {
  const meta = brief.metadata;
  return (
    <article className="space-y-8">
      <header className="border-b pb-4" style={{ borderColor: "var(--paper-line)" }}>
        <p className="font-mono-tag text-xs text-[var(--accent)] mb-1">RESEARCH BRIEF</p>
        <h1 className="font-serif-display text-2xl leading-tight">{meta?.title || "Untitled paper"}</h1>
        <p className="text-sm text-[var(--ink-soft)] mt-2">
          {meta?.authors?.join(", ") || "Authors not identified"}
          {meta?.year ? ` · ${meta.year}` : ""}
          {meta?.venue ? ` · ${meta.venue}` : ""}
        </p>
      </header>

      <Section title="Executive summary">
        <p className="leading-relaxed">{brief.executive_summary}</p>
      </Section>

      <Section title="Research analysis">
        <Sub label="Problem statement" text={brief.research_analysis.problem_statement} />
        <Sub label="Methodology" text={brief.research_analysis.methodology} />
        <Sub label="Experiments" text={brief.research_analysis.experiments} />
        <div className="mt-3">
          <p className="font-mono-tag text-xs text-[var(--ink-soft)] mb-1.5">KEY FINDINGS</p>
          <ul className="space-y-1.5">
            {brief.research_analysis.key_findings?.map((f, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed">
                <span className="text-[var(--accent)] mt-0.5">—</span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {brief.key_insights && (
        <Section title="Key insights">
          <BulletGroup label="Takeaways" items={brief.key_insights.takeaways} />
          <BulletGroup label="Practical applications" items={brief.key_insights.practical_applications} />
          {brief.key_insights.limitations?.length > 0 && (
            <BulletGroup label="Limitations" items={brief.key_insights.limitations} />
          )}
        </Section>
      )}

      <Section title={`Citations & references (${brief.citations?.length ?? 0})`}>
        <ul className="space-y-2">
          {brief.citations?.map((c, i) => (
            <li key={i} className="text-sm border-l-2 pl-3" style={{ borderColor: "var(--paper-line)" }}>
              <p>{c.text}</p>
              {c.context && <p className="text-xs text-[var(--ink-soft)] mt-0.5">{c.context}</p>}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Review scores">
        <div className="flex flex-wrap gap-2">
          {Object.entries(brief.review_scores || {}).map(([k, v]) => (
            <span
              key={k}
              className="font-mono-tag text-xs px-2 py-1 rounded"
              style={{
                backgroundColor: v >= 7 ? "var(--highlight-soft)" : "var(--retry-soft)",
                color: v >= 7 ? "#8a6400" : "var(--retry)",
              }}
            >
              {k}: {v}/10
            </span>
          ))}
        </div>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-serif-display text-lg mb-3">{title}</h2>
      {children}
    </section>
  );
}

function Sub({ label, text }: { label: string; text: string }) {
  return (
    <div className="mb-3">
      <p className="font-mono-tag text-xs text-[var(--ink-soft)] mb-1">{label.toUpperCase()}</p>
      <p className="text-sm leading-relaxed">{text}</p>
    </div>
  );
}

function BulletGroup({ label, items }: { label: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="mb-4">
      <p className="font-mono-tag text-xs text-[var(--ink-soft)] mb-1.5">{label.toUpperCase()}</p>
      <ul className="space-y-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-sm leading-relaxed">
            <span className="text-[var(--accent)] mt-0.5">—</span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
