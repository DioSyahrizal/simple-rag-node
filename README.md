# content-rag (TypeScript)

RAG pipeline for an AI content writer — TypeScript port of the Go version.

## Stack

| Layer | Technology |
|---|---|
| Language | TypeScript + Node.js 22 |
| Database | PostgreSQL 16 + pgvector |
| Embeddings | OpenAI `text-embedding-3-small` |
| Generation | Anthropic Claude |
| Dev runtime | `tsx watch` (hot-reload, no compile step) |

## Project structure

```
src/
├── models/
│   └── types.ts          # All TypeScript interfaces (User, Content, AIWriter…)
├── embeddings/
│   └── embeddings.ts     # OpenAI embedding client + text builders
├── repository/
│   └── repository.ts     # All Postgres queries including pgvector search
├── rag/
│   ├── pipeline.ts       # Retrieve → augment prompt → generate with Claude
│   └── indexer.ts        # Embed and store vectors for new records
├── service/
│   └── content.ts        # App service: createAndGenerate + findRelatedContent
└── index.ts              # Entrypoint: wires deps + runs demo
```

## Quickstart (Docker — recommended)

```bash
# 1. Clone and enter the project
cd content-rag-ts

# 2. Set your API keys
cp .env.example .env
# Edit .env: add your OPENAI_API_KEY and ANTHROPIC_API_KEY

# 3. Start everything (Postgres + app with hot-reload)
docker compose up
```

That's it. Docker Compose will:
- Start PostgreSQL 16 with pgvector
- Auto-run `schema.sql` on first boot (creates tables + indexes + demo user)
- Start the app in dev mode with `tsx watch` — edit any file in `src/` and it reloads instantly

## Quickstart (local, no Docker)

```bash
# Requires: Node 22+, PostgreSQL 16 with pgvector installed

cp .env.example .env
# Edit .env with your DATABASE_URL and API keys

npm install
psql $DATABASE_URL -f schema.sql
npm run dev
```

## How the RAG pipeline works

```
1. User submits topic request
        │
        ▼
2. Embed topic text ──── OpenAI text-embedding-3-small → number[1536]
        │
        ▼
3. Vector search ──────── pgvector HNSW cosine similarity
        │   ├── top-5 similar past articles  (content table)
        │   └── top-3 similar past topics    (ai_writer table)
        │
        ▼
4. Build augmented prompt ── injects retrieved articles as context
        │
        ▼
5. Generate with Claude ─── returns structured JSON article
        │
        ▼
6. Save content + embed ─── stored in DB, immediately retrievable
```

## Key design decisions

### Why pgvector over Pinecone?
You already have Postgres. pgvector keeps vector data in the same ACID
transaction as your relational data. No sync lag. No extra infra. For
under ~1M articles it's faster and simpler than a dedicated vector DB.

### Why OpenAI for embeddings + Claude for generation?
Claude doesn't expose an embedding API. OpenAI's `text-embedding-3-small`
costs $0.02/1M tokens and produces high-quality 1536-dim vectors. You can
swap to a local model (e.g. `nomic-embed-text` via Ollama) by replacing
`EmbeddingService` — everything else stays the same.

### Why tsx in development?
`tsx` runs TypeScript directly without a compile step. Combined with
`tsx watch`, you get Python-like dev speed with full TypeScript type safety.
The `Dockerfile` uses a proper `tsc` build for production.

## Switching to production

```bash
# Build and run the production image
docker build --target production -t content-rag .
docker run --env-file .env content-rag
```

## Extending

- **HTTP API**: wrap `ContentService` methods in Express/Fastify handlers
- **Streaming**: use `claude.messages.stream()` and pipe chunks via SSE
- **Re-ranking**: after pgvector retrieval, pass top-20 to Cohere Rerank, take top-5
- **Local embeddings**: swap `EmbeddingService` for an Ollama client
- **MCP server**: expose `findRelatedContent` and `createAndGenerate` as MCP tools
