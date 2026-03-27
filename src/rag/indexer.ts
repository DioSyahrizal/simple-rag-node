// src/rag/indexer.ts
import type { Content, AIWriter } from "../models/types";
import {
  EmbeddingService,
  buildContentText,
  buildTopicText,
} from "../embeddings/embeddings";
import type { Repository } from "../repository/repository";

/**
 * Indexer handles embedding new content/topics and storing their vectors.
 * Call these right after saving a record to the DB.
 */
export class Indexer {
  constructor(
    private readonly repo: Repository,
    private readonly embedSvc: EmbeddingService
  ) {}

  /**
   * Embeds a saved content record and stores the vector.
   * Call this right after saveContent().
   */
  async indexContent(content: Content): Promise<void> {
    const text = buildContentText(content.title, content.summary, content.body);
    const vector = await this.embedSvc.embed(text);
    await this.repo.setContentEmbedding(content.id, vector);
    console.log(
      `[indexer] indexed content id=${content.id} "${content.title}"`
    );
  }

  /**
   * Embeds an ai_writer topic and stores the vector.
   * Call this right after createTopic().
   */
  async indexTopic(topic: AIWriter): Promise<void> {
    const text = buildTopicText(
      topic.topic,
      topic.keywords,
      topic.targetAudience
    );
    const vector = await this.embedSvc.embed(text);
    await this.repo.setTopicEmbedding(topic.id, vector);
    console.log(`[indexer] indexed topic id=${topic.id} "${topic.topic}"`);
  }

  /**
   * Re-embeds all content for a user.
   * Useful when switching embedding models.
   */
  async reindexAllContent(userId: number): Promise<void> {
    const contents = await this.repo.getAllContent(userId);
    console.log(
      `[indexer] reindexing ${contents.length} articles for user ${userId}`
    );

    for (const content of contents) {
      try {
        await this.indexContent(content);
      } catch (err) {
        // Log but continue — partial failure is acceptable
        console.error(
          `[indexer] failed to reindex content id=${content.id}:`,
          err
        );
      }
    }
  }
}
