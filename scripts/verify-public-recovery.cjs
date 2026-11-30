'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash, timingSafeEqual } = require('node:crypto');

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const [directory, manifest, approvedDigest, origin, basePath] = process.argv.slice(2);

try {
  const bytes = fs.readFileSync(manifest);
  if (!/^[a-f0-9]{64}$/i.test(approvedDigest || '') ||
      !timingSafeEqual(Buffer.from(digest(bytes), 'hex'), Buffer.from(approvedDigest, 'hex'))) throw Error('Unapproved inventory digest');
  const release = JSON.parse(bytes);
  if (release.origin !== origin || release.basePath !== basePath || !Array.isArray(release.files)) throw Error('Wrong recovery target');
  const approved = new Map();
  for (const entry of release.files) {
    if (!(entry.path === 'assets/documents/news/parish-magazine/MPM Nov 2026 online.pdf' ||
          /^[\w.-]+(?:\/[\w.-]+)*$/.test(entry.path)) ||
        entry.path.split('/').some(segment => /^[._]/.test(segment)) ||
        approved.has(entry.path) || !/^[a-f0-9]{64}$/.test(entry.sha256) ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 0) throw Error('Invalid recovery inventory');
    approved.set(entry.path, entry);
  }
  if (!approved.has('index.html') || !approved.has('404.html') || !approved.has('admin/image-preview.js')) throw Error('Required recovery files are missing');
  if (!fs.lstatSync(directory).isDirectory()) throw Error('Recovery root must be a real directory');
  const verify = relative => {
    for (const file of fs.readdirSync(path.join(directory, relative), { withFileTypes: true })) {
      const key = relative + file.name;
      if (file.isDirectory() && [...approved.keys()].some(name => name.startsWith(key + '/'))) verify(key + '/');
      else {
        const entry = approved.get(key);
        if (!file.isFile() || !entry) throw Error('Unexpected recovery file or file type');
        const bytes = fs.readFileSync(path.join(directory, key));
        if (bytes.length !== entry.bytes || digest(bytes) !== entry.sha256) throw Error('Recovery file checksum mismatch');
        approved.delete(key);
      }
    }
  };
  verify('');
  if (approved.size) throw Error('Recovery files are missing');
  console.log('Verified private-compatible public recovery artifact.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
