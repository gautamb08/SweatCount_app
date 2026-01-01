-- Add needed columns to user_settings (safe, idempotent)
ALTER TABLE IF EXISTS user_settings
ADD COLUMN IF NOT EXISTS current_streak integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_streak_date date;

-- Create user_progress table for calendar history (one row per user+date)
CREATE TABLE IF NOT EXISTS user_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  date date NOT NULL,
  status text NOT NULL CHECK (status IN ('completed','missed')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id, date)
);
