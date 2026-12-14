(() => {
  const { runtime } = globalThis.browser ?? globalThis.chrome;
  document.documentElement.dataset.uippAssetRoot = runtime.getURL('/');
})();
