import { CacheEntry, RevalidationRequest } from './types';

export function generateCacheKey(
  namespace: string,
  identifier: string,
): string {
  return `cache:${namespace}:${identifier}`;
}

export function generateTagKey(tag: string): string {
  return `tag:${tag}`;
}

export function generatePathKey(path: string): string {
  return `path:${path}`;
}

export function normalizeTag(tag: string): string {
  return tag.toLowerCase().trim();
}

export function normalizePath(path: string): string {
  return path.toLowerCase().startsWith('/')
    ? path.toLowerCase()
    : `/${path.toLowerCase()}`;
}

export function validateSecretKey(
  provided: string | undefined,
  expected: string | undefined,
): boolean {
  if (!expected) return true;
  return provided === expected;
}

export function calculateCacheSize(entry: CacheEntry): number {
  return JSON.stringify(entry).length;
}

export function matchPathPattern(pattern: string, pathname: string): boolean {
  // Convert path pattern to regex (supports * wildcard)
  const regexPattern = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  
  const regex = new RegExp(`^${regexPattern}$`);
  return regex.test(pathname);
}

export function isExpired(entry: CacheEntry): boolean {
  if (!entry.ttl) return false;
  return Date.now() - entry.updatedAt > entry.ttl;
}

export function sanitizeMetadata(metadata: any): Record<string, any> {
  const sanitized: Record<string, any> = {};
  const allowedKeys = [
    'userId',
    'sessionId',
    'source',
    'reason',
    'version',
  ];

  for (const key of allowedKeys) {
    if (key in metadata) {
      sanitized[key] = metadata[key];
    }
  }

  return sanitized;
}
