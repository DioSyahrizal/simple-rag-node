import type { RequestHandler } from "express";
import type { ContentService } from "../service/content";
import { parseRagRequest } from "./request";
import { formatRelated } from "./response";

export function ragRoute(svc: ContentService): RequestHandler {
  return async (req, res) => {
    try {
      const payload = parseRagRequest(req);
      const related = await svc.findRelatedContent(
        payload.userId,
        payload.relatedTopic,
        payload.topK
      );

      res.status(200).json({
        query: payload.relatedTopic,
        count: related.length,
        results: formatRelated(related),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unexpected server error";
      res.status(400).json({ error: message });
    }
  };
}
