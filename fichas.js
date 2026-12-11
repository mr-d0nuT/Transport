/* ============================================================================
   FICHAS — lo que se lee al tocar una parada o un vehículo
   ----------------------------------------------------------------------------
   Una sola voz para las tres fichas (parada, vehículo GPS y vehículo
   estimado): cuenta atrás viva que avanza cada segundo sin reabrir nada,
   edad del dato siempre visible y distinción honesta entre GPS, posición
   calculada y dato obsoleto. Antes cada ficha decía lo suyo a su manera y
   ninguna decía de cuándo era el dato: un icono podía llevar un minuto sin
   noticias y su ficha seguía sonando a directo.
   ========================================================================== */
(function () {
    'use strict';

    const T = (s, v) => (typeof window !== 'undefined' && typeof window.t === 'function'
        ? window.t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => (v || {})[k] ?? ''));
    const esc = s => String(s ?? '').replace(/[&<>"']/g,
        c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // «hace 8 s» / «hace 2 min»: la edad del dato, sin maquillar.
    function edadTexto(desde, ahora) {
        const s = Math.max(0, Math.round(((ahora || Date.now()) - desde) / 1000));
        if (s < 5) return T('ahora mismo');
        if (s < 60) return T('hace {s} s', { s });
        return T('hace {m} min', { m: Math.round(s / 60) });
    }

    // Cuenta atrás hasta un instante: «4:32», «38 s», «Llegando».
    function cuentaTexto(hasta, ahora) {
        const s = Math.round((hasta - (ahora || Date.now())) / 1000);
        if (s <= 20) return T('Llegando');
        if (s < 60) return s + ' s';
        const m = Math.floor(s / 60), r = s % 60;
        return m + ':' + String(r).padStart(2, '0');
    }

    const horaTexto = ms => {
        const d = new Date(ms);
        return isNaN(d) ? '' : d.toTimeString().slice(0, 5);
    };

    // Pastilla de estado: qué es este dato y de cuándo. tipo: 'gps' |
    // 'estimado' | 'horario' | 'vivo'. Si el dato pasó su umbral, manda
    // «obsoleto» sobre cualquier otra etiqueta: es lo que hay que saber.
    function estadoPill(tipo, desde, umbralMs) {
        const edad = desde ? Date.now() - desde : 0;
        const obsoleto = !!(desde && umbralMs && edad > umbralMs);
        const clase = obsoleto ? 'obsoleto' : tipo;
        const texto = obsoleto ? T('Dato obsoleto')
            : tipo === 'gps' ? T('GPS en vivo')
            : tipo === 'estimado' ? T('Posición calculada')
            : tipo === 'horario' ? T('Según horario')
            : T('En vivo');
        const edadHtml = desde
            ? ` · <span data-ficha-edad="${desde}">${esc(edadTexto(desde))}</span>` : '';
        return `<span class="ficha-estado ficha-estado-${clase}" role="status">`
            + `<i aria-hidden="true"></i>${esc(texto)}${edadHtml}</span>`;
    }

    // Cuenta atrás viva: el texto se rehace cada segundo en el sitio.
    function cuentaHTML(hasta, clase) {
        if (!Number.isFinite(hasta)) return '';
        return `<span class="${clase || 'ficha-cuenta'}" data-ficha-cuenta="${hasta}"`
            + ` aria-label="${esc(T('llega a las {t}', { t: horaTexto(hasta) }))}">`
            + `${esc(cuentaTexto(hasta))}</span>`;
    }

    // Tira de recorrido: de dónde viene → siguiente parada → destino.
    function recorridoHTML(puntos) {
        const ps = (puntos || []).filter(p => p && p.nombre);
        if (ps.length < 2) return '';
        return '<ol class="ficha-recorrido">' + ps.map(p =>
            `<li class="${p.clase || ''}"><i aria-hidden="true"></i>`
            + `<span>${esc(p.nombre)}</span>`
            + (p.detalle ? `<b>${p.detalle}</b>` : '')
            + '</li>').join('') + '</ol>';
    }

    function tick() {
        if (typeof document === 'undefined' || document.hidden) return;
        const ahora = Date.now();
        document.querySelectorAll('[data-ficha-cuenta]').forEach(el => {
            const txt = cuentaTexto(Number(el.dataset.fichaCuenta), ahora);
            if (el.textContent !== txt) el.textContent = txt;
            el.classList.toggle('llegando', txt === T('Llegando'));
        });
        document.querySelectorAll('[data-ficha-edad]').forEach(el => {
            const txt = edadTexto(Number(el.dataset.fichaEdad), ahora);
            if (el.textContent !== txt) el.textContent = txt;
        });
    }

    if (typeof document !== 'undefined' && typeof setInterval === 'function') {
        setInterval(tick, 1000);
    }

    const api = { edadTexto, cuentaTexto, horaTexto, estadoPill, cuentaHTML, recorridoHTML, tick, esc };
    if (typeof window !== 'undefined') window.Fichas = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
