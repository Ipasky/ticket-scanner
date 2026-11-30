'use strict';
/**
 * Un `fs` síncrono mínimo para el código del servidor, guardado en una base
 * SQLite propia (archivos.db) dentro del almacenamiento privado del navegador.
 * Ahí viven las fotos y PDFs de los tiquets (/datos/uploads/…), la clave del
 * banco y el uso de Gemini.
 *
 * Las bases de datos (tickets.db, banco.db) no son ficheros de aquí: las lleva
 * el VFS de SQLite; existsSync las reconoce para que el código que comprueba si
 * existen siga funcionando.
 */
const path = require('path');

let base = null;
function db() {
    if (base) return base;
    const s = globalThis.__sqlite3;
    base = new s.oo1.DB('/datos/archivos.db', 'c');
    base.exec(`CREATE TABLE IF NOT EXISTS archivos (
        ruta TEXT PRIMARY KEY, datos BLOB, es_dir INTEGER NOT NULL DEFAULT 0, mtime INTEGER
    )`);
    return base;
}

const norm = (r) => path.resolve(String(r));

function fila(ruta) {
    return db().selectObject('SELECT ruta, datos, es_dir, mtime FROM archivos WHERE ruta = ?', [norm(ruta)]);
}

function errorNoExiste(ruta, op) {
    const e = new Error(`ENOENT: no such file or directory, ${op} '${ruta}'`);
    e.code = 'ENOENT';
    return e;
}

function esBaseSqlite(ruta) {
    const pool = globalThis.__pool;
    if (!pool) return false;
    try { return pool.getFileNames().includes(norm(ruta)); } catch (_) { return false; }
}

function existsSync(ruta) {
    const r = norm(ruta);
    if (fila(r)) return true;
    if (esBaseSqlite(r)) return true;
    // Un directorio existe si tiene algo dentro.
    return Boolean(db().selectValue('SELECT 1 FROM archivos WHERE ruta LIKE ? LIMIT 1', [r.replace(/\/$/, '') + '/%']));
}

function mkdirSync(ruta) {
    db().exec({ sql: 'INSERT OR IGNORE INTO archivos (ruta, es_dir, mtime) VALUES (?, 1, ?)', bind: [norm(ruta), Date.now()] });
}

function aBytes(datos, codificacion) {
    if (datos instanceof Uint8Array) return datos;
    if (datos instanceof ArrayBuffer) return new Uint8Array(datos);
    return Buffer.from(String(datos), typeof codificacion === 'string' ? codificacion : (codificacion && codificacion.encoding) || 'utf8');
}

function writeFileSync(ruta, datos, codificacion) {
    db().exec({
        sql: 'INSERT OR REPLACE INTO archivos (ruta, datos, es_dir, mtime) VALUES (?, ?, 0, ?)',
        bind: [norm(ruta), aBytes(datos, codificacion), Date.now()]
    });
}

function readFileSync(ruta, opciones) {
    const f = fila(ruta);
    if (!f || f.es_dir) throw errorNoExiste(ruta, 'open');
    const buf = Buffer.from(f.datos || new Uint8Array(0));
    const cod = typeof opciones === 'string' ? opciones : opciones && opciones.encoding;
    return cod ? buf.toString(cod) : buf;
}

function unlinkSync(ruta) {
    const r = norm(ruta);
    if (!fila(r)) throw errorNoExiste(ruta, 'unlink');
    db().exec({ sql: 'DELETE FROM archivos WHERE ruta = ?', bind: [r] });
}

function renameSync(origen, destino) {
    const o = norm(origen);
    if (!fila(o)) throw errorNoExiste(origen, 'rename');
    db().exec({ sql: 'DELETE FROM archivos WHERE ruta = ?', bind: [norm(destino)] });
    db().exec({ sql: 'UPDATE archivos SET ruta = ?, mtime = ? WHERE ruta = ?', bind: [norm(destino), Date.now(), o] });
}

function statSync(ruta) {
    const f = fila(ruta);
    if (!f) throw errorNoExiste(ruta, 'stat');
    return {
        size: f.datos ? f.datos.length : 0,
        mtimeMs: f.mtime || 0, mtime: new Date(f.mtime || 0),
        isFile: () => !f.es_dir, isDirectory: () => Boolean(f.es_dir)
    };
}

function unlink(ruta, cb) {
    try { unlinkSync(ruta); cb && cb(null); } catch (e) { cb && cb(e); }
}

/** Tamaño total guardado (para la pantalla de ajustes). */
function usoTotal() {
    return Number(db().selectValue('SELECT COALESCE(SUM(LENGTH(datos)), 0) FROM archivos') || 0);
}

module.exports = {
    existsSync, mkdirSync, writeFileSync, readFileSync, unlinkSync, renameSync, statSync, unlink,
    promises: {
        readFile: async (r, o) => readFileSync(r, o),
        writeFile: async (r, d, o) => writeFileSync(r, d, o),
        unlink: async (r) => unlinkSync(r)
    },
    _usoTotal: usoTotal,
    _db: db
};
