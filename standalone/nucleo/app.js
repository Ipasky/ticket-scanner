'use strict';
/**
 * La aplicación del servidor, montada para el navegador: las mismas rutas que
 * src/app.js, sin autenticación (los datos solo están en este dispositivo) y
 * sin estáticos (los sirve GitHub Pages). Se carga DESPUÉS de que
 * nucleo/entrada.js haya puesto la configuración en process.env.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');

const ticketRoutes = require('../../src/routes/ticket_routes');
const eventos = require('../../src/services/eventos');
const bancoRutas = require('../../src/routes/banco_routes');
const estadisticasRoutes = require('../../src/routes/estadisticas_routes');
const ia = require('../../src/services/ai_service');
const { UPLOADS_DIR, rutaEnDisco, mimeDeArchivo } = require('../../src/config/rutas');
const ajustes = require('./ajustes');

const app = express();

app.get('/ping', (req, res) => res.json({ message: 'pong (sin servidor)' }));

// Siempre "dentro": no hay usuarios, los datos son de este navegador.
app.get('/api/auth/estado', (req, res) => {
    res.json({
        modo: 'navegador', autenticado: true, usuario: 'local', email: null, nombre: null,
        login_disponible: false, portal_url: null, logout_url: null
    });
});
app.post('/api/auth/logout', (req, res) => res.json({ ok: true }));

app.use('/uploads', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const enDisco = rutaEnDisco(decodeURIComponent(req.path));
    if (!enDisco || !fs.existsSync(enDisco)) return res.status(404).json({ error: 'No existe.' });
    res.set('Content-Type', mimeDeArchivo(enDisco));
    res.send(fs.readFileSync(enDisco));
});

app.get('/api/mapa/config', (req, res) => {
    res.json({
        clave: String(process.env.GOOGLE_MAPS_API_KEY || '').trim() || null,
        map_id: String(process.env.GOOGLE_MAPS_MAP_ID || '').trim() || 'DEMO_MAP_ID'
    });
});
app.get('/api/ia/config', (req, res) => res.json(ia.configuracionPublica()));
app.get('/api/ia/uso', (req, res) => res.json(require('../../src/services/ia_uso').resumen(ia.MODELOS)));

app.get('/api/eventos', eventos.suscribir);
app.use('/api/tickets', eventos.registrarCambios, ticketRoutes);
app.use('/api/banco', bancoRutas.router);
app.get('/banco/vuelta', bancoRutas.vuelta);
app.use('/api/estadisticas', estadisticasRoutes);

// Ajustes y copia de seguridad (solo en esta versión).
app.use('/api/standalone', ajustes.router);

module.exports = app;
// Para que nada se quede colgando por un UPLOADS_DIR que no existe.
try { if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true }); } catch (_) {}
void path;
