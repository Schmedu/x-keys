// Reloads the extension when its folder holds another version than the one
// running, so a code change doesn't need the arrow in chrome://extensions.
// content.js asks on every page load of X.
chrome.runtime.onMessage.addListener(async (msg) => {
  if (msg !== 'loaded') return;
  const onDisk = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json();
  if (onDisk.version !== chrome.runtime.getManifest().version) chrome.runtime.reload();
});
