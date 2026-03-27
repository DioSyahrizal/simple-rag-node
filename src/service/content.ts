// src/service/content.ts
import type { Repository } from "../repository/repository";
import type { Pipeline } from "../rag/pipeline";
import type { Indexer } from "../rag/indexer";
import { EmbeddingService } from "../embeddings/embeddings";
import type {
  Content,
  GenerateRequest,
  GenerateResult,
  SimilarContent,
} from "../models/types";

/**
 * ContentService is the main application service.
 * It wires together the repo, RAG pipeline, indexer, and embedding service.
 */
export class ContentService {
  constructor(
    private readonly repo: Repository,
    private readonly pipeline: Pipeline,
    private readonly indexer: Indexer,
    private readonly embedSvc: EmbeddingService
  ) {}

  /**
   * Main entry point — full lifecycle:
   * 1. Persist the topic request to ai_writer
   * 2. Index the topic embedding
   * 3. Run RAG pipeline (retrieve → generate)
   * 4. Save generated content
   * 5. Index content embedding for future retrieval
   */
  async createAndGenerate(
    req: GenerateRequest
  ): Promise<{ content: Content; result: GenerateResult }> {
    // ── 1. Persist the topic ──
    const topicId = await this.repo.createTopic({
      userId: req.userId,
      topic: req.topic,
      keywords: req.keywords,
      tone: req.tone,
      targetAudience: req.targetAudience,
      instructions: req.instructions,
      status: "in_progress",
    });

    const topic = {
      id: topicId,
      userId: req.userId,
      topic: req.topic,
      keywords: req.keywords,
      tone: req.tone,
      targetAudience: req.targetAudience,
      instructions: req.instructions,
      status: "in_progress" as const,
      createdAt: new Date(),
    };

    // ── 2. Index the topic (non-fatal if it fails) ──
    try {
      await this.indexer.indexTopic(topic);
    } catch (err) {
      console.warn("[service] topic indexing failed (non-fatal):", err);
    }

    // ── 3. RAG: retrieve + generate ──
    const result = await this.pipeline.generate(req);

    // ── 4. Save the generated content ──
    const contentId = await this.repo.saveContent({
      aiWriterId: topicId,
      userId: req.userId,
      title: result.title,
      body: result.body,
      summary: result.summary,
      keywords: result.keywords,
      wordCount: countWords(result.body),
      published: false,
    });

    const content: Content = {
      id: contentId,
      aiWriterId: topicId,
      userId: req.userId,
      title: result.title,
      body: result.body,
      summary: result.summary,
      keywords: result.keywords,
      wordCount: countWords(result.body),
      published: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // ── 5. Index content for future retrieval (non-fatal) ──
    try {
      await this.indexer.indexContent(content);
    } catch (err) {
      console.warn("[service] content indexing failed (non-fatal):", err);
    }

    return { content, result };
  }

  /**
   * Returns top-K articles semantically similar to a free-form query.
   * Useful for "related articles" features or internal linking suggestions.
   */
  async findRelatedContent(
    userId: number,
    query: string,
    topK = 5
  ): Promise<SimilarContent[]> {
    if (!query.trim()) {
      throw new Error("findRelatedContent: query must not be empty");
    }

    // ── 1. Embed the free-form query ──
    const vector = await this.embedSvc.embed(query);

    // ── 2. Vector search against the content table ──
    const results = await this.repo.findSimilarContent(vector, userId, topK);

    return results;
  }
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
