'use strict';

const aliases = new Map([
  ['parish-contact-directory.html', 'our-team.html'],
  ['news-stories.html', 'news.html']
]);
const excluded = new Set(['404.html', 'search.html', 'feedback.html']);
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function siteURL(file, origin, basePath) {
  return origin + basePath + (file === 'index.html' ? '' : file.split('/').map(encodeURIComponent).join('/'));
}

function indexable(file, html) {
  return file.endsWith('.html') && !file.startsWith('admin/') && !excluded.has(file) && !aliases.has(file)
    && !/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)
    && !/<meta\b[^>]*http-equiv=["']refresh/i.test(html);
}

function htmlMetadata(html, file, origin, basePath) {
  const canonical = siteURL(aliases.get(file) || file, origin, basePath);
  let result = html.replace(/[ \t]*<link\b[^>]*\brel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/[ \t]*<meta\b[^>]*\bproperty=["']og:url["'][^>]*>\s*/gi, '');
  const privatePage = file.startsWith('admin/') || excluded.has(file);
  if (privatePage) {
    result = result.replace(/[ \t]*<meta\b[^>]*name=["']robots["'][^>]*>\s*/gi, '');
    result = result.replace('</head>', '  <meta name="robots" content="noindex, nofollow">\n</head>');
  }
  result = result.replace('</head>', '  <link rel="canonical" href="' + escape(canonical) + '">\n'
    + '  <meta property="og:url" content="' + escape(canonical) + '">\n</head>');
  return result;
}

function sitemap(pages, origin, basePath) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + pages.sort().map(file => '<url><loc>' + escape(siteURL(file, origin, basePath)) + '</loc></url>').join('\n')
    + '\n</urlset>\n';
}

function robots(origin, basePath) {
  return 'User-agent: *\nAllow: ' + basePath + '\nDisallow: ' + basePath + 'admin/\n'
    + 'Disallow: ' + basePath + 'feedback.html\nDisallow: ' + basePath + 'search.html\n'
    + 'Sitemap: ' + origin + basePath + 'sitemap.xml\n';
}

module.exports = { htmlMetadata, indexable, sitemap, robots };
