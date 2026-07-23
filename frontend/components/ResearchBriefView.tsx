"use client";

import { ResearchBrief } from "@/lib/api";

export default function ResearchBriefView({ brief }: { brief: ResearchBrief }) {
  const meta = brief.metadata;
  const scores = Object.entries(brief.review_scores || {});
  const avg = scores.length
    ? Math.round((scores.reduce((s, [, v]) => s + v, 0) / scores.length) * 10) / 10
    : null;

  return (
    <article>
      {/* Header */}
      <header className="border-b pb-5 mb-8" style={{ borderColor: "var(--paper-line)" }}>
        <div className="flex items-center justify-between gap-4 mb-3">
          <p className="font-mono-tag text-xs tracking-widest text-[var(--accent)]">RESEARCH BRIEF</p>
          {avg !== null && (
            <span
              className="font-mono-tag text-xs px-2.5 py-1 rounded-full"
              style={{
                backgroundColor: avg >= 7 ? "var(--good-soft)" : "var(--retry-soft)",
                color: avg >= 7 ? "var(--good)" : "var(--retry)",
              }}
            >
              avg quality {avg}/10
            </span>
          )}
        </div>
        <h1 className="font-serif-display text-3xl leading-tight">{meta?.title || "Untitled paper"}</h1>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--ink-soft)] mt-3">
          <span>{meta?.authors?.join(", ") || "Authors not identified"}</span>
          {meta?.year && <span className="font-mono-tag text-xs">· {meta.year}</span>}
          {meta?.venue && <span className="font-mono-tag text-xs">· {meta.venue}</span>}
        </div>
      </header>

      <div className="space-y-10">
        {/* Executive summary — highlighted like a marked-up passage */}
        <Section index="01" title="Executive summary">
          <div
            className="relative rounded-md p-4 leading-relaxed text-[15px]"
            style={{ backgroundColor: "var(--highlight-soft)", borderLeft: "3px solid var(--highlight)" }}
          >
            {brief.executive_summary}
          </div>
        </Section>

        {/* Research analysis */}
        <Section index="02" title="Research analysis">
          <div className="grid sm:grid-cols-2 gap-5 mb-5">
            <Sub label="Problem statement" text={brief.research_analysis.problem_statement} />
            <Sub label="Methodology" text={brief.research_analysis.methodology} />
          </div>
          <Sub label="Experiments" text={brief.research_analysis.experiments} />
          <div className="mt-5">
            <p className="font-mono-tag text-xs text-[var(--ink-soft)] mb-2">KEY FINDINGS</p>
            <ul className="space-y-2">
              {brief.research_analysis.key_findings?.map((f, i) => (
                <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
                  <span
                    className="shrink-0 mt-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-mono-tag"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    {i + 1}
                  </span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </Section>

        {/* Key insights */}
        {brief.key_insights && (
          <Section index="03" title="Key insights">
            <div className="grid sm:grid-cols-2 gap-6">
              <BulletGroup label="Takeaways" items={brief.key_insights.takeaways} color="var(--accent)" />
              <BulletGroup
                label="Practical applications"
                items={brief.key_insights.practical_applications}
                color="var(--good)"
              />
            </div>
            {brief.key_insights.limitations?.length > 0 && (
              <div className="mt-5">
                <BulletGroup label="Limitations" items={brief.key_insights.limitations} color="var(--retry)" />
              </div>
            )}
          </Section>
        )}

        {/* Citations */}
        <Section index="04" title={`Citations & references`} badge={String(brief.citations?.length ?? 0)}>
          <ul className="space-y-3">
            {brief.citations?.map((c, i) => (
              <li key={i} className="text-sm border-l-2 pl-3.5" style={{ borderColor: "var(--paper-line)" }}>
                <p className="font-medium">{c.text}</p>
                {c.context && <p className="text-xs text-[var(--ink-soft)] mt-0.5">{c.context}</p>}
              </li>
            ))}
          </ul>
        </Section>

        {/* Review scores — grade card */}
        <Section index="05" title="Quality review">
          <div className="grid sm:grid-cols-2 gap-3">
            {scores.map(([k, v]) => (
              <div key={k} className="rounded-md border p-3" style={{ borderColor: "var(--paper-line)" }}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm capitalize">{k.replace(/_/g, " ")}</span>
                  <span
                    className="font-mono-tag text-xs"
                    style={{ color: v >= 7 ? "var(--good)" : "var(--retry)" }}
                  >
                    {v}/10
                  </span>
                </div>
                <div className="score-bar-track">
                  <div
                    className="score-bar-fill"
                    style={{
                      width: `${(v / 10) * 100}%`,
                      backgroundColor: v >= 7 ? "var(--good)" : "var(--retry)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </article>
  );
}

function Section({
  index,
  title,
  badge,
  children,
}: {
  index: string;
  title: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="flex items-baseline gap-2.5 mb-4">
        <span className="font-mono-tag text-xs text-[var(--accent)]">{index}</span>
        <h2 className="font-serif-display text-xl">{title}</h2>
        {badge && (
          <span className="font-mono-tag text-xs text-[var(--ink-soft)] rounded-full border px-2 py-0.5" style={{ borderColor: "var(--paper-line)" }}>
            {badge}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function Sub({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <p className="font-mono-tag text-xs text-[var(--ink-soft)] mb-1.5">{label.toUpperCase()}</p>
      <p className="text-sm leading-relaxed">{text}</p>
    </div>
  );
}

function BulletGroup({ label, items, color }: { label: string; items: string[]; color: string }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="font-mono-tag text-xs text-[var(--ink-soft)] mb-2">{label.toUpperCase()}</p>
      <ul className="space-y-2">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-sm leading-relaxed">
            <span style={{ color }} className="mt-0.5">
              —
            </span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
