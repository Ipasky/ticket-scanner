#!/usr/bin/env node
/**
 * Construye la versión sin servidor en standalone/dist: la interfaz de
 * src/public tal cual + el núcleo (el código del servidor empaquetado para un
 * Web Worker) + SQLite en WebAssembly. El resultado es una web estática para
 * GitHub Pages (o cualquier hosting estático).
 *
 *   BASE=/ticket-scanner/ node build.js      (la ruta donde se publica; def. "/")
 */
'use strict';
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const RAIZ = path.resolve(__dirname, '..');
const PUBLICO = path.join(RAIZ, 'src/public');
const DIST = path.join(__dirname, 'dist');
const BASE = ('/' + String(process.env.BASE || '/').replace(/^\/+|\/+$/g, '') + '/').replace(/\/+/g, '/');
const VERSION = new Date().toISOString().replace(/\D/g, '').slice(0, 14);

// Páginas que solo tienen sentido con servidor (login, portal).
const FUERA = new Set(['login.html', 'sin-identidad.html', 'sw.js']);
// Rutas absolutas de estáticos en la interfaz: pasan a colgar de BASE.
const ESTATICOS = ['apariencia.css', 'apariencia.js', 'app.js', 'i18n.js', 'pwa.js', 'sw.js', 'icono.svg',
    'manifest.webmanifest', 'index.html', 'privacidad.html', 'condiciones.html', 'fuentes/', 'iconos/'];

function copiar(origen, destino) {
    for (const e of fs.readdirSync(origen, { withFileTypes: true })) {
        const o = path.join(origen, e.name), d = path.join(destino, e.name);
        if (e.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copiar(o, d); }
        else if (!(origen === PUBLICO && FUERA.has(e.name))) { fs.copyFileSync(o, d); fs.chmodSync(d, 0o644); }
    }
}

function reescribir(texto) {
    for (const e of ESTATICOS) {
        const re = new RegExp(`(["'\`(])/${e.replace(/[.]/g, '\\.')}`, 'g');
        texto = texto.replace(re, `$1${BASE}${e}`);
    }
    return texto;
}

function recorrer(dir, fn) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) recorrer(p, fn); else fn(p);
    }
}

async function main() {
    fs.rmSync(DIST, { recursive: true, force: true });
    fs.mkdirSync(DIST, { recursive: true });

    // 1. La interfaz.
    copiar(PUBLICO, DIST);
    recorrer(DIST, (p) => {
        if (!/\.(html|js|css|webmanifest)$/.test(p)) return;
        fs.writeFileSync(p, reescribir(fs.readFileSync(p, 'utf8')));
    });

    // index.html: el cliente del núcleo, antes que cualquier otro script.
    const index = path.join(DIST, 'index.html');
    let html = fs.readFileSync(index, 'utf8');
    html = html.replace(/<head>/i, `<head>\n<script src="${BASE}nucleo-cliente.js?v=${VERSION}"></script>`);
    fs.writeFileSync(index, html);

    // pwa.js registra el service worker con alcance "/": aquí, BASE.
    const pwa = path.join(DIST, 'pwa.js');
    if (fs.existsSync(pwa)) {
        fs.writeFileSync(pwa, fs.readFileSync(pwa, 'utf8').replace(/scope:\s*['"]\/['"]/, `scope: '${BASE}'`));
    }

    // Manifiesto: instalable desde BASE.
    const man = path.join(DIST, 'manifest.webmanifest');
    const m = JSON.parse(fs.readFileSync(man, 'utf8'));
    Object.assign(m, { id: BASE, start_url: BASE, scope: BASE });
    fs.writeFileSync(man, JSON.stringify(m, null, 2));

    // 2. Las páginas propias (ajustes, vuelta del banco, service worker).
    for (const f of fs.readdirSync(path.join(__dirname, 'web'))) {
        let t = fs.readFileSync(path.join(__dirname, 'web', f), 'utf8').replace(/__VERSION__/g, VERSION)
            .replace(/"nucleo-cliente\.js"/g, `"nucleo-cliente.js?v=${VERSION}"`);
        fs.writeFileSync(path.join(DIST, f), t);
    }

    // 3. El núcleo (Web Worker) y el cliente (hilo principal).
    const shims = path.join(__dirname, 'nucleo/shims');
    await esbuild.build({
        entryPoints: [path.join(__dirname, 'nucleo/entrada.js')],
        outfile: path.join(DIST, 'nucleo.js'),
        bundle: true,
        format: 'esm',
        platform: 'browser',
        target: ['es2022'],
        minify: true,
        sourcemap: false,
        legalComments: 'none',
        nodePaths: [path.join(RAIZ, 'node_modules'), path.join(__dirname, 'node_modules')],
        alias: {
            'better-sqlite3': path.join(shims, 'better-sqlite3.js'),
            'express': path.join(shims, 'express.js'),
            'multer': path.join(shims, 'multer.js'),
            'dotenv': path.join(shims, 'dotenv.js'),
            'fs': path.join(shims, 'fs.js'),
            'crypto': path.join(shims, 'crypto.js'),
            'node:crypto': path.join(shims, 'crypto.js'),
            'path': 'path-browserify',
            'node:path': 'path-browserify'
        },
        inject: [path.join(shims, 'proceso.js')],
        define: { __dirname: '"/src/servicio"', __filename: '"/src/servicio/x.js"', global: 'globalThis' },
        logLevel: 'warning'
    });
    await esbuild.build({
        entryPoints: [path.join(__dirname, 'nucleo/cliente.js')],
        outfile: path.join(DIST, 'nucleo-cliente.js'),
        bundle: true, format: 'iife', platform: 'browser', target: ['es2020'], minify: true, legalComments: 'none',
        // GitHub Pages cachea 10 minutos: la versión en la URL obliga a pedir el núcleo nuevo.
        define: { __VERSION__: JSON.stringify(VERSION) }
    });
    fs.copyFileSync(require.resolve('@sqlite.org/sqlite-wasm/sqlite3.wasm'), path.join(DIST, 'sqlite3.wasm'));

    fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
    console.log(`Versión sin servidor construida en ${path.relative(RAIZ, DIST)} (BASE=${BASE}, versión ${VERSION}).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
