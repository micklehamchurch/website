const uuid = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const paths = {
  archive: new RegExp('^assets/images/clergy/uploads/' + uuid + '-(?:360|1600)\\.jpg$'),
  albums: new RegExp('^assets/images/albums/[a-z0-9-]+/photo-' + uuid + '-(?:480|960|1600)\\.webp$'),
  contacts: new RegExp('^assets/images/contacts/profiles/photo-' + uuid + '-(?:400|800)\\.webp$')
};
const maxBytes = 10 * 1024 * 1024;

function previewQuery(request, section) {
  if (!request.query?.size) return null;
  const path = request.query.get('preview');
  if (request.method !== 'GET' || request.query.size !== 1 || !path ||
      !paths[section].test(path)) return false;
  return { path, jpeg: section === 'archive' };
}

async function readPreview({ reader, target, preview, head, paths, failure }) {
  if (!paths.includes(preview.path)) return failure(404, 'preview-not-found');
  try {
    const { data: file } = await reader.rest.repos.getContent({ ...target, path: preview.path, ref: head });
    if (file.type !== 'file' || file.path !== preview.path ||
        !Number.isSafeInteger(file.size) || file.size < 12 || file.size > maxBytes) throw Error();
    const image = file.encoding === 'base64' ? file
      : (await reader.rest.git.getBlob({ ...target, file_sha: file.sha })).data;
    if (image.encoding !== 'base64' || typeof image.content !== 'string' ||
        image.content.length > maxBytes * 1.5) throw Error();
    const body = Buffer.from(image.content, 'base64');
    if (body.length !== file.size) throw Error();
    const validImage = preview.jpeg
      ? body.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) && body.readUInt16BE(body.length - 2) === 0xffd9
      : body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP' && body.readUInt32LE(4) === body.length - 8;
    if (!validImage) throw Error();
    return { status: 200, body, headers: {
      'Content-Type': preview.jpeg ? 'image/jpeg' : 'image/webp',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    } };
  } catch (error) {
    return error?.status === 404 ? failure(404, 'preview-not-found') : failure(502, 'preview-unavailable');
  }
}

module.exports = { previewQuery, readPreview };
