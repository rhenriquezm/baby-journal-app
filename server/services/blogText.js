// Utilidades del blog: etiquetas y resumen en texto plano.
const parseTags = (raw) => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v.filter(t => typeof t === 'string') : []; } catch { return []; } };
function excerpt(body = '', n = 170) {
  const plain = body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*]|\d+\.)\s+/gm, '')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ').trim();
  return plain.length > n ? plain.slice(0, n).replace(/\s+\S*$/, '') + '…' : plain;
}
// Patrón LIKE seguro para buscar una etiqueta dentro del JSON guardado
const tagLike = (tag) => '%' + JSON.stringify(tag).replace(/[\\%_]/g, '\\$&') + '%';
module.exports = { parseTags, excerpt, tagLike };
