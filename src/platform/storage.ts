/**
 * Asks the browser to keep this site's storage (saves live in IndexedDB from Phase 2).
 * Safari may evict storage of sites not used for a while; installed home-screen PWAs and
 * persisted storage are far less likely to be evicted. Never throws.
 */
export async function requestPersistentStorage(nav: Navigator = navigator): Promise<boolean> {
  try {
    if (!nav.storage?.persist) return false;
    if (await nav.storage.persisted()) return true;
    return await nav.storage.persist();
  } catch {
    return false;
  }
}
