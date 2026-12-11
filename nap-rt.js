// GENERADO por scripts/nap_rt_table.py desde nap-catalog.json — no editar a mano.
// Conjuntos del NAP con GTFS-RT/SIRI; bbox aproximado solo para decidir
// si el feed intersecta el viewport (ver el generador).
/* Tabla ligera para el cliente: qué conjuntos con tiempo real hay,
   dónde operan (bbox aproximado) y cuáles ya cubre una fuente propia
   (cubierto: no se piden, para no pintar cada vehículo dos veces). */
(function () {
    'use strict';
    const NAP_RT = [
        {"id": 896, "nombre": "Autobús urbano de Madrid", "comunidades": ["Madrid"], "modo": "bus", "bbox": [40.3, -3.85, 40.55, -3.55], "cubierto": false, "rt": true},
        {"id": 897, "nombre": "RENFE - Media, Larga Distancia y AVE", "comunidades": ["Andalucía", "Aragón", "Asturias", "Cantabria", "Castilla y León", "Castilla-La Mancha", "Cataluña", "Comunidad Valenciana", "Extremadura", "Galicia", "La Rioja", "Madrid", "Murcia", "Navarra", "País Vasco"], "modo": "tren", "bbox": [35.9, -9.4, 44.0, 3.4], "cubierto": true, "rt": true},
        {"id": 929, "nombre": "Cercanías Renfe", "comunidades": ["Andalucía", "Aragón", "Asturias", "Cantabria", "Castilla y León", "Castilla-La Mancha", "Cataluña", "Comunidad Valenciana", "Extremadura", "Galicia", "La Rioja", "Madrid", "Murcia", "Navarra", "País Vasco"], "modo": "tren", "bbox": [35.9, -9.4, 44.0, 3.4], "cubierto": true, "rt": true},
        {"id": 995, "nombre": "Donostiabus (Dbus)", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.28, -2.05, 43.35, -1.9], "cubierto": false, "rt": true},
        {"id": 997, "nombre": "Lurraldebus Arrasate", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.03, -2.55, 43.09, -2.45], "cubierto": false, "rt": true},
        {"id": 999, "nombre": "Lurraldebus Eibar", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.16, -2.52, 43.22, -2.42], "cubierto": false, "rt": true},
        {"id": 1000, "nombre": "Lurraldebus Ekialdebus", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.3, -1.95, 43.4, -1.75], "cubierto": false, "rt": true},
        {"id": 1001, "nombre": "Lurraldebus Euskotren bus", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.15, -2.6, 43.35, -1.9], "cubierto": false, "rt": true},
        {"id": 1003, "nombre": "Lurraldebus Guipuzcoana", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.05, -2.5, 43.35, -1.85], "cubierto": false, "rt": true},
        {"id": 1028, "nombre": "Lurraldebus Goierrialdea", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [42.95, -2.3, 43.15, -2.0], "cubierto": false, "rt": true},
        {"id": 1029, "nombre": "Urbano de Hernani (Hernaniko hiribusa)", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.25, -2.02, 43.3, -1.95], "cubierto": false, "rt": true},
        {"id": 1031, "nombre": "Lurraldebus Oiartzun", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.28, -1.92, 43.34, -1.83], "cubierto": false, "rt": true},
        {"id": 1032, "nombre": "Lurraldebus Pesa", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [42.8, -3.0, 43.4, -1.75], "cubierto": false, "rt": true},
        {"id": 1033, "nombre": "Urbano de Errentería (Errenteria Urbanoa)", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.3, -1.95, 43.35, -1.88], "cubierto": false, "rt": true},
        {"id": 1034, "nombre": "Lurraldebus Tolosaldea", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [42.95, -2.25, 43.25, -1.95], "cubierto": false, "rt": true},
        {"id": 1036, "nombre": "Lurraldebus Zarautz", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.25, -2.22, 43.32, -2.12], "cubierto": false, "rt": true},
        {"id": 1061, "nombre": "Bizkaibus", "comunidades": ["Cantabria", "País Vasco"], "modo": "bus", "bbox": [43.05, -3.45, 43.45, -2.4], "cubierto": false, "rt": true},
        {"id": 1062, "nombre": "Euskotren", "comunidades": ["País Vasco"], "modo": "tren", "bbox": [43.0, -3.1, 43.45, -1.75], "cubierto": false, "rt": true},
        {"id": 1065, "nombre": "Autobuses La Unión (ALU)", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [42.8, -3.0, 43.35, -2.4], "cubierto": false, "rt": true},
        {"id": 1066, "nombre": "Metro Bilbao", "comunidades": ["País Vasco"], "modo": "metro", "bbox": [43.2, -3.1, 43.4, -2.85], "cubierto": false, "rt": true},
        {"id": 1070, "nombre": "Transportes Urbanos de Vitoria (TUVISA)", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [42.8, -2.75, 42.92, -2.6], "cubierto": false, "rt": true},
        {"id": 1161, "nombre": "Alavabus", "comunidades": ["Castilla y León", "La Rioja", "Navarra", "País Vasco"], "modo": "bus", "bbox": [42.4, -3.3, 43.1, -2.2], "cubierto": false, "rt": true},
        {"id": 1259, "nombre": "Bilbobus", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.2, -3.05, 43.35, -2.85], "cubierto": false, "rt": true},
        {"id": 1293, "nombre": "Autobús urbano de Málaga", "comunidades": ["Andalucía"], "modo": "bus", "bbox": [36.6, -4.65, 36.85, -4.3], "cubierto": false, "rt": true},
        {"id": 1295, "nombre": "Autobús metropolitano Barcelona", "comunidades": ["Cataluña"], "modo": "bus", "bbox": [41.15, 1.85, 41.65, 2.45], "cubierto": true, "rt": true},
        {"id": 1373, "nombre": "Ferrocarriles de la Generalitat de Cataluña", "comunidades": ["Cataluña"], "modo": "tren", "bbox": [41.2, 0.9, 42.45, 2.3], "cubierto": true, "rt": true},
        {"id": 1393, "nombre": "Lurraldebus TBH (Interurbano Tolosa Buruntzaldea)", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.1, -2.15, 43.35, -1.9], "cubierto": false, "rt": true},
        {"id": 1537, "nombre": "Lejoan busa", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.3, -3.02, 43.36, -2.95], "cubierto": false, "rt": true},
        {"id": 1538, "nombre": "Urbano de Oñati (Oñatiko herribusa)", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [42.98, -2.48, 43.05, -2.38], "cubierto": false, "rt": true},
        {"id": 1539, "nombre": "Bermibusa", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.35, -2.85, 43.5, -2.6], "cubierto": false, "rt": true},
        {"id": 1540, "nombre": "Sopelbus", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.35, -3.02, 43.42, -2.95], "cubierto": false, "rt": true},
        {"id": 1541, "nombre": "Etxebarribus", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.22, -2.94, 43.28, -2.87], "cubierto": false, "rt": true},
        {"id": 1542, "nombre": "Erandio! Busa", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.27, -2.99, 43.33, -2.92], "cubierto": false, "rt": true},
        {"id": 1543, "nombre": "Urbano de Tolosa", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.11, -2.1, 43.17, -2.02], "cubierto": false, "rt": true},
        {"id": 1544, "nombre": "Kbus (urbano de Barakaldo)", "comunidades": ["País Vasco"], "modo": "bus", "bbox": [43.27, -3.05, 43.32, -2.95], "cubierto": false, "rt": true},
        {"id": 1628, "nombre": "EMTF (Empresa Municipal de Transportes de Fuenlabrada)", "comunidades": ["Madrid"], "modo": "bus", "bbox": [40.25, -3.85, 40.35, -3.7], "cubierto": false, "rt": true}
    ];
    if (typeof window !== 'undefined') window.NAP_RT = NAP_RT;
    if (typeof module !== 'undefined' && module.exports) module.exports = NAP_RT;
})();
