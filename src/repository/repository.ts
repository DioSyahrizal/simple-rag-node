// src/repository/repository.ts
import { Pool } from "pg";
import { toSql } from "pgvector/pg";
import type {
  AIWriter,
  Content,
  SimilarContent,
  SimilarTopic,
} from "../models/types";

export class Repository {
  constructor(private readonly db: Pool) {}

  // ─── AI Writer ────────────────────────────────────────────────────────────

  /** Insert a new topic request and return its generated ID */
  async createTopic(
    topic: Omit<AIWriter, "id" | "createdAt">
  ): Promise<number> {
    const { rows } = await this.db.query<{ id: number }>(
      `INSERT INTO ai_writer
         (user_id, topic, keywords, tone, target_audience, instructions, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        topic.userId,
        topic.topic,
        topic.keywords,
        topic.tone,
        topic.targetAudience,
        topic.instructions,
        topic.status,
      ]
    );
    return rows[0].id;
  }

  /** Store the embedding vector for an ai_writer row */
  async setTopicEmbedding(id: number, vector: number[]): Promise<void> {
    await this.db.query(
      `UPDATE ai_writer SET embedding = $1 WHERE id = $2`,
      [toSql(vector), id]
    );
  }

  /**
   * Find the top-K topics most semantically similar to the query vector.
   * Excludes the given topic ID to avoid self-matches.
   */
  async findSimilarTopics(
    vector: number[],
    excludeId: number,
    topK: number
  ): Promise<SimilarTopic[]> {
    const { rows } = await this.db.query(
      `SELECT id, user_id, topic, keywords, tone, target_audience,
              instructions, status, created_at,
              1 - (embedding <=> $1) AS score
       FROM   ai_writer
       WHERE  embedding IS NOT NULL
         AND  id != $2
       ORDER  BY embedding <=> $1
       LIMIT  $3`,
      [toSql(vector), excludeId, topK]
    );
    return rows.map(mapTopic);
  }

  // ─── Content ──────────────────────────────────────────────────────────────

  /** Insert a generated article and return its ID */
  async saveContent(
    content: Omit<Content, "id" | "createdAt" | "updatedAt">
  ): Promise<number> {
    const { rows } = await this.db.query<{ id: number }>(
      `INSERT INTO content
         (ai_writer_id, user_id, title, body, summary, keywords, word_count, published)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        content.aiWriterId,
        content.userId,
        content.title,
        content.body,
        content.summary,
        content.keywords,
        content.wordCount,
        content.published,
      ]
    );
    return rows[0].id;
  }

  /** Store the embedding vector for a content row */
  async setContentEmbedding(id: number, vector: number[]): Promise<void> {
    await this.db.query(
      `UPDATE content SET embedding = $1 WHERE id = $2`,
      [toSql(vector), id]
    );
  }

  /**
   * Find the top-K articles most semantically similar to the query vector
   * scoped to a specific user (keeps brand voice per-user).
   */
  async findSimilarContent(
    vector: number[],
    userId: number,
    topK: number
  ): Promise<SimilarContent[]> {
    const { rows } = await this.db.query(
      `SELECT id, ai_writer_id, user_id, title, body, summary, keywords,
              word_count, published, created_at, updated_at,
              1 - (embedding <=> $1) AS score
       FROM   content
       WHERE  embedding IS NOT NULL
         AND  user_id = $2
       ORDER  BY embedding <=> $1
       LIMIT  $3`,
      [toSql(vector), userId, topK]
    );
    return rows.map(mapContent);
  }

  /** Fetch all content for a user (used for batch re-indexing) */
  async getAllContent(userId: number): Promise<Content[]> {
    const { rows } = await this.db.query(
      `SELECT id, ai_writer_id, user_id, title, body, summary, keywords,
              word_count, published, created_at, updated_at
       FROM   content
       WHERE  user_id = $1
       ORDER  BY created_at DESC`,
      [userId]
    );
    return rows.map(mapContentBase);
  }
}

// ─── Row mappers (snake_case DB → camelCase TS) ───────────────────────────────

function mapContentBase(row: Record<string, unknown>): Content {
  return {
    id: row.id as number,
    aiWriterId: row.ai_writer_id as number,
    userId: row.user_id as number,
    title: row.title as string,
    body: row.body as string,
    summary: row.summary as string,
    keywords: row.keywords as string[],
    wordCount: row.word_count as number,
    published: row.published as boolean,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

function mapContent(row: Record<string, unknown>): SimilarContent {
  return { ...mapContentBase(row), score: parseFloat(row.score as string) };
}

function mapTopic(row: Record<string, unknown>): SimilarTopic {
  return {
    id: row.id as number,
    userId: row.user_id as number,
    topic: row.topic as string,
    keywords: row.keywords as string[],
    tone: row.tone as string,
    targetAudience: row.target_audience as string,
    instructions: row.instructions as string,
    status: row.status as AIWriter["status"],
    createdAt: new Date(row.created_at as string),
    score: parseFloat(row.score as string),
  };
}
