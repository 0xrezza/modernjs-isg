import {
  RevalidationRequest,
  RevalidationResult,
  RevalidationEvent,
  CacheEntry,
} from "../shared/types";
import {
  normalizeTag,
  normalizePath,
  matchPathPattern,
  validateSecretKey,
} from "../shared/utils";
import { IRevalidationStorage } from "./storage";
import { v4 as uuidv4 } from "uuid";

export class RevalidationEngine {
  private revalidationHistory: RevalidationEvent[] = [];
  private maxHistorySize = 1000;

  constructor(private storage: IRevalidationStorage, private secretKey?: string) {}

  /**
   * Revalidate cache by tag
   */
  async revalidateTag(
    tag: string,
    options: {
      secret?: string;
      metadata?: Record<string, any>;
    } = {}
  ): Promise<RevalidationResult> {
    const startTime = Date.now();

    if (!validateSecretKey(options.secret, this.secretKey)) {
      return {
        success: false,
        revalidatedKeys: [],
        revalidatedTags: [],
        revalidatedPaths: [],
        duration: 0,
        timestamp: startTime,
        error: "Invalid or missing secret key",
      };
    }

    const normalized = normalizeTag(tag);
    const entries = await this.storage.getByTag(normalized);
    const revalidatedKeys: string[] = [];

    for (const entry of entries) {
      await this.storage.delete(entry.key);
      revalidatedKeys.push(entry.key);
    }

    const result: RevalidationResult = {
      success: true,
      revalidatedKeys,
      revalidatedTags: [normalized],
      revalidatedPaths: [],
      duration: Date.now() - startTime,
      timestamp: startTime,
    };

    this.recordEvent({
      id: uuidv4(),
      type: "tag",
      identifier: normalized,
      revalidatedAt: startTime,
      revalidatedKeys,
      metadata: options.metadata,
    });

    return result;
  }

  /**
   * Revalidate cache by path
   */
  async revalidatePath(
    path: string,
    options: {
      secret?: string;
      metadata?: Record<string, any>;
    } = {}
  ): Promise<RevalidationResult> {
    const startTime = Date.now();

    if (!validateSecretKey(options.secret, this.secretKey)) {
      return {
        success: false,
        revalidatedKeys: [],
        revalidatedTags: [],
        revalidatedPaths: [],
        duration: 0,
        timestamp: startTime,
        error: "Invalid or missing secret key",
      };
    }

    const normalized = normalizePath(path);
    const entries = await this.storage.getByPath(normalized);
    const revalidatedKeys: string[] = [];

    for (const entry of entries) {
      await this.storage.delete(entry.key);
      revalidatedKeys.push(entry.key);
    }

    const result: RevalidationResult = {
      success: true,
      revalidatedKeys,
      revalidatedTags: [],
      revalidatedPaths: [normalized],
      duration: Date.now() - startTime,
      timestamp: startTime,
    };

    this.recordEvent({
      id: uuidv4(),
      type: "path",
      identifier: normalized,
      revalidatedAt: startTime,
      revalidatedKeys,
      metadata: options.metadata,
    });

    return result;
  }

  /**
   * Revalidate multiple tags/paths
   */
  async revalidateBatch(requests: RevalidationRequest[]): Promise<RevalidationResult[]> {
    const results: RevalidationResult[] = [];

    for (const request of requests) {
      if (request.type === "tag") {
        results.push(
          await this.revalidateTag(request.identifier, {
            secret: request.secret,
            metadata: request.options?.metadata,
          })
        );
      } else {
        results.push(
          await this.revalidatePath(request.identifier, {
            secret: request.secret,
            metadata: request.options?.metadata,
          })
        );
      }
    }

    return results;
  }

  /**
   * Get revalidation history
   */
  getHistory(limit = 100): RevalidationEvent[] {
    return this.revalidationHistory.slice(-limit);
  }

  /**
   * Clear revalidation history
   */
  clearHistory(): void {
    this.revalidationHistory = [];
  }

  private recordEvent(event: RevalidationEvent): void {
    this.revalidationHistory.push(event);

    if (this.revalidationHistory.length > this.maxHistorySize) {
      this.revalidationHistory = this.revalidationHistory.slice(-this.maxHistorySize);
    }
  }
}
