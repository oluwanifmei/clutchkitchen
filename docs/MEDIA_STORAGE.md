# Clutch Kitchen media operations

New uploads use three private Supabase Storage buckets. Bundled menu photographs and historical external image URLs stay where they are. The connected database had no existing binary rows at cutover. The migration refuses to drop the old columns if either table contains files. Never remove this guard to migrate an occupied project.

| Content | Bucket | Read path |
| --- | --- | --- |
| Uploaded dishes | ck-menu | Menu image API for non-order files |
| Story photos and clips | ck-stories | Story API while the product is available |
| Transfer screenshots | ck-receipts | Admin proof API after owner authentication |

The limit is 4 MiB per file. Images can be JPEG, WebP or PNG. Stories also accept WebM and MP4 with a browser-compatible codec. Photo and video bytes pass through Express. Range responses use a complete upstream download, so monitor egress. The database stores identifiers, types, captions and associations. External receipt URLs, if submitted instead of screenshots, remain links.

## Deployment

Apply private_media_buckets, deploy the kitchen-media function in backend/supabase/functions and apply media_object_references during an upload maintenance window. Deploy the matching backend before resuming uploads. Use the same Supabase project for DATABASE_URL and SUPABASE_URL. Keep backend/supabase/config.toml with the function when deploying. The gateway uses a generated backend-only credential from ck_media_access in place of user JWT authentication. It only accepts the three bucket names and UUID-shaped keys. Never print the token, put it in frontend configuration or include it in database exports shared with others. The function uses the hosted platform's server credentials. There is no additional provider account to create.

Run npm run db:check --prefix backend and npm run build:frontend from the repo. The upload-qa.js and stories-qa.js scripts require a sandbox project with an available menu, Edge and Playwright. They write real temporary Storage files and roll back database fixtures. Only run them on a test project. Verify cleanup after interruption.

## Retention

Removing a story or replacing a receipt queues its old file in ck_media_cleanup. The running backend checks this queue every five minutes and retries failed removals. Payment receipts remain private until replaced or the parent record is deleted. Menu uploads can be shared, so old food photos are retained. Review unused menu files manually, including uploads abandoned before saving a product. If a database connection drops with an uncertain commit, verify references before removing any leftover files. Independently back up storage objects and database metadata. Restoring database rows alone cannot recover the media.
