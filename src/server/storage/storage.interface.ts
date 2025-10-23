import { CacheEntry, CacheTag, CachePath, CacheMetrics } from "../../shared/types";

export interface IRevalidationStorage {
  set(key: string, value: CacheEntry): Promise<void>;
  get(key: string): Promise<CacheEntry | null>;
  has(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
  getByTag(tag: string): Promise<CacheEntry[]>;
  getByPath(path: string): Promise<CacheEntry[]>;
  getMetrics(): Promise<CacheMetrics>;
  getAllTags(): Promise<CacheTag[]>;
  getAllPaths(): Promise<CachePath[]>;
  cleanup(): Promise<number>;
  close?(): Promise<void>;
}
