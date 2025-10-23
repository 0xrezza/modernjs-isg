import type { CliPlugin, ServerConfig } from '@modern-js/core';
import type { Express } from 'express';
import { CacheManager } from './server/cache-manager';
import { RevalidationEngine } from './server/revalidation-engine';
import {
  cacheMiddleware,
  getCacheKeyMiddleware,
} from './server/middleware';
import { createStorage } from './server/storage';
import { registerRevalidationRoutes } from './bff/revalidation-routes';
import type { CacheConfig } from './shared/types';

export interface PluginOptions extends CacheConfig {
  baseRoute?: string;
  enableMetrics?: boolean;
}

const DEFAULT_OPTIONS: PluginOptions = {
  enabled: true,
  storage: 'memory',
  defaultTTL: 60 * 60 * 24,
  enabledMetrics: true,
  baseRoute: '/api/cache',
  retentionPolicy: {
    maxEntries: 1000,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    cleanupInterval: 60 * 1000,
  },
};

export default function cacheRevalidationPlugin(
  options: Partial<PluginOptions> = {},
): CliPlugin {
  const config: PluginOptions = { ...DEFAULT_OPTIONS, ...options };

  if (!config.enabled) {
    return {
      name: '@modern-js/plugin-cache-revalidation',
    };
  }

  let cacheManager: CacheManager;
  let revalidationEngine: RevalidationEngine;

  return {
    name: '@modern-js/plugin-cache-revalidation',

    setup(api) {
      return {
        config() {
          return {
            tools: {
              devServer: {
                before: [],
              },
            },
          };
        },

        async beforeDev() {
          console.log('[Cache Revalidation] Initializing...');

          const storage = createStorage(config);
          cacheManager = new CacheManager(storage, config);
          revalidationEngine = new RevalidationEngine(
            storage,
            config.secretKey || process.env.CACHE_REVALIDATION_SECRET,
          );

          console.log('[Cache Revalidation] Initialized with storage:', config.storage);
        },

        async afterBuild() {
          console.log('[Cache Revalidation] Build completed');
        },

        async beforeExit() {
          if (cacheManager) {
            await cacheManager.close();
          }
        },

        registerServerPlugin() {
          return {
            apply: (app: Express, _env: string) => {
              if (!cacheManager || !revalidationEngine) {
                console.warn('[Cache Revalidation] Not initialized, skipping middleware');
                return;
              }

              // Register middleware
              app.use(cacheMiddleware(cacheManager, revalidationEngine));

              // Register API routes
              registerRevalidationRoutes(
                app as any,
                cacheManager,
                revalidationEngine,
                config.baseRoute,
              );

              console.log('[Cache Revalidation] Routes registered at', config.baseRoute);

              // Expose globals for use in routes
              (global as any).__cacheManager = cacheManager;
              (global as any).__revalidationEngine = revalidationEngine;
            },
          };
        },
      };
    },
  };
}

// Export utilities for use in application code
export { CacheManager } from './server/cache-manager';
export { RevalidationEngine } from './server/revalidation-engine';
export { initializeCacheClient } from './runtime/hooks';
export { useRevalidation, useCacheMetrics } from './runtime/hooks';
export { CacheClient } from './runtime/client';
export * from './shared/types';
