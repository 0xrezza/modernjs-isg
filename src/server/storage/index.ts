import { CacheConfig, IRevalidationStorage } from "../../shared/types";
import { MemoryStorage } from "./memory-storage";

export { IRevalidationStorage } from "./storage.interface";
export { MemoryStorage } from "./memory-storage";
export { RedisStorage } from "./redis-storage";
export { FileStorage } from "./file-storage";

export function createStorage(config: CacheConfig): IRevalidationStorage {
  if (config.storage === "redis") {
    const { RedisStorage } = require("./redis-storage");
    if (!config.redisUrl) {
      throw new Error("redisUrl is required for redis storage");
    }
    return new RedisStorage(config.redisUrl);
  }

  if (config.storage === "file") {
    return new FileStorage({
      storagePath: config.filePath,
      retentionPolicy: config.retentionPolicy,
    });
  }

  return new MemoryStorage({ retentionPolicy: config.retentionPolicy });
}
