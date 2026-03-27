// src/rag/pipeline.ts
import Anthropic from "@anthropic-ai/sdk";
import { buildTopicText, EmbeddingService } from "../embeddings/embeddings";
import type { Repository } from "../repository/repository";
import type {
  GenerateRequest,
  GenerateResult,
  GeneratedArticle,
  SimilarContent,
  SimilarTopic,
} from "../models/types";

const SYSTEM_PROMPT = `You are an expert content writer. You produce well-structured, 
engaging articles tailored to the user's brand voice and audience.

You always respond with valid JSON matching this schema:
{
  "title":      "string",
  "body":       "string (full article in markdown)",
  "summary":    "string (2-3 sentence summary)",
  "keywords":   ["string"],
  "word_count": number
}

Use the past articles provided to:
1. Match the writing style and tone
2. Avoid repeating covered topics
3. Add internal references to related past articles where relevant
4. Maintain consistent brand voice`;

/**
 * Pipeline orchestrates the full RAG loop:
 * embed query → retrieve similar content → build augmented prompt → generate with Claude
 */
export class Pipeline {
  constructor(
    private readonly repo: Repository,
    private readonly embedSvc: EmbeddingService,
    private readonly claude: Anthropic
  ) {}

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const topK = req.topK ?? 5;

    // ── Step 1: Embed the incoming topic query ──────────────────────────────
    const topicText = buildTopicText(
      req.topic,
      req.keywords,
      req.targetAudience
    );
    const queryVector = await this.embedSvc.embed(topicText);

    // ── Step 2: Retrieve similar past articles ──────────────────────────────
    const similarContent = await this.repo.findSimilarContent(
      queryVector,
      req.userId,
      topK
    );

    // ── Step 3: Retrieve similar past topics (gap / dedup awareness) ────────
    const similarTopics = await this.repo.findSimilarTopics(queryVector, 0, 3);

    // ── Step 4: Build the augmented prompt ──────────────────────────────────
    const prompt = buildPrompt(req, similarContent, similarTopics);

    // ── Step 5: Call Claude ──────────────────────────────────────────────────
    const message = await this.claude.messages.create({
      model: "claude-opus-4-5",
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: prompt }],
    });

    // ── Step 6: Parse structured JSON response ───────────────────────────────
    const rawText = extractText(message);
    const article = parseResponse(rawText);

    return {
      title: article.title,
      body: article.body,
      summary: article.summary,
      keywords: article.keywords,
      wordCount: article.word_count,
      usedContext: similarContent,
    };
  }
}

// ─── Prompt builder ───────────────────────────────────────────────────────────

function buildPrompt(
  req: GenerateRequest,
  similar: SimilarContent[],
  topics: SimilarTopic[]
): string {
  const lines: string[] = [];

  lines.push("## Your task\n");
  lines.push(`Write a ${req.tone} article about: **${req.topic}**\n`);

  if (req.keywords.length > 0) {
    lines.push(`Target keywords: ${req.keywords.join(", ")}`);
  }
  if (req.targetAudience) {
    lines.push(`Target audience: ${req.targetAudience}`);
  }
  if (req.instructions) {
    lines.push(`Special instructions: ${req.instructions}`);
  }
  lines.push("");

  // Past articles as RAG context
  if (similar.length > 0) {
    lines.push(
      "## Past articles for context (match voice & avoid repetition)\n"
    );
    similar.forEach((c, i) => {
      lines.push(
        `### [${i + 1}] ${c.title} (similarity: ${c.score.toFixed(2)})`
      );
      lines.push(`**Summary:** ${c.summary}\n`);
      lines.push(`**Opening:**\n${c.body.slice(0, 400)}...\n`);
      if (c.keywords.length > 0) {
        lines.push(`**Keywords used:** ${c.keywords.join(", ")}\n`);
      }
      lines.push("---\n");
    });
  }

  // Previously covered topics
  if (topics.length > 0) {
    lines.push("## Previously covered topics to avoid repeating\n");
    topics.forEach((t) => {
      lines.push(`- ${t.topic} (similarity: ${t.score.toFixed(2)})`);
    });
    lines.push("");
  }

  lines.push(
    "## Output\n\nRespond ONLY with the JSON object described in your system prompt."
  );

  return lines.join("\n");
}

// ─── Response parsing ─────────────────────────────────────────────────────────

function extractText(message: Anthropic.Message): string {
  return message.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");
}

function parseResponse(raw: string): GeneratedArticle {
  // Strip markdown fences if Claude wraps the JSON in ```json ... ```
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned) as GeneratedArticle;
  } catch (err) {
    throw new Error(
      `pipeline: failed to parse Claude response as JSON.\nRaw (first 300 chars): ${cleaned.slice(
        0,
        300
      )}\nError: ${err}`
    );
  }
}
