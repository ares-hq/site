CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('idea','bug','feedback')),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 8 AND 2000),
  received_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_received_idx ON feedback (received_ms);
