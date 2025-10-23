import type { Router, Request, Response } from 'express';
import { CacheManager } from '../server/cache-manager';
import { RevalidationEngine } from '../server/revalidation-engine';
import { RevalidationRequest } from '../shared/types';
import { REVALIDATION_HEADER } from '../shared/constants';

export interface RevalidationRoutes {
  tag: string;
  path: string;
  batch: string;
  metrics: string;
  history: string;
  clear: string;
}

/**
 * Register revalidation API routes
 */
export function registerRevalidationRoutes(
  router: Router,
  cacheManager: CacheManager,
  revalidationEngine: RevalidationEngine,
  baseRoute = '/api/cache',
): RevalidationRoutes {
  const routes: RevalidationRoutes = {
    tag: `${baseRoute}/revalidate-tag`,
    path: `${baseRoute}/revalidate-path`,
    batch: `${baseRoute}/revalidate-batch`,
    metrics: `${baseRoute}/metrics`,
    history: `${baseRoute}/history`,
    clear: `${baseRoute}/clear`,
  };

  /**
   * POST /api/cache/revalidate-tag
   * Body: { tag: string }
   * Header: X-Cache-Revalidation-Secret: <secret>
   */
  router.post(routes.tag, async (req: Request, res: Response) => {
    try {
      const { tag } = req.body;
      const secret = req.headers[REVALIDATION_HEADER.toLowerCase()];

      if (!tag) {
        return res.status(400).json({ error: 'Tag is required' });
      }

      const result = await revalidationEngine.revalidateTag(tag, {
        secret: secret as string,
        metadata: { endpoint: 'tag' },
      });

      if (!result.success) {
        return res.status(401).json({ error: result.error });
      }

      return res.json(result);
    } catch (error) {
      console.error('Revalidate tag error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * POST /api/cache/revalidate-path
   * Body: { path: string }
   * Header: X-Cache-Revalidation-Secret: <secret>
   */
  router.post(routes.path, async (req: Request, res: Response) => {
    try {
      const { path } = req.body;
      const secret = req.headers[REVALIDATION_HEADER.toLowerCase()];

      if (!path) {
        return res.status(400).json({ error: 'Path is required' });
      }

      const result = await revalidationEngine.revalidatePath(path, {
        secret: secret as string,
        metadata: { endpoint: 'path' },
      });

      if (!result.success) {
        return res.status(401).json({ error: result.error });
      }

      return res.json(result);
    } catch (error) {
      console.error('Revalidate path error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * POST /api/cache/revalidate-batch
   * Body: { requests: RevalidationRequest[] }
   * Header: X-Cache-Revalidation-Secret: <secret>
   */
  router.post(routes.batch, async (req: Request, res: Response) => {
    try {
      const { requests } = req.body;
      const secret = req.headers[REVALIDATION_HEADER.toLowerCase()];

      if (!Array.isArray(requests)) {
        return res.status(400).json({ error: 'Requests must be an array' });
      }

      const requestsWithSecret: RevalidationRequest[] = requests.map((r) => ({
        ...r,
        secret: secret as string,
      }));

      const results = await revalidationEngine.revalidateBatch(requestsWithSecret);

      return res.json({
        total: results.length,
        results,
      });
    } catch (error) {
      console.error('Revalidate batch error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * GET /api/cache/metrics
   * Get cache metrics
   */
  router.get(routes.metrics, async (req: Request, res: Response) => {
    try {
      const metrics = await cacheManager.getMetrics();
      const tags = await cacheManager.getAllTags();
      const paths = await cacheManager.getAllPaths();

      return res.json({
        metrics,
        tags,
        paths,
      });
    } catch (error) {
      console.error('Get metrics error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * GET /api/cache/history
   * Get revalidation history
   */
  router.get(routes.history, (req: Request, res: Response) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const history = revalidationEngine.getHistory(limit);

      return res.json({
        total: history.length,
        history,
      });
    } catch (error) {
      console.error('Get history error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * POST /api/cache/clear
   * Clear entire cache (requires secret)
   */
  router.post(routes.clear, async (req: Request, res: Response) => {
    try {
      const secret = req.headers[REVALIDATION_HEADER.toLowerCase()];

      // Validate secret
      if (secret !== process.env.CACHE_REVALIDATION_SECRET) {
        return res.status(401).json({ error: 'Invalid or missing secret key' });
      }

      await cacheManager.clear();

      return res.json({
        success: true,
        message: 'Cache cleared',
      });
    } catch (error) {
      console.error('Clear cache error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  return routes;
}
