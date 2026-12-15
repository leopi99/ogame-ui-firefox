(() => {
  'use strict';

  const { runtime, storage } = globalThis.browser ?? globalThis.chrome;
  const keyPrefix = 'production:';
  const resetPrefix = 'production-reset:';
  // Serialize mutations across game tabs, including resets that race with a pending observation.
  let pending = Promise.resolve();

  function accountScope (url, playerId) {
    if (!url || !/^\d+$/.test(playerId || '')) return null;
    const page = new URL(url);
    const gameHost = page.hostname === 'ogame.gameforge.com' || page.hostname.endsWith('.ogame.gameforge.com');
    if (page.protocol !== 'https:' || !gameHost ||
        !page.pathname.startsWith('/game/')) return null;
    return page.hostname + ':' + playerId;
  }

  async function save (scope, seenAt, universe, records) {
    const resetKey = resetPrefix + scope;
    const entries = Object.entries(records).filter(([queue, record]) =>
      /^(?:research:global|(?:building|lfbuilding|lfresearch|shipyard|shipyardExtended):\d+)$/.test(queue) &&
      (record?.endAt === null || Number.isFinite(record?.endAt))
    ).map(([queue, record]) => [keyPrefix + scope + ':' + queue, record]);
    const stored = await storage.local.get([resetKey, ...entries.map(([key]) => key)]);
    if (seenAt <= (stored[resetKey] ?? 0)) return;
    const changes = Object.fromEntries(entries
      .filter(([key]) => !(stored[key]?.seenAt >= seenAt))
      .map(([key, record]) => [key, { ...record, scope, seenAt, universe }]));
    if (Object.keys(changes).length) await storage.local.set(changes);
  }

  async function reset (scope) {
    const resetAt = Date.now();
    const prefix = keyPrefix + scope + ':';
    const keys = Object.keys(await storage.local.get(null)).filter(key => key.startsWith(prefix));
    if (keys.length) await storage.local.remove(keys);
    await storage.local.set({ [resetPrefix + scope]: resetAt });
  }

  runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== 'uipp-production-save' && message?.type !== 'uipp-production-reset') return;
    const scope = accountScope(sender.url, message.playerId);
    if (!scope) return;
    const change = pending.then(() => {
      if (message.type === 'uipp-production-reset') return reset(scope);
      if (Number.isFinite(message.seenAt) && message.records) {
        return save(scope, message.seenAt, message.universe, message.records);
      }
    });
    pending = change.catch(() => {});
    change.then(() => sendResponse(null), error => sendResponse({ error: String(error) }));
    return true;
  });
})();
