CREATE TABLE public.widget_feeds (
  user_id uuid NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  sections jsonb NOT NULL DEFAULT '{"tasks":true,"schedule":true,"habits":true,"goals":true}'::jsonb,
  headline text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.widget_feeds TO authenticated;
GRANT ALL ON public.widget_feeds TO service_role;

ALTER TABLE public.widget_feeds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own widget feed"
ON public.widget_feeds FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);