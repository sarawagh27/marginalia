-- Reference parameterized SQL queries used by Vercel Serverless Functions (api/passages/)

-- name: CreateSharedPassage
INSERT INTO shared_passages (
  id, book_id, book_title, author, chapter_index, chapter_title,
  paragraph_id, quote, note, cover, theme
) VALUES (
  $1, $2, $3, $4, $5, $6,
  $7, $8, $9, $10, $11
)
RETURNING id, book_id, book_title, author, chapter_index, chapter_title,
          paragraph_id, quote, note, cover, theme, views, created_at;

-- name: GetSharedPassageAndIncrementViews
UPDATE shared_passages
SET views = views + 1
WHERE id = $1
RETURNING id, book_id, book_title, author, chapter_index, chapter_title,
          paragraph_id, quote, note, cover, theme, views, created_at;

-- name: ListRecentPassagesByBook
SELECT id, book_id, book_title, author, chapter_index, chapter_title,
       paragraph_id, quote, note, cover, theme, views, created_at
FROM shared_passages
WHERE book_id = $1
ORDER BY created_at DESC
LIMIT $2;

-- name: CheckAndIncrementRateLimit
INSERT INTO passage_rate_limits (bucket_key, hits, window_start)
VALUES ($1, 1, NOW())
ON CONFLICT (bucket_key) DO UPDATE
SET hits = CASE
      WHEN passage_rate_limits.window_start < NOW() - INTERVAL '1 minute' THEN 1
      ELSE passage_rate_limits.hits + 1
    END,
    window_start = CASE
      WHEN passage_rate_limits.window_start < NOW() - INTERVAL '1 minute' THEN NOW()
      ELSE passage_rate_limits.window_start
    END
RETURNING hits;
