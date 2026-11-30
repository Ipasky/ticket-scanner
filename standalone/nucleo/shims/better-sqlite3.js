'use strict';
/**
 * Lo que la aplicación usa de better-sqlite3, sobre SQLite compilado a
 * WebAssembly (@sqlite.org/sqlite-wasm) con los ficheros en el almacenamiento
 * privado del navegador (OPFS, VFS "opfs-sahpool").
 *
 * La API es síncrona, como la de better-sqlite3: el código del servidor
 * (config/db.js, services/banco.js, controladores…) funciona sin cambios.
 * `globalThis.__sqlite3` lo prepara nucleo/entrada.js antes de cargar nada.
 */

function sqlite() {
    const s = globalThis.__sqlite3;
    if (!s) throw new Error('SQLite no está inicializado.');
    return s;
}

/** De lo que se pasa a run/get/all a lo que entiende bind(). */
function normalizarValor(v) {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
}

function convertirFila(fila) {
    if (!fila) return fila;
    for (const k of Object.keys(fila)) {
        const v = fila[k];
        if (v instanceof Uint8Array && typeof Buffer !== 'undefined' && !Buffer.isBuffer(v)) fila[k] = Buffer.from(v);
        else if (typeof v === 'bigint' && v <= BigInt(Number.MAX_SAFE_INTEGER) && v >= BigInt(Number.MIN_SAFE_INTEGER)) fila[k] = Number(v);
    }
    return fila;
}

class Statement {
    constructor(db, sql) {
        this.database = db;
        this.source = sql;
        this._stmt = db._compilar(sql);
        this.reader = this._stmt.columnCount > 0;
        this._pluck = false;
    }

    pluck(activo = true) { this._pluck = activo; return this; }

    _bind(args) {
        const st = this._stmt;
        st.reset(true);
        if (args.length === 1 && Array.isArray(args[0])) args = args[0];
        const n = st.parameterCount;
        if (!n) return;
        // Un objeto con nombres (better-sqlite3: claves sin el @ / : / $).
        if (args.length === 1 && args[0] && typeof args[0] === 'object' &&
            !(args[0] instanceof Uint8Array) && !(args[0] instanceof ArrayBuffer)) {
            const obj = args[0];
            const capi = sqlite().capi;
            const valores = [];
            for (let i = 1; i <= n; i += 1) {
                const nombre = capi.sqlite3_bind_parameter_name(st.pointer, i);
                const clave = nombre ? nombre.slice(1) : null;
                valores.push(normalizarValor(clave != null ? obj[clave] : undefined));
            }
            st.bind(valores);
            return;
        }
        st.bind(args.slice(0, n).map(normalizarValor));
    }

    run(...args) {
        this._bind(args);
        const st = this._stmt;
        while (st.step()) { /* consumir */ }
        st.reset();
        const capi = sqlite().capi;
        const p = this.database._db.pointer;
        return {
            changes: Number(capi.sqlite3_changes(p)),
            lastInsertRowid: Number(capi.sqlite3_last_insert_rowid(p))
        };
    }

    get(...args) {
        this._bind(args);
        const st = this._stmt;
        let fila;
        if (st.step()) fila = this._pluck ? st.get(0) : convertirFila(st.get({}));
        st.reset();
        if (this._pluck && fila instanceof Uint8Array) return Buffer.from(fila);
        return fila;
    }

    all(...args) {
        this._bind(args);
        const st = this._stmt;
        const filas = [];
        while (st.step()) filas.push(this._pluck ? st.get(0) : convertirFila(st.get({})));
        st.reset();
        return filas;
    }

    *iterate(...args) {
        for (const f of this.all(...args)) yield f;
    }

    columns() {
        return this._stmt.getColumnNames().map(name => ({ name }));
    }
}

class Database {
    constructor(ruta /*, opciones */) {
        const s = sqlite();
        this.name = ruta;
        this._db = new s.oo1.DB(ruta, 'c');
        this._cache = new Map();
        this.open = true;
    }

    _compilar(sql) {
        let st = this._cache.get(sql);
        if (!st) {
            st = this._db.prepare(sql);
            this._cache.set(sql, st);
        }
        return st;
    }

    prepare(sql) { return new Statement(this, sql); }

    exec(sql) { this._db.exec(sql); return this; }

    pragma(texto, opciones = {}) {
        const filas = [];
        this._db.exec({ sql: `PRAGMA ${texto}`, rowMode: 'object', callback: (f) => { filas.push(convertirFila(f)); } });
        if (opciones.simple) {
            const f = filas[0];
            return f ? f[Object.keys(f)[0]] : undefined;
        }
        return filas;
    }

    get inTransaction() {
        return sqlite().capi.sqlite3_get_autocommit(this._db.pointer) === 0;
    }

    transaction(fn) {
        const db = this;
        let n = 0;
        const envuelta = function (...args) {
            const anidada = db.inTransaction;
            const punto = `sp_${++n}_${Date.now()}`;
            db._db.exec(anidada ? `SAVEPOINT ${punto}` : 'BEGIN');
            try {
                const r = fn.apply(this, args);
                db._db.exec(anidada ? `RELEASE ${punto}` : 'COMMIT');
                return r;
            } catch (e) {
                try { db._db.exec(anidada ? `ROLLBACK TO ${punto}; RELEASE ${punto}` : 'ROLLBACK'); } catch (_) {}
                throw e;
            }
        };
        envuelta.deferred = envuelta.immediate = envuelta.exclusive = envuelta;
        return envuelta;
    }

    function() { throw new Error('db.function no está disponible en la versión sin servidor.'); }

    close() {
        if (!this.open) return;
        for (const st of this._cache.values()) { try { st.finalize(); } catch (_) {} }
        this._cache.clear();
        this._db.close();
        this.open = false;
    }
}

module.exports = Database;
module.exports.default = Database;
