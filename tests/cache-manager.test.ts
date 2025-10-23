import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { CacheManager } from '../src/server/cache-manager';
import { MemoryStorage } from '../src/server/storage/memory-storage';

describe('CacheManager', () => {
  let cacheManager: CacheManager;

  beforeEach(async () => {
    const storage = new MemoryStorage();
    cacheManager = new CacheManager(storage, {
      enabled: true,
      storage: 'memory',
      defaultTTL: 3600,
    });
  });

  afterEach(async () => {
    await cacheManager.close();
  });

  it('should set and get cache entry', async () => {
    const value = { message: 'Hello, World!' };

    const key = await cacheManager.set('test', 'greeting', value, {
      tags: ['greeting'],
      paths: ['/'],
    });

    const cached = await cacheManager.get('test', 'greeting');

    expect(cached).toEqual(value);
  });

  it('should return null for non-existent entry', async () => {
    const cached = await cacheManager.get('test', 'non-existent');
    expect(cached).toBeNull();
  });

  it('should check if entry exists', async () => {
    await cacheManager.set('test', 'key', { data: 'value' });

    const exists = await cacheManager.has('test', 'key');
    expect(exists).toBe(true);

    const notExists = await cacheManager.has('test', 'non-existent');
    expect(notExists).toBe(false);
  });

  it('should get entries by tag', async () => {
    await cacheManager.set('test', 'post1', { id: 1 }, {
      tags: ['blog', 'posts'],
    });
    await cacheManager.set('test', 'post2', { id: 2 }, {
      tags: ['blog', 'posts'],
    });

    const posts = await cacheManager.getByTag('blog');
    expect(posts).toHaveLength(2);
  });

  it('should delete cache entry', async () => {
    await cacheManager.set('test', 'key', { data: 'value' });
    await cacheManager.delete('test', 'key');

    const cached = await cacheManager.get('test', 'key');
    expect(cached).toBeNull();
  });

  it('should clear all cache', async () => {
    await cacheManager.set('test', 'key1', { a: 1 });
    await cacheManager.set('test', 'key2', { b: 2 });

    await cacheManager.clear();

    const metrics = await cacheManager.getMetrics();
    expect(metrics.totalEntries).toBe(0);
  });
});
