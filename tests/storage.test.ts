import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { CacheManager } from "../src/server/cache-manager";
import { MemoryStorage } from "../src/server/storage/memory-storage";
import { FileStorage } from "../src/server/storage/file-storage";
import { createTestEntry, createExpiredEntry, sleep } from "./test-utils";
import fs from "fs/promises";
import path from "path";

import { RedisStorage } from "../src/server/storage/redis-storage";
let redisAvailable = false;
try {
  require.resolve("redis");
  redisAvailable = true;
} catch {}

const storages = [
  {
    name: "MemoryStorage",
    create: () => new MemoryStorage(),
    cleanup: async () => {},
  },
  {
    name: "FileStorage",
    create: () =>
      new FileStorage({ storagePath: path.join(process.cwd(), ".test-cache") }),
    cleanup: async () => {
      await fs.rm(path.join(process.cwd(), ".test-cache"), {
        recursive: true,
        force: true,
      });
    },
  },
  ...(redisAvailable
    ? [
        {
          name: "RedisStorage",
          create: () => new RedisStorage("redis://localhost:6379"),
          cleanup: async () => {
            const redis = require("redis");
            const client = redis.createClient({ url: "redis://localhost:6379" });
            await client.connect();
            await client.flushDb();
            await client.quit();
          },
        },
      ]
    : []),
];

describe.each(storages)("$name", ({ name, create, cleanup }) => {
  let cacheManager: CacheManager;

  beforeEach(async () => {
    let storageType: "memory" | "file" | "redis";
    let storageInstance;
    if (name === "MemoryStorage") {
      storageType = "memory";
      storageInstance = create();
    } else if (name === "FileStorage") {
      storageType = "file";
      storageInstance = create();
      // Ensure FileStorage is initialized before use (bypass TS private)
      await (storageInstance as any).initializeStorage();
    } else if (name === "RedisStorage") {
      storageType = "redis";
      storageInstance = create();
    } else throw new Error("Unknown storage type");
    cacheManager = new CacheManager(storageInstance, {
      enabled: true,
      storage: storageType,
      defaultTTL: 1000,
    });
  });

  afterEach(async () => {
    await cacheManager.clear();
    if (cacheManager.close) await cacheManager.close();
    await cleanup();
  });

  it("should set and get cache entry", async () => {
    const value = { message: "Hello, Storage!" };
    const key = await cacheManager.set("test", "greeting", value, {
      tags: ["greeting"],
      paths: ["/"],
    });
    const cached = await cacheManager.get("test", "greeting");
    expect(cached).toEqual(value);
  });

  it("should return null for non-existent entry", async () => {
    const cached = await cacheManager.get("test", "non-existent");
    expect(cached).toBeNull();
  });

  it("should check if entry exists", async () => {
    await cacheManager.set("test", "key", { data: "value" });
    const exists = await cacheManager.has("test", "key");
    expect(exists).toBe(true);
    const notExists = await cacheManager.has("test", "non-existent");
    expect(notExists).toBe(false);
  });

  it("should get entries by tag", async () => {
    await cacheManager.set("test", "post1", { id: 1 }, { tags: ["blog", "posts"] });
    await cacheManager.set("test", "post2", { id: 2 }, { tags: ["blog", "posts"] });
    const posts = await cacheManager.getByTag("blog");
    expect(posts).toHaveLength(2);
  });

  it("should delete cache entry", async () => {
    await cacheManager.set("test", "key", { data: "value" });
    await cacheManager.delete("test", "key");
    const cached = await cacheManager.get("test", "key");
    expect(cached).toBeNull();
  });

  it("should clear all cache", async () => {
    await cacheManager.set("test", "key1", { a: 1 });
    await cacheManager.set("test", "key2", { b: 2 });
    await cacheManager.clear();
    const metrics = await cacheManager.getMetrics();
    expect(metrics.totalEntries).toBe(0);
  });

  it("should expire entries after TTL", async () => {
    await cacheManager.set("test", "expiring", { foo: "bar" }, { ttl: 100 });
    await sleep(150);
    const cached = await cacheManager.get("test", "expiring");
    expect(cached).toBeNull();
  });
});
