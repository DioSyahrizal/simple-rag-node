import type { Request } from "express";
import type { GenerateRequest } from "../models/types";

export function parseCreateRequest(req: Request): GenerateRequest {
  const body = req.body as Record<string, unknown>;

  const userId = requirePositiveInt(body.userId, "userId");
  const topic = requireNonEmptyString(body.topic, "topic");
  const tone = requireNonEmptyString(body.tone, "tone");
  const targetAudience = requireNonEmptyString(
    body.targetAudience,
    "targetAudience"
  );
  const instructions = requireNonEmptyString(body.instructions, "instructions");
  const keywords = requireStringArray(body.keywords, "keywords");
  const topK = body.topK === undefined ? 5 : requirePositiveInt(body.topK, "topK");

  return {
    userId,
    topic,
    keywords,
    tone,
    targetAudience,
    instructions,
    topK,
  };
}

export function parseRagRequest(req: Request): {
  userId: number;
  relatedTopic: string;
  topK: number;
} {
  const body = req.body as Record<string, unknown>;
  const userId = requirePositiveInt(body.userId, "userId");
  const relatedTopic = requireNonEmptyString(body.relatedTopic, "relatedTopic");
  const topK = body.topK === undefined ? 3 : requirePositiveInt(body.topK, "topK");

  return {
    userId,
    relatedTopic,
    topK,
  };
}

function requirePositiveInt(value: unknown, field: string): number {
  if (!Number.isInteger(value) || Number(value) <= 0) {
    throw new Error(`${field} must be a positive integer`);
  }
  return Number(value);
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} must be a non-empty string`);
  }
  return value.trim();
}

function requireStringArray(value: unknown, field: string): string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((item) => typeof item !== "string" || !item.trim())
  ) {
    throw new Error(`${field} must be a non-empty string array`);
  }
  return value.map((item) => item.trim());
}
