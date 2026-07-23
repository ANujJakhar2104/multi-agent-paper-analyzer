"use client";

import { useState } from "react";

type Mode = "file" | "url" | "text";

export default function UploadForm({
  onSubmit,
  disabled,
}: {
  onSubmit: (formData: FormData) => void;
  disabled: boolean;
}) {
  const [mode, setMode] = useState<Mode>("file");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    if (mode === "file") {
      if (!file) return setError("Choose a PDF file first.");
      fd.append("file", file);
    } else if (mode === "url") {
      if (!url.trim()) return setError("Paste a PDF URL first.");
      fd.append("url", url.trim());
    } else {
      if (text.trim().length < 200) return setError("Paste at least a few paragraphs of paper text.");
      fd.append("text", text);
    }
    onSubmit(fd);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex gap-1 border-b" style={{ borderColor: "var(--paper-line)" }}>
        {(["file", "url", "text"] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`px-4 py-2.5 text-base font-mono-tag -mb-px border-b-2 transition-colors ${
              mode === m
                ? "border-[var(--accent)] text-[var(--accent)]"
                : "border-transparent text-[var(--ink-soft)] hover:text-[var(--ink)]"
            }`}
          >
            {m === "file" ? "Upload PDF" : m === "url" ? "PDF URL" : "Paste text"}
          </button>
        ))}
      </div>

      {mode === "file" && (
        <label
          className="flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed py-16 cursor-pointer transition-colors hover:bg-[var(--accent-soft)]"
          style={{ borderColor: "var(--paper-line)" }}
        >
          <input
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <span className="text-base text-[var(--ink-soft)]">
            {file ? file.name : "Drop a paper PDF here, or click to browse"}
          </span>
        </label>
      )}

      {mode === "url" && (
        <input
          type="url"
          placeholder="https://arxiv.org/pdf/xxxx.xxxxx"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="w-full rounded-lg border px-4 py-3 text-base bg-transparent"
          style={{ borderColor: "var(--paper-line)" }}
        />
      )}

      {mode === "text" && (
        <textarea
          placeholder="Paste the paper's text here…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={9}
          className="w-full rounded-lg border px-4 py-3 text-base bg-transparent"
          style={{ borderColor: "var(--paper-line)" }}
        />
      )}

      {error && <p className="text-sm text-[var(--retry)]">{error}</p>}

      <button
        type="submit"
        disabled={disabled}
        className="w-full rounded-lg py-3.5 font-mono-tag text-base text-white transition-opacity disabled:opacity-50"
        style={{ backgroundColor: "var(--accent)" }}
      >
        {disabled ? "Analyzing…" : "Run the crew →"}
      </button>
    </form>
  );
}
