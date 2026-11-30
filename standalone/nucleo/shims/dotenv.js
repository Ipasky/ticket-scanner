'use strict';
// En el navegador no hay .env: la configuración la pone nucleo/entrada.js en
// process.env a partir de la pantalla de Ajustes.
module.exports = { config: () => ({ parsed: {} }) };
