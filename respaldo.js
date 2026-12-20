// Solo consultas públicas al servidor propio. Sin coordenadas de rutas,
// credenciales, peticiones de compilación ni reenvíos de formularios.
(() => {
    const meta = document.querySelector('meta[name="somhi-backup"]');
    const secundario = meta?.content;
    const hasta = Number(meta?.dataset.hasta || 0);
    if (!/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(secundario)
        && !(/^https:\/\/[a-z0-9-]+\.tmp\.now$/.test(secundario) && hasta > Date.now())) return;
    const principal = 'https://transport-bcn-relay.mr-d0nut.workers.dev';
    const original = window.fetch.bind(window);
    let pausa = 0;
    window.fetch = async (url, opts = {}) => {
        if (typeof url !== 'string' || !url.startsWith(principal + '/')
            || (opts.method || 'GET') !== 'GET' || opts.body || opts.headers
            || (hasta && Date.now() >= hasta) || opts.signal?.aborted) return original(url, opts);
        const ruta = url.slice(principal.length);
        if (!/^\/(?:tmb\/(?:vivo\?|v1\/(?:transit|imetro|itransit|ibus|alerts)\/)|amb\/(?:stops|disruptions)|nap\/rt\/|renfe\/flota(?:$|\?))/.test(ruta)
            || /(?:app_key|app_id|token|key)=/i.test(ruta)) return original(url, opts);

        // Al agotar el plazo de la primera vía queda tiempo para la otra.
        // La cancelación de la vista siempre prevalece sobre el reintento.
        const primero = Date.now() < pausa ? secundario : principal;
        const otro = primero === principal ? secundario : principal;
        const ctrl = new AbortController();
        const cancela = () => ctrl.abort();
        opts.signal?.addEventListener('abort', cancela, { once: true });
        const reloj = setTimeout(cancela, 1600);
        let fallo;
        try {
            const res = await original(primero + ruta, { ...opts, signal: ctrl.signal });
            if (res.status < 500 && res.status !== 408) {
                if (primero === principal) pausa = 0;
                return res;
            }
            fallo = res;
        } catch (e) {
            if (opts.signal?.aborted) throw e;
            fallo = e;
        } finally {
            clearTimeout(reloj);
            opts.signal?.removeEventListener('abort', cancela);
        }
        if (opts.signal?.aborted || (otro === secundario && hasta && Date.now() >= hasta)) {
            if (fallo instanceof Error) throw fallo;
            return fallo;
        }
        const res = await original(otro + ruta, opts);
        if (res.ok) pausa = otro === secundario ? Date.now() + 45000 : 0;
        return res;
    };
})();
