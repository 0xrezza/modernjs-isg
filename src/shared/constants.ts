export const DEFAULT_TTL = 60 * 60 * 24; // 24 hours
export const DEFAULT_MAX_SIZE = 1000; // entries
export const CLEANUP_INTERVAL = 60 * 1000; // 1 minute
export const DEFAULT_RETENTION_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

export const REVALIDATION_HEADER = "X-Cache-Revalidation-Secret";
export const CACHE_KEY_PREFIX = "modernjs:cache:";
export const TAG_PREFIX = "tag:";
export const PATH_PREFIX = "path:";

export const REVALIDATION_EVENTS = {
  TAG_REVALIDATED: "cache:tag:revalidated",
  PATH_REVALIDATED: "cache:path:revalidated",
  CACHE_CLEARED: "cache:cleared",
  ENTRY_EXPIRED: "cache:entry:expired",
} as const;
