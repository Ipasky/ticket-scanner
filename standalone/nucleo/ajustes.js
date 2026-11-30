'use strict';
/**
 * Ajustes de la versión sin servidor (las claves que en el servidor van en el
 * .env) y copia de seguridad.
 *
 * Los ajustes viven en su propia base (ajustes.db), que NO entra en la copia de
 * seguridad: así una copia que se comparte o se pierde no lleva las claves.
 */
const express = require('express');
const fs = require('fs');

const RUTA_CLAVE_BANCO = '/datos/claves/enablebanking.pem';
const BASES_COPIA = ['/datos/tickets.db', '/datos/banco.db', '/datos/archivos.db'];
const DIR_PENDIENTE = 'ticket-scanner-pendiente';

// campo → variable de entorno del servidor. `secreto`: nunca se devuelve.
const CAMPOS = {
    gemini_clave:   { env: 'GEMINI_API_KEY', secreto: true },
    gemini_modelos: { env: 'GEMINI_MODELOS', def: 'gemini-2.5-flash,gemini-2.5-flash-lite' },
    places_clave:   { env: 'GOOGLE_PLACES_API_KEY', secreto: true },
    maps_clave:     { env: 'GOOGLE_MAPS_API_KEY', secreto: true },
    maps_map_id:    { env: 'GOOGLE_MAPS_MAP_ID' },
    geo_pais:       { env: 'GEO_PAIS', def: 'es' },
    eb_app_id:      { env: 'ENABLEBANKING_APP_ID' },
    eb_pem:         { secreto: true },
    eb_worker:      { env: 'BANCO_API_URL' },
    eb_banco:       { env: 'BANCO_ASPSP', def: 'Santander' },
    eb_pais:        { env: 'BANCO_PAIS', def: 'ES' }
};

let base = null;
function db() {
    if (base) return base;
    base = new globalThis.__sqlite3.oo1.DB('/datos/ajustes.db', 'c');
    base.exec('CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT)');
    return base;
}

function leer() {
    const v = {};
    db().exec({ sql: 'SELECT clave, valor FROM ajustes', rowMode: 'object', callback: (f) => { v[f.clave] = f.valor; } });
    return v;
}

function guardar(cambios) {
    for (const [campo, valor] of Object.entries(cambios || {})) {
        if (!CAMPOS[campo]) continue;
        const texto = valor == null ? '' : String(valor).trim();
        // Un secreto vacío = no cambiarlo (la pantalla no lo conoce).
        if (CAMPOS[campo].secreto && texto === '') continue;
        db().exec({ sql: 'INSERT OR REPLACE INTO ajustes (clave, valor) VALUES (?, ?)', bind: [campo, texto] });
    }
}

function borrar(campos) {
    for (const c of campos || []) {
        if (CAMPOS[c]) db().exec({ sql: 'DELETE FROM ajustes WHERE clave = ?', bind: [c] });
    }
}

/** De los ajustes a process.env, como si fuera el .env del servidor. */
function entorno({ urlVuelta } = {}) {
    const v = leer();
    const env = {
        TICKETS_DB_PATH: '/datos/tickets.db',
        TICKETS_UPLOADS_DIR: '/datos/uploads',
        NOMINATIM_USER_AGENT: 'ticket-scanner (version sin servidor)',
        AUTH_MODE: 'navegador'
    };
    for (const [campo, def] of Object.entries(CAMPOS)) {
        if (!def.env) continue;
        const valor = (v[campo] || '').trim() || def.def || '';
        if (valor) env[def.env] = valor;
    }
    if (env.BANCO_API_URL) env.BANCO_API_URL = env.BANCO_API_URL.replace(/\/+$/, '');
    if (v.eb_pem && v.eb_app_id) {
        try { fs.writeFileSync(RUTA_CLAVE_BANCO, v.eb_pem); } catch (_) {}
        env.ENABLEBANKING_KEY_PATH = RUTA_CLAVE_BANCO;
    } else {
        try { if (fs.existsSync(RUTA_CLAVE_BANCO)) fs.unlinkSync(RUTA_CLAVE_BANCO); } catch (_) {}
    }
    if (urlVuelta) env.BANCO_REDIRECT_URL = urlVuelta;
    // El SDK de Gemini no arranca sin clave; hasta que se ponga, una que Google rechaza.
    if (!env.GEMINI_API_KEY) env.GEMINI_API_KEY = 'sin-configurar';
    return env;
}

function resumen() {
    const v = leer();
    const valores = {}, definidos = {};
    for (const [campo, def] of Object.entries(CAMPOS)) {
        definidos[campo] = Boolean((v[campo] || '').trim());
        if (!def.secreto) valores[campo] = (v[campo] || '').trim() || def.def || '';
    }
    let bytes = 0;
    try { bytes = fs._usoTotal(); } catch (_) {}
    return { valores, definidos, configurado: definidos.gemini_clave, bytes_archivos: bytes };
}

// --- Copia de seguridad ----------------------------------------------------------

const { zipSync, unzipSync, strToU8, strFromU8 } = require('fflate');

function exportar() {
    const pool = globalThis.__pool;
    const archivos = {
        'ticket-scanner.json': strToU8(JSON.stringify({ formato: 1, creada: new Date().toISOString() }))
    };
    for (const ruta of BASES_COPIA) {
        if (pool.getFileNames().includes(ruta)) archivos[ruta.split('/').pop()] = pool.exportFile(ruta);
    }
    return zipSync(archivos, { level: 0 });
}

async function dirPendiente(crear) {
    const raiz = await navigator.storage.getDirectory();
    return raiz.getDirectoryHandle(DIR_PENDIENTE, { create: crear });
}

/** Se valida y se deja preparada: se aplica al volver a arrancar, con las bases cerradas. */
async function prepararImportacion(bytes) {
    const datos = unzipSync(new Uint8Array(bytes));
    const meta = datos['ticket-scanner.json'];
    if (!meta || JSON.parse(strFromU8(meta)).formato !== 1 || !datos['tickets.db']) {
        throw Object.assign(new Error('Ese fichero no es una copia de seguridad de esta aplicación.'), { estado: 400 });
    }
    const dir = await dirPendiente(true);
    const f = await (await dir.getFileHandle('copia.zip', { create: true })).createWritable();
    await f.write(bytes);
    await f.close();
}

/** Al arrancar, antes de abrir ninguna base. */
async function aplicarImportacionPendiente(pool) {
    let dir;
    try { dir = await dirPendiente(false); } catch (_) { return false; }
    try {
        const archivo = await (await dir.getFileHandle('copia.zip')).getFile();
        const datos = unzipSync(new Uint8Array(await archivo.arrayBuffer()));
        for (const ruta of BASES_COPIA) {
            const nombre = ruta.split('/').pop();
            if (datos[nombre]) await pool.importDb(ruta, datos[nombre]);
            else if (pool.getFileNames().includes(ruta)) pool.unlink(ruta);
        }
        return true;
    } catch (_) {
        return false;
    } finally {
        const raiz = await navigator.storage.getDirectory();
        try { await raiz.removeEntry(DIR_PENDIENTE, { recursive: true }); } catch (_) {}
    }
}

// --- Rutas -----------------------------------------------------------------------

const router = express.Router();

router.get('/ajustes', (req, res) => res.json(resumen()));

router.put('/ajustes', (req, res) => {
    const cuerpo = req.body || {};
    borrar(cuerpo.borrar);
    guardar(cuerpo.valores);
    res.json({ ...resumen(), reiniciar: true });
});

router.get('/copia', (req, res) => {
    res.set('Content-Type', 'application/zip');
    res.send(Buffer.from(exportar()));
});

router.post('/copia', async (req, res) => {
    const archivo = (req._archivos || [])[0];
    if (!archivo) return res.status(400).json({ error: 'Falta el fichero de la copia.' });
    try {
        await prepararImportacion(archivo.bytes);
        res.json({ ok: true, reiniciar: true });
    } catch (e) {
        res.status(e.estado || 500).json({ error: e.message });
    }
});

module.exports = { router, entorno, resumen, aplicarImportacionPendiente, CAMPOS };
