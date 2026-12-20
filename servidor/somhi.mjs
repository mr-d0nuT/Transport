// Adaptador HTTP para Node: las reglas de acceso, caché y frescura viven en un solo sitio.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import relay from '../relay/worker.js';

export function servidor(env = process.env) {
    return createServer({ requestTimeout: 30000 }, async (req, res) => {
        try {
            if (!/^\/(?!\/)/.test(req.url)) return res.writeHead(400).end();
            const headers = new Headers();
            for (const k of ['origin', 'content-type', 'content-length', 'x-build-key']) {
                if (req.headers[k]) headers.set(k, req.headers[k]);
            }
            // No confiar en identificadores de IP enviados por el cliente.
            headers.set('CF-Connecting-IP', req.socket.remoteAddress);
            const init = { method: req.method, headers };
            if (req.method === 'POST') Object.assign(init, { body: Readable.toWeb(req), duplex: 'half' });
            const request = new Request('http://localhost' + req.url, init);
            const out = await relay.fetch(request, env, {});
            res.statusCode = out.status;
            out.headers.forEach((v, k) => {
                if (!['content-length', 'content-encoding', 'transfer-encoding'].includes(k)) res.setHeader(k, v);
            });
            if (out.body) await pipeline(Readable.fromWeb(out.body), res);
            else res.end();
        } catch {
            if (res.headersSent) res.destroy();
            else res.writeHead(502, { 'Cache-Control': 'no-store' }).end();
        }
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    servidor().listen(Number(process.env.PORT || 8787), process.env.HOST || '127.0.0.1');
}
