// Intro de arranque de ¡Vamos!: líneas de transporte que se dibujan y
// convergen en el dónut mientras el mapa carga detrás. Breve (1,75 s),
// saltable con toque o tecla y una vez por sesión: es una firma, no un peaje.
//
// v208/v211: la intro pide tocar la pantalla. Ese toque es el gesto que
// los navegadores exigen para conceder a la vez la pantalla completa y
// el audio. Se escucha al soltar/clicar (pointerup/touchend/click), no
// en pointerdown: Chrome puede denegar fullscreen y dejar el audio
// suspendido en la bajada, y la bandera compartida impedía reintentar
// en el click del mismo toque (solo se veía el fogonazo azul del tap
// highlight). Al tocar se ve «Entrant…», suena la melodía y la intro
// avanza/cierra enseguida. No atrapa: sin tocar se va sola y Saltar
// sigue cerrando al momento. Instalada standalone ya va sin barra del
// navegador: ahí el toque solo hace sonar la melodía y luego cierra.
(function () {
    'use strict';

    var DURACION_MS = 3200; // v180 ventana larga para tocar y oír la firma
    var CLAVE_SESION = 'somhi_intro_v240';
    var CLAVE_SONIDO = 'somhi_intro_sonido';

    var TEXTOS = {
        es: { nombre: '¡Vamos! En transporte público', saltar: 'Saltar', sonido: 'Activar sonido de la intro', silencio: 'Silenciar la intro', etiqueta: 'Presentación de ¡Vamos!', toca: 'Toca la pantalla para empezar', entrando: 'Entrando…' },
        ca: { nombre: 'Som-hi! Amb transport públic', saltar: 'Saltar', sonido: 'Activar el so de la intro', silencio: 'Silenciar la intro', etiqueta: 'Presentació de Som-hi!', toca: 'Toca la pantalla per començar', entrando: 'Entrant…' },
        en: { nombre: "Let's go! With public transport", saltar: 'Skip', sonido: 'Turn intro sound on', silencio: 'Mute the intro', etiqueta: "Let's go! introduction", toca: 'Tap the screen to start', entrando: 'Entering…' }
    };

    function idioma() {
        // La intro segueix l'idioma guardat; sense elecció, català per defecte.
        var lang = 'ca';
        try { lang = localStorage.getItem('busbcn_lang') || 'ca'; } catch (e) {}
        return TEXTOS[lang] ? lang : 'ca';
    }

    function sonidoActivado() {
        // v180: activado por defecto; solo un mute explícito guardado
        // ('0') lo apaga. Sin gesto el navegador prohíbe el audio: la
        // firma suena al primer toque en cualquier sitio de la intro.
        try { return localStorage.getItem(CLAVE_SONIDO) !== '0'; } catch (e) { return true; }
    }

    // Firma sonora: campana de salida (mi-sol-si-mi) sobre un grave suave.
    // Todo generado, nada descargado; si WebAudio falla, la intro sigue muda.
    function firmaSonora() {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
            var ctx = new AC();
            // v211: programar las notas solo con el contexto ya en
            // marcha. Si se programaban suspendido (pointerdown), el
            // reloj quedaba congelado y la melodía no se oía.
            if (ctx.state === 'suspended' && ctx.resume) {
                var reanuda = ctx.resume();
                if (reanuda && typeof reanuda.then === 'function') {
                    reanuda.then(function () { programaFirma(ctx); },
                                 function () { programaFirma(ctx); });
                    return;
                }
            }
            programaFirma(ctx);
        } catch (e) { /* sin sonido no pasa nada */ }
    }
    function programaFirma(ctx) {
        try {
            var salida = ctx.createGain();
            salida.gain.value = 0.12;
            salida.connect(ctx.destination);
            var notas = [659.25, 783.99, 987.77, 1318.51]; // E5 G5 B5 E6
            notas.forEach(function (freq, i) {
                var osc = ctx.createOscillator();
                var g = ctx.createGain();
                var t0 = ctx.currentTime + i * 0.13;
                osc.type = 'sine';
                osc.frequency.value = freq;
                g.gain.setValueAtTime(0, t0);
                g.gain.linearRampToValueAtTime(0.9, t0 + 0.02);
                g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85);
                osc.connect(g); g.connect(salida);
                osc.start(t0); osc.stop(t0 + 0.9);
            });
            var grave = ctx.createOscillator();
            var gg = ctx.createGain();
            grave.type = 'triangle';
            grave.frequency.setValueAtTime(164.81, ctx.currentTime);
            grave.frequency.exponentialRampToValueAtTime(329.63, ctx.currentTime + 0.55);
            gg.gain.setValueAtTime(0.0001, ctx.currentTime);
            gg.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + 0.12);
            gg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.05);
            grave.connect(gg); gg.connect(salida);
            grave.start(); grave.stop(ctx.currentTime + 1.1);
            setTimeout(function () { try { ctx.close(); } catch (e) {} }, 1400);
        } catch (e) { /* sin sonido no pasa nada */ }
    }

    /* La app no se pone a cargar hasta que la intro se va. Si arrancan a la
     * vez, la animación da tirones y la firma sonora se corta: la intro dura
     * un segundo y medio, es lo primero que se ve, y o se ve bien o sobra.
     * Este aviso tiene que salir SÍ O SÍ por todos los caminos, incluso si
     * no hay intro que enseñar, o la app se quedaría esperándolo. */
    var avisado = false;
    function viaLibre() {
        if (avisado) return;
        avisado = true;
        try { window.IntroVamos && (window.IntroVamos.fuera = true); } catch (e) {}
        try { window.dispatchEvent(new CustomEvent('introfuera')); } catch (e) {}
    }

    function arranca() {
        var splash = document.getElementById('splash-screen');
        if (!splash) { viaLibre(); return; }

        var yaVista = false;
        try {
            yaVista = sessionStorage.getItem(CLAVE_SESION) === '1';
            sessionStorage.setItem(CLAVE_SESION, '1');
        } catch (e) {}
        if (yaVista) { splash.remove(); viaLibre(); return; }

        var t = TEXTOS[idioma()];
        var reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        splash.setAttribute('role', 'dialog');
        splash.setAttribute('aria-label', t.etiqueta);

        var btnSaltar = splash.querySelector('.intro-saltar');
        var btnSonido = splash.querySelector('.intro-sonido');
        if (btnSaltar) btnSaltar.textContent = t.saltar;
        var nombre = splash.querySelector('.splash-name');
        if (nombre) nombre.textContent = t.nombre;
        var toca = splash.querySelector('.intro-toca-texto');
        if (toca) toca.textContent = t.toca;

        function esInstalada() {
            try {
                return (window.matchMedia &&
                    (window.matchMedia('(display-mode: standalone)').matches ||
                     window.matchMedia('(display-mode: fullscreen)').matches)) ||
                    window.navigator.standalone === true;
            } catch (e) { return false; }
        }
        function pantallaCompletaSiToca() {
            // Coordinado con el primer-gesto de app.js (v207) mediante
            // la bandera compartida: quien llegue primero pide la
            // pantalla completa y el otro no la vuelve a pedir.
            try {
                if (esInstalada() || document.fullscreenElement ||
                    window.__somhiPantallaCompletaPedida) return;
                var raiz = document.documentElement;
                var pedir = raiz && (raiz.requestFullscreen || raiz.webkitRequestFullscreen);
                if (!pedir) return;
                window.__somhiPantallaCompletaPedida = true;
                var r = pedir.call(raiz);
                if (r && typeof r.catch === 'function') {
                    // Denegada en pointerup: liberar la bandera para
                    // reintentar en el click del mismo toque.
                    r.catch(function () {
                        window.__somhiPantallaCompletaPedida = false;
                    });
                }
            } catch (e) {
                window.__somhiPantallaCompletaPedida = false;
            }
        }

        var sonado = false;
        function pintaSonido() {
            if (!btnSonido) return;
            var on = sonidoActivado();
            btnSonido.setAttribute('aria-pressed', on ? 'true' : 'false');
            btnSonido.setAttribute('aria-label', on ? t.silencio : t.sonido);
            btnSonido.classList.toggle('intro-sonido-on', on);
        }
        function suenaSiToca() {
            if (!sonado && sonidoActivado()) { sonado = true; firmaSonora(); }
        }
        pintaSonido();

        var cerrada = false;
        var temporizador = null;
        function cierra() {
            if (cerrada) return;
            cerrada = true;
            clearTimeout(temporizador);
            document.removeEventListener('keydown', alTeclar, true);
            splash.classList.add('intro-fuera');
            // Vía libre en cuanto empieza a irse, no cuando termina de
            // desvanecerse: durante ese fundido ya no hay animación que
            // proteger y así el mapa no llega tarde.
            viaLibre();
            setTimeout(function () { splash.remove(); }, reducido ? 60 : 380);
        }
        function alTeclar(e) {
            // v216: solo Enter/Espacio/Escape cierran; teclear en un buscador
            // o pulsar flechas no debe saltarse la intro ni pedir fullscreen.
            if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar' && e.key !== 'Escape') return;
            pantallaCompletaSiToca();
            suenaSiToca();
            cierra();
        }

        var avanzando = false;
        var ultimoToque = -10000;
        function dentroDe(e, selector) {
            var destino = e && e.target;
            return !!(destino && typeof destino.closest === 'function' &&
                      destino.closest(selector));
        }
        function alTocar(e) {
            if (cerrada) return;
            if (dentroDe(e, '.intro-sonido')) return;
            var ahora = (e && typeof e.timeStamp === 'number') ? e.timeStamp : Date.now();
            if (dentroDe(e, '.intro-saltar')) {
                if (e && e.preventDefault) e.preventDefault();
                // Saltar no atrapa ni hace esperar la melodía: pantalla
                // completa y dentro al momento.
                pantallaCompletaSiToca();
                cierra();
                return;
            }
            if (avanzando) {
                // pointerup + touchend + click son el mismo toque: no
                // repetir melodía ni cerrar por accidente. Pero el
                // click sí reintenta fullscreen si pointerup fue
                // denegado (la bandera ya se liberó al rechazar).
                if (ahora - ultimoToque < 900) {
                    if (e && e.type === 'click') pantallaCompletaSiToca();
                    return;
                }
                cierra();
                return;
            }
            avanzando = true;
            ultimoToque = ahora;
            if (e && e.preventDefault) e.preventDefault();
            // El toque que pide la intro: pantalla completa + melodía
            // y avance visible inmediato, sin fogonazo azul.
            pantallaCompletaSiToca();
            splash.classList.add('intro-tocada');
            if (toca) toca.textContent = t.entrando;
            suenaSiToca();
            clearTimeout(temporizador);
            // La melodía sigue sonando sobre el mapa; no hace falta
            // retener la intro 1,4 s para que se note el avance.
            temporizador = setTimeout(cierra, reducido ? 250 : 750);
        }
        splash.addEventListener('pointerup', alTocar);
        splash.addEventListener('touchend', alTocar, { passive: false });
        splash.addEventListener('click', alTocar);
        document.addEventListener('keydown', alTeclar, true);
        if (btnSonido) {
            btnSonido.addEventListener('click', function (e) {
                e.stopPropagation();
                var on = !sonidoActivado();
                try { localStorage.setItem(CLAVE_SONIDO, on ? '1' : '0'); } catch (err) {}
                pintaSonido();
                if (on && !sonado) { sonado = true; firmaSonora(); }
            });
        }

        temporizador = setTimeout(cierra, reducido ? 450 : DURACION_MS);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', arranca);
    } else {
        arranca();
    }

    // Para los tests de invariantes y por si la app quiere repetirla a mano.
    window.IntroVamos = { DURACION_MS: DURACION_MS, CLAVE_SESION: CLAVE_SESION,
        firmaSonora: firmaSonora, sonidoActivado: sonidoActivado,
        fuera: false, viaLibre: viaLibre };
})();
