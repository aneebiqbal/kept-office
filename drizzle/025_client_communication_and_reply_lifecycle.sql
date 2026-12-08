-- Client communication profile + reply draft lifecycle.
-- Additive and safe: existing clients get safe defaults; existing drafts keep
-- version 1 and remain current.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS communication_tone text NOT NULL DEFAULT 'professional';--> statement-breakpoint
ALTER TABLE clients ADD COLUMN IF NOT EXISTS preferred_detail text NOT NULL DEFAULT 'balanced';--> statement-breakpoint
ALTER TABLE clients ADD COLUMN IF NOT EXISTS preferred_language text NOT NULL DEFAULT 'en';--> statement-breakpoint
ALTER TABLE clients ADD COLUMN IF NOT EXISTS terminology_notes text;--> statement-breakpoint
ALTER TABLE clients ADD COLUMN IF NOT EXISTS communication_notes text;--> statement-breakpoint
ALTER TABLE client_messages ADD COLUMN IF NOT EXISTS inbound_message_id uuid;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS client_messages_inbound_idx ON client_messages(inbound_message_id);--> statement-breakpoint
ALTER TABLE reply_drafts ADD COLUMN IF NOT EXISTS instructions text;--> statement-breakpoint
ALTER TABLE reply_drafts ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;--> statement-breakpoint
ALTER TABLE reply_drafts ADD COLUMN IF NOT EXISTS superseded_at timestamptz;--> statement-breakpoint
ALTER TABLE reply_drafts ADD COLUMN IF NOT EXISTS sent_message_id uuid;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS reply_drafts_current_idx ON reply_drafts(inbound_message_id, superseded_at);
