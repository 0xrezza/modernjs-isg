'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CacheClient } from './client';
import type { RevalidationOptions } from './types';

let cacheClient: CacheClient;

/**
 * Initialize cache client (call once at app startup)
 */
export function initializeCacheClient(baseUrl?: string, secret?: string): void {
  cacheClient = new CacheClient(baseUrl, secret);
}

/**
 * Hook to use cache revalidation
 */
export function useRevalidation() {
  const clientRef = useRef<CacheClient>();

  useEffect(() => {
    if (!clientRef.current && cacheClient) {
      clientRef.current = cacheClient;
    }
  }, []);

  const revalidateTag = useCallback(
    async (tag: string, options?: RevalidationOptions) => {
      if (!clientRef.current) {
        console.warn('Cache client not initialized');
        return null;
      }

      try {
        const response = await clientRef.current.revalidateTag(tag);
        return await response.json();
      } catch (error) {
        console.error('Revalidate tag error:', error);
        throw error;
      }
    },
    [],
  );

  const revalidatePath = useCallback(
    async (path: string, options?: RevalidationOptions) => {
      if (!clientRef.current) {
        console.warn('Cache client not initialized');
        return null;
      }

      try {
        const response = await clientRef.current.revalidatePath(path);
        return await response.json();
      } catch (error) {
        console.error('Revalidate path error:', error);
        throw error;
      }
    },
    [],
  );

  return {
    revalidateTag,
    revalidatePath,
  };
}

/**
 * Hook to get cache metrics
 */
export function useCacheMetrics() {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const clientRef = useRef<CacheClient>();

  useEffect(() => {
    if (!clientRef.current && cacheClient) {
      clientRef.current = cacheClient;
    }
  }, []);

  const fetchMetrics = useCallback(async () => {
    if (!clientRef.current) {
      console.warn('Cache client not initialized');
      return;
    }

    setLoading(true);
    try {
      const response = await clientRef.current.getMetrics();
      setMetrics(await response.json());
    } catch (error) {
      console.error('Fetch metrics error:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    metrics,
    loading,
    fetchMetrics,
  };
}
