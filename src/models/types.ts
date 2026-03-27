// src/models/types.ts

export interface User {
  id: number;
  name: string;
  email: string;
  createdAt: Date;
}

/** A topic request submitted by a user to the AI writer */
export interface AIWriter {
  id: number;
  userId: number;
  topic: string;
  keywords: string[];
  tone: string;
  targetAudience: string;
  instructions: string;
  status: "pending" | "in_progress" | "done";
  createdAt: Date;
}

/** A generated article stored in the content table */
export interface Content {
  id: number;
  aiWriterId: number;
  userId: number;
  title: string;
  body: string;
  summary: string;
  keywords: string[];
  wordCount: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** A content record returned from a vector similarity search */
export interface SimilarContent extends Content {
  /** Cosine similarity score — 0 to 1, higher = more similar */
  score: number;
}

/** A topic record returned from a vector similarity search */
export interface SimilarTopic extends AIWriter {
  score: number;
}

/** Input to the RAG pipeline */
export interface GenerateRequest {
  userId: number;
  topic: string;
  keywords: string[];
  tone: string;
  targetAudience: string;
  instructions: string;
  /** How many similar past articles to retrieve (default: 5) */
  topK?: number;
}

/** Output from the RAG pipeline */
export interface GenerateResult {
  title: string;
  body: string;
  summary: string;
  keywords: string[];
  wordCount: number;
  /** The retrieved articles that were injected as context */
  usedContext: SimilarContent[];
}

/** The shape Claude returns as JSON inside the generation step */
export interface GeneratedArticle {
  title: string;
  body: string;
  summary: string;
  keywords: string[];
  word_count: number;
}
