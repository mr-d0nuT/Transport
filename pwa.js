// Instal·lació PWA: Android/Chrome amb beforeinstallprompt i iOS amb
// instrucció discreta (Safari no exposa prompt programàtic). Botó propi,
// mai molest: si es descarta, no torna en 30 dies; si ja està instal·lada
// (standalone), no surt mai.
(function () {
    'use strict';
    var TEXTOS = {
        ca: { instal: 'Instal·la Som-hi!', ios: 'Per instal·lar: Compartir → Afegeix a la pantalla d’inici', tanca: 'Tanca' },
        es: { instal: 'Instala Som-hi!', ios: 'Para instalar: Compartir → Añadir a pantalla de inicio', tanca: 'Cerrar' },
        en: { instal: 'Install Som-hi!', ios: 'To install: Share → Add to Home Screen', tanca: 'Close' }
    };
    function idioma() {
        var g = null;
        try { g = localStorage.getItem('busbcn_lang'); } catch (e) {}
        return TEXTOS[g] ? g : 'ca';
    }
    function instalLada() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
            || window.navigator.standalone === true;
    }
    function descartada() {
        try {
            var quan = Number(localStorage.getItem('somhi_instal_descartada') || 0);
            return Date.now() - quan < 30 * 24 * 3600 * 1000;
        } catch (e) { return false; }
    }
    var boto = document.getElementById('installFab');
    if (!boto || instalLada() || descartada()) return;
    var promptEvent = null;
    var esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent || '')
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var text = boto.querySelector('.install-text');
    var tanca = boto.querySelector('.install-tanca');

    function pinta() {
        var t = TEXTOS[idioma()];
        if (text) text.textContent = promptEvent ? t.instal : t.ios;
        if (tanca) tanca.setAttribute('aria-label', t.tanca);
        boto.hidden = !(promptEvent || esIOS);
    }
    window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        promptEvent = e;
        pinta();
    });
    window.addEventListener('appinstalled', function () {
        promptEvent = null;
        boto.hidden = true;
    });
    boto.addEventListener('click', function (e) {
        if (e.target === tanca) {
            try { localStorage.setItem('somhi_instal_descartada', String(Date.now())); } catch (err) {}
            boto.hidden = true;
            return;
        }
        if (!promptEvent) return; // iOS: el text ja explica el gest
        var ev = promptEvent;
        promptEvent = null;
        boto.hidden = true;
        ev.prompt();
        if (ev.userChoice) ev.userChoice.catch(function () {});
    });
    // L'idioma pot canviar sense recarregar: repinta el text en obrir el menú
    document.addEventListener('click', function () { if (!boto.hidden) pinta(); }, true);
    pinta();
})();
