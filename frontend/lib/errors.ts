/**
 * Backend errors (Groq API errors, PDF parsing exceptions, config issues)
 * are useful in server logs but shouldn't be shown raw to whoever's using
 * the app. This maps known error patterns to a plain-language message,
 * with a generic fallback for anything unrecognized.
 */
export function friendlyError(raw: string | null | undefined): string {
  if (!raw) return "Something went wrong. Please try again.";

  const msg = raw.toLowerCase();

  if (msg.includes("groq_api_key")) {
    return "The analyzer isn't set up with an API key yet. This is a configuration issue on the backend, not something you can fix from here.";
  }
  if (msg.includes("no /root object") || msg.includes("failed to parse pdf") || msg.includes("pdfsyntaxerror")) {
    return "That file doesn't look like a valid PDF. Double-check it opens normally, or try pasting the paper's text instead.";
  }
  if (msg.includes("very little text") || msg.includes("scanned")) {
    return "This PDF looks like a scanned image without selectable text. Try pasting the text directly instead.";
  }
  if (msg.includes("rate_limit") || msg.includes("429") || msg.includes("413") || msg.includes("too many requests") || msg.includes("payload too large")) {
    return "The AI service is briefly overloaded. Wait about a minute and try again.";
  }
  if (msg.includes("timeout") || msg.includes("timed out")) {
    return "The request took too long to complete. Try again, or use a shorter paper.";
  }
  if (msg.includes("connection") || msg.includes("network")) {
    return "Couldn't reach the analysis service. Check that the backend is running and try again.";
  }

  return "Something went wrong while analyzing this paper. Please try again, or use a different file or format.";
}
