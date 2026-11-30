'use strict';
/**
 * Lo que la aplicación usa de `crypto` de Node: hashes síncronos (sha1 y
 * sha256, con @noble/hashes) y randomUUID. No hay `sign`: banco.js firma con
 * WebCrypto cuando no lo encuentra (crearJwtAsync).
 */
const { sha256 } = require('@noble/hashes/sha2');
const { sha1 } = require('@noble/hashes/legacy');

const ALGORITMOS = { sha256, sha1 };

function createHash(nombre) {
    const alg = ALGORITMOS[String(nombre).toLowerCase().replace('-', '')];
    if (!alg) throw new Error(`Hash no disponible en el navegador: ${nombre}`);
    const h = alg.create();
    const api = {
        update(datos, cod) {
            h.update(typeof datos === 'string' ? Buffer.from(datos, cod || 'utf8') : new Uint8Array(datos));
            return api;
        },
        digest(cod) {
            const b = Buffer.from(h.digest());
            return cod ? b.toString(cod) : b;
        }
    };
    return api;
}

module.exports = {
    createHash,
    randomUUID: () => globalThis.crypto.randomUUID(),
    randomBytes: (n) => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(n))),
    webcrypto: globalThis.crypto
};
