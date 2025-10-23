import type { CacheEntry } from "../src/shared/types";

export const createTestEntry = (
  key: string,
  value: any = { test: "data" },
  tags: string[] = [],
  paths: string[] = [],
  ttl?: number
): CacheEntry => ({
  key,
  value,
  tags,
  paths,
  ttl,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

export const createExpiredEntry = (
  key: string,
  expirationOffset = -1000 // 1 second ago
): CacheEntry => ({
  key,
  value: { test: "expired" },
  tags: ["expired"],
  paths: ["/expired"],
  ttl: 1,
  createdAt: Date.now() + expirationOffset - 2000,
  updatedAt: Date.now() + expirationOffset - 2000,
});

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
