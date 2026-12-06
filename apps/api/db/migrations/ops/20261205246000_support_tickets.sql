-- Up Migration
CREATE TABLE ops.support_tickets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  language text NOT NULL CHECK (language IN ('ar-TN', 'fr', 'en')),
  screen text,
  order_id uuid,
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 120),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'REPLIED', 'CLOSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX support_tickets_user_idx ON ops.support_tickets (user_id, created_at DESC);
CREATE INDEX support_tickets_status_idx ON ops.support_tickets (status, created_at);

CREATE TABLE ops.support_messages (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES ops.support_tickets (id) ON DELETE CASCADE,
  author_type text NOT NULL CHECK (author_type IN ('USER', 'OPS')),
  author_id uuid,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX support_messages_ticket_idx ON ops.support_messages (ticket_id, created_at);

-- Down Migration
DROP INDEX IF EXISTS ops.support_messages_ticket_idx;
DROP TABLE IF EXISTS ops.support_messages;
DROP INDEX IF EXISTS ops.support_tickets_status_idx;
DROP INDEX IF EXISTS ops.support_tickets_user_idx;
DROP TABLE IF EXISTS ops.support_tickets;
