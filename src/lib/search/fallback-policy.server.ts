export type ResearchPurpose = "discovery" | "events" | "market";

/** Read per request; a missing flag must never authorize paid fallback. */
export function openAiFallbackEnabled(): boolean {
  return process.env["ENABLE_OPENAI_WEB_SEARCH_FALLBACK"] === "true";
}

export function allowSearchProvider(id: string, purpose: ResearchPurpose): boolean {
  if (id !== "openai-web-search") return true;
  // Undated fallback documents cannot establish event recency or a current quote.
  return purpose === "discovery" && openAiFallbackEnabled();
}