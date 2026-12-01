'use strict';
const {readFileSync} = require('node:fs');
const brands = ['Laine', 'Logan'];
function superseded(local, remote, startedAt) {
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start) || local.version !== 1 || remote.version !== 1) return false;
  const incomplete = brands.some(brand => ['partial','error'].includes(local.channels?.[brand]?.status));
  if (!incomplete) return false;
  const fresh = brands.every(brand => {
    const channel = remote.channels?.[brand];
    return channel?.status === 'ok' && Date.parse(channel.last_success) > start && Date.parse(channel.checked_at) > start;
  });
  if (!fresh || !Array.isArray(remote.products) || !Array.isArray(local.products) || !local.products.length) return false;
  const known = new Set(remote.products.map(product => product.id));
  return local.products.every(product => typeof product.id === 'string' && known.has(product.id));
}
if (require.main === module) {
  const [current, upstream, startedAt] = process.argv.slice(2);
  const read = path => JSON.parse(readFileSync(path,'utf8'));
  if (!superseded(read(current),read(upstream),startedAt)) process.exitCode=1;
}
module.exports={superseded};
