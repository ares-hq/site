// Cloudflare Pages omits directories named node_modules, even under the
// exported static assets. Relocate that path before Expo generates either
// the URL in the hashed bundle or the corresponding exported asset file.
module.exports = function relocatePreviewAssets(asset) {
  const location = asset.httpServerLocation;
  if (!location.includes('?export_path=') || !location.includes('/node_modules/')) return asset;
  return { ...asset, httpServerLocation: location.replaceAll('/node_modules/', '/expo-vendor/') };
};
