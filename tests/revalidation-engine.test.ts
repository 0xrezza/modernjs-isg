import { describe, it, expect, beforeEach } from "@jest/globals";
import { RevalidationEngine } from "../src/server/revalidation-engine";
import { MemoryStorage } from "../src/server/storage/memory-storage";
import { CacheManager } from "../src/server/cache-manager";

describe("RevalidationEngine", () => {
  let engine: RevalidationEngine;
  let cacheManager: CacheManager;
  let storage: MemoryStorage;
  const SECRET_KEY = "test-secret";

  beforeEach(async () => {
    storage = new MemoryStorage();
    engine = new RevalidationEngine(storage, SECRET_KEY);
    cacheManager = new CacheManager(storage, {
      enabled: true,
      storage: "memory",
    });
  });

  it("should revalidate cache by tag", async () => {
    await cacheManager.set(
      "test",
      "key1",
      { data: 1 },
      {
        tags: ["tag1"],
      }
    );
    await cacheManager.set(
      "test",
      "key2",
      { data: 2 },
      {
        tags: ["tag1"],
      }
    );

    const result = await engine.revalidateTag("tag1", {
      secret: SECRET_KEY,
    });

    expect(result.success).toBe(true);
    expect(result.revalidatedKeys).toHaveLength(2);
  });

  it("should reject invalid secret", async () => {
    const result = await engine.revalidateTag("tag1", {
      secret: "wrong-secret",
    });

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("should track revalidation history", async () => {
    await engine.revalidateTag("tag1", { secret: SECRET_KEY });
    await engine.revalidateTag("tag2", { secret: SECRET_KEY });

    const history = engine.getHistory();
    expect(history).toHaveLength(2);
  });
});
