import { REVALIDATION_HEADER } from '../shared/constants';

export class CacheClient {
  constructor(
    private baseUrl: string = '/api/cache',
    private secret?: string,
  ) {}

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.secret) {
      headers[REVALIDATION_HEADER] = this.secret;
    }

    return headers;
  }

  async revalidateTag(tag: string): Promise<Response> {
    return fetch(`${this.baseUrl}/revalidate-tag`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ tag }),
    });
  }

  async revalidatePath(path: string): Promise<Response> {
    return fetch(`${this.baseUrl}/revalidate-path`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ path }),
    });
  }

  async getMetrics(): Promise<Response> {
    return fetch(`${this.baseUrl}/metrics`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
  }

  async getHistory(limit = 100): Promise<Response> {
    return fetch(`${this.baseUrl}/history?limit=${limit}`, {
      method: 'GET',
      headers: this.getHeaders(),
    });
  }

  async clear(): Promise<Response> {
    return fetch(`${this.baseUrl}/clear`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({}),
    });
  }
}
