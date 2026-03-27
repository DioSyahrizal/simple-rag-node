// src/index.ts
import "dotenv/config";
import express from "express";
import { Pool } from "pg";
import Anthropic from "@anthropic-ai/sdk";

import { EmbeddingService } from "./embeddings/embeddings";
import { Repository } from "./repository/repository";
import { Indexer } from "./rag/indexer";
import { Pipeline } from "./rag/pipeline";
import { ContentService } from "./service/content";
import { createRoute } from "./routes/create";
import { ragRoute } from "./routes/rag";

async function main() {
  const dbUrl = requireEnv("DATABASE_URL");
  const openaiKey = requireEnv("OPENAI_API_KEY");
  const anthropicKey = requireEnv("ANTHROPIC_API_KEY");
  const port = Number(process.env.PORT ?? "3000");

  const pool = new Pool({ connectionString: dbUrl });
  const client = await pool.connect();
  console.log("[db] connected to PostgreSQL");
  client.release();

  const repo = new Repository(pool);
  const embedSvc = new EmbeddingService(openaiKey);
  const claude = new Anthropic({ apiKey: anthropicKey });

  const pipeline = new Pipeline(repo, embedSvc, claude);
  const indexer = new Indexer(repo, embedSvc);
  const svc = new ContentService(repo, pipeline, indexer, embedSvc);
  const app = express();

  app.use(express.json());
  app.post("/create", createRoute(svc));
  app.post("/rag", ragRoute(svc));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  const server = app.listen(port, () => {
    console.log(`[api] listening on http://localhost:${port}`);
    console.log(`[api] POST /create`);
    console.log(`[api] POST /rag`);
    console.log(
      `[api] /create body: {"userId":1,"topic":"How to write better email subject lines","keywords":["email marketing"],"tone":"professional","targetAudience":"B2B SaaS marketers","instructions":"Use practical examples","topK":5}`
    );
    console.log(
      `[api] /rag body: {"userId":1,"relatedTopic":"email marketing best practices","topK":3}`
    );
  });

  process.on("SIGINT", async () => {
    console.log("\n[api] shutting down...");
    server.close();
    await pool.end();
    process.exit(0);
  });
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    console.error(`[env] missing required environment variable: ${key}`);
    process.exit(1);
  }
  return value;
}

main().catch((err) => {
  console.error("[fatal]", err);
  process.exit(1);
});
