import relay from '../relay/worker.js';

export default {
    fetch(request) {
        const headers = new Headers(request.headers);
        headers.delete('cf-connecting-ip');
        // Solo la cabecera de IP que establece la plataforma.
        headers.set('x-forwarded-for', headers.get('x-vercel-forwarded-for') || 'sin-ip');
        return relay.fetch(new Request(request, { headers }), process.env, {});
    }
};
