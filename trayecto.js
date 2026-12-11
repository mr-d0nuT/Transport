/* Trayecto sobre geometría real: recorta la sub-polilínea de una línea entre
   dos paradas. Módulo puro (sin DOM) para poder testearlo en node.
   Regla de Josep: nunca una recta disfrazada de línea real. Si no hay
   geometría o las paradas caen lejos de ella, se devuelve null y quien
   pinta decide el estilo honesto (discontinuo/atenuado con aviso). */
(function (global) {
    'use strict';
    const M_LAT = 110540;
    const mLon = lat => 111320 * Math.cos(lat * Math.PI / 180);

    function proyecta(pieza, lat, lon) {
        // pieza: [[lat,lon],...]; devuelve {dist, arco} del punto más cercano
        const kx = mLon(lat);
        const px = lon * kx, py = lat * M_LAT;
        let mejor = { dist: Infinity, arco: 0 }, arco = 0;
        for (let i = 0; i < pieza.length - 1; i++) {
            const ax = pieza[i][1] * kx, ay = pieza[i][0] * M_LAT;
            const bx = pieza[i + 1][1] * kx, by = pieza[i + 1][0] * M_LAT;
            const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
            const len = Math.sqrt(len2);
            let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
            t = Math.max(0, Math.min(1, t));
            const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
            if (d < mejor.dist) mejor = { dist: d, arco: arco + t * len };
            arco += len;
        }
        return mejor;
    }

    function puntoEnArco(pieza, arcoBuscado) {
        let arco = 0;
        for (let i = 0; i < pieza.length - 1; i++) {
            const a = pieza[i], b = pieza[i + 1];
            const len = Math.hypot((b[1] - a[1]) * mLon(a[0]), (b[0] - a[0]) * M_LAT);
            if (arco + len >= arcoBuscado) {
                const t = len ? (arcoBuscado - arco) / len : 0;
                return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            }
            arco += len;
        }
        return pieza[pieza.length - 1];
    }

    function longitud(pieza) {
        let total = 0;
        for (let i = 0; i < pieza.length - 1; i++)
            total += Math.hypot((pieza[i + 1][1] - pieza[i][1]) * mLon(pieza[i][0]),
                                (pieza[i + 1][0] - pieza[i][0]) * M_LAT);
        return total;
    }

    /* piezas: [[[lat,lon],...], ...] geometría de la línea (puede venir en
       trozos). desde/hasta: {lat,lon}. Devuelve {pts, longitud} con la
       sub-polilínea real en el sentido desde→hasta, o null si no hay
       geometría fiable (sin piezas, o alguna parada a >maxDist de ella). */
    function subPolilinea(piezas, desde, hasta, maxDist) {
        maxDist = maxDist == null ? 350 : maxDist;
        if (!piezas || !desde || !hasta) return null;
        let mejor = null;
        for (const pieza of piezas) {
            if (!pieza || pieza.length < 2) continue;
            const a = proyecta(pieza, desde.lat, desde.lon);
            const b = proyecta(pieza, hasta.lat, hasta.lon);
            const coste = a.dist + b.dist;
            if (!mejor || coste < mejor.coste) mejor = { pieza, a, b, coste };
        }
        if (!mejor || mejor.a.dist > maxDist || mejor.b.dist > maxDist) return null;
        const { pieza, a, b } = mejor;
        const ini = Math.min(a.arco, b.arco), fin = Math.max(a.arco, b.arco);
        const pts = [puntoEnArco(pieza, ini)];
        let arco = 0;
        for (let i = 0; i < pieza.length - 1; i++) {
            const len = Math.hypot((pieza[i + 1][1] - pieza[i][1]) * mLon(pieza[i][0]),
                                   (pieza[i + 1][0] - pieza[i][0]) * M_LAT);
            arco += len;
            if (arco > ini && arco < fin) pts.push(pieza[i + 1]);
        }
        pts.push(puntoEnArco(pieza, fin));
        if (a.arco > b.arco) pts.reverse();
        return { pts, longitud: fin - ini };
    }

    const api = { subPolilinea, proyecta, longitud };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    global.Trayecto = api;
})(typeof window !== 'undefined' ? window : globalThis);
