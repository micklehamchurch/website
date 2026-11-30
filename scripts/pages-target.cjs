'use strict';

const targets = new Map([
  ['https://micklehamchurch.github.io', '/website/'],
  ['https://mickleham.church', '/']
]);
const origin = process.env.PUBLIC_PAGES_ORIGIN || 'https://micklehamchurch.github.io';
const base = targets.get(origin);
if (!base) {
  console.error('Pages origin is outside the approved production and preview targets.');
  process.exitCode = 1;
} else {
  console.log('origin=' + origin);
  console.log('base=' + base);
}
