const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { getMetrics, PERIODS } = require('../services/adminMetrics');

// Panel del administrador del sitio: solo métricas agregadas, sin contenido ni datos personales
router.get('/metrics', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const days = +req.query.days;
    res.set('Cache-Control', 'no-store');
    res.json(await getMetrics(db, PERIODS.includes(days) ? days : 30));
  } catch (e) { next(e); }
});
module.exports = router;
