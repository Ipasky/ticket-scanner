/**
 * apariencia.js — temas y personalización, el mismo sistema que el panel del HPC.
 *
 * Catálogo:
 *   · Temas del panel HPC (Grafito, Medianoche, Arena, Hielo, Mínimo), cada uno
 *     con versión clara y oscura: se pintan con tokens en línea sobre :root.
 *   · Paletas del escáner (Cálida, Verde, …, Lima): las de siempre, por CSS
 *     (data-paleta en index.html).
 *   · Temas propios: guardados en este navegador.
 *
 * Encima, "Personalizar…": letra, acento, tarjetas, fondo y esquinas.
 *
 * Se carga en el <head> SIN defer: aplica el tema antes de pintar (sin parpadeo)
 * y monta el panel lateral cuando el documento está listo. Lo abre
 * Apariencia.abrir(). El claro/oscuro sigue siendo el de app.js (data-theme):
 * aquí solo se escucha para cambiar la versión del tema.
 *
 * Para otra app: cambiar TOKENS_HPC/tokensTema() por los nombres de sus variables.
 */
(function () {
    'use strict';

    const raiz = document.documentElement;

    // ------------------------------------------------------------- catálogo
    const ACENTOS = { azul: '#4f8cff', cian: '#2ec4d6', violeta: '#8b7cff', ambar: '#f0b429', grafito: '#9aa3b2' };

    // Base de los temas del panel (estilo.css del panel, tema Grafito)
    const BASE_HPC = {
        dark: {
            fondo: '#0f1115',
            fondoImg: 'radial-gradient(1200px 600px at 10% -10%, rgba(79,140,255,.10), transparent 60%), radial-gradient(900px 500px at 110% 10%, rgba(79,140,255,.06), transparent 60%)',
            tarjeta: { color: '#1a1d23', opacidad: 62, blur: 18 },
            opaca: '#1a1d23', texto: '#e9ebef', texto2: '#a4aab5',
            borde: 'rgba(255,255,255,.07)', bordeFuerte: 'rgba(255,255,255,.14)',
            casilla: 'rgba(255,255,255,.04)', ok: '#32d17a', mal: '#ff4d4f', aviso: '#f5b53f',
            sombra: '0 12px 32px rgba(0,0,0,.35)', puntoBorde: '#06101d',
        },
        light: {
            fondo: '#ededed',
            fondoImg: 'radial-gradient(1000px 500px at 0% 0%, rgba(79,140,255,.08), transparent 60%)',
            tarjeta: { color: '#ffffff', opacidad: 72, blur: 18 },
            opaca: '#ffffff', texto: '#14171c', texto2: '#545b67',
            borde: 'rgba(15,20,30,.07)', bordeFuerte: 'rgba(15,20,30,.13)',
            casilla: 'rgba(15,20,30,.035)', ok: '#1fa760', mal: '#e5383b', aviso: '#d9901a',
            sombra: '0 8px 26px rgba(20,25,35,.08)', puntoBorde: '#ffffff',
        },
    };

    // Los mismos temas que el panel (panel.js → PRESETS), por modo
    const PRESETS = [
        { clave: 'grafito', nombre: 'Grafito',
          dark:  { muestra: '#15181d', ajustes: {} },
          light: { muestra: '#ededed', ajustes: {} } },
        { clave: 'medianoche', nombre: 'Medianoche',
          dark:  { muestra: '#171333', ajustes: { acento: 'violeta',
            fondo: { tipo: 'degradado', grad: { tipo: 'aurora', c1: '#3b2a8c', c2: '#0b0d17', c3: '#1e3a8a', usar3: true } } } },
          light: { muestra: '#e7e3f7', ajustes: { acento: 'violeta',
            fondo: { tipo: 'degradado', grad: { tipo: 'aurora', c1: '#b9adf5', c2: '#eeecf7', c3: '#b4c8f2', usar3: true } } } } },
        { clave: 'arena', nombre: 'Arena',
          dark:  { muestra: '#1b1814', ajustes: { acento: 'ambar', fondo: { tipo: 'color', color: '#1b1814' },
            tarjeta: { color: '#2a251e', opacidad: 72, blur: 18 } } },
          light: { muestra: '#efebe4', ajustes: { acento: 'ambar', fondo: { tipo: 'color', color: '#efebe4' } } } },
        { clave: 'hielo', nombre: 'Hielo',
          dark:  { muestra: '#0d1a20', ajustes: { acento: 'cian',
            fondo: { tipo: 'degradado', grad: { tipo: 'radial', c1: '#16404b', c2: '#0b1418', usar3: false } } } },
          light: { muestra: '#e3eef2', ajustes: { acento: 'cian',
            fondo: { tipo: 'degradado', grad: { tipo: 'radial', c1: '#d3eef3', c2: '#e9eef2', usar3: false } } } } },
        { clave: 'minimo', nombre: 'Mínimo',
          dark:  { muestra: '#0c0c0d', ajustes: { acento: 'grafito', fondo: { tipo: 'color', color: '#0c0c0d' },
            tarjeta: { color: '#19191b', opacidad: 92, blur: 0 } } },
          light: { muestra: '#f3f3f1', ajustes: { acentoPropio: '#5d6573', fondo: { tipo: 'color', color: '#f3f3f1' },
            tarjeta: { color: '#ffffff', opacidad: 94, blur: 0 } } } },
    ];
    const PRESET = Object.fromEntries(PRESETS.map(p => [p.clave, p]));

    // Muestras de las paletas del escáner (las mismas que static/paletas.js del panel)
    const PALETAS = [{"clave":"original","nombre":"Cálida","claro":{"fondo":"#fff7ee","blob-1":"#ff8b6e","blob-2":"#ffb347","blob-3":"#ffd36b","acento":"#e2621c"},"oscuro":{"fondo":"#030a14","blob-1":"#0f3f86","blob-2":"#164a73","blob-3":"#5fb3c2","acento":"#a6eaf2"}},{"clave":"verde","nombre":"Verde","claro":{"fondo":"hsl(150 60% 95%)","blob-1":"hsl(160 65% 58%)","blob-2":"hsl(120 60% 64%)","blob-3":"hsl(75 85% 68%)","acento":"hsl(145 75% 38%)"},"oscuro":{"fondo":"hsl(165 70% 3%)","blob-1":"hsl(155 72% 20%)","blob-2":"hsl(172 55% 23%)","blob-3":"hsl(95 55% 50%)","acento":"hsl(145 80% 80%)"}},{"clave":"magenta","nombre":"Magenta","claro":{"fondo":"hsl(320 70% 97%)","blob-1":"hsl(322 82% 68%)","blob-2":"hsl(278 72% 72%)","blob-3":"hsl(348 92% 76%)","acento":"hsl(315 75% 38%)"},"oscuro":{"fondo":"hsl(280 60% 4%)","blob-1":"hsl(300 66% 24%)","blob-2":"hsl(268 55% 26%)","blob-3":"hsl(330 62% 56%)","acento":"hsl(315 80% 80%)"}},{"clave":"amarillo","nombre":"Amarillo","claro":{"fondo":"hsl(45 90% 95%)","blob-1":"hsl(45 95% 60%)","blob-2":"hsl(28 95% 64%)","blob-3":"hsl(60 92% 68%)","acento":"hsl(45 75% 30%)"},"oscuro":{"fondo":"hsl(32 60% 4%)","blob-1":"hsl(38 78% 24%)","blob-2":"hsl(22 62% 22%)","blob-3":"hsl(50 75% 52%)","acento":"hsl(45 80% 80%)"}},{"clave":"rojo","nombre":"Rojo","claro":{"fondo":"hsl(355 80% 97%)","blob-1":"hsl(355 85% 66%)","blob-2":"hsl(16 92% 66%)","blob-3":"hsl(335 75% 74%)","acento":"hsl(355 75% 38%)"},"oscuro":{"fondo":"hsl(350 60% 4%)","blob-1":"hsl(355 68% 24%)","blob-2":"hsl(338 50% 22%)","blob-3":"hsl(10 68% 54%)","acento":"hsl(355 80% 80%)"}},{"clave":"sobrio","nombre":"Sobrio","claro":{"fondo":"#faf9f6","blob-1":"#faf9f6","blob-2":"#faf9f6","blob-3":"#faf9f6","acento":"#333333"},"oscuro":{"fondo":"#151515","blob-1":"#151515","blob-2":"#151515","blob-3":"#151515","acento":"#cfcfcb"}},{"clave":"lima","nombre":"Lima","claro":{"fondo":"hsl(268 70% 97%)","blob-1":"hsl(262 90% 72%)","blob-2":"hsl(86 95% 60%)","blob-3":"hsl(285 75% 78%)","acento":"hsl(262 85% 48%)"},"oscuro":{"fondo":"hsl(262 55% 4%)","blob-1":"hsl(262 92% 34%)","blob-2":"hsl(86 100% 30%)","blob-3":"hsl(272 85% 46%)","acento":"hsl(86 100% 52%)"}}];
    const PALETA = Object.fromEntries(PALETAS.map(p => [p.clave, p]));

    // ------------------------------------------------------------- ajustes
    const BASE = {
        preset: null,          // tema del panel (sus colores siguen al modo) …
        paleta: 'original',    // … o paleta del escáner (por CSS) …
        // … o, si los dos son null, colores propios sobre la base del panel:
        acento: 'paleta',      // nombre de ACENTOS, o "paleta" = el de la paleta
        acentoPropio: null,
        tarjeta: null,         // { color, opacidad, blur } o null = las del tema
        fondo: { tipo: 'tema', color: '#0f1115', oscurecer: 35, img: null,
                 grad: { tipo: 'lineal', angulo: 135, c1: '#1d2c52', c2: '#0f1115', c3: '#3a2152', usar3: false } },
        letra: 'sans',
        radio: 14,
    };
    const clonar = o => JSON.parse(JSON.stringify(o));
    function mezclar(base, cambios) {
        const r = clonar(base);
        for (const [k, v] of Object.entries(cambios || {})) {
            r[k] = (v && typeof v === 'object' && !Array.isArray(v) && r[k] && typeof r[k] === 'object')
                ? mezclar(r[k], v) : clonar(v);
        }
        return r;
    }

    const leer = (k, def) => { try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (_) { return def; } };
    const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };

    function cargar() {
        const guardado = leer('apariencia', null);
        if (guardado) return mezclar(BASE, guardado);
        // Primera vez: se respeta la paleta que ya hubiera elegida
        let antigua = null;
        try { antigua = localStorage.getItem('paleta'); } catch (_) { /* nada */ }
        return mezclar(BASE, ajustesPaleta(PALETA[antigua] ? antigua : 'original'));
    }
    function ajustesPaleta(clave) {
        const sobrio = clave === 'sobrio';
        return { preset: null, paleta: clave, acento: 'paleta', acentoPropio: null, tarjeta: null,
                 fondo: { tipo: 'tema' }, letra: sobrio ? 'serif' : 'sans', radio: sobrio ? 8 : 14 };
    }
    let AJ = cargar();

    // ------------------------------------------------------------- modo
    const sistemaOscuro = () => window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
    const modo = () => raiz.dataset.theme || (sistemaOscuro() ? 'dark' : 'light');

    // Colores efectivos: los del tema del panel en el modo actual, o los guardados
    function colores() {
        if (AJ.preset && PRESET[AJ.preset]) {
            const p = PRESET[AJ.preset][modo()];
            const v = mezclar({ acento: 'azul', acentoPropio: null, tarjeta: null, fondo: clonar(BASE.fondo) }, p.ajustes);
            return { acento: v.acento, acentoPropio: v.acentoPropio, tarjeta: v.tarjeta, fondo: v.fondo };
        }
        return { acento: AJ.acento, acentoPropio: AJ.acentoPropio, tarjeta: AJ.tarjeta, fondo: AJ.fondo };
    }

    // ------------------------------------------------------------- pintar
    const hexARgb = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const textoSobre = h => { const [r, g, b] = hexARgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#111111' : '#ffffff'; };
    const rgba = (h, a) => `rgba(${hexARgb(h).join(',')}, ${a})`;

    function degradado(g) {
        const medio = g.usar3 ? `, ${g.c3}` : '';
        if (g.tipo === 'radial') return `radial-gradient(circle at 30% 20%, ${g.c1}${medio}, ${g.c2})`;
        if (g.tipo === 'aurora') {
            const segundo = g.usar3 ? g.c3 : g.c1;
            return [`radial-gradient(60% 55% at 12% 8%, ${g.c1}cc, transparent 70%)`,
                    `radial-gradient(50% 50% at 88% 18%, ${segundo}aa, transparent 70%)`,
                    `radial-gradient(70% 60% at 50% 115%, ${g.c1}77, transparent 70%)`].join(', ');
        }
        return `linear-gradient(${g.angulo}deg, ${g.c1}${medio}, ${g.c2})`;
    }

    const puestos = new Set();     // tokens que se han puesto en línea (para quitarlos)
    function poner(nombre, valor) { raiz.style.setProperty(nombre, valor); puestos.add(nombre); }
    function poner_acento(color) {
        poner('--acento', color); poner('--acento-texto', textoSobre(color));
        poner('--acento-suave', rgba(color, .16));
    }

    function aplicar() {
        for (const n of puestos) raiz.style.removeProperty(n);
        puestos.clear();
        const m = modo(), c = colores();
        const paleta = !AJ.preset && AJ.paleta && PALETA[AJ.paleta] ? AJ.paleta : null;

        if (paleta && paleta !== 'original') raiz.dataset.paleta = paleta; else delete raiz.dataset.paleta;
        raiz.dataset.letra = AJ.letra === 'serif' ? 'serif' : 'sans';

        if (!paleta) {
            // Base del panel HPC traducida a los tokens del escáner
            const b = BASE_HPC[m];
            poner('--fondo', b.fondo); poner('--fondo-img', b.fondoImg);
            poner('--blob-opacidad', '0'); poner('--grano-opacidad', '0');
            poner('--vidrio', rgba(b.tarjeta.color, b.tarjeta.opacidad / 100)); poner('--desenfoque', `${b.tarjeta.blur}px`);
            poner('--vidrio-linea', b.borde); poner('--superficie', b.opaca);
            poner('--borde', b.borde); poner('--borde-fuerte', b.bordeFuerte);
            poner('--texto', b.texto); poner('--texto-2', b.texto2);
            poner('--casilla', b.casilla); poner('--casilla-borde', b.borde);
            poner('--g', b.ok); poner('--o', b.aviso); poner('--r', b.mal); poner('--peligro', b.mal);
            poner('--sombra', b.sombra); poner('--punto-borde', b.puntoBorde);
            poner('color-scheme', m === 'dark' ? 'dark' : 'light');
            const a = c.acentoPropio || ACENTOS[c.acento] || ACENTOS.azul;
            poner_acento(a);
            poner('--superficie-2', rgba(a, .12));
            poner('--finde', rgba(a, .14)); poner('--finde-texto', a);
        } else if (c.acentoPropio || ACENTOS[c.acento]) {
            poner_acento(c.acentoPropio || ACENTOS[c.acento]);
        }

        // Retoques: tarjetas y fondo
        if (c.tarjeta) {
            poner('--vidrio', rgba(c.tarjeta.color, c.tarjeta.opacidad / 100));
            poner('--desenfoque', `${c.tarjeta.blur}px`);
        }
        const f = c.fondo;
        const sinManchas = () => { poner('--blob-opacidad', '0'); poner('--grano-opacidad', '0'); };
        if (f.tipo === 'color') { poner('--fondo', f.color); poner('--fondo-img', 'none'); sinManchas(); }
        else if (f.tipo === 'degradado') { poner('--fondo', f.grad.c2); poner('--fondo-img', degradado(f.grad)); sinManchas(); }
        else if (f.tipo === 'imagen' && f.img) {
            const o = f.oscurecer / 100;
            poner('--fondo', '#000'); poner('--fondo-img', `linear-gradient(rgba(0,0,0,${o}), rgba(0,0,0,${o})), url(${f.img})`);
            sinManchas();
        }

        poner('--radio', `${AJ.radio}px`);
        poner('--radio-control', `${Math.round(AJ.radio * 0.65)}px`);

        // Compatibilidad: el <head> de index.html sigue leyendo "paleta"
        try { paleta && paleta !== 'original' ? localStorage.setItem('paleta', paleta) : localStorage.removeItem('paleta'); } catch (_) {}
        requestAnimationFrame(() => {
            const fondo = getComputedStyle(raiz).getPropertyValue('--fondo').trim();
            document.querySelectorAll('meta[name="theme-color"]').forEach(x => { x.content = fondo; });
        });
    }

    function guardar() {
        if (!escribir('apariencia', AJ)) window.alert('No se pudo guardar: la imagen de fondo es demasiado grande.');
    }
    // Tras un cambio: pintar, guardar, refrescar controles y que la app repinte sus gráficas
    function cambiar(fn) {
        fn(AJ); aplicar(); guardar(); pintarControles();
        if (typeof window.repintarPorTema === 'function') { try { window.repintarPorTema(); } catch (_) { /* nada */ } }
    }
    // Retocar un color convierte el tema en propio (deja de seguir al modo)
    function cambiarColor(fn) {
        cambiar(a => {
            if (a.preset) { Object.assign(a, colores()); a.preset = null; a.paleta = null; }
            fn(a);
        });
    }

    aplicar();   // antes de pintar nada

    // Cambia el modo (lo decide app.js): el tema pone su versión clara u oscura
    new MutationObserver(() => { aplicar(); pintarControles(); }).observe(raiz, { attributes: true, attributeFilter: ['data-theme'] });
    if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        aplicar(); pintarControles();
        if (typeof window.repintarPorTema === 'function') { try { window.repintarPorTema(); } catch (_) { /* nada */ } }
    });

    // ------------------------------------------------------------- panel lateral
    const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    let D = null;                                  // el <dialog>
    const q = sel => D.querySelector(sel);
    const qa = sel => [...D.querySelectorAll(sel)];

    const HTML = `
<div class="ap-cab"><h3>Apariencia</h3><button type="button" class="ap-cerrar" aria-label="Cerrar">×</button></div>
<div class="ap-cuerpo">
  <section><span class="ap-etq">Temas</span><div class="ap-presets"></div></section>
  <section><span class="ap-etq">Modo</span>
    <div class="ap-seg" data-ctl="modo"><button type="button" data-v="auto">Auto</button><button type="button" data-v="light">Claro</button><button type="button" data-v="dark">Oscuro</button></div>
  </section>
  <details class="ap-personalizar"><summary>Personalizar…</summary>
    <section><span class="ap-etq">Letra</span>
      <div class="ap-seg" data-ctl="letra"><button type="button" data-v="sans">DM Sans</button><button type="button" data-v="serif" style="font-family:'TeX Gyre Pagella',serif">Pagella</button></div>
    </section>
    <section><span class="ap-etq">Color de acento</span><div class="ap-acentos"></div></section>
    <section><span class="ap-etq">Tarjetas</span>
      <label class="ap-control">Color <input type="color" data-ctl="t-color"></label>
      <label class="ap-control">Opacidad <input type="range" data-ctl="t-opacidad" min="15" max="100"><output></output></label>
      <label class="ap-control">Desenfoque <input type="range" data-ctl="t-blur" min="0" max="40"><output></output></label>
      <button type="button" class="ap-boton" data-ctl="t-reset">Usar las del tema</button>
    </section>
    <section><span class="ap-etq">Fondo</span>
      <div class="ap-seg" data-ctl="f-tipo"><button type="button" data-v="tema">Tema</button><button type="button" data-v="color">Color</button><button type="button" data-v="degradado">Degradado</button><button type="button" data-v="imagen">Imagen</button></div>
      <div class="ap-sub" data-fondo="color"><label class="ap-control">Color <input type="color" data-ctl="f-color"></label></div>
      <div class="ap-sub" data-fondo="degradado">
        <div class="ap-seg ap-peq" data-ctl="g-tipo"><button type="button" data-v="lineal">Lineal</button><button type="button" data-v="radial">Radial</button><button type="button" data-v="aurora">Aurora</button></div>
        <label class="ap-control" data-solo="lineal">Ángulo <input type="range" data-ctl="g-angulo" min="0" max="360" step="5"><output></output></label>
        <div class="ap-colores"><input type="color" data-ctl="g-c1" title="Color 1"><input type="color" data-ctl="g-c2" title="Color 2"><input type="color" data-ctl="g-c3" title="Color 3">
          <label><input type="checkbox" data-ctl="g-usar3"> 3 colores</label></div>
      </div>
      <div class="ap-sub" data-fondo="imagen">
        <label class="ap-control ap-subir">Elegir imagen <input type="file" accept="image/*" data-ctl="f-img"></label>
        <label class="ap-control">Oscurecer <input type="range" data-ctl="f-oscurecer" min="0" max="80"><output></output></label>
      </div>
    </section>
    <section><span class="ap-etq">Esquinas</span>
      <label class="ap-control">Radio <input type="range" data-ctl="radio" min="0" max="24"><output></output></label>
    </section>
    <section><span class="ap-etq">Guardar como tema propio</span>
      <div class="ap-fila"><input type="text" data-ctl="nombre" placeholder="Nombre del tema" maxlength="24"><button type="button" class="ap-boton" data-ctl="guardar">Guardar</button></div>
    </section>
    <button type="button" class="ap-boton ap-ancho" data-ctl="restablecer">Restablecer todo</button>
  </details>
</div>`;

    const propios = () => leer('temasPropios', []) || [];

    function muestraPaleta(p) {
        const v = p[modo() === 'dark' ? 'oscuro' : 'claro'];
        return { fondo: `radial-gradient(circle at 20% 25%, ${v['blob-1']} 0 30%, transparent 55%), radial-gradient(circle at 80% 75%, ${v['blob-3']} 0 30%, transparent 55%), ${v['blob-2']}`, acento: v.acento };
    }

    function pintarPresets() {
        const caja = q('.ap-presets');
        const boton = (nombre, fondo, acento, attrs, activo, borrable) =>
            `<button type="button" class="ap-preset${activo ? ' activo' : ''}" ${attrs}>
               <span class="ap-muestra" style="background:${fondo};box-shadow:inset -7px 0 0 ${acento}"></span>
               <span class="ap-nombre">${esc(nombre)}</span>${borrable ? '<span class="ap-borrar" title="Borrar">×</span>' : ''}</button>`;
        const lista = propios();
        caja.innerHTML =
            '<span class="ap-grupo">Panel HPC</span>' +
            PRESETS.map(p => { const v = p[modo()]; return boton(p.nombre, v.muestra,
                v.ajustes.acentoPropio || ACENTOS[v.ajustes.acento || 'azul'], `data-preset="${p.clave}"`, AJ.preset === p.clave, false); }).join('') +
            '<span class="ap-grupo">Escáner de tiquets</span>' +
            PALETAS.map(p => { const m = muestraPaleta(p); return boton(p.nombre, m.fondo, m.acento,
                `data-paleta="${p.clave}"`, !AJ.preset && AJ.paleta === p.clave, false); }).join('') +
            (lista.length ? '<span class="ap-grupo">Mis temas</span>' : '') +
            lista.map((t, i) => {
                const a = t.ajustes;
                const fondo = a.paleta && PALETA[a.paleta] ? muestraPaleta(PALETA[a.paleta]).fondo
                    : a.preset && PRESET[a.preset] ? PRESET[a.preset][modo()].muestra
                    : a.fondo && a.fondo.tipo === 'color' ? a.fondo.color : '#15181d';
                return boton(t.nombre, fondo, a.acentoPropio || ACENTOS[a.acento] || '#4f8cff', `data-propio="${i}"`, false, true);
            }).join('');
    }

    function pintarControles() {
        if (!D) return;
        pintarPresets();
        const c = colores(), m = modo();
        const seg = (ctl, v) => qa(`[data-ctl="${ctl}"] button`).forEach(b => b.classList.toggle('activo', b.dataset.v === v));
        const val = (ctl, v) => { const el = q(`[data-ctl="${ctl}"]`); if (el && el.value !== String(v)) el.value = v; };
        const sal = (ctl, t) => { const o = q(`[data-ctl="${ctl}"]`)?.parentElement.querySelector('output'); if (o) o.textContent = t; };

        seg('modo', raiz.dataset.theme || 'auto');
        seg('letra', AJ.letra);
        qa('.ap-acento').forEach(b => b.classList.toggle('activo',
            b.dataset.acento ? (!c.acentoPropio && b.dataset.acento === c.acento) : !!c.acentoPropio));
        q('.ap-acento[data-acento="paleta"]').hidden = !(!AJ.preset && AJ.paleta);

        const t = c.tarjeta || BASE_HPC[m].tarjeta;
        val('t-color', t.color); val('t-opacidad', t.opacidad); sal('t-opacidad', `${t.opacidad}%`);
        val('t-blur', t.blur); sal('t-blur', `${t.blur}px`);

        const f = c.fondo;
        seg('f-tipo', f.tipo);
        qa('.ap-sub').forEach(s => s.classList.toggle('visible', s.dataset.fondo === f.tipo));
        val('f-color', f.color); seg('g-tipo', f.grad.tipo);
        val('g-angulo', f.grad.angulo); sal('g-angulo', `${f.grad.angulo}°`);
        val('g-c1', f.grad.c1); val('g-c2', f.grad.c2); val('g-c3', f.grad.c3);
        q('[data-ctl="g-usar3"]').checked = !!f.grad.usar3;
        q('[data-ctl="g-c3"]').style.opacity = f.grad.usar3 ? 1 : .35;
        q('[data-solo="lineal"]').style.display = f.grad.tipo === 'lineal' ? '' : 'none';
        val('f-oscurecer', f.oscurecer); sal('f-oscurecer', `${f.oscurecer}%`);
        val('radio', AJ.radio); sal('radio', `${AJ.radio}px`);
    }

    function reducirImagen(fichero) {
        return new Promise((ok, mal) => {
            const img = new Image();
            img.onload = () => {
                const escala = Math.min(1, 1920 / img.width);
                const cv = document.createElement('canvas');
                cv.width = Math.round(img.width * escala); cv.height = Math.round(img.height * escala);
                cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                ok(cv.toDataURL('image/jpeg', 0.82));
            };
            img.onerror = mal;
            img.src = URL.createObjectURL(fichero);
        });
    }

    function montar() {
        D = document.createElement('dialog');
        D.className = 'apariencia'; D.setAttribute('aria-label', 'Apariencia');
        D.innerHTML = HTML;
        document.body.appendChild(D);

        q('.ap-acentos').innerHTML =
            '<button type="button" class="ap-acento" data-acento="paleta" title="El de la paleta" style="background:conic-gradient(#ff8b6e,#ffd36b,#5fb3c2,#8b7cff,#ff8b6e)"></button>' +
            Object.entries(ACENTOS).map(([n, col]) => `<button type="button" class="ap-acento" data-acento="${n}" title="${n}" style="background:${col}"></button>`).join('') +
            '<label class="ap-acento ap-propio" title="Elegir color"><input type="color" data-ctl="acento-propio"></label>';

        q('.ap-cerrar').onclick = () => D.close();
        D.addEventListener('click', e => { if (e.target === D) D.close(); });   // clic fuera

        // Galería
        q('.ap-presets').addEventListener('click', e => {
            const b = e.target.closest('.ap-preset'); if (!b) return;
            if (b.dataset.preset) {
                cambiar(a => { Object.assign(a, mezclar(BASE, { preset: b.dataset.preset, paleta: null, acento: 'azul', radio: 10 }), { letra: 'sans' }); });
            } else if (b.dataset.paleta) {
                cambiar(a => { Object.assign(a, mezclar(BASE, ajustesPaleta(b.dataset.paleta))); });
            } else if (b.dataset.propio) {
                const lista = propios(), i = +b.dataset.propio;
                if (e.target.classList.contains('ap-borrar')) {
                    if (window.confirm(`¿Borrar el tema "${lista[i].nombre}"?`)) { lista.splice(i, 1); escribir('temasPropios', lista); pintarPresets(); }
                    return;
                }
                cambiar(a => { Object.assign(a, mezclar(BASE, lista[i].ajustes)); });
            }
        });

        // Modo: lo aplica app.js (guarda y repinta); el observador cambia la versión del tema
        qa('[data-ctl="modo"] button').forEach(b => b.onclick = () => {
            if (typeof window.aplicarTema === 'function') window.aplicarTema(b.dataset.v);
            else if (b.dataset.v === 'auto') delete raiz.dataset.theme; else raiz.dataset.theme = b.dataset.v;
        });
        qa('[data-ctl="letra"] button').forEach(b => b.onclick = () => cambiar(a => { a.letra = b.dataset.v; }));

        qa('.ap-acento[data-acento]').forEach(b => b.onclick = () => cambiarColor(a => { a.acento = b.dataset.acento; a.acentoPropio = null; }));
        q('[data-ctl="acento-propio"]').oninput = e => cambiarColor(a => { a.acentoPropio = e.target.value; });

        const tarjeta = a => (a.tarjeta = a.tarjeta || clonar(BASE_HPC[modo()].tarjeta));
        q('[data-ctl="t-color"]').oninput = e => cambiarColor(a => { tarjeta(a).color = e.target.value; });
        q('[data-ctl="t-opacidad"]').oninput = e => cambiarColor(a => { tarjeta(a).opacidad = +e.target.value; });
        q('[data-ctl="t-blur"]').oninput = e => cambiarColor(a => { tarjeta(a).blur = +e.target.value; });
        q('[data-ctl="t-reset"]').onclick = () => cambiarColor(a => { a.tarjeta = null; });

        qa('[data-ctl="f-tipo"] button').forEach(b => b.onclick = () => cambiarColor(a => { a.fondo.tipo = b.dataset.v; }));
        q('[data-ctl="f-color"]').oninput = e => cambiarColor(a => { a.fondo.color = e.target.value; });
        qa('[data-ctl="g-tipo"] button').forEach(b => b.onclick = () => cambiarColor(a => { a.fondo.grad.tipo = b.dataset.v; }));
        q('[data-ctl="g-angulo"]').oninput = e => cambiarColor(a => { a.fondo.grad.angulo = +e.target.value; });
        ['c1', 'c2', 'c3'].forEach(k => { q(`[data-ctl="g-${k}"]`).oninput = e => cambiarColor(a => { a.fondo.grad[k] = e.target.value; }); });
        q('[data-ctl="g-usar3"]').onchange = e => cambiarColor(a => { a.fondo.grad.usar3 = e.target.checked; });
        q('[data-ctl="f-oscurecer"]').oninput = e => cambiarColor(a => { a.fondo.oscurecer = +e.target.value; });
        q('[data-ctl="f-img"]').onchange = async e => {
            const fichero = e.target.files[0]; if (!fichero) return;
            try { const datos = await reducirImagen(fichero); cambiarColor(a => { a.fondo.img = datos; a.fondo.tipo = 'imagen'; }); }
            catch (_) { window.alert('No se pudo leer la imagen.'); }
        };
        q('[data-ctl="radio"]').oninput = e => cambiar(a => { a.radio = +e.target.value; });

        q('[data-ctl="guardar"]').onclick = () => {
            const campo = q('[data-ctl="nombre"]'), nombre = campo.value.trim();
            if (!nombre) { campo.focus(); return; }
            const lista = propios().filter(t => t.nombre !== nombre);
            lista.push({ nombre, ajustes: clonar(AJ) });
            if (!escribir('temasPropios', lista)) { window.alert('No se pudo guardar el tema (¿imagen demasiado grande?).'); return; }
            campo.value = ''; pintarPresets();
        };
        q('[data-ctl="restablecer"]').onclick = () => {
            if (window.confirm('¿Volver al aspecto original del escáner?')) cambiar(a => { Object.keys(a).forEach(k => delete a[k]); Object.assign(a, mezclar(BASE, ajustesPaleta('original'))); });
        };

        pintarControles();
    }

    window.Apariencia = {
        abrir() { if (!D) montar(); pintarControles(); D.showModal(); },
        aplicar,
    };
})();
