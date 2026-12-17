// Almacenamiento de fotos en disco, FUERA de la carpeta pública. Interfaz simple para poder migrar a S3/R2 después.
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const env = require('../config/env');

const root = path.resolve(__dirname, '..', env.STORAGE_DIR || '../storage');
const dirs = { photo: path.join(root, 'photos'), thumb: path.join(root, 'thumbs') };

// Reprocesa SIEMPRE la imagen: valida que sea imagen real (magic bytes), aplica rotación EXIF
// y descarta todos los metadatos (EXIF/GPS) al re-codificar.
async function saveImage(buffer) {
  const img = sharp(buffer, { failOn: 'error', limitInputPixels: 80e6 });
  const meta = await img.metadata();
  if (!['jpeg', 'png', 'webp', 'gif', 'heif', 'avif', 'tiff'].includes(meta.format)) throw new Error('Formato no soportado');
  const name = crypto.randomBytes(16).toString('hex') + '.jpg';
  await fs.mkdir(dirs.photo, { recursive: true }); await fs.mkdir(dirs.thumb, { recursive: true });
  await img.clone().rotate().resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(dirs.photo, name));
  await img.clone().rotate().resize({ width: 640, height: 640, fit: 'cover' }).jpeg({ quality: 76 }).toFile(path.join(dirs.thumb, name));
  return { file: name, thumb: name };
}
const filePath = (kind, name) => path.join(dirs[kind], path.basename(name)); // basename evita path traversal
async function remove(name) { for (const k of ['photo', 'thumb']) await fs.rm(filePath(k, name), { force: true }); }

module.exports = { saveImage, filePath, remove };
