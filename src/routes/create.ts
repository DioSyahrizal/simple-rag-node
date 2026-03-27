import type { RequestHandler } from "express";
import type { ContentService } from "../service/content";
import { parseCreateRequest } from "./request";
import { formatRelated } from "./response";

export function createRoute(svc: ContentService): RequestHandler {
  return async (req, res) => {
    try {
      const payload = parseCreateRequest(req);
      const { content, result } = await svc.createAndGenerate(payload);

      res.status(200).json({
        contentId: content.id,
        topic: payload.topic,
        title: result.title,
        summary: result.summary,
        wordCount: result.wordCount,
        keywords: result.keywords,
        usedContextCount: result.usedContext.length,
        usedContext: formatRelated(result.usedContext),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unexpected server error";
      res.status(400).json({ error: message });
    }
  };
}
