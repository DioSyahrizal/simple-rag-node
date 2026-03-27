-- schema.sql
-- Enable pgvector extension (run once)
CREATE EXTENSION IF NOT EXISTS vector;

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    email       TEXT UNIQUE NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- AI Writer table (topics, tone, instructions per user)
CREATE TABLE IF NOT EXISTS ai_writer (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER REFERENCES users(id) ON DELETE CASCADE,
    topic           TEXT NOT NULL,
    keywords        TEXT[],
    tone            TEXT DEFAULT 'professional',
    target_audience TEXT,
    instructions    TEXT,
    status          TEXT DEFAULT 'pending',
    embedding       VECTOR(1536),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Content table (generated articles)
CREATE TABLE IF NOT EXISTS content (
    id              SERIAL PRIMARY KEY,
    ai_writer_id    INTEGER REFERENCES ai_writer(id) ON DELETE SET NULL,
    user_id         INTEGER REFERENCES users(id) ON DELETE CASCADE,
    title           TEXT NOT NULL,
    body            TEXT NOT NULL,
    summary         TEXT,
    keywords        TEXT[],
    word_count      INTEGER,
    embedding       VECTOR(1536),
    published       BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- HNSW index for fast ANN search on content
CREATE INDEX IF NOT EXISTS content_embedding_idx
    ON content USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- HNSW index on ai_writer topics
CREATE INDEX IF NOT EXISTS ai_writer_embedding_idx
    ON ai_writer USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- Seed a demo user so the app has something to work with
INSERT INTO users (name, email)
VALUES ('Demo User', 'demo@example.com')
ON CONFLICT (email) DO NOTHING;
