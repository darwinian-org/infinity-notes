export interface Env {
  NOTES_BUCKET: R2Bucket
  R2_PREFIX?: string
  ACTIVE_RELEASE_POINTER_KEY?: string
  RELEASES_ROOT?: string
  RELEASE_PUBLISH_TOKEN?: string
  WORKER_BUILD_SHA?: string
  WORKER_BUILD_ID?: string
  ALLOWED_ORIGINS?: string
  CHAT_API_BASE_URL?: string
  CHAT_API_KEY?: string
  CHAT_MODEL?: string
  CHAT_RATE_LIMITER?: RateLimit
}
