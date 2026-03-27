// src/embeddings/embeddings.ts

const EMBEDDING_MODEL = "text-embedding-3-small"; // 1536 dims
const API_URL = "https://api.openai.com/v1/embeddings";

interface EmbeddingResponse {
  data: { embedding: number[] }[];
  error?: { message: string };
}

export class EmbeddingService {
  constructor(private readonly apiKey: string) {}

  /**
   * Returns a 1536-dimensional embedding vector for the given text.
   * Truncates input to ~8000 chars to stay within token limits.
   */
  async embed(text: string): Promise<number[]> {
    const truncated = text.slice(0, 8000);

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: truncated,
      }),
    });

    if (!response.ok) {
      throw new Error(`embed: HTTP ${response.status} ${response.statusText}`);
    }

    const result = (await response.json()) as EmbeddingResponse;

    if (result.error) {
      throw new Error(`embed: OpenAI error: ${result.error.message}`);
    }
    if (!result.data?.length) {
      throw new Error("embed: empty response from OpenAI");
    }

    return result.data[0].embedding;
  }
}

/**
 * Builds the text we embed for a content record.
 * Combines title + summary + first 500 chars of body for a rich semantic signal.
 */
export function buildContentText(
  title: string,
  summary: string,
  body: string
): string {
  const snippet = body.slice(0, 500);
  const parts = [title];
  if (summary) parts.push(summary);
  parts.push(snippet);
  return parts.join("\n\n");
}

/**
 * Builds the text we embed for an ai_writer topic record.
 */
export function buildTopicText(
  topic: string,
  keywords: string[],
  audience: string
): string {
  const parts = [topic];
  if (keywords.length > 0) parts.push(`Keywords: ${keywords.join(", ")}`);
  if (audience) parts.push(`Audience: ${audience}`);
  return parts.join("\n");
}
