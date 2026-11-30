/**
 * El "servidor de bolsillo": corre en un Web Worker y contesta las peticiones
 * que la interfaz hace a /api y /uploads con el mismo código que el servidor
 * (src/routes, src/controllers, src/services), sobre SQLite en WebAssembly.
 *
 * Mensajes del hilo principal (nucleo/cliente.js):
 *   { tipo: 'arrancar', urlVuelta }
 *   { tipo: 'peticion', id, metodo, url, cabeceras, cuerpo, campos, archivos, flujo }
 *   { tipo: 'cerrar', id }                       (el EventSource se ha cerrado)
 * Respuestas:
 *   { tipo: 'listo', configurado } | { tipo: 'fallo', mensaje }
 *   { tipo: 'respuesta', id, estado, cabeceras, cuerpo }
 *   { tipo: 'cabeceras', id, estado, cabeceras } + { tipo: 'trozo', id, texto } … + { tipo: 'fin', id }
 */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';

const ajustes = require('./ajustes');

let app = null;
const cola = [];
const abiertas = new Map();     // id -> req (para 'close' de las conexiones que quedan abiertas)

self.onmessage = (ev) => {
    const m = ev.data || {};
    if (m.tipo === 'arrancar') return arrancar(m).catch((e) => self.postMessage({ tipo: 'fallo', mensaje: String(e && e.message || e) }));
    if (m.tipo === 'cerrar') {
        const req = abiertas.get(m.id);
        if (req) { abiertas.delete(m.id); (req._alCerrar || []).forEach(f => { try { f(); } catch (_) {} }); }
        return;
    }
    if (m.tipo === 'peticion') {
        if (app) atender(m); else cola.push(m);
    }
};

async function arrancar({ urlVuelta }) {
    const sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: () => {} });
    // Al pasar de una página a otra (Ajustes → aplicación) el núcleo de la página
    // anterior tarda un momento en soltar los ficheros: se reintenta unos segundos
    // antes de dar por hecho que hay otra pestaña abierta.
    let pool, ultimo;
    for (let intento = 0; intento < 25 && !pool; intento += 1) {
        try {
            pool = await sqlite3.installOpfsSAHPoolVfs({
                name: 'opfs-sahpool', directory: '.ticket-scanner', initialCapacity: 16, forceReinitIfPreviouslyFailed: true
            });
        } catch (e) {
            ultimo = e;
            await new Promise(r => setTimeout(r, 300));
        }
    }
    if (!pool) {
        throw new Error('No se puede abrir el almacenamiento. ¿Está la aplicación abierta en otra pestaña o ventana? Ciérrala y recarga. (' + (ultimo && ultimo.message) + ')');
    }
    await pool.reserveMinimumCapacity(16);
    // El VFS por defecto: así también ATTACH DATABASE (estadísticas + banco) cae dentro.
    sqlite3.capi.sqlite3_vfs_register(sqlite3.capi.sqlite3_vfs_find(pool.vfsName), 1);
    globalThis.__sqlite3 = sqlite3;
    globalThis.__pool = pool;

    await ajustes.aplicarImportacionPendiente(pool);
    Object.assign(process.env, ajustes.entorno({ urlVuelta }));

    app = require('./app.js');

    // Las tareas de fondo del servidor, mientras la aplicación está abierta.
    try { require('../../src/services/geocodificacion').arrancarEnSegundoPlano(); } catch (_) {}
    try { require('../../src/services/divisas').arrancar(); } catch (_) {}
    try { require('../../src/services/lugares').arrancar(); } catch (_) {}
    try { require('../../src/services/banco').banco().arrancar({ retrasoMs: 5000 }); } catch (_) {}

    self.postMessage({ tipo: 'listo', configurado: ajustes.resumen().configurado });
    while (cola.length) atender(cola.shift());
}

function parsearConsulta(busqueda) {
    const q = {};
    for (const [k, v] of new URLSearchParams(busqueda)) {
        if (k in q) q[k] = [].concat(q[k], v); else q[k] = v;
    }
    return q;
}

function aBytes(cuerpo) {
    if (cuerpo == null) return new Uint8Array(0);
    if (cuerpo instanceof Uint8Array) return cuerpo;
    if (cuerpo instanceof ArrayBuffer) return new Uint8Array(cuerpo);
    if (typeof cuerpo === 'object') return new TextEncoder().encode(JSON.stringify(cuerpo));
    return new TextEncoder().encode(String(cuerpo));
}

function atender(m) {
    const url = new URL(m.url, 'http://local');
    const cabeceras = {};
    for (const [k, v] of Object.entries(m.cabeceras || {})) cabeceras[k.toLowerCase()] = v;

    const req = {
        method: m.metodo.toUpperCase(),
        url: url.pathname + url.search,
        originalUrl: url.pathname + url.search,
        path: url.pathname,
        baseUrl: '',
        query: parsearConsulta(url.search),
        params: {},
        headers: cabeceras,
        get: (n) => cabeceras[String(n).toLowerCase()],
        header: (n) => cabeceras[String(n).toLowerCase()],
        ip: '127.0.0.1',
        socket: { remoteAddress: '127.0.0.1' },
        connection: { remoteAddress: '127.0.0.1' },
        protocol: 'https',
        secure: true,
        _archivos: m.archivos || [],
        _alCerrar: [],
        on(ev, fn) { if (ev === 'close') this._alCerrar.push(fn); return this; }
    };
    const tipo = cabeceras['content-type'] || '';
    if (m.campos) {
        req.body = Object.fromEntries(m.campos);
    } else if (typeof m.cuerpo === 'string' && m.cuerpo && /json/i.test(tipo)) {
        try { req.body = JSON.parse(m.cuerpo); } catch (_) {
            return self.postMessage({ tipo: 'respuesta', id: m.id, estado: 400, cabeceras: { 'content-type': 'application/json' },
                cuerpo: JSON.stringify({ error: 'JSON mal formado.' }) });
        }
    } else if (typeof m.cuerpo === 'string' && m.cuerpo) {
        req.body = m.cuerpo;
    }

    const salida = { 'x-powered-by': 'ticket-scanner (navegador)' };
    let terminado = false, enFlujo = false;
    const res = {
        statusCode: 200,
        headersSent: false,
        locals: {},
        status(c) { res.statusCode = c; return res; },
        sendStatus(c) { res.statusCode = c; return res.end(String(c)); },
        set(k, v) {
            if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) salida[a.toLowerCase()] = String(b); }
            else salida[String(k).toLowerCase()] = String(v);
            return res;
        },
        header(k, v) { return res.set(k, v); },
        setHeader(k, v) { salida[String(k).toLowerCase()] = String(v); return res; },
        getHeader(k) { return salida[String(k).toLowerCase()]; },
        removeHeader(k) { delete salida[String(k).toLowerCase()]; },
        type(t) { salida['content-type'] = t; return res; },
        cookie() { return res; },
        clearCookie() { return res; },
        json(datos) {
            if (!salida['content-type']) salida['content-type'] = 'application/json; charset=utf-8';
            return res.end(JSON.stringify(datos));
        },
        send(datos) {
            if (datos != null && typeof datos === 'object' && !(datos instanceof Uint8Array) && !(datos instanceof ArrayBuffer)) return res.json(datos);
            if (typeof datos === 'string' && !salida['content-type']) salida['content-type'] = 'text/html; charset=utf-8';
            return res.end(datos);
        },
        redirect(a, b) {
            const [estado, destino] = typeof a === 'number' ? [a, b] : [302, a];
            res.statusCode = estado;
            salida.location = destino;
            return res.end();
        },
        flushHeaders() {
            if (enFlujo) return;
            enFlujo = true;
            res.headersSent = true;
            abiertas.set(m.id, req);
            self.postMessage({ tipo: 'cabeceras', id: m.id, estado: res.statusCode, cabeceras: salida });
        },
        write(trozo) {
            if (terminado) return false;
            res.flushHeaders();
            self.postMessage({ tipo: 'trozo', id: m.id, texto: typeof trozo === 'string' ? trozo : new TextDecoder().decode(aBytes(trozo)) });
            return true;
        },
        end(cuerpo) {
            if (terminado) return res;
            terminado = true;
            res.headersSent = true;
            if (enFlujo) {
                if (cuerpo != null) self.postMessage({ tipo: 'trozo', id: m.id, texto: String(cuerpo) });
                abiertas.delete(m.id);
                self.postMessage({ tipo: 'fin', id: m.id });
                return res;
            }
            const bytes = aBytes(cuerpo);
            const copia = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            self.postMessage({ tipo: 'respuesta', id: m.id, estado: res.statusCode, cabeceras: salida, cuerpo: copia }, [copia]);
            return res;
        },
        on() { return res; }
    };

    app.handle(req, res, (err) => {
        if (terminado) return;
        if (err) {
            console.error(err);
            res.status(err.status || err.statusCode || 500).json({ error: err.message || 'Error interno.' });
        } else {
            res.status(404).json({ error: `No existe: ${req.method} ${url.pathname}` });
        }
    });
}
