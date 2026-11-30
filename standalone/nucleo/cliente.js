/**
 * Versión sin servidor — hilo principal. Se carga ANTES que app.js y hace que
 * la interfaz no note la diferencia: fetch, XMLHttpRequest y EventSource hacia
 * /api, /uploads y /banco los contesta el núcleo (un Web Worker con el código
 * del servidor) en lugar de la red.
 */
(function () {
    'use strict';

    const script = document.currentScript;
    const BASE = new URL('./', script ? script.src : location.href).pathname;   // "/ticket-scanner/"
    const RUTAS = /^\/(api|uploads|banco)(\/|$)/;

    window.TICKET_SCANNER_SIN_SERVIDOR = { base: BASE };

    /** La ruta "de servidor" de una URL si la contesta el núcleo; null si no. */
    function rutaDelNucleo(entrada) {
        let u;
        try { u = new URL(entrada, location.href); } catch (_) { return null; }
        if (u.origin !== location.origin) return null;
        let p = u.pathname;
        if (!RUTAS.test(p) && p.startsWith(BASE)) p = '/' + p.slice(BASE.length);
        return RUTAS.test(p) ? p + u.search : null;
    }

    // --- El worker -----------------------------------------------------------------
    const worker = new Worker(BASE + 'nucleo.js?v=' + __VERSION__, { type: 'module' });
    const pendientes = new Map();
    let siguienteId = 1;
    let listo;
    const estaListo = new Promise((ok, ko) => { listo = { ok, ko }; });

    worker.onmessage = (ev) => {
        const m = ev.data || {};
        if (m.tipo === 'listo') return listo.ok(m);
        if (m.tipo === 'fallo') { mostrarFallo(m.mensaje); return listo.ko(new Error(m.mensaje)); }
        const p = pendientes.get(m.id);
        if (!p) return;
        if (m.tipo === 'respuesta') { pendientes.delete(m.id); p.ok(m); }
        else if (m.tipo === 'cabeceras') { p.cabeceras && p.cabeceras(m); }
        else if (m.tipo === 'trozo') { p.trozo && p.trozo(m.texto); }
        else if (m.tipo === 'fin') { pendientes.delete(m.id); p.fin && p.fin(); }
    };
    worker.onerror = (e) => { mostrarFallo('El núcleo de la aplicación ha fallado: ' + (e.message || 'error desconocido')); };
    worker.postMessage({ tipo: 'arrancar', urlVuelta: location.origin + BASE + 'vuelta.html' });

    // Al salir de la página, soltar ya la base de datos: si no, la página
    // siguiente (o esta misma, guardada en la caché de "atrás") la encuentra ocupada.
    window.addEventListener('pagehide', () => { try { worker.terminate(); } catch (_) {} });
    window.addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });

    function mostrarFallo(texto) {
        const pintar = () => {
            const d = document.createElement('div');
            d.setAttribute('role', 'alert');
            d.style.cssText = 'position:fixed;inset:auto 12px 12px 12px;z-index:99999;padding:12px 14px;border-radius:8px;' +
                'background:#b3121b;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3)';
            d.textContent = texto + ' ';
            const b = document.createElement('button');
            b.textContent = 'Recargar';
            b.style.cssText = 'margin-left:8px;padding:4px 10px;border-radius:6px;border:1px solid #fff;background:transparent;color:#fff;cursor:pointer';
            b.onclick = () => location.reload();
            d.appendChild(b);
            document.body.appendChild(d);
        };
        if (document.body) pintar(); else document.addEventListener('DOMContentLoaded', pintar);
    }

    /** Petición al núcleo. Con `flujo`, para conexiones que quedan abiertas (SSE). */
    async function pedir({ metodo = 'GET', url, cabeceras = {}, cuerpo = null, flujo = null }) {
        await estaListo;
        const id = siguienteId++;
        const msg = { tipo: 'peticion', id, metodo, url, cabeceras };
        const transferir = [];
        if (cuerpo instanceof FormData) {
            msg.campos = [];
            msg.archivos = [];
            for (const [campo, valor] of cuerpo.entries()) {
                if (typeof valor === 'string') msg.campos.push([campo, valor]);
                else {
                    const bytes = await valor.arrayBuffer();
                    transferir.push(bytes);
                    msg.archivos.push({ campo, nombre: valor.name, tipo: valor.type, bytes: new Uint8Array(bytes) });
                }
            }
        } else if (cuerpo != null) {
            msg.cuerpo = cuerpo;
        }
        return new Promise((ok) => {
            pendientes.set(id, flujo ? { ok, ...flujo } : { ok });
            worker.postMessage(msg, transferir);
            if (flujo) flujo.alAbrir && flujo.alAbrir(id);
        });
    }
    const cerrarFlujo = (id) => { pendientes.delete(id); worker.postMessage({ tipo: 'cerrar', id }); };

    async function cuerpoDe(body, cabeceras) {
        if (body == null) return null;
        if (body instanceof FormData) return body;
        if (typeof body === 'string') return body;
        if (body instanceof URLSearchParams) {
            if (!cabeceras['content-type']) cabeceras['content-type'] = 'application/x-www-form-urlencoded';
            return body.toString();
        }
        if (body instanceof Blob) return await body.text();
        if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return new TextDecoder().decode(body);
        return String(body);
    }

    function aRespuesta(r) {
        const sinCuerpo = [101, 204, 205, 304].includes(r.estado);
        const resp = new Response(sinCuerpo ? null : r.cuerpo, { status: r.estado, headers: r.cabeceras });
        return resp;
    }

    // --- fetch ---------------------------------------------------------------------
    const fetchReal = window.fetch.bind(window);
    window.fetch = async function (entrada, opciones = {}) {
        const url = entrada instanceof Request ? entrada.url : String(entrada);
        const ruta = rutaDelNucleo(url);
        if (!ruta) return fetchReal(entrada, opciones);
        const cabeceras = {};
        new Headers((entrada instanceof Request ? entrada.headers : null) || undefined).forEach((v, k) => { cabeceras[k] = v; });
        new Headers(opciones.headers || undefined).forEach((v, k) => { cabeceras[k] = v; });
        const metodo = (opciones.method || (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase();
        let body = opciones.body;
        if (body == null && entrada instanceof Request && !['GET', 'HEAD'].includes(metodo)) body = await entrada.clone().text();
        const r = await pedir({ metodo, url: ruta, cabeceras, cuerpo: await cuerpoDe(body, cabeceras) });
        return aRespuesta(r);
    };

    // --- XMLHttpRequest (la subida de tiquets lo usa por la barra de progreso) ----
    const XHRReal = window.XMLHttpRequest;
    class XHR extends EventTarget {
        constructor() {
            super();
            this._real = new XHRReal();
            this._falso = false;
            this._cab = {};
            this.readyState = 0; this.status = 0; this.statusText = ''; this.responseText = ''; this.response = '';
            this.responseType = '';
            this.upload = new EventTarget();
            this._resp = null;
            const reenviar = (tipo) => this._real.addEventListener(tipo, (e) => {
                if (this._falso) return;
                this._copiar();
                this.dispatchEvent(new e.constructor(e.type, e));
                const h = this['on' + tipo]; if (typeof h === 'function') h.call(this, e);
            });
            ['load', 'error', 'abort', 'loadend', 'loadstart', 'progress', 'timeout', 'readystatechange'].forEach(reenviar);
            ['progress', 'load', 'error', 'abort', 'loadend', 'loadstart'].forEach((tipo) => this._real.upload.addEventListener(tipo, (e) => {
                if (!this._falso) this.upload.dispatchEvent(new e.constructor(e.type, e));
            }));
        }
        _copiar() {
            const r = this._real;
            this.readyState = r.readyState; this.status = r.status; this.statusText = r.statusText;
            try { this.responseText = r.responseText; } catch (_) {}
            this.response = r.response;
        }
        set withCredentials(v) { this._real.withCredentials = v; }
        get withCredentials() { return this._real.withCredentials; }
        set timeout(v) { this._real.timeout = v; }
        get timeout() { return this._real.timeout; }
        open(metodo, url, ...resto) {
            const ruta = rutaDelNucleo(url);
            this._falso = Boolean(ruta);
            this._metodo = metodo; this._ruta = ruta;
            if (!this._falso) { this._real.responseType = this.responseType; return this._real.open(metodo, url, ...resto); }
            this.readyState = 1;
        }
        setRequestHeader(k, v) { if (this._falso) this._cab[k.toLowerCase()] = v; else this._real.setRequestHeader(k, v); }
        getResponseHeader(k) { return this._falso ? (this._resp ? this._resp.headers.get(k) : null) : this._real.getResponseHeader(k); }
        getAllResponseHeaders() {
            if (!this._falso) return this._real.getAllResponseHeaders();
            let t = ''; if (this._resp) this._resp.headers.forEach((v, k) => { t += `${k}: ${v}\r\n`; }); return t;
        }
        overrideMimeType(t) { if (!this._falso) this._real.overrideMimeType(t); }
        abort() { if (!this._falso) this._real.abort(); }
        _evento(destino, tipo, extra = {}) {
            const e = new ProgressEvent(tipo, extra);
            destino.dispatchEvent(e);
            const h = destino['on' + tipo]; if (typeof h === 'function') h.call(destino, e);
        }
        async send(cuerpo) {
            if (!this._falso) return this._real.send(cuerpo);
            const total = cuerpo instanceof FormData
                ? [...cuerpo.values()].reduce((n, v) => n + (typeof v === 'string' ? v.length : v.size), 0)
                : (cuerpo ? String(cuerpo).length : 0);
            this._evento(this.upload, 'loadstart', { lengthComputable: true, loaded: 0, total });
            this._evento(this.upload, 'progress', { lengthComputable: true, loaded: total, total });
            this._evento(this.upload, 'load', { lengthComputable: true, loaded: total, total });
            try {
                const r = await pedir({ metodo: this._metodo.toUpperCase(), url: this._ruta, cabeceras: this._cab, cuerpo: await cuerpoDe(cuerpo, this._cab) });
                this._resp = aRespuesta(r);
                this.status = r.estado;
                const texto = await this._resp.clone().text();
                this.responseText = texto;
                this.response = this.responseType === 'json' ? JSON.parse(texto || 'null') : texto;
                this.readyState = 4;
                this._evento(this, 'readystatechange');
                this._evento(this, 'load');
            } catch (e) {
                this.readyState = 4;
                this._evento(this, 'error');
            }
            this._evento(this, 'loadend');
        }
    }
    window.XMLHttpRequest = XHR;

    // --- EventSource (avisos en tiempo real) ----------------------------------------
    const ESReal = window.EventSource;
    class ES extends EventTarget {
        constructor(url, opciones) {
            super();
            const ruta = rutaDelNucleo(url);
            if (!ruta && ESReal) return new ESReal(url, opciones);
            this.url = url; this.readyState = 0; this.withCredentials = false;
            this._id = null;
            let resto = '';
            pedir({
                url: ruta,
                cabeceras: { accept: 'text/event-stream' },
                flujo: {
                    alAbrir: (id) => { this._id = id; },
                    cabeceras: () => { this.readyState = 1; this._lanzar(new Event('open')); },
                    trozo: (t) => {
                        resto += t;
                        let i;
                        while ((i = resto.indexOf('\n\n')) >= 0) {
                            const bloque = resto.slice(0, i); resto = resto.slice(i + 2);
                            let tipo = 'message'; const datos = [];
                            for (const linea of bloque.split('\n')) {
                                if (linea.startsWith(':')) continue;
                                const [campo, ...v] = linea.split(':');
                                const valor = v.join(':').replace(/^ /, '');
                                if (campo === 'event') tipo = valor;
                                else if (campo === 'data') datos.push(valor);
                            }
                            if (datos.length) this._lanzar(new MessageEvent(tipo, { data: datos.join('\n') }));
                        }
                    },
                    fin: () => { this.readyState = 2; }
                }
            });
        }
        _lanzar(e) {
            this.dispatchEvent(e);
            const h = this['on' + e.type]; if (typeof h === 'function') h.call(this, e);
        }
        close() { this.readyState = 2; if (this._id) cerrarFlujo(this._id); }
    }
    ES.CONNECTING = 0; ES.OPEN = 1; ES.CLOSED = 2;
    window.EventSource = ES;

    // --- Fotos y PDFs: <img src="/uploads/…"> y enlaces ----------------------------
    // El navegador las pediría a la red, donde no existen: se cambian por una URL
    // local (blob:) con el archivo que guarda el núcleo.
    const blobs = new Map();
    function urlLocal(ruta) {
        if (!blobs.has(ruta)) {
            blobs.set(ruta, window.fetch(ruta).then(r => r.ok ? r.blob() : null).then(b => b ? URL.createObjectURL(b) : null).catch(() => null));
        }
        return blobs.get(ruta);
    }
    function revisar(el) {
        for (const attr of ['src', 'href']) {
            const v = el.getAttribute && el.getAttribute(attr);
            if (!v || v.startsWith('blob:')) continue;
            const ruta = rutaDelNucleo(v);
            if (!ruta || !ruta.startsWith('/uploads/')) continue;
            urlLocal(ruta).then((u) => { if (u && el.getAttribute(attr) === v) el.setAttribute(attr, u); });
        }
    }
    const observador = new MutationObserver((cambios) => {
        for (const c of cambios) {
            if (c.type === 'attributes') revisar(c.target);
            else for (const n of c.addedNodes) {
                if (n.nodeType !== 1) continue;
                revisar(n);
                n.querySelectorAll && n.querySelectorAll('img[src], a[href], source[src], iframe[src], embed[src], object[data]').forEach(revisar);
            }
        }
    });
    observador.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'href'] });

    // --- Primer arranque y acceso a Ajustes ---------------------------------------------
    const enAjustes = /\/ajustes\.html$/.test(location.pathname);
    const enVuelta = /\/vuelta\.html$/.test(location.pathname);
    estaListo.then((m) => {
        if (!m.configurado && !enAjustes && !enVuelta) location.replace(BASE + 'ajustes.html?primera=1');
    }).catch(() => {});

    if (!enAjustes && !enVuelta) {
        document.addEventListener('DOMContentLoaded', () => {
            const a = document.createElement('a');
            a.href = BASE + 'ajustes.html';
            a.title = 'Ajustes (claves y copia de seguridad)';
            a.setAttribute('aria-label', a.title);
            a.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9000;width:36px;height:36px;border-radius:50%;' +
                'display:flex;align-items:center;justify-content:center;opacity:.55;color:inherit;' +
                'background:var(--fondo-2, rgba(127,127,127,.15));border:1px solid var(--borde, rgba(127,127,127,.35))';
            a.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
            a.addEventListener('mouseenter', () => { a.style.opacity = '1'; });
            a.addEventListener('mouseleave', () => { a.style.opacity = '.55'; });
            document.body.appendChild(a);
        });
    }

    // Para ajustes.html y vuelta.html.
    window.TICKET_SCANNER_SIN_SERVIDOR.listo = estaListo;
})();
