// Call the LeetCode Companion API from a content script, via the background worker (see background.ts).
export interface ApiResult<T = any> {
  ok: boolean;
  status: number;
  data: T;
}

export const callApi = <T = any>(path: string, method = 'GET', body?: unknown) =>
  chrome.runtime.sendMessage({ type: 'LC_API', path, method, body }) as Promise<ApiResult<T>>;
