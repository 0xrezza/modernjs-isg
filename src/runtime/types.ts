export interface UseCacheOptions {
  tags?: string[];
  paths?: string[];
  ttl?: number;
  enabled?: boolean;
}

export interface RevalidationOptions {
  secret?: string;
  metadata?: Record<string, any>;
}
