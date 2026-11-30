'use strict';
/**
 * multer para el navegador: el archivo llega en req._archivos (del FormData
 * que manda la interfaz) y se guarda en el fs de nucleo/shims/fs.js con el
 * mismo diskStorage, filtro y límites que en el servidor.
 */
const fs = require('fs');
const path = require('path');

function multer({ storage, limits = {}, fileFilter } = {}) {
    return {
        single(campo) {
            return (req, res, cb) => {
                const archivo = (req._archivos || []).find(a => a.campo === campo);
                if (!archivo) return cb();
                const info = {
                    fieldname: campo,
                    originalname: archivo.nombre || 'archivo',
                    mimetype: archivo.tipo || 'application/octet-stream',
                    size: archivo.bytes.length
                };
                if (limits.fileSize && info.size > limits.fileSize) {
                    const e = new Error('File too large'); e.code = 'LIMIT_FILE_SIZE'; return cb(e);
                }
                const seguir = () => {
                    storage.destination(req, info, (e1, dir) => {
                        if (e1) return cb(e1);
                        storage.filename(req, info, (e2, nombre) => {
                            if (e2) return cb(e2);
                            const ruta = path.join(dir, nombre);
                            fs.writeFileSync(ruta, archivo.bytes);
                            req.file = { ...info, destination: dir, filename: nombre, path: ruta };
                            cb();
                        });
                    });
                };
                if (!fileFilter) return seguir();
                fileFilter(req, info, (e, ok) => {
                    if (e) return cb(e);
                    if (!ok) return cb();
                    seguir();
                });
            };
        }
    };
}

multer.diskStorage = (opciones) => opciones;
multer.memoryStorage = () => ({ destination: (r, f, cb) => cb(null, '/tmp'), filename: (r, f, cb) => cb(null, String(Date.now())) });

module.exports = multer;
