import relay from '../relay/worker.js';

const principal = 'https://transport-bcn-relay.mr-d0nut.workers.dev';
export default {
    async fetch(request) {
        const headers = new Headers(request.headers);
        headers.delete('cf-connecting-ip');
        headers.set('x-forwarded-for', headers.get('x-vercel-forwarded-for') || 'sin-ip');
        const url = new URL(request.url);
        const res = await relay.fetch(new Request(request, { headers }), process.env, {});
        // Sin claves propias, Vercel puede alcanzar el Worker desde otra red.
        // Primero pasan los filtros de origen y cuota. Nunca reenviar secretos,
        // cabeceras del cliente ni peticiones arbitrarias de compilación.
        const ruta = url.pathname;
        const puente = (ruta === '/tmb/vivo' || ruta.startsWith('/tmb/v1/'))
                && !(process.env.TMB_APP_ID && process.env.TMB_APP_KEY)
            || ruta.startsWith('/amb/') && !process.env.AMB_API_KEY
            || /^\/nap\/rt\/\d+$/.test(ruta) && !process.env.NAP_API_KEY;
        if (!puente || request.method !== 'GET' || ![500, 503].includes(res.status)) return res;
        try {
            const remoto = await fetch(principal + ruta + url.search, {
                headers: { Origin: headers.get('origin') || 'https://mr-d0nut.github.io' },
                redirect: 'error', signal: AbortSignal.timeout(6000)
            });
            const salida = new Headers(remoto.headers);
            for (const k of ['content-length', 'content-encoding', 'transfer-encoding', 'set-cookie']) salida.delete(k);
            salida.set('Cache-Control', 'no-store');
            salida.set('X-Somhi-Via', 'worker');
            return new Response(remoto.body, { status: remoto.status, headers: salida });
        } catch { return res; }
    }
};
