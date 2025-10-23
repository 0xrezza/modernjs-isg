import fs from "fs/promises";
import path from "path";
import {
  CacheEntry,
  CacheTag,
  CachePath,
  CacheMetrics,
  RetentionPolicy,
} from "../../shared/types";
import { isExpired, normalizeTag, normalizePath } from "../../shared/utils";
import { DEFAULT_TTL, DEFAULT_MAX_SIZE, CLEANUP_INTERVAL } from "../../shared/constants";
import { IRevalidationStorage } from "./storage.interface";

export class FileStorage implements IRevalidationStorage {
  private basePath: string;
  private indexPath: string;
  private tagsPath: string;
  private pathsPath: string;
  private metricsPath: string;
  private cleanupTimer?: NodeJS.Timeout;
  private metrics = {
    hits: 0,
    misses: 0,
    revalidations: 0,
  };

  constructor(
    private config: {
      storagePath?: string;
      retentionPolicy?: RetentionPolicy;
    } = {}
  ) {
    this.basePath = config.storagePath || path.join(process.cwd(), ".cache");
    this.indexPath = path.join(this.basePath, "index.json");
    this.tagsPath = path.join(this.basePath, "tags.json");
    this.pathsPath = path.join(this.basePath, "paths.json");
    this.metricsPath = path.join(this.basePath, "metrics.json");
    this.initializeStorage();
    this.startCleanupRoutine();
  }

  private async initializeStorage(): Promise<void> {
    await fs.mkdir(this.basePath, { recursive: true });
    await this.ensureFile(this.indexPath, "{}");
    await this.ensureFile(this.tagsPath, "{}");
    await this.ensureFile(this.pathsPath, "{}");
    await this.ensureFile(this.metricsPath, JSON.stringify(this.metrics));
  }

  private async ensureFile(filePath: string, defaultContent: string): Promise<void> {
    try {
      await fs.access(filePath);
    } catch {
      await fs.writeFile(filePath, defaultContent);
    }
  }

  async set(key: string, value: CacheEntry): Promise<void> {
    const index = await this.readIndex();
    const tags = await this.readTags();
    const paths = await this.readPaths();

    // Check size limits
    if (
      Object.keys(index).length >=
      (this.config.retentionPolicy?.maxEntries ?? DEFAULT_MAX_SIZE)
    ) {
      await this.evictLRU(index);
    }

    // Update cache
    index[key] = value;

    // Index by tags
    for (const tag of value.tags) {
      const normalized = normalizeTag(tag);
      if (!tags[normalized]) {
        tags[normalized] = new Set();
      }
      tags[normalized].add(key);
    }

    // Index by paths
    for (const path of value.paths) {
      const normalized = normalizePath(path);
      if (!paths[normalized]) {
        paths[normalized] = new Set();
      }
      paths[normalized].add(key);
    }

    await Promise.all([
      this.writeIndex(index),
      this.writeTags(tags),
      this.writePaths(paths),
    ]);
  }

  async get(key: string): Promise<CacheEntry | null> {
    const index = await this.readIndex();
    const entry = index[key];

    if (!entry) {
      this.metrics.misses++;
      await this.writeMetrics();
      return null;
    }

    if (isExpired(entry)) {
      delete index[key];
      await this.removeFromIndexes(key);
      await this.writeIndex(index);
      this.metrics.misses++;
      await this.writeMetrics();
      return null;
    }

    this.metrics.hits++;
    await this.writeMetrics();
    return entry;
  }

  async has(key: string): Promise<boolean> {
    const index = await this.readIndex();
    return !!index[key] && !isExpired(index[key]);
  }

  async delete(key: string): Promise<void> {
    const index = await this.readIndex();
    delete index[key];
    await this.removeFromIndexes(key);
    await this.writeIndex(index);
  }

  async clear(): Promise<void> {
    await Promise.all([this.writeIndex({}), this.writeTags({}), this.writePaths({})]);
    this.metrics = { hits: 0, misses: 0, revalidations: 0 };
    await this.writeMetrics();
  }

  async getByTag(tag: string): Promise<CacheEntry[]> {
    const normalized = normalizeTag(tag);
    const tags = await this.readTags();
    const index = await this.readIndex();
    const keys = tags[normalized] || new Set();
    const entries: CacheEntry[] = [];

    for (const key of keys) {
      const entry = index[key];
      if (entry && !isExpired(entry)) {
        entries.push(entry);
      }
    }

    return entries;
  }

  async getByPath(path: string): Promise<CacheEntry[]> {
    const normalized = normalizePath(path);
    const paths = await this.readPaths();
    const index = await this.readIndex();
    const keys = paths[normalized] || new Set();
    const entries: CacheEntry[] = [];

    for (const key of keys) {
      const entry = index[key];
      if (entry && !isExpired(entry)) {
        entries.push(entry);
      }
    }

    return entries;
  }

  async getAllTags(): Promise<CacheTag[]> {
    const tags = await this.readTags();
    return Object.keys(tags)
      .filter((name) => tags[name].size > 0)
      .map((name) => ({
        name,
        createdAt: Date.now(),
      }));
  }

  async getAllPaths(): Promise<CachePath[]> {
    const paths = await this.readPaths();
    return Object.keys(paths)
      .filter((path) => paths[path].size > 0)
      .map((path) => ({
        path,
        createdAt: Date.now(),
      }));
  }

  async getMetrics(): Promise<CacheMetrics> {
    const index = await this.readIndex();
    return {
      ...this.metrics,
      totalEntries: Object.keys(index).length,
      totalSize: await this.calculateTotalSize(),
      lastRevalidation: Date.now(),
    };
  }

  async cleanup(): Promise<number> {
    const index = await this.readIndex();
    let cleaned = 0;

    for (const [key, entry] of Object.entries(index)) {
      if (isExpired(entry)) {
        delete index[key];
        await this.removeFromIndexes(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      await this.writeIndex(index);
    }

    return cleaned;
  }

  private async evictLRU(index: Record<string, CacheEntry>): Promise<void> {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, entry] of Object.entries(index)) {
      if (entry.updatedAt < oldestTime) {
        oldestTime = entry.updatedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      delete index[oldestKey];
      await this.removeFromIndexes(oldestKey);
      await this.writeIndex(index);
    }
  }

  private async removeFromIndexes(key: string): Promise<void> {
    const index = await this.readIndex();
    const entry = index[key];
    if (!entry) return;

    const [tags, paths] = await Promise.all([this.readTags(), this.readPaths()]);

    for (const tag of entry.tags) {
      const normalized = normalizeTag(tag);
      tags[normalized]?.delete(key);
    }

    for (const path of entry.paths) {
      const normalized = normalizePath(path);
      paths[normalized]?.delete(key);
    }

    await Promise.all([this.writeTags(tags), this.writePaths(paths)]);
  }

  private async calculateTotalSize(): Promise<number> {
    const index = await this.readIndex();
    return Buffer.byteLength(JSON.stringify(index));
  }

  private async readIndex(): Promise<Record<string, CacheEntry>> {
    const content = await fs.readFile(this.indexPath, "utf-8");
    return JSON.parse(content);
  }

  private async writeIndex(index: Record<string, CacheEntry>): Promise<void> {
    await fs.writeFile(this.indexPath, JSON.stringify(index, null, 2));
  }

  private async readTags(): Promise<Record<string, Set<string>>> {
    const content = await fs.readFile(this.tagsPath, "utf-8");
    const raw = JSON.parse(content);
    // Convert array back to Set
    const tags: Record<string, Set<string>> = {};
    for (const [key, value] of Object.entries(raw)) {
      tags[key] = new Set(value as string[]);
    }
    return tags;
  }

  private async writeTags(tags: Record<string, Set<string>>): Promise<void> {
    // Convert Set to array for JSON serialization
    const serializable = Object.fromEntries(
      Object.entries(tags).map(([key, value]) => [key, Array.from(value)])
    );
    await fs.writeFile(this.tagsPath, JSON.stringify(serializable, null, 2));
  }

  private async readPaths(): Promise<Record<string, Set<string>>> {
    const content = await fs.readFile(this.pathsPath, "utf-8");
    const raw = JSON.parse(content);
    // Convert array back to Set
    const paths: Record<string, Set<string>> = {};
    for (const [key, value] of Object.entries(raw)) {
      paths[key] = new Set(value as string[]);
    }
    return paths;
  }

  private async writePaths(paths: Record<string, Set<string>>): Promise<void> {
    // Convert Set to array for JSON serialization
    const serializable = Object.fromEntries(
      Object.entries(paths).map(([key, value]) => [key, Array.from(value)])
    );
    await fs.writeFile(this.pathsPath, JSON.stringify(serializable, null, 2));
  }

  private async writeMetrics(): Promise<void> {
    await fs.writeFile(this.metricsPath, JSON.stringify(this.metrics, null, 2));
  }

  private startCleanupRoutine(): void {
    const interval = this.config.retentionPolicy?.cleanupInterval ?? CLEANUP_INTERVAL;
    this.cleanupTimer = setInterval(() => {
      this.cleanup().catch((err) => console.error("Cleanup error:", err));
    }, interval);
  }

  async close(): Promise<void> {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
  }
}
