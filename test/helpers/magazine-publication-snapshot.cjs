// Whole-page design comparisons allow the independently tested magazine publication to advance.
module.exports = html => html
  .replace(/<article class="parish-card">\s*<a class="parish-card-media parish-card-cover"[\s\S]*?<\/article>/, 'MAGAZINE_CARD')
  .replace(/<script type="application\/json" id="magazine-editions-data">[\s\S]*?<\/script>/, 'MAGAZINE_READER_DATA');
