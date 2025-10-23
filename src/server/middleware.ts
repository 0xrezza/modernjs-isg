import type { NextFunction, Request, Response } from 'express';
import { CacheManager } from './cache-manager';
import { RevalidationEngine } from './revalidation-engine';
import { REVALIDATION_HEADER } from '../shared/constants';

export interface CachedRequest extends Request {
  cacheManager?: CacheManager;
  revalidationEngine?: RevalidationEngine;
  cacheKey?: string;
}

/**
 * Middleware to attach cache manager and revalidation engine to request
 */
export function cacheMiddleware(
  cacheManager: CacheManager,
  revalidationEngine: RevalidationEngine,
) {
  return (req: CachedRequest, res: Response, next: NextFunction) => {
    req.cacheManager = cacheManager;
    req.revalidationEngine = revalidationEngine;

    // Add helper functions
    req.cacheKey = undefined;

    next();
  };
}

/**
 * Middleware to get cache key from route
 */
export function getCacheKeyMiddleware(keyGenerator: (req: Request) => string) {
  return (req: CachedRequest, res: Response, next: NextFunction) => {
    try {
      req.cacheKey = keyGenerator(req);
    } catch (error) {
      console.error('Error generating cache key:', error);
    }
    next();
  };
}
    