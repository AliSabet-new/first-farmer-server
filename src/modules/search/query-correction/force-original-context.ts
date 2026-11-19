let forceOriginalDepth = 0;

/** Run listFeed / SQL search without silent typo rewrite. */
export function runWithForceOriginalSearch<T>(fn: () => T): T {
  forceOriginalDepth += 1;
  try {
    return fn();
  } finally {
    forceOriginalDepth -= 1;
  }
}

export async function runWithForceOriginalSearchAsync<T>(
  fn: () => Promise<T>,
): Promise<T> {
  forceOriginalDepth += 1;
  try {
    return await fn();
  } finally {
    forceOriginalDepth -= 1;
  }
}

export function isForceOriginalSearchActive() {
  return forceOriginalDepth > 0;
}
