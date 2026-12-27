/**
 * Like fetch, but always ends. VS Code replaces fetch with its own version, which can hang and
 * ignore an abort signal, so the time limit cannot depend on the request itself.
 */
export const fetchWithTimeout = async (url: string, timeoutMs = 15_000): Promise<Response> => {
  const abort = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`No answer from ${new URL(url).hostname}. Try again later.`));
      abort.abort();
    }, timeoutMs);
  });

  try {
    return await Promise.race([fetch(url, { signal: abort.signal }), timeout]);
  } finally {
    clearTimeout(timer);
  }
};
