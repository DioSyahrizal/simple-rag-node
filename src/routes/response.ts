import type { SimilarContent } from "../models/types";

export function formatRelated(related: SimilarContent[]) {
  return related.map((item) => ({
    id: item.id,
    title: item.title,
    summary: item.summary,
    score: Number(item.score.toFixed(4)),
    keywords: item.keywords,
  }));
}
