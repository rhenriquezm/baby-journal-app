// Encuadre de una foto de portada: foco (x, y en %) y zoom (%). Solo son números; el original nunca se recorta.
const { z } = require('zod');

const frameSchema = z.object({
  x: z.number().int().min(0).max(100),
  y: z.number().int().min(0).max(100),
  z: z.number().int().min(100).max(300),
}).strict();
const DEFAULT_FRAME = { x: 50, y: 50, z: 100 };

const toFrame = (r) => r && r.focus_x != null ? { x: r.focus_x, y: r.focus_y, z: r.zoom } : { ...DEFAULT_FRAME };

// Encuadres de varias fotos { id: frame } (db se recibe para poder probar este módulo sin base de datos)
async function loadFrames(db, ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return {};
  const [rows] = await db.query('SELECT id, focus_x, focus_y, zoom FROM photos WHERE id IN (?)', [list]);
  return Object.fromEntries(rows.map(r => [r.id, toFrame(r)]));
}

module.exports = { frameSchema, DEFAULT_FRAME, toFrame, loadFrames };
