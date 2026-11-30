'use strict';
/**
 * Un Express mínimo para el navegador: lo justo para montar las rutas del
 * servidor (routes/*.js) tal cual y contestar las peticiones que la interfaz
 * hace a /api. No hay red: las peticiones llegan del hilo principal por
 * mensajes (nucleo/entrada.js) y la respuesta vuelve igual.
 */

function compilarRuta(ruta, prefijo) {
    const claves = [];
    const limpia = ruta === '/' ? '' : ruta.replace(/\/+$/, '');
    const patron = limpia.replace(/[.+*?^${}()|[\]\\]/g, '\\$&').replace(/\\?:(\w+)/g, (_, k) => {
        claves.push(k);
        return '([^/]+)';
    });
    const re = new RegExp('^' + patron + (prefijo ? '(?=/|$)' : '/?$'), 'i');
    return { re, claves };
}

function crearRouter() {
    const capas = [];

    function router(req, res, next) { return router.handle(req, res, next); }

    router.use = (ruta, ...hs) => {
        if (typeof ruta !== 'string') { hs.unshift(ruta); ruta = '/'; }
        for (const h of hs.flat()) capas.push({ metodo: null, ...compilarRuta(ruta, true), h });
        return router;
    };
    for (const m of ['get', 'post', 'put', 'delete', 'patch', 'all']) {
        router[m] = (ruta, ...hs) => {
            for (const h of hs.flat()) capas.push({ metodo: m === 'all' ? '*' : m.toUpperCase(), ...compilarRuta(ruta, false), h });
            return router;
        };
    }

    router.handle = (req, res, fin) => {
        let i = 0;
        const rutaBase = req.path;
        const baseUrlAntes = req.baseUrl || '';
        const siguiente = (err) => {
            // Restaurar lo que un sub-router hubiera cambiado.
            req.path = rutaBase;
            req.baseUrl = baseUrlAntes;
            if (err === 'router') return fin();
            while (i < capas.length) {
                const c = capas[i++];
                if (c.metodo && c.metodo !== '*' && c.metodo !== req.method &&
                    !(c.metodo === 'GET' && req.method === 'HEAD')) continue;
                const m = c.re.exec(rutaBase);
                if (!m) continue;
                const aridad = c.h.length;
                if (err && aridad !== 4) continue;
                if (!err && aridad === 4) continue;
                const params = { ...(req.params || {}) };
                c.claves.forEach((k, n) => { params[k] = decodeURIComponent(m[n + 1]); });
                req.params = params;
                if (c.metodo === null) {
                    const consumido = m[0];
                    req.baseUrl = baseUrlAntes + consumido;
                    req.path = rutaBase.slice(consumido.length) || '/';
                }
                try {
                    const r = err ? c.h(err, req, res, siguiente) : c.h(req, res, siguiente);
                    if (r && typeof r.then === 'function') r.catch(siguiente);
                } catch (e) {
                    siguiente(e);
                }
                return;
            }
            fin(err);
        };
        siguiente();
    };
    return router;
}

function express() {
    const app = crearRouter();
    app.set = () => app;
    app.listen = () => ({ close() {} });
    app.disable = app.enable = () => app;
    return app;
}

express.Router = crearRouter;
// El cuerpo ya llega interpretado (JSON → objeto): los parsers no hacen nada.
express.json = () => (req, res, next) => next();
express.urlencoded = () => (req, res, next) => next();
express.static = () => (req, res, next) => next();

module.exports = express;
module.exports.default = express;
