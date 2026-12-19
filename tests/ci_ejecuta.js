'use strict';
/* ¿La CI ejecuta este test?
 *
 * Varios tests (v190…v243) comprobaban que .github/workflows/ci.yml
 * NOMBRARA su fichero, para que nadie los sacara de la CI sin darse
 * cuenta. Buena intención, pero desde v255 la CI no tiene lista a mano:
 * recorre tests/test_*.js, justo porque con lista los tests nuevos se
 * quedaban fuera (v248, v250, v251, v252 y test_movimiento solo corrían
 * en local).
 *
 * Aquí la misma intención, sin atarla a la forma: vale si la CI lo
 * nombra, o si recorre tests/test_*.js y el fichero existe y encaja en
 * ese patrón. Si un día se vuelve a una lista a mano y se olvida uno,
 * esto vuelve a saltar. No se llama test_*.js para que el bucle no lo
 * ejecute como si fuera un test. */
const fs = require('fs');
const path = require('path');

module.exports = function ciEjecuta(ci, fichero) {
    if (typeof ci !== 'string' || typeof fichero !== 'string') return false;
    if (ci.includes(fichero)) return true;
    const recorreTodos = /for t in tests\/test_\*\.js/.test(ci);
    const encaja = /^test_[A-Za-z0-9_]+\.js$/.test(fichero);
    return recorreTodos && encaja && fs.existsSync(path.join(__dirname, fichero));
};
