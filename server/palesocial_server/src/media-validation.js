'use strict';

function decodeBase64Strict(value, maxBytes) {
  if (typeof value !== 'string' || value.length === 0 || value.length % 4 !== 0) return null;
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;
  const estimatedBytes = (value.length / 4) * 3 - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0);
  if (estimatedBytes < 1 || estimatedBytes > maxBytes) return null;
  const buffer = Buffer.from(value, 'base64');
  if (buffer.length !== estimatedBytes || buffer.toString('base64') !== value) return null;
  return buffer;
}

function audioSignatureMatches(mimeType, buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  switch (mimeType) {
    case 'audio/webm':
      return buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    case 'audio/ogg':
      return buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'OggS';
    case 'audio/mp4':
      return buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'audio/mpeg':
      return buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);
    default:
      return false;
  }
}

module.exports = { decodeBase64Strict, audioSignatureMatches };
