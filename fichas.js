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
    // Los colores y clases de una ficha salen de tablas internas, pero la
    // ficha no tiene por qué fiarse: un valor que no sea un hex o una clase
    // sencilla no entra en el style/class (nada de CSS ni atributos nuevos
    // colados desde un dato externo).
    const colorSeguro = (c, defecto) =>
        /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(c || '')) ? String(c) : defecto;
    const claseSegura = c => String(c || '').split(/\s+/)
        .filter(x => /^[A-Za-z][\w-]*$/.test(x)).join(' ');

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
    // Con segundos: la hora a la que salió de la parada se lee entera.
    const horaSegTexto = ms => {
        const d = new Date(ms);
        return isNaN(d) ? '' : d.toTimeString().slice(0, 8);
    };

    // «4 min 32 s» / «38 s» / «1 h 05 min»: cuánto queda, en palabras.
    function cuentaLargaTexto(hasta, ahora) {
        const s = Math.round((hasta - (ahora || Date.now())) / 1000);
        if (s <= 0) return T('Llegando');
        if (s < 60) return s + ' s';
        const m = Math.floor(s / 60), r = s % 60;
        if (m < 60) return m + ' min ' + String(r).padStart(2, '0') + ' s';
        return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
    }

    // Pastilla de estado: qué es este dato y de cuándo. tipo: 'gps' |
    // 'estimado' | 'horario' | 'vivo'. Si el dato pasó su umbral, manda
    // «obsoleto» sobre cualquier otra etiqueta: es lo que hay que saber.
    function estadoPill(tipo, desde, umbralMs, obsoletoDeclarado, esFgc = false) {
        const edad = desde ? Date.now() - desde : 0;
        // El relé puede declarar stale una copia aún joven (origen caído
        // a los 20 s): esa declaración manda, no solo el umbral de edad.
        const obsoleto = !!obsoletoDeclarado || !!(desde && umbralMs && edad > umbralMs);
        const clase = obsoleto ? 'obsoleto' : (claseSegura(tipo) || 'vivo');
        const texto = obsoleto && esFgc ? T('Última posición conocida')
            : obsoleto ? T('Dato obsoleto')
            : tipo === 'gps' ? T('GPS en vivo')
            : tipo === 'estimado' ? T('Posición calculada')
            : tipo === 'horario' ? T('Según horario')
            : T('En vivo');
        // v230: «GPS en vivo · hace 46 s» se leía como una contradicción -¿está
        // en vivo o va atrasado?- y la respuesta es que los 46 s son del ÚLTIMO
        // dato del operador, no de la app. Una palabra lo deshace.
        const edadHtml = desde
            ? ` · ${obsoleto && esFgc ? '' : esc(T('actualizado')) + ' '}<span data-ficha-edad="${desde}">${esc(edadTexto(desde))}</span>` : '';
        // Y qué significa cada etiqueta, a un toque: tres palabras para tres
        // cosas distintas que antes había que adivinar.
        const explica = obsoleto ? T('Hace demasiado que no llega un dato nuevo de esta fuente.')
            : tipo === 'gps' ? T('Posición que manda el propio vehículo por GPS.')
            : tipo === 'estimado' ? T('El operador no da posición: se calcula con su horario y el recorrido de la línea.')
            : tipo === 'horario' ? T('Hora prevista en el horario. No es tiempo real.')
            : T('Dato que llega en directo de la fuente.');
        return `<span class="ficha-estado ficha-estado-${clase}" role="status"`
            + ` tabindex="0" title="${esc(explica)}" data-explica="${esc(explica)}"`
            + ` onclick="if(window.showToast)window.showToast(this.dataset.explica)">`
            + `<i aria-hidden="true"></i>${esc(texto)}${edadHtml}</span>`;
    }

    // Cuenta atrás viva: el texto se rehace cada segundo en el sitio.
    function cuentaHTML(hasta, clase) {
        if (!Number.isFinite(hasta)) return '';
        return `<span class="${claseSegura(clase) || 'ficha-cuenta'}" data-ficha-cuenta="${hasta}"`
            + ` aria-label="${esc(T('llega a las {t}', { t: horaTexto(hasta) }))}">`
            + `${esc(cuentaTexto(hasta))}</span>`;
    }

    // Cuenta atrás larga viva: minutos y segundos, rehaciéndose cada segundo.
    function cuentaLargaHTML(hasta, clase) {
        if (!Number.isFinite(hasta)) return '';
        return `<span class="${claseSegura(clase) || 'vp-cuenta'}" data-ficha-cuenta-larga="${hasta}"`
            + ` aria-label="${esc(T('llega a las {t}', { t: horaTexto(hasta) }))}">`
            + `${esc(cuentaLargaTexto(hasta))}</span>`;
    }

    /* Ficha de vehículo rediseñada (v184, foto R16 de Josep): cabecera con
       la línea y el destino en grande, y el tramo en curso como una línea
       de tiempo —de qué parada salió y a qué hora (con segundos), barra de
       progreso del tramo y siguiente parada con cuenta atrás viva en
       minutos y segundos y hora de llegada—. Debajo, próximas paradas y
       chips (retraso, vía, ocupación…). La salida estimada se marca
       «aprox.»; la observada al arrancar, no. */
    function vehiculoHTML(d) {
        const limpia = n => String(n || '').replace(/^(Barcelona|BCN)\s*[-–]\s*/i, '').trim();
        let h = `<div class="vp-cab"><span class="vp-l">${esc(d.linea || '')}</span>`
            + '<div class="vp-cab-txt">'
            + (d.destino ? `<div class="vp-rotulo">${esc(T('Destino'))}</div>`
                + `<div class="vp-destino vp-n">${esc(limpia(d.destino))}</div>` : '')
            + (d.origen ? `<div class="vp-origen">${esc(T('Origen'))}: ${esc(limpia(d.origen))}</div>` : '')
            + '</div>'
            + (d.estadoTipo ? estadoPill(d.estadoTipo, d.estadoDesde, d.estadoUmbral, d.estadoObsoleto, d.esFgc) : '')
            + '</div>';
        // v232: LO QUE DE VERDAD QUIERES SABER MIENTRAS ESPERAS.
        // Elegida la parada, el transporte y el destino, la pregunta deja de
        // ser «¿dónde está?» y pasa a ser «¿cuánto le falta para llegar AQUÍ,
        // donde estoy yo?». Esa cuenta va arriba del todo, en grande y con
        // segundos, porque los últimos treinta segundos son los que deciden
        // si corres o no. Solo sale en el vehículo que esperas.
        const esp = d.espera || (typeof window !== 'undefined' && window.Espera
            && window.Espera.clave && d.cogerClave && window.Espera.clave === d.cogerClave
            ? window.Espera : null);
        if (esp && Number.isFinite(esp.hasta)) {
            h += '<div class="vp-espera">'
                + `<div class="vp-espera-rotulo">${esc(T('Llega a tu parada en'))}</div>`
                + cuentaLargaHTML(esp.hasta, 'vp-espera-cuenta')
                + (esp.parada ? `<div class="vp-espera-parada">${esc(limpia(esp.parada))}</div>` : '')
                + '</div>';
        }
        // v214: un toque y a elegir dónde bajas. Sin texto de relleno:
        // la acción va arriba, grande, antes que el detalle del tramo.
        // v216: el botón lleva la clave del vehículo de ESTA ficha; si un
        // refresco registró otro, app.js lo rechaza en vez de coger otro bus.
        // La clave viene de ids externos (Renfe/FGC/TMB/AMB) y NO se interpola
        // en JavaScript: encodeURIComponent no escapa el apóstrofo, así que un
        // id con ' se salía de la cadena del onclick inline. Va como dato en
        // un atributo escapado y el handler, fijo, lo lee de dataset: el
        // navegador devuelve la clave exacta sin que nunca sea código.
        if (d.coger && !esp) h += '<button type="button" class="vp-coger" '
            + `data-coger-clave="${esc(d.cogerClave || '')}" `
            + 'onclick="event.stopPropagation();cogerVehiculo(this.dataset.cogerClave)">'
            + esc(T('Voy a cogerlo')) + '</button>';

        const filas = [];
        if (d.paradoEn) {
            filas.push('<div class="vp-tramo-fila vp-estado">'
                + '<i class="vp-punto vp-punto-aqui" aria-hidden="true">🛑</i>'
                + `<div class="vp-tramo-txt"><div class="vp-rotulo">${esc(T('Parado en'))}</div>`
                + `<div class="vp-parada vp-n">${esc(limpia(d.paradoEn))}</div></div>`
                + (Number.isFinite(d.paradoDesde)
                    ? `<div class="vp-hora-grande">${esc(horaSegTexto(d.paradoDesde))}</div>` : '')
                + '</div>');
        } else if (d.salioDe && !(Number.isFinite(d.salioEn) && d.salioEn > Date.now() + 30000)) {
            // nunca «salió de» con hora futura: aún no ha llegado ahí
            filas.push('<div class="vp-tramo-fila vp-estado">'
                + '<i class="vp-punto vp-punto-salida" aria-hidden="true"></i>'
                + `<div class="vp-tramo-txt"><div class="vp-rotulo">${esc(T('Salió de'))}</div>`
                + `<div class="vp-parada vp-n">${esc(limpia(d.salioDe))}</div></div>`
                // v230: fuera la hora de salida. A nadie le importa que saliera
                // a las 10:33:34 de La Rambla - Liceu: lo que dice algo es DE
                // DÓNDE salió, porque sitúa el vehículo en su recorrido. Y la
                // hora, además, era «aprox.» media vez: precisión de segundos
                // sobre un dato que no la tiene. La barra de progreso sigue
                // usándola por dentro, que para eso sí sirve.
                + '</div>');
        }
        if (Number.isFinite(d.salioEn) && Number.isFinite(d.llegaEn) && d.llegaEn > d.salioEn && !d.paradoEn) {
            const frac = Math.max(0, Math.min(1, (Date.now() - d.salioEn) / (d.llegaEn - d.salioEn)));
            filas.push('<div class="vp-progreso" aria-hidden="true">'
                + `<i data-ficha-progreso="${d.salioEn},${d.llegaEn}" style="width:${(frac * 100).toFixed(1)}%"></i></div>`);
        }
        if (d.siguiente) {
            filas.push('<div class="vp-tramo-fila vp-siguiente">'
                + '<i class="vp-punto vp-punto-siguiente" aria-hidden="true"></i>'
                + `<div class="vp-tramo-txt"><div class="vp-rotulo">${esc(T('Siguiente parada'))}</div>`
                + `<div class="vp-parada vp-n">${esc(limpia(d.siguiente))}</div></div>`
                + (Number.isFinite(d.llegaEn)
                    // v223: debajo va «arriba en» con la cuenta viva, no la hora.
                    // Cuando el vehículo está llegando, el contador grande pasa
                    // a «ARRIBANT» y se quedaba sin número: justo en el momento
                    // en que quieres saber si te da tiempo a bajar al andén,
                    // la ficha dejaba de decirte cuánto falta.
                    ? d.esFgc
                        ? '<div class="vp-cuenta-caja">' + cuentaLargaHTML(d.llegaEn)
                            + `<div class="vp-fgc-hora">${esc(horaTexto(d.llegaEn))}</div></div>`
                        : '<div class="vp-cuenta-caja">' + cuentaLargaHTML(d.llegaEn)
                        + `<div class="vp-llega-hora"${d.llegaEn - Date.now() <= 0 ? ' hidden' : ''}>`
                        + `${esc(T('llega en'))} `
                        + cuentaLargaHTML(d.llegaEn, 'vp-llega-cuenta') + '</div></div>'
                    : d.esFgc && Number.isFinite(d.anteriorFgc)
                        ? `<div class="vp-cuenta-caja"><div class="vp-fgc-hora">${esc(horaTexto(d.anteriorFgc))}</div><small>${esc(T('Previsión anterior'))}</small></div>`
                        : '')
                + '</div>');
        }
        if (d.esFgc && d.siguiente) {
            const fuente = d.fuenteHora || (Number.isFinite(d.anteriorFgc) || Number.isFinite(d.llegaEn) ? 'Previsión FGC' : 'Sin previsión de paso');
            h += `<div class="vp-fgc-fuente">${esc(T(fuente))}</div>`;
        }
        if (filas.length) h += `<div class="vp-tramo">${filas.join('')}</div>`;

        if (d.esFgc && d.siguiente && !Number.isFinite(d.llegaEn) && d.pasoLinea > Date.now()) {
            const texto = T('Próximo paso programado de la línea en {p}', {p: d.siguiente});
            h += `<div class="vp-paso-linea"><span>${esc(texto)}</span><b>${esc(horaTexto(d.pasoLinea))}</b></div>`;
        }
        const prox = (d.proximas || []).filter(p => p && p.nombre);
        if (prox.length) {
            const horario = prox.some(p => Number.isFinite(p.horario));
            h += `<div class="vp-tit vp-prox-tit"><span>${esc(T('Próximas paradas'))}</span>`
                + (horario ? `<span>${esc(T('Según horario'))}</span>` : '') + '</div>';
            h += '<ol class="vp-prox-lista">' + prox.map((p, i) =>
                `<li><span class="vp-prox-num">${i + 1}</span>`
                + `<span class="vp-n">${esc(limpia(p.nombre))}</span>`
                + (Number.isFinite(p.en)
                    ? cuentaLargaHTML(p.en, 'vp-prox-cuenta')
                        + `<b class="vp-t">${esc(horaTexto(p.en))}</b>`
                    : Number.isFinite(p.anterior)
                        ? `<span class="vp-prox-cuenta">${esc(T('Previsión anterior'))}</span><b class="vp-t">${esc(horaTexto(p.anterior))}</b>`
                    : Number.isFinite(p.horario)
                        ? `<b class="vp-t vp-programada">${esc(horaTexto(p.horario))}</b>`
                        : (p.texto ? `<b class="vp-t">${esc(p.texto)}</b>` : ''))
                + '</li>').join('') + '</ol>';
        }
        const chips = (d.chips || []).filter(Boolean);
        if (chips.length) {
            // Sin HTML crudo en chips: el texto puede llevar el id externo
            // del vehículo y se escapa siempre.
            h += '<div class="vp-chips">' + chips.map(c => {
                const clase = claseSegura(c.clase);
                return `<span class="vp-chip${clase ? ' ' + clase : ''}">${esc(c.texto || '')}</span>`;
            }).join('') + '</div>';
        }
        const color = colorSeguro(d.color, '#333');
        return `<div class="veh-pop" style="--c:${color};--ct:${colorSeguro(d.tinta, '#fff')};--cg:${colorSeguro(d.sobre, color)}">${h}</div>`;
    }

    // Tira de recorrido: de dónde viene → siguiente parada → destino.
    function recorridoHTML(puntos) {
        const ps = (puntos || []).filter(p => p && p.nombre);
        if (ps.length < 2) return '';
        return '<ol class="ficha-recorrido">' + ps.map(p =>
            `<li class="${claseSegura(p.clase)}"><i aria-hidden="true"></i>`
            + `<span>${esc(p.nombre)}</span>`
            + (p.detalle ? `<b>${esc(p.detalle)}</b>` : '')
            + '</li>').join('') + '</ol>';
    }

    /* v212: en móvil la ficha de vehículo ya no es un popup de Leaflet.
       Josep (foto 47 en v210) la seguía viendo cortada por la derecha:
       el globo depende de dónde caiga el marcador y del autoPan, y en
       una pantalla estrecha eso no garantiza nada. Ahora es una bottom
       sheet fija, anclada a left/right con safe-areas, alto acotado con
       scroll propio y cierre claro; el banner de instalar se aparta
       mientras está abierta. En escritorio se conserva el popup normal
       junto al vehículo. */
    let sheetEl = null, sheetContent = null, sheetOwner = null, sheetOnClose = null;

    function esMovilVehiculo() {
        if (typeof window === 'undefined') return false;
        if (typeof window.matchMedia === 'function')
            return window.matchMedia('(max-width: 699px)').matches;
        return Number(window.innerWidth) > 0 && Number(window.innerWidth) <= 699;
    }

    function aseguraSheet() {
        if (sheetEl || typeof document === 'undefined' || !document.body) return sheetEl;
        sheetEl = document.createElement('section');
        sheetEl.id = 'vehiculoSheet';
        sheetEl.className = 'vehiculo-sheet';
        sheetEl.hidden = true;
        sheetEl.setAttribute('role', 'dialog');
        sheetEl.setAttribute('aria-modal', 'false');
        sheetEl.setAttribute('aria-label', T('Ficha del vehículo'));
        sheetEl.innerHTML = `<button type="button" class="vehiculo-sheet-cerrar" aria-label="${esc(T('Cerrar'))}">✕</button>`
            + '<div class="vehiculo-sheet-contenido"></div>';
        document.body.appendChild(sheetEl);
        sheetContent = sheetEl.querySelector('.vehiculo-sheet-contenido');
        const cerrar = sheetEl.querySelector('.vehiculo-sheet-cerrar');
        if (cerrar) cerrar.addEventListener('click', () => cierraVehiculo());
        // Tocar/scrollar la sheet no debe mover el mapa de debajo.
        ['pointerdown', 'touchstart', 'mousedown', 'click', 'dblclick', 'wheel'].forEach(ev =>
            sheetEl.addEventListener(ev, e => { if (e && e.stopPropagation) e.stopPropagation(); },
                { passive: true }));
        if (typeof document.addEventListener === 'function') {
            document.addEventListener('keydown', e => {
                if (e && e.key === 'Escape' && sheetOwner) cierraVehiculo();
            });
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('resize', () => {
                if (sheetOwner && !esMovilVehiculo()) cierraVehiculo();
            });
        }
        return sheetEl;
    }

    function muestraVehiculo(owner, html, onOpen, onClose) {
        const el = aseguraSheet();
        if (!el || !sheetContent) return false;
        if (sheetOwner && sheetOwner !== owner && sheetOnClose) sheetOnClose();
        sheetOwner = owner;
        sheetOnClose = typeof onClose === 'function' ? onClose : null;
        sheetContent.innerHTML = html || '';
        sheetContent.scrollTop = 0;
        el.hidden = false;
        if (document.body && document.body.classList) {
            document.body.classList.add('ficha-vehiculo');
            document.body.classList.add('vehiculo-sheet-abierta');
        }
        if (typeof onOpen === 'function') onOpen();
        const cerrar = el.querySelector('.vehiculo-sheet-cerrar');
        if (cerrar && typeof cerrar.focus === 'function') {
            try { cerrar.focus({ preventScroll: true }); } catch (e) { /* foco opcional */ }
        }
        return true;
    }

    function cierraVehiculo(owner) {
        if (!sheetOwner || (owner && owner !== sheetOwner)) return false;
        const cb = sheetOnClose;
        sheetOwner = null;
        sheetOnClose = null;
        if (sheetEl) sheetEl.hidden = true;
        if (sheetContent) sheetContent.innerHTML = '';
        if (typeof document !== 'undefined' && document.body && document.body.classList) {
            document.body.classList.remove('ficha-vehiculo');
            document.body.classList.remove('vehiculo-sheet-abierta');
        }
        if (cb) cb();
        return true;
    }

    function vehiculoAbierto(owner) {
        return !!sheetOwner && (!owner || sheetOwner === owner);
    }

    function actualizaVehiculo(owner, html) {
        if (!vehiculoAbierto(owner) || !sheetContent) return false;
        const arriba = sheetContent.scrollTop || 0;
        sheetContent.innerHTML = html || '';
        sheetContent.scrollTop = arriba;
        return true;
    }

    /* Engancha un marcador: móvil -> bottom sheet (sin bindPopup ni
       autoPan); escritorio -> popup Leaflet normal junto al vehículo.
       getHTML se pide al abrir y al refrescar el popup, así la ficha
       nunca nace con datos de cuando apareció el marcador. */
    function enganchaVehiculo(marker, getHTML, onOpen, onClose, clave) {
        if (!marker || typeof marker.on !== 'function') return false;
        let popupAtado = false;
        const opcionesPopup = { className: 'veh-popup', closeButton: false,
            autoPan: true, keepInView: true,
            autoPanPaddingTopLeft: [54, 82], autoPanPaddingBottomRight: [54, 72],
            maxWidth: 292, offset: [0, -4] };
        marker.on('popupopen', () => {
            if (typeof document !== 'undefined' && document.body && document.body.classList)
                document.body.classList.add('ficha-vehiculo');
            if (marker.setPopupContent) marker.setPopupContent(getHTML());
            if (typeof onOpen === 'function') onOpen();
        });
        marker.on('popupclose', () => {
            if (typeof document !== 'undefined' && document.body && document.body.classList)
                document.body.classList.remove('ficha-vehiculo');
            if (typeof onClose === 'function') onClose();
        });
        marker.on('click', e => {
            // El panel del viaje ya es la ficha de esta unidad. Retirar
            // también el manejador que Leaflet enlazó al primer toque.
            if (clave && window.Espera?.clave === clave) {
                if (popupAtado && marker.unbindPopup) marker.unbindPopup();
                popupAtado = false;
                cierraVehiculo();
                if (window.map?.closePopup) window.map.closePopup();
                return;
            }
            if (esMovilVehiculo()) {
                if (e && e.originalEvent) {
                    if (e.originalEvent.stopPropagation) e.originalEvent.stopPropagation();
                    if (e.originalEvent.preventDefault) e.originalEvent.preventDefault();
                }
                if (popupAtado) {
                    if (marker.closePopup) marker.closePopup();
                    if (marker.unbindPopup) marker.unbindPopup();
                    popupAtado = false;
                }
                if (vehiculoAbierto(marker)) cierraVehiculo(marker);
                else muestraVehiculo(marker, getHTML(), onOpen, onClose);
                return;
            }
            if (vehiculoAbierto(marker)) cierraVehiculo(marker);
            if (!popupAtado && marker.bindPopup) {
                marker.bindPopup(getHTML(), opcionesPopup);
                popupAtado = true;
                if (marker.openPopup) marker.openPopup();
            }
            // Ya atado: el click interno de Leaflet abre/cierra el popup.
        });
        return true;
    }

    function tick() {
        if (typeof document === 'undefined' || document.hidden) return;
        const ahora = Date.now();
        document.querySelectorAll('[data-ficha-cuenta]').forEach(el => {
            const txt = cuentaTexto(Number(el.dataset.fichaCuenta), ahora);
            if (el.textContent !== txt) el.textContent = txt;
            el.classList.toggle('llegando', txt === T('Llegando'));
        });
        document.querySelectorAll('[data-ficha-cuenta-larga]').forEach(el => {
            const txt = cuentaLargaTexto(Number(el.dataset.fichaCuentaLarga), ahora);
            if (el.textContent !== txt) el.textContent = txt;
            const llega = txt === T('Llegando');
            el.classList.toggle('llegando', llega);
            // «arriba en Llegando» no es una frase: cuando ya no quedan
            // segundos que contar, la línea de abajo se calla y el contador
            // grande dice ARRIBANT, que es lo único que hay que saber.
            if (el.parentElement && el.parentElement.classList.contains('vp-llega-hora'))
                el.parentElement.hidden = llega;
        });
        document.querySelectorAll('[data-ficha-progreso]').forEach(el => {
            const [a, b] = String(el.dataset.fichaProgreso).split(',').map(Number);
            if (b > a) el.style.width = (Math.max(0, Math.min(1, (ahora - a) / (b - a))) * 100).toFixed(1) + '%';
        });
        document.querySelectorAll('[data-ficha-edad]').forEach(el => {
            const txt = edadTexto(Number(el.dataset.fichaEdad), ahora);
            if (el.textContent !== txt) el.textContent = txt;
        });
    }

    if (typeof document !== 'undefined' && typeof setInterval === 'function') {
        setInterval(tick, 1000);
    }

    const api = { edadTexto, cuentaTexto, cuentaLargaTexto, horaTexto, horaSegTexto,
        estadoPill, cuentaHTML, cuentaLargaHTML, vehiculoHTML, recorridoHTML, tick, esc,
        esMovilVehiculo, enganchaVehiculo, muestraVehiculo, cierraVehiculo,
        vehiculoAbierto, actualizaVehiculo };
    if (typeof window !== 'undefined') window.Fichas = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
