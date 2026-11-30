/**
 * Reenviador de Enable Banking para ticket-scanner sin servidor.
 *
 * Enable Banking no permite llamadas desde una web (CORS), así que la app,
 * que corre entera en el navegador, le habla a este Worker y el Worker
 * reenvía la petición tal cual a https://api.enablebanking.com.
 *
 * - No guarda nada: ni peticiones, ni respuestas, ni claves.
 * - La clave privada nunca pasa por aquí: la app firma un JWT de 1 hora en el
 *   móvil y solo viaja ese JWT, en la cabecera Authorization.
 * - Solo atiende a los orígenes de ORIGENES_PERMITIDOS y solo a las rutas de
 *   la API que usa la app.
 * - Añade Psu-Ip-Address / Psu-User-Agent del usuario real: para el banco es
 *   "el usuario está delante" y esas lecturas no gastan el cupo diario.
 *
 * Variables (Settings → Variables and Secrets):
 *   ORIGENES_PERMITIDOS  Orígenes de la app, separados por comas.
 *                        p. ej. "https://ipasky.github.io,http://localhost:8080"
 *   APP_URL              (opcional) A dónde mandar al volver del banco, para
 *                        registrar en Enable Banking https://<worker>/vuelta.
 */
const API = 'https://api.enablebanking.com';

const RUTAS = [
  /^\/application$/,
  /^\/aspsps$/,
  /^\/auth$/,
  /^\/sessions$/,
  /^\/sessions\/[\w-]+$/,
  /^\/accounts\/[\w-]+\/(balances|transactions|details)$/
];
const METODOS = ['GET', 'POST', 'DELETE'];
const CABECERAS = ['authorization', 'content-type', 'accept'];

function origenes(env) {
  return String(env.ORIGENES_PERMITIDOS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
}

function cors(origen) {
  return {
    'Access-Control-Allow-Origin': origen,
    'Access-Control-Allow-Methods': METODOS.join(', '),
    // Psu-*: se admiten para no romper la petición, pero se ignoran (abajo se ponen las reales).
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Psu-Ip-Address, Psu-User-Agent',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Vuelta del banco: reenvía ?code=…&state=… a la app (sin abrir redirecciones a terceros).
    if (url.pathname === '/vuelta') {
      if (!env.APP_URL) return new Response('APP_URL no configurada', { status: 500 });
      const destino = new URL(env.APP_URL);
      for (const [k, v] of url.searchParams) destino.searchParams.set(k, v);
      return Response.redirect(destino.toString(), 302);
    }

    const origen = request.headers.get('Origin') || '';
    if (!origenes(env).includes(origen)) {
      return new Response('Origen no permitido', { status: 403 });
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origen) });
    }
    if (!METODOS.includes(request.method) || !RUTAS.some(r => r.test(url.pathname))) {
      return new Response('Ruta no permitida', { status: 404, headers: cors(origen) });
    }

    const cabeceras = new Headers();
    for (const c of CABECERAS) {
      const v = request.headers.get(c);
      if (v) cabeceras.set(c, v);
    }
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) cabeceras.set('Psu-Ip-Address', ip);
    const agente = request.headers.get('User-Agent');
    if (agente) cabeceras.set('Psu-User-Agent', agente);

    const respuesta = await fetch(API + url.pathname + url.search, {
      method: request.method,
      headers: cabeceras,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer()
    });

    const salida = new Headers(cors(origen));
    const tipo = respuesta.headers.get('Content-Type');
    if (tipo) salida.set('Content-Type', tipo);
    return new Response(respuesta.body, { status: respuesta.status, headers: salida });
  }
};
