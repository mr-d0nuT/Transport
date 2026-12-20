// --- 0. PANTALLA COMPLETA AL ARRANCAR (v207) ---
        // Josep quiere la app a pantalla completa desde que arranca,
        // sin la franja del navegador. Los navegadores exigen un gesto
        // del usuario para concederla, así que se pide en el primer
        // clic/tecla en cualquier sitio. Solo una vez por sesión:
        // si el navegador la deniega o Josep sale a mano, no se vuelve
        // a forzar en bucle. Instalada como PWA (standalone) ya va sin
        // barra del navegador: ahí no se molesta.
        // [v207-pantalla-completa]
        (function pantallaCompletaAlPrimerGesto() {
            try {
                const instalada = (window.matchMedia &&
                    (window.matchMedia('(display-mode: standalone)').matches ||
                     window.matchMedia('(display-mode: fullscreen)').matches)) ||
                    window.navigator.standalone === true;
                if (instalada || document.fullscreenElement) return;
                // v209: nada de pointerdown/touchstart. En la bajada
                // Chrome puede denegar fullscreen y la bandera
                // compartida impedía reintentarlo en el click del
                // mismo toque: Josep apretaba la intro, parpadeaba en
                // azul y no pasaba nada más. El click sí es gesto
                // válido. Los toques dentro de la intro los gobierna
                // intro.js (fullscreen + melodía + avance).
                const gestos = ['click', 'keydown'];
                let pedido = false;
                const alPrimerGesto = (e) => {
                    const destino = e && e.target;
                    if (destino && typeof destino.closest === 'function' &&
                        destino.closest('#splash-screen')) return;
                    if (pedido || window.__somhiPantallaCompletaPedida) return;
                    pedido = true;
                    // v208: bandera compartida con intro.js, que pide
                    // la pantalla completa al tocar la intro; quien
                    // llegue primero la pide y el otro no repite.
                    window.__somhiPantallaCompletaPedida = true;
                    gestos.forEach(g => window.removeEventListener(g, alPrimerGesto, true));
                    try {
                        if (document.fullscreenElement) return;
                        const raiz = document.documentElement;
                        const pedir = raiz && (raiz.requestFullscreen || raiz.webkitRequestFullscreen);
                        if (!pedir) {
                            window.__somhiPantallaCompletaPedida = false;
                            return;
                        }
                        const r = pedir.call(raiz);
                        if (r && typeof r.catch === 'function') {
                            r.catch(() => {
                                window.__somhiPantallaCompletaPedida = false;
                            });
                        }
                    } catch {
                        window.__somhiPantallaCompletaPedida = false;
                    }
                };
                gestos.forEach(g => window.addEventListener(g, alPrimerGesto, { capture: true, passive: true }));
            } catch {}
        })();
        // [/v207-pantalla-completa]

        // --- 1. INTRO: la gobierna intro.js (saltable, una vez por sesión).
        // Red de seguridad: si intro.js fallara, el splash no tapa la app.
        setTimeout(() => {
            const splash = document.getElementById('splash-screen');
            if (splash && !window.IntroVamos) splash.remove();
        }, 2500);

        
        // --- 1B. IDIOMAS ---
        // El diccionario (I18N, más abajo) va indexado por el texto en castellano:
        // lo que falte por traducir sale en castellano en vez de quedarse en blanco.
        const LANGS = {
            ca: { name: 'Català', flag: `<svg class="flag" viewBox="0 0 30 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="30" height="20" fill="#FCDD09"/><g fill="#DA121A"><rect y="2.2" width="30" height="2.2"/><rect y="6.7" width="30" height="2.2"/><rect y="11.1" width="30" height="2.2"/><rect y="15.6" width="30" height="2.2"/></g></svg>` },
            es: { name: 'Castellano', flag: `<svg class="flag" viewBox="0 0 30 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/></svg>` },
            en: { name: 'English', flag: `<svg class="flag" viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><clipPath id="ukA"><rect width="60" height="40"/></clipPath><g clip-path="url(#ukA)"><rect width="60" height="40" fill="#012169"/><path d="M0,0 60,40 M60,0 0,40" stroke="#fff" stroke-width="8"/><path d="M0,0 30,20 M60,0 30,20 M0,40 30,20 M60,40 30,20" stroke="#C8102E" stroke-width="4"/><path d="M30,0 V40 M0,20 H60" stroke="#fff" stroke-width="13"/><path d="M30,0 V40 M0,20 H60" stroke="#C8102E" stroke-width="8"/></g></svg>` }
        };

        const I18N = {
            ca: {"Aún no tienes favoritas: abre una parada y toca su ★":"Encara no tens preferides: obre una parada i toca la seva ★","Tus favoritos":"Els teus preferits","Estación fuera de servicio":"Estació fora de servei","bicis":"bicis","anclajes libres":"ancoratges lliures","eléctricas":"elèctriques","mecánicas":"mecàniques","Datos en directo de Bicing":"Dades en directe de Bicing","Parada de taxi":"Parada de taxi","Ubicación del Ayuntamiento de Barcelona":"Ubicació de l'Ajuntament de Barcelona","no se sabe cuántos taxis hay ahora":"no se sap quants taxis hi ha ara","Bicing":"Bicing","Taxi":"Taxi","Llega a tu parada en":"Arriba a la teva parada en","actualizado":"actualitzat","Posición que manda el propio vehículo por GPS.":"Posició que envia el mateix vehicle per GPS.","El operador no da posición: se calcula con su horario y el recorrido de la línea.":"L'operador no dona posició: es calcula amb el seu horari i el recorregut de la línia.","Hora prevista en el horario. No es tiempo real.":"Hora prevista a l'horari. No és temps real.","Dato que llega en directo de la fuente.":"Dada que arriba en directe de la font.","Hace demasiado que no llega un dato nuevo de esta fuente.":"Fa massa estona que no arriba cap dada nova d'aquesta font.","¿A dónde":"On vas?","A dónde vas":"On vas","Qué puedes coger ahora":"Què pots agafar ara","Qué sale de esta zona":"Què surt d'aquesta zona","Ahora mismo no sale nada de las paradas de alrededor.":"Ara mateix no surt res de les parades del voltant.","{n} paradas de alrededor":"{n} parades del voltant","Toca el mapa para ver cualquier otra parada":"Toca el mapa per veure qualsevol altra parada","Próxima parada del {l}":"Pròxima parada del {l}","Ya voy dentro":"Ja hi vaig a dins","Vas dentro · elige tu bajada":"Hi vas a dins · tria on baixes","entra en":"entra en","Bus interurbano":"Bus interurbà","llega en":"arriba en","apagado":"apagat","algunas líneas":"algunes línies","todas las líneas":"totes les línies","Plegar los botones":"Plega els botons","Desplegar los botones":"Desplega els botons","Acercar":"Apropa","Alejar":"Allunya","Sin conexión: se muestran los horarios guardados":"Sense connexió: es mostren els horaris guardats","Conexión recuperada":"Connexió recuperada","Parada o destino":"Parada o destí","España · NAP":"Espanya · NAP","Altres busos de Catalunya":"Altres busos de Catalunya","toca para activar o desactivar, mantén para las líneas":"toca per activar o desactivar, mantén per a les línies","Busos de toda España · NAP":"Busos de tot Espanya · NAP","paradas en toda España":"parades a tot Espanya","Solo se baja la zona que miras.":"Només es baixa la zona que mires.","Activado · apagar":"Activat · apagar","Apagado · activar":"Apagat · activar","Región sin conexión":"Regió sense connexió","Automática":"Automàtica","paradas":"parades","Precargar {r}":"Precarrega {r}","✓ {r} precargada":"✓ {r} precarregada","En el NAP no hay bus urbano de Cuenca ni de Albacete: solo tren y líneas de paso.":"Al NAP no hi ha bus urbà de Conca ni d'Albacete: només tren i línies de pas.","En el NAP no hay bus urbano de Zamora.":"Al NAP no hi ha bus urbà de Zamora.","En el NAP no hay datos de Ceuta.":"Al NAP no hi ha dades de Ceuta.","En el NAP no hay datos de Melilla.":"Al NAP no hi ha dades de Melilla.","Buscando vehículos en directo…":"Cercant vehicles en directe…","Geometría de líneas":"Geometria de línies","Llegadas en directo":"Arribades en directe","Pintando vehículos":"Pintant vehicles","{n} vehículos en directo":"{n} vehicles en directe","Sin vehículos en esta zona ahora":"Sense vehicles en aquesta zona ara","Una fuente en directo no responde":"Una font en directe no respon","Siguiente":"Següent","Espera en {x} y sube al":"Espera a {x} i puja al","Parece que vas en sentido contrario: baja en la próxima parada y coge el de vuelta":"Sembla que vas en sentit contrari: baixa a la pròxima parada i agafa el de tornada","Sin señal GPS: sigo con tu última posición":"Sense senyal GPS: continuo amb la teva última posició","Sin señal GPS: posición estimada según el horario":"Sense senyal GPS: posició estimada segons l'horari","en vivo y horario":"en directe i horari","Próximos por línea":"Pròxims per línia","GPS en vivo":"GPS en directe","Directo no fiable hoy":"Live data unreliable today","Directo no fiable hoy":"Directe no fiable avui","Posición calculada":"Posició calculada","Según horario":"Segons horari","En vivo":"En directe","Dato obsoleto":"Dada obsoleta","ahora mismo":"ara mateix","hace {s} s":"fa {s} s","hace {m} min":"fa {m} min","Siguiente parada":"Pròxima parada","Parado en":"Aturat a","Buscando direcciones…":"Cercant adreces…","Guardar como mi casa":"Desa com a casa meva","Guardar como mi trabajo":"Desa com a la meva feina","Cancelar":"Cancel·la","Mi casa · mantén pulsado para cambiar la dirección":"Casa meva · mantén premut per canviar l’adreça","No sé dónde estás: revisa el permiso de ubicación.":"No sé on ets: revisa el permís d'ubicació.","Ahora mismo no encuentro ninguna ruta hasta tu casa.":"Ara mateix no trobo cap ruta fins a casa teva.","Cambiar capa del mapa":"Canvia la capa del mapa","🚇 Plano de transporte":"🚇 Plànol de transport","🗺️ Mapa callejero":"🗺️ Mapa de carrers","🛰️ Vista satélite":"🛰️ Vista satèl·lit","Cerrar parada":"Tanca la parada","Ficha del vehículo":"Fitxa del vehicle","{n} operadores":"{n} operadors","Pasar a modo claro":"Passa a mode clar","Pasar a modo oscuro":"Passa a mode fosc","Modo claro u oscuro":"Mode clar o fosc","Todos":"Tots","Ninguno":"Cap","Con ascensor":"Amb ascensor","Desplegar o recoger el panel":"Desplega o recull el panell","🧭 Cómo llegar aquí":"🧭 Com arribar-hi","parado en la estación":"aturat a l'estació","¿Coges el {l} hasta {x}?":"Agafes el {l} fins a {x}?","Bajo aquí":"Baixo aquí","¿Coges el {l} hacia {d} y bajas en {x}?":"Agafes el {l} cap a {d} i baixes a {x}?","Sí, calcula el viaje":"Sí, calcula el viatge","No":"No","~{m} min":"~{m} min","En {m} min te bajas en {x}: prepárate":"D'aquí a {m} min baixes a {x}: prepara't","sube {z}":"puja {z}","Avisos con sonido y voz":"Avisos amb so i veu","Avisos en silencio":"Avisos en silenci","llegada":"arribada","Llegarías {m} min antes {d}":"Arribaries {m} min abans {d}","desde donde estás":"des d'on ets","bajándote en {x}":"baixant a {x}","Descartar":"Descarta","Vas {m} min por detrás del plan: llegarías a las {t}":"Vas {m} min per darrere del pla: arribaries a les {t}","ha salido de {x}":"ha sortit de {x}","parado en la parada":"aturat a la parada","arrastra · pellizca para la escala":"arrossega · pessiga per a l'escala","Origen":"Origen","Destino":"Destí","Próximas paradas":"Pròximes parades","Parado en":"Aturat a","en hora":"en hora","con retraso":"amb retard","vía":"via","ocupación":"ocupació","posición calculada":"posició calculada","parado":"aturat","¡Vamos!":"Som-hi!","en transporte público":"amb transport públic","¡Vamos! En transporte público":"Som-hi! Amb transport públic","TMB no prevé ningún {l} en {p}":"TMB no preveu cap {l} a {p}","y {n} más":"i {n} més","Hoy no hay servicio en {p}":"Avui no hi ha servei a {p}","Ver":"Veure","sube en el primer coche":"puja al primer cotxe","sube en el último coche":"puja a l'últim cotxe","entra por {x}":"entra per {x}","sal por {x}":"surt per {x}","itinerario accesible de FGC":"itinerari accessible d'FGC","Ver el plano":"Veure el plànol","Ir a {n}":"Vés a {n}","obras en la parada":"obres a la parada","Compartir mi llegada":"Comparteix la meva arribada","Ahora mismo no puedo seguir tu vehículo":"Ara mateix no puc seguir el teu vehicle","Voy en {l}, llego a {x} sobre las {t}":"Vaig en {l}, arribo a {x} cap a les {t}","llega a las {t}":"arriba a les {t}","todavía no lo veo llegar":"encara no el veig arribar","Tu paso: {v} km/h":"El teu pas: {v} km/h","Tu paso: aún midiendo":"El teu pas: encara mesurant","🚶 Paso olvidado: se vuelve a medir":"🚶 Pas oblidat: es torna a mesurar","entrada":"entrada","Sal a las {t}":"Surt a les {t}","llegas a las {t}":"arribes a les {t}","💼 Trabajo guardado":"💼 Feina desada","Escribe la dirección del trabajo…":"Escriu l'adreça de la feina…","Mi trabajo":"La meva feina","Busca tu trabajo arriba":"Cerca la teva feina a dalt","Cambiar trabajo":"Canvia la feina","Guardar trabajo":"Desa la feina","sin casa":"sense casa","rampa con incidencia":"rampa amb incidència","sin ascensor en {x}":"sense ascensor a {x}","Sin escaleras":"Sense escales","♿ Sin escaleras: activado":"♿ Sense escales: activat","♿ Sin escaleras: desactivado":"♿ Sense escales: desactivat","Ascensor: acceso {x}":"Ascensor: accés {x}","Ascensor fuera de servicio":"Ascensor fora de servei","Esta estación no tiene acceso sin escaleras":"Aquesta estació no té accés sense escales","en {m} min":"d'aquí a {m} min","Esa parada es la del otro sentido: la tuya es {x}, al otro lado":"Aquesta parada és la de l'altre sentit: la teva és {x}, a l'altra banda","Bájate aquí: {x}":"Baixa aquí: {x}","La próxima es la tuya: pulsa el timbre":"La pròxima és la teva: prem el timbre","La próxima es la tuya: prepárate":"La pròxima és la teva: prepara't","Quedan {n} paradas · bajas en {x}":"Queden {n} parades · baixes a {x}","Ocupación por coche":"Ocupació per cotxe","parada anulada":"parada anul·lada","hasta las {t}":"fins a les {t}","hasta el {d}":"fins al {d}","Ir a la {n}":"Vés a la {n}","Acceso":"Accés","andén {x}":"andana {x}","hoy hay una parada anulada en esta ruta":"avui hi ha una parada anul·lada en aquesta ruta","Destino seleccionado":"Destinació seleccionada","Tiempo real de TMB y TRAM · Horarios de AMB, FGC, Renfe y la Generalitat · Mapa © OpenStreetMap © OpenFreeMap · Rutas a pie Valhalla (FOSSGIS)":"Temps real de TMB i TRAM · Horaris d'AMB, FGC, Renfe i la Generalitat · Mapa © OpenStreetMap © OpenFreeMap · Rutes a peu Valhalla (FOSSGIS)","Parada o destino…":"Parada o destinació…","Parada {n}":"Parada {n}","Ver sus llegadas":"Mostra'n les arribades","Buscando más opciones…":"Cercant més opcions…","Parada seleccionada":"Parada seleccionada","🚶 Menos a pie":"🚶 Menys a peu","Ruta a casa (mantén pulsado para cambiarla)":"Ruta a casa (mantén premut per canviar-la)","Definir casa":"Defineix casa","En directo":"En directe","Llegadas":"Arribades","Ir a…":"Anar a…","Buscar":"Cerca","Nº de parada":"Núm. de parada","Ver qué pasa cerca de mí":"Mira què passa a prop meu","Busca una dirección o lugar…":"Cerca una adreça o un lloc…","Mantén pulsado el mapa para explorar":"Mantén premut el mapa per explorar","Qué quieres buscar":"Què vols cercar","Buscar transporte cerca de mí":"Cerca transport a prop meu","Ver en realidad aumentada":"Mostra en realitat augmentada","Centrar en mi posición":"Centra en la meva posició","Borrar destino":"Esborra el destí","Recalcular rutas":"Recalcula les rutes","Cerrar rutas":"Tanca les rutes","Favoritas":"Preferides","Recientes":"Recents","Paradas cercanas":"Parades a prop","Compartir parada":"Comparteix la parada","Guardar en favoritas":"Desa a preferides","Actualizar ahora":"Actualitza ara","Tiempo real de TMB y TRAM · Horarios de AMB, FGC, Renfe y la Generalitat · Mapa © OpenStreetMap © OpenFreeMap":"Temps real de TMB i TRAM · Horaris d'AMB, FGC, Renfe i la Generalitat · Mapa © OpenStreetMap © OpenFreeMap","completado":"completat","restante":"restant","Te has desviado de la ruta.":"T'has desviat de la ruta.","Recalcular":"Recalcula","Finalizar":"Finalitza","Paradas alrededor":"Parades al voltant","Cerrar realidad aumentada":"Tanca la realitat augmentada","Mueve el móvil para calibrar la brújula 🔄":"Mou el mòbil per calibrar la brúixola 🔄","Error al cargar el mapa. Intenta refrescar la página.":"Error en carregar el mapa. Prova de refrescar la pàgina.","Reintentar":"Torna-ho a provar","No se han podido obtener los tiempos: ":"No s'han pogut obtenir els temps: ","Parada de bus no encontrada en TMB.":"Parada d'autobús no trobada a TMB.","Estación de metro no disponible.":"Estació de metro no disponible.","Esta estación no ofrece tiempos en tiempo real (líneas automáticas L9/L10).":"Aquesta estació no ofereix temps en temps real (línies automàtiques L9/L10).","El servicio del TRAM no responde ahora mismo. Vuelve a intentarlo.":"El servei del TRAM no respon ara mateix. Torna-ho a provar.","Hoy no pasa el TRAM por esta parada (obras o servicio especial).":"Avui no passa el TRAM per aquesta parada (obres o servei especial).","No hay datos de líneas para esta estación.":"No hi ha dades de línies per a aquesta estació.","El servicio de Renfe no responde ahora mismo. Vuelve a intentarlo.":"El servei de Renfe no respon ara mateix. Torna-ho a provar.","El open data de FGC no responde ahora mismo.":"L'open data d'FGC no respon ara mateix.","Sin salidas previstas en las próximas 2 horas.":"Sense sortides previstes en les pròximes 2 hores.","Horarios del bus interurbano no disponibles.":"Horaris del bus interurbà no disponibles.","Horarios de Renfe no disponibles.":"Horaris de Renfe no disponibles.","Ya estás ahí: {d}.":"Ja hi ets: {d}.","🌙 Hoy ya no queda servicio: busco el de mañana…":"🌙 Avui ja no queda servei: busco el de demà…","Hoy ya no hay servicio · esto es lo primero de mañana":"Avui ja no hi ha servei · això és el primer de demà","Parada de bus":"Parada de bus","Bus · según horario oficial":"Bus · segons horari oficial","Parada no encontrada en los horarios.":"Parada no trobada als horaris.","Sin salidas previstas en las próximas 8 horas en esta parada.":"Sense sortides previstes en les pròximes 8 hores en aquesta parada.","Sin llegadas previstas ahora mismo en esta parada.":"Sense arribades previstes ara mateix en aquesta parada.","No tengo el trazado de esta línea.":"No tinc el traçat d'aquesta línia.","No tengo el recorrido de este tren ahora mismo.":"No tinc el recorregut d'aquest tren ara mateix.","No encuentro el recorrido de esta línea.":"No trobo el recorregut d'aquesta línia.","La fuente no publica las paradas intermedias de esta expedición: se muestra origen y destino.":"La font no publica les parades intermèdies d'aquesta expedició: es mostra origen i destí.","La fuente no publica el recorrido de esta expedición.":"La font no publica el recorregut d'aquesta expedició.","No encuentro el recorrido de este bus.":"No trobo el recorregut d'aquest autobús.","No se ha podido localizar el recorrido":"No s'ha pogut localitzar el recorregut","Línea no disponible":"Línia no disponible","Línea de metro no disponible.":"Línia de metro no disponible.","Este dispositivo no tiene GPS.":"Aquest dispositiu no té GPS.","Este dispositivo no soporta GPS.":"Aquest dispositiu no admet GPS.","Este dispositivo no tiene GPS para navegar.":"Aquest dispositiu no té GPS per navegar.","Esta ruta no tiene trazado para navegar.":"Aquesta ruta no té traçat per navegar.","Necesito tu ubicación para calcular la ruta. Activa el GPS y vuelve a intentarlo.":"Necessito la teva ubicació per calcular la ruta. Activa el GPS i torna-ho a provar.","Necesito tu ubicación para situar las paradas.":"Necessito la teva ubicació per situar les parades.","No se ha encontrado ninguna ruta en transporte público hasta ahí.":"No s'ha trobat cap ruta en transport públic fins allà.","No hay paradas de bus, metro ni tram a menos de 900 m de este punto.":"No hi ha parades d'autobús, metro ni tram a menys de 900 m d'aquest punt.","No has dado permiso de ubicación o el GPS está desactivado. También puedes buscar por nº de parada o mantener pulsado el mapa para explorar una zona.":"No has donat permís d'ubicació o el GPS està desactivat. També pots cercar pel número de parada o mantenir premut el mapa per explorar una zona.","📍 Buscando señal GPS...":"📍 Cercant senyal GPS...","🗺️ Buscando bus, metro y tram en la zona...":"🗺️ Cercant bus, metro i tram a la zona...","🧭 Calculando las mejores rutas…":"🧭 Calculant les millors rutes…","🔗 Buscando enlaces entre redes…":"🔗 Cercant enllaços entre xarxes…","vía {x}":"via {x}","⏱️ Conectando en tiempo real...":"⏱️ Connectant en temps real...","🔗 Enlace copiado":"🔗 Enllaç copiat","Trazando ruta...":"Traçant la ruta...","Buscando paradas cercanas…":"Cercant parades a prop…","Toca una parada del mapa para ver sus llegadas.":"Toca una parada del mapa per veure les seves arribades.","Sin salidas previstas ahora mismo aquí.":"Sense sortides previstes ara mateix aquí.","Sin próximos pasos ahora":"Sense pròxims passos ara","hacia":"cap a","Llegando":"Arribant","horario":"horari","Siguiente: {t}":"Següent: {t}","Llegada a destino: {t}":"Arribada a destí: {t}","Siguiente: {m} min":"Següent: {m} min","Andén al {p}%":"Andana al {p}%","Vacío":"Buit","Asientos libres":"Seients lliures","Pocos asientos":"Pocs seients","Solo de pie":"Només dret","Muy lleno":"Molt ple","En hora ✓":"Puntual ✓","Retrasos en la línea":"Retards a la línia","Ocupación ~{p}%":"Ocupació ~{p}%","🚶 a {d} · unos {m} min andando":"🚶 a {d} · uns {m} min a peu","Tiempos en directo de {x}":"Temps en directe de {x}","Estás aquí":"Ets aquí","Vas en este vehículo":"Vas en aquest vehicle","Estación":"Estació","Sin nombre":"Sense nom","Camina {d} hasta {x}":"Camina {d} fins a {x}","dirección {x}":"direcció {x}","{n} paradas":"{n} parades","llegada ≈{t}":"arribada ≈{t}","Ver las {n} paradas":"Mostra les {n} parades","▶ Iniciar trayecto":"▶ Inicia el trajecte","Iniciar trayecto":"Inicia el trajecte","Desde tu ubicación · {t}":"Des de la teva ubicació · {t}","⚡ Llega antes":"⚡ Arriba abans","{m} min de margen":"{m} min de marge","enlace justo":"enllaç just","⏱ sale en {m} min":"⏱ surt en {m} min","⏱ sale en {h} h {m} min":"⏱ surt en {h} h {m} min","⏱ ¡sale ya!":"⏱ surt ara!","⏱ salió hace {m} min":"⏱ va sortir fa {m} min","+{m} min tarde":"+{m} min tard","{m} min antes":"{m} min abans","en hora":"puntual","retrasos en la línea":"retards a la línia","este punto del mapa":"aquest punt del mapa","en los primeros vagones":"als primers vagons","por el centro del tren":"pel centre del tren","en los últimos vagones":"als últims vagons","cabeza":"capçalera","centro":"centre","cola":"cua","Ve {z}":"Vés {z}","al bajar en {e}, {p}":"en baixar a {e}, {p}","el paso al {l} queda por ahí":"el pas cap a {l} queda per allà","la salida {s} queda por ahí":"la sortida {s} queda per allà","la salida queda por ahí":"la sortida queda per allà","⚠️ Señal GPS débil":"⚠️ Senyal GPS feble","Te has desviado ~{m} m de la ruta.":"T'has desviat ~{m} m de la ruta.","🚶 Camina hasta {x} y sube al":"🚶 Camina fins a {x} i puja al","🚶 Sigue caminando hasta {x}":"🚶 Continua caminant fins a {x}","Baja en":"Baixa a","🎉 ¡Has llegado a {x}!":"🎉 Has arribat a {x}!","🎉 ¡Has llegado!":"🎉 Has arribat!","tu posición":"la teva posició","Tu posición":"La teva posició","✅ Ya vas por la ruta más rápida hasta {x}.":"✅ Ja vas per la ruta més ràpida fins a {x}.","Desde donde estás":"Des d'on ets","Bájate en {x}":"Baixa a {x}","Cambiar a esta ruta":"Canvia a aquesta ruta","🔀 Ruta cambiada":"🔀 Ruta canviada","🔀 Nueva ruta: bájate en ":"🔀 Nova ruta: baixa a ","Buscando salidas…":"Cercant sortides…","Preparando cámara…":"Preparant la càmera…","Cámara":"Càmera","Apunta el móvil a tu alrededor 📡":"Apunta el mòbil al teu voltant 📡","Sin brújula en este equipo: te muestro las paradas cercanas en lista.":"Sense brúixola en aquest equip: et mostro les parades a prop en llista.","Sin acceso a cámara: te muestro las paradas cercanas en lista.":"Sense accés a la càmera: et mostro les parades a prop en llista.","Toca para ver próximos transportes":"Toca per veure els pròxims transports","Toca para ver llegadas":"Toca per veure les arribades","Apunta a una parada para ver sus llegadas 🎯":"Apunta a una parada per veure'n les arribades 🎯","ahora":"ara","Siempre la mejor experiencia disponible":"Sempre la millor experiència disponible","Todas las rutas obligan a caminar mucho":"Totes les rutes obliguen a caminar molt","La que menos, {m} min a pie de una tirada.":"La que menys, {m} min a peu d'una tirada.","Verlas igualmente":"Mostra-les igualment","Buscando rutas más rápidas desde la próxima parada…":"Cercant rutes més ràpides des de la pròxima parada…","Buscando rutas más rápidas en las próximas paradas…":"Cercant rutes més ràpides a les pròximes parades…","No se han podido calcular alternativas ahora mismo.":"No s'han pogut calcular alternatives ara mateix.","Llegas a las {t}":"Arribes a les {t}","Ver el recorrido de la línea {l}":"Mostra el recorregut de la línia {l}","Recorrido de la línea":"Recorregut de la línia","Cerrar":"Tanca","según los trenes de hoy":"segons els trens d'avui","Ahora mismo":"Ara mateix","Favorita":"Preferida","La de siempre a esta hora":"La de sempre a aquesta hora","Último servicio a las {t}":"Últim servei a les {t}","Próximos {n} minutos":"Pròxims {n} minuts","La zona rayada es lo que tardas en llegar a la parada":"La zona ratllada és el que trigues a arribar a la parada","no te da tiempo a pie":"no hi arribes a peu","ya":"ja","{m} min esperando":"{m} min esperant","{m} min a pie":"{m} min a peu","Bus, metro, tram, Rodalies y FGC. Barcelona en tiempo real y toda Catalunya con horarios.":"Bus, metro, tram, Rodalies i FGC. Barcelona en temps real i tota Catalunya amb horaris.","Usar mi ubicación":"Fes servir la meva ubicació","Buscar por número de parada":"Cerca pel número de parada","También puedes mantener pulsado el mapa para explorar una zona":"També pots mantenir premut el mapa per explorar una zona","Vuelta a casa":"Tornada a casa","Ahora":"Ara","Llegada":"Arribada","sin combinación ahora mismo":"sense combinació ara mateix","Último sin NitBus":"Últim sense NitBus","Última de la noche":"Última de la nit","si lo pierdes, toca NitBus":"si el perds, toca NitBus","después, NitBus":"després, NitBus","El metro y el bus de día ya han cerrado":"El metro i el bus de dia ja han tancat","vuelves en NitBus":"tornes en NitBus","Ver la ruta a casa":"Mostra la ruta a casa","Calculando…":"Calculant…","Cargando…":"Carregant…","Tren":"Tren","Cambiar casa":"Canvia la casa","Escribe la dirección de tu casa…":"Escriu l'adreça de casa teva…","Mi casa":"Casa meva","Busca tu casa arriba":"Cerca casa teva a dalt","Marca dónde vives y te diré hasta cuándo puedes quedarte":"Marca on vius i et diré fins quan pots quedar-te","Definir":"Defineix","Cambiar":"Canvia","🏠 Casa guardada":"🏠 Casa desada","En vivo":"En directe","Localizando trenes…":"Localitzant trens…","{n} trenes en circulación · {t}":"{n} trens en circulació · {t}","Sin respuesta de TMB: no sé qué trenes circulan ahora":"Sense resposta de TMB: ara no sé quins trens circulen","hacia {x} · {m} min":"cap a {x} · {m} min","{l} en vivo":"{l} en directe","Sin trazado en los datos: recorrido aproximado entre paradas":"Sense traçat a les dades: recorregut aproximat entre parades","Parada del NAP fuera de la zona cargada: acerca el mapa a su zona para ver sus horarios.":"Parada del NAP fora de la zona carregada: acosta el mapa a la seva zona per veure’n els horaris.","Sin horarios compilados para esta parada.":"Sense horaris compilats per a aquesta parada.","Sin salidas hoy. Próximo servicio: {f}.":"Sense sortides avui. Pròxim servei: {f}.","Horario caducado el {f}: el operador no ha publicado uno nuevo en el NAP.":"Horari caducat el {f}: l’operador no n’ha publicat cap de nou al NAP.","Sin salidas previstas hoy en esta parada.":"Sense sortides previstes avui en aquesta parada.","NAP · zona de {r} y celdas cargadas":"NAP · zona de {r} i cel·les carregades","NAP · solo la zona cargada del mapa":"NAP · només la zona carregada del mapa","Automática (la zona que miras)":"Automàtica (la zona que mires)","paradas":"parades","{n} paradas de toda España (NAP), por zonas: solo se baja lo que miras.":"{n} parades de tot Espanya (NAP), per zones: només es baixa el que mires.","Región precargada (offline y búsqueda)":"Regió precarregada (sense connexió i cerca)","Sin región fija":"Sense regió fixa","La búsqueda cubre solo las zonas ya cargadas del mapa.":"La cerca cobreix només les zones ja carregades del mapa.","Precargada":"Precarregada","Precargar":"Precarrega","Precargando {r}… {a}/{b}":"Precarregant {r}… {a}/{b}","No se ha podido descargar el manifiesto del NAP.":"No s’ha pogut descarregar el manifest del NAP."},
            en: {"Aún no tienes favoritas: abre una parada y toca su ★":"No favourites yet: open a stop and tap its ★","Tus favoritos":"Your favourites","Estación fuera de servicio":"Station out of service","bicis":"bikes","anclajes libres":"free docks","eléctricas":"electric","mecánicas":"mechanical","Datos en directo de Bicing":"Live Bicing data","Parada de taxi":"Taxi rank","Ubicación del Ayuntamiento de Barcelona":"Location from Barcelona City Council","no se sabe cuántos taxis hay ahora":"how many taxis are there now is not published","Bicing":"Bicing","Taxi":"Taxi","Llega a tu parada en":"Arrives at your stop in","actualizado":"updated","Posición que manda el propio vehículo por GPS.":"Position sent by the vehicle itself over GPS.","El operador no da posición: se calcula con su horario y el recorrido de la línea.":"The operator gives no position: it is worked out from the timetable and the line’s route.","Hora prevista en el horario. No es tiempo real.":"Scheduled time. Not real time.","Dato que llega en directo de la fuente.":"Data arriving live from the source.","Hace demasiado que no llega un dato nuevo de esta fuente.":"It has been too long since this source sent anything new.","¿A dónde":"Where to?","A dónde vas":"Where to","Qué puedes coger ahora":"What you can catch now","Qué sale de esta zona":"What leaves from this area","Ahora mismo no sale nada de las paradas de alrededor.":"Nothing is leaving from the stops around you right now.","{n} paradas de alrededor":"{n} stops nearby","Toca el mapa para ver cualquier otra parada":"Tap the map for any other stop","Próxima parada del {l}":"Next stop of the {l}","Ya voy dentro":"I'm already on board","Vas dentro · elige tu bajada":"On board · pick your stop","entra en":"arriving in","Bus interurbano":"Intercity bus","llega en":"arrives in","apagado":"off","algunas líneas":"some lines","todas las líneas":"all lines","Plegar los botones":"Collapse the buttons","Desplegar los botones":"Expand the buttons","Acercar":"Zoom in","Alejar":"Zoom out","Sin conexión: se muestran los horarios guardados":"Offline: showing saved timetables","Conexión recuperada":"Back online","Parada o destino":"Stop or destination","España · NAP":"Spain · NAP","Altres busos de Catalunya":"Other buses in Catalonia","toca para activar o desactivar, mantén para las líneas":"tap to switch on or off, hold for lines","Busos de toda España · NAP":"Buses across Spain · NAP","paradas en toda España":"stops across Spain","Solo se baja la zona que miras.":"Only the area you view is downloaded.","Activado · apagar":"On · turn off","Apagado · activar":"Off · turn on","Región sin conexión":"Offline region","Automática":"Automatic","paradas":"stops","Precargar {r}":"Preload {r}","✓ {r} precargada":"✓ {r} preloaded","En el NAP no hay bus urbano de Cuenca ni de Albacete: solo tren y líneas de paso.":"The NAP has no Cuenca or Albacete city bus: only trains and through lines.","En el NAP no hay bus urbano de Zamora.":"The NAP has no Zamora city bus.","En el NAP no hay datos de Ceuta.":"The NAP has no Ceuta data.","En el NAP no hay datos de Melilla.":"The NAP has no Melilla data.","Buscando vehículos en directo…":"Looking for live vehicles…","Geometría de líneas":"Line geometry","Llegadas en directo":"Live arrivals","Pintando vehículos":"Painting vehicles","{n} vehículos en directo":"{n} live vehicles","Sin vehículos en esta zona ahora":"No vehicles in this area right now","Una fuente en directo no responde":"A live source is not responding","Siguiente":"Next","Espera en {x} y sube al":"Wait at {x} and take the","Parece que vas en sentido contrario: baja en la próxima parada y coge el de vuelta":"You seem to be going the wrong way: get off at the next stop and take the one back","Sin señal GPS: sigo con tu última posición":"No GPS signal: keeping your last position","Sin señal GPS: posición estimada según el horario":"No GPS signal: estimated position from the timetable","en vivo y horario":"live and timetable","Próximos por línea":"Next by line","GPS en vivo":"Live GPS","Directo no fiable hoy":"Live data unreliable today","Posición calculada":"Calculated position","Según horario":"Timetable","En vivo":"Live","Dato obsoleto":"Stale data","ahora mismo":"just now","hace {s} s":"{s} s ago","hace {m} min":"{m} min ago","Siguiente parada":"Next stop","Parado en":"Stopped at","Buscando direcciones…":"Looking up addresses…","Guardar como mi casa":"Save as my home","Guardar como mi trabajo":"Save as my work","Cancelar":"Cancel","Mi casa · mantén pulsado para cambiar la dirección":"My home · press and hold to change the address","No sé dónde estás: revisa el permiso de ubicación.":"I don't know where you are: check the location permission.","Ahora mismo no encuentro ninguna ruta hasta tu casa.":"I can't find any route home right now.","Cambiar capa del mapa":"Switch map layer","🚇 Plano de transporte":"🚇 Transit map","🗺️ Mapa callejero":"🗺️ Street map","🛰️ Vista satélite":"🛰️ Satellite view","Cerrar parada":"Close stop","Ficha del vehículo":"Vehicle details","{n} operadores":"{n} operators","Pasar a modo claro":"Switch to light mode","Pasar a modo oscuro":"Switch to dark mode","Modo claro u oscuro":"Light or dark mode","Todos":"All","Ninguno":"None","Con ascensor":"With lift","Desplegar o recoger el panel":"Expand or collapse panel","🧭 Cómo llegar aquí":"🧭 Directions here","parado en la estación":"stopped at station","¿Coges el {l} hasta {x}?":"Taking the {l} to {x}?","Bajo aquí":"I get off here","¿Coges el {l} hacia {d} y bajas en {x}?":"Taking the {l} towards {d} and getting off at {x}?","Sí, calcula el viaje":"Yes, plan the trip","No":"No","~{m} min":"~{m} min","En {m} min te bajas en {x}: prepárate":"You get off at {x} in {m} min: get ready","sube {z}":"board {z}","Avisos con sonido y voz":"Alerts with sound and voice","Avisos en silencio":"Silent alerts","llegada":"arrival","Llegarías {m} min antes {d}":"You'd arrive {m} min earlier {d}","desde donde estás":"from where you are","bajándote en {x}":"getting off at {x}","Descartar":"Dismiss","Vas {m} min por detrás del plan: llegarías a las {t}":"You're {m} min behind plan: you'd arrive at {t}","ha salido de {x}":"has left {x}","parado en la parada":"stopped at stop","arrastra · pellizca para la escala":"drag · pinch to zoom","Origen":"From","Destino":"To","Próximas paradas":"Next stops","Parado en":"Stopped at","con retraso":"delayed","vía":"platform","ocupación":"occupancy","posición calculada":"estimated position","parado":"stopped","¡Vamos!":"Let's go!","en transporte público":"with public transport","¡Vamos! En transporte público":"Let's go! With public transport","TMB no prevé ningún {l} en {p}":"TMB expects no {l} at {p}","y {n} más":"and {n} more","Hoy no hay servicio en {p}":"No service today at {p}","Ver":"See","sube en el primer coche":"board the first car","sube en el último coche":"board the last car","entra por {x}":"enter via {x}","sal por {x}":"exit via {x}","itinerario accesible de FGC":"FGC step-free itinerary","Ver el plano":"See the map","Ir a {n}":"Go to {n}","obras en la parada":"works at this stop","Compartir mi llegada":"Share my arrival","Ahora mismo no puedo seguir tu vehículo":"I can't track your vehicle right now","Voy en {l}, llego a {x} sobre las {t}":"I'm on the {l}, arriving at {x} around {t}","llega a las {t}":"arrives at {t}","todavía no lo veo llegar":"not showing up yet","Tu paso: {v} km/h":"Your pace: {v} km/h","Tu paso: aún midiendo":"Your pace: still measuring","🚶 Paso olvidado: se vuelve a medir":"🚶 Pace forgotten: measuring again","entrada":"entrance","Sal a las {t}":"Leave at {t}","llegas a las {t}":"you arrive at {t}","💼 Trabajo guardado":"💼 Work saved","Escribe la dirección del trabajo…":"Type your work address…","Mi trabajo":"My work","Busca tu trabajo arriba":"Search for your work above","Cambiar trabajo":"Change work","Guardar trabajo":"Save work","sin casa":"no home set","rampa con incidencia":"ramp out of order","sin ascensor en {x}":"no lift at {x}","Sin escaleras":"Step-free","♿ Sin escaleras: activado":"♿ Step-free: on","♿ Sin escaleras: desactivado":"♿ Step-free: off","Ascensor: acceso {x}":"Lift: {x} entrance","Ascensor fuera de servicio":"Lift out of service","Esta estación no tiene acceso sin escaleras":"This station has no step-free entrance","en {m} min":"in {m} min","Esa parada es la del otro sentido: la tuya es {x}, al otro lado":"That stop is the other direction: yours is {x}, across the street","Bájate aquí: {x}":"Get off here: {x}","La próxima es la tuya: pulsa el timbre":"Yours is next: press the bell","La próxima es la tuya: prepárate":"Yours is next: get ready","Quedan {n} paradas · bajas en {x}":"{n} stops to go · you get off at {x}","Ocupación por coche":"Occupancy per car","parada anulada":"stop cancelled","hasta las {t}":"until {t}","hasta el {d}":"until {d}","Ir a la {n}":"Go to {n}","Acceso":"Entrance","andén {x}":"platform {x}","hoy hay una parada anulada en esta ruta":"a stop on this route is cancelled today","Destino seleccionado":"Selected destination","Tiempo real de TMB y TRAM · Horarios de AMB, FGC, Renfe y la Generalitat · Mapa © OpenStreetMap © OpenFreeMap · Rutas a pie Valhalla (FOSSGIS)":"Live data from TMB and TRAM · Timetables from AMB, FGC, Renfe and the Generalitat · Map © OpenStreetMap © OpenFreeMap · Walking routes Valhalla (FOSSGIS)","Parada o destino…":"Stop or destination…","Parada {n}":"Stop {n}","Ver sus llegadas":"See its arrivals","Buscando más opciones…":"Looking for more options…","Parada seleccionada":"Selected stop","🚶 Menos a pie":"🚶 Less walking","Ruta a casa (mantén pulsado para cambiarla)":"Route home (press and hold to change it)","Definir casa":"Set home","En directo":"Live","Llegadas":"Arrivals","Ir a…":"Go to…","Buscar":"Search","Nº de parada":"Stop number","Ver qué pasa cerca de mí":"See what's near me","Busca una dirección o lugar…":"Search for an address or place…","Mantén pulsado el mapa para explorar":"Press and hold the map to explore","Qué quieres buscar":"What do you want to search","Buscar transporte cerca de mí":"Find transport near me","Ver en realidad aumentada":"View in augmented reality","Centrar en mi posición":"Centre on my position","Borrar destino":"Clear destination","Recalcular rutas":"Recalculate routes","Cerrar rutas":"Close routes","Favoritas":"Favourites","Recientes":"Recent","Paradas cercanas":"Nearby stops","Compartir parada":"Share stop","Guardar en favoritas":"Save to favourites","Actualizar ahora":"Refresh now","Tiempo real de TMB y TRAM · Horarios de AMB, FGC, Renfe y la Generalitat · Mapa © OpenStreetMap © OpenFreeMap":"Live data from TMB and TRAM · Timetables from AMB, FGC, Renfe and the Generalitat · Map © OpenStreetMap © OpenFreeMap","completado":"done","restante":"left","aprox.":"approx.","Te has desviado de la ruta.":"You've gone off route.","Recalcular":"Recalculate","Alternativa":"Alternative","Finalizar":"End","Paradas alrededor":"Stops around you","Cerrar realidad aumentada":"Close augmented reality","Mueve el móvil para calibrar la brújula 🔄":"Move your phone to calibrate the compass 🔄","Error al cargar el mapa. Intenta refrescar la página.":"The map failed to load. Try refreshing the page.","Reintentar":"Try again","No se han podido obtener los tiempos: ":"Couldn't get the times: ","Parada de bus no encontrada en TMB.":"Bus stop not found at TMB.","Estación de metro no disponible.":"Metro station unavailable.","Esta estación no ofrece tiempos en tiempo real (líneas automáticas L9/L10).":"This station has no live times (automated L9/L10 lines).","El servicio del TRAM no responde ahora mismo. Vuelve a intentarlo.":"The TRAM service isn't responding right now. Try again.","Hoy no pasa el TRAM por esta parada (obras o servicio especial).":"No TRAM at this stop today (works or special service).","No hay datos de líneas para esta estación.":"No line data for this station.","El servicio de Renfe no responde ahora mismo. Vuelve a intentarlo.":"The Renfe service isn't responding right now. Try again.","El open data de FGC no responde ahora mismo.":"The FGC open data isn't responding right now.","Sin salidas previstas en las próximas 2 horas.":"No departures in the next 2 hours.","Horarios del bus interurbano no disponibles.":"Intercity bus timetables unavailable.","Horarios de Renfe no disponibles.":"Renfe timetables unavailable.","Ya estás ahí: {d}.":"You are already there: {d}.","🌙 Hoy ya no queda servicio: busco el de mañana…":"🌙 Nothing left today: looking for tomorrow…","Hoy ya no hay servicio · esto es lo primero de mañana":"No service left today · this is the first tomorrow","Parada de bus":"Bus stop","Bus · según horario oficial":"Bus · scheduled times","Parada no encontrada en los horarios.":"Stop not found in the timetables.","Sin salidas previstas en las próximas 8 horas en esta parada.":"No departures in the next 8 hours at this stop.","Sin llegadas previstas ahora mismo en esta parada.":"No arrivals expected at this stop right now.","No tengo el trazado de esta línea.":"I don't have this line's route.","No tengo el recorrido de este tren ahora mismo.":"I don't have this train's route right now.","No encuentro el recorrido de esta línea.":"I can't find this line's route.","La fuente no publica las paradas intermedias de esta expedición: se muestra origen y destino.":"The source does not publish intermediate stops for this service: showing origin and destination.","La fuente no publica el recorrido de esta expedición.":"The source does not publish this service's route.","No encuentro el recorrido de este bus.":"I can't find this bus's route.","Ruta no disponible":"Route unavailable","No se ha podido localizar el recorrido":"Couldn't locate the route","Línea no disponible":"Line unavailable","Línea de metro no disponible.":"Metro line unavailable.","Este dispositivo no tiene GPS.":"This device has no GPS.","Este dispositivo no soporta GPS.":"This device doesn't support GPS.","Este dispositivo no tiene GPS para navegar.":"This device has no GPS for navigation.","Esta ruta no tiene trazado para navegar.":"This route has no path to navigate.","Necesito tu ubicación para calcular la ruta. Activa el GPS y vuelve a intentarlo.":"I need your location to work out the route. Turn on GPS and try again.","Necesito tu ubicación para situar las paradas.":"I need your location to place the stops.","No se ha encontrado ninguna ruta en transporte público hasta ahí.":"No public transport route found to there.","No hay paradas de bus, metro ni tram a menos de 900 m de este punto.":"No bus, metro or tram stops within 900 m of this point.","No has dado permiso de ubicación o el GPS está desactivado. También puedes buscar por nº de parada o mantener pulsado el mapa para explorar una zona.":"You haven't granted location permission or GPS is off. You can also search by stop number, or press and hold the map to explore an area.","📍 Buscando señal GPS...":"📍 Looking for a GPS signal...","🗺️ Buscando bus, metro y tram en la zona...":"🗺️ Looking for bus, metro and tram nearby...","🧭 Calculando las mejores rutas…":"🧭 Working out the best routes…","🔗 Buscando enlaces entre redes…":"🔗 Looking for links between networks…","vía {x}":"via {x}","⏱️ Conectando en tiempo real...":"⏱️ Connecting to live data...","🔗 Enlace copiado":"🔗 Link copied","Trazando ruta...":"Drawing the route...","Buscando paradas cercanas…":"Looking for nearby stops…","Toca una parada del mapa para ver sus llegadas.":"Tap a stop on the map to see its arrivals.","Sin salidas previstas ahora mismo aquí.":"No departures expected here right now.","Sin próximos pasos ahora":"No upcoming steps right now","hacia":"to","Llegando":"Arriving","min":"min","horario":"scheduled","Siguiente: {t}":"Next: {t}","Llegada a destino: {t}":"Arrives at: {t}","Siguiente: {m} min":"Next: {m} min","Andén al {p}%":"Platform {p}% full","Vacío":"Empty","Asientos libres":"Seats available","Pocos asientos":"Few seats","Solo de pie":"Standing only","Muy lleno":"Very full","En hora ✓":"On time ✓","Retrasos en la línea":"Delays on the line","Ocupación ~{p}%":"About {p}% full","🚶 a {d} · unos {m} min andando":"🚶 {d} away · about {m} min on foot","Tiempos en directo de {x}":"Live times for {x}","Estás aquí":"You are here","Vas en este vehículo":"You are on this vehicle","Parada":"Stop","Estación":"Station","Sin nombre":"Unnamed","Camina {d} hasta {x}":"Walk {d} to {x}","dirección {x}":"towards {x}","{n} paradas":"{n} stops","llegada ≈{t}":"arrives ≈{t}","Ver las {n} paradas":"Show the {n} stops","▶ Iniciar trayecto":"▶ Start trip","Iniciar trayecto":"Start trip","A {x}":"To {x}","Desde tu ubicación · {t}":"From your location · {t}","⚡ Llega antes":"⚡ Arrives first","{m} min de margen":"{m} min buffer","enlace justo":"tight connection","⏱ sale en {m} min":"⏱ leaves in {m} min","⏱ sale en {h} h {m} min":"⏱ leaves in {h} h {m} min","⏱ ¡sale ya!":"⏱ leaving now!","⏱ salió hace {m} min":"⏱ left {m} min ago","+{m} min tarde":"+{m} min late","{m} min antes":"{m} min early","en hora":"on time","retrasos en la línea":"delays on the line","este punto del mapa":"this point on the map","en los primeros vagones":"in the front carriages","por el centro del tren":"in the middle of the train","en los últimos vagones":"in the rear carriages","cabeza":"front","centro":"middle","cola":"rear","Ve {z}":"Ride {z}","al bajar en {e}, {p}":"when you get off at {e}, {p}","el paso al {l} queda por ahí":"the transfer to {l} is at that end","la salida {s} queda por ahí":"exit {s} is at that end","la salida queda por ahí":"the exit is at that end","⚠️ Señal GPS débil":"⚠️ Weak GPS signal","Te has desviado ~{m} m de la ruta.":"You're ~{m} m off the route.","🚶 Camina hasta {x} y sube al":"🚶 Walk to {x} and take the","🚶 Sigue caminando hasta {x}":"🚶 Keep walking to {x}","Baja en":"Get off at","🎉 ¡Has llegado a {x}!":"🎉 You've arrived at {x}!","🎉 ¡Has llegado!":"🎉 You've arrived!","tu posición":"your position","Tu posición":"Your position","✅ Ya vas por la ruta más rápida hasta {x}.":"✅ You're already on the fastest route to {x}.","Desde donde estás":"From where you are","Bájate en {x}":"Get off at {x}","Cambiar a esta ruta":"Switch to this route","🔀 Ruta cambiada":"🔀 Route changed","🔀 Nueva ruta: bájate en ":"🔀 New route: get off at ","Buscando salidas…":"Looking for departures…","Preparando cámara…":"Getting the camera ready…","Cámara":"Camera","Apunta el móvil a tu alrededor 📡":"Point your phone around you 📡","Sin brújula en este equipo: te muestro las paradas cercanas en lista.":"No compass on this device: showing nearby stops as a list.","Sin acceso a cámara: te muestro las paradas cercanas en lista.":"No camera access: showing nearby stops as a list.","Toca para ver próximos transportes":"Tap to see upcoming departures","Toca para ver llegadas":"Tap to see arrivals","Apunta a una parada para ver sus llegadas 🎯":"Point at a stop to see its arrivals 🎯","ahora":"now","Siempre la mejor experiencia disponible":"Always the best experience available","Todas las rutas obligan a caminar mucho":"Every route means a long walk","La que menos, {m} min a pie de una tirada.":"The shortest has a {m} min walk in one go.","Verlas igualmente":"Show them anyway","Buscando rutas más rápidas desde la próxima parada…":"Looking for faster routes from the next stop…","Buscando rutas más rápidas en las próximas paradas…":"Looking for faster routes at the next stops…","No se han podido calcular alternativas ahora mismo.":"Couldn't work out alternatives right now.","Llegas a las {t}":"You arrive at {t}","Ver el recorrido de la línea {l}":"Show the {l} line route","Recorrido de la línea":"Line route","Cerrar":"Close","según los trenes de hoy":"from today's trains","Ahora mismo":"Right now","Favorita":"Favourite","La de siempre a esta hora":"Your usual at this time","Último servicio a las {t}":"Last service at {t}","Próximos {n} minutos":"Next {n} minutes","La zona rayada es lo que tardas en llegar a la parada":"The hatched zone is how long it takes you to reach the stop","no te da tiempo a pie":"you can't make it on foot","ya":"now","{m} min esperando":"{m} min waiting","{m} min a pie":"{m} min walking","Bus, metro, tram, Rodalies y FGC. Barcelona en tiempo real y toda Catalunya con horarios.":"Bus, metro, tram, Rodalies and FGC. Live in Barcelona, timetables across Catalonia.","Usar mi ubicación":"Use my location","Buscar por número de parada":"Search by stop number","También puedes mantener pulsado el mapa para explorar una zona":"You can also press and hold the map to explore an area","Vuelta a casa":"Getting home","Ahora":"Now","Llegada":"Arrival","sin combinación ahora mismo":"no connection right now","Último sin NitBus":"Last without NitBus","Última de la noche":"Last of the night","si lo pierdes, toca NitBus":"miss it and it's the NitBus","después, NitBus":"after that, NitBus","El metro y el bus de día ya han cerrado":"The metro and daytime buses have closed","vuelves en NitBus":"you go home by NitBus","Ver la ruta a casa":"Show the route home","Calculando…":"Working it out…","Cargando…":"Loading…","Tren":"Train","Cambiar casa":"Change home","Escribe la dirección de tu casa…":"Type your home address…","Mi casa":"My home","Busca tu casa arriba":"Search for your home above","Marca dónde vives y te diré hasta cuándo puedes quedarte":"Set where you live and I'll tell you how late you can stay out","Definir":"Set","Cambiar":"Change","🏠 Casa guardada":"🏠 Home saved","Primer metro":"First metro","En vivo":"Live","Localizando trenes…":"Locating trains…","{n} trenes en circulación · {t}":"{n} trains running · {t}","Sin respuesta de TMB: no sé qué trenes circulan ahora":"No answer from TMB: I don't know which trains are running","hacia {x} · {m} min":"to {x} · {m} min","{l} en vivo":"{l} live","Sin trazado en los datos: recorrido aproximado entre paradas":"No route shape in the data: approximate path between stops","Parada del NAP fuera de la zona cargada: acerca el mapa a su zona para ver sus horarios.":"NAP stop outside the loaded area: move the map to its area to see its timetables.","Sin horarios compilados para esta parada.":"No compiled timetables for this stop.","Sin salidas hoy. Próximo servicio: {f}.":"No departures today. Next service: {f}.","Horario caducado el {f}: el operador no ha publicado uno nuevo en el NAP.":"Timetable expired on {f}: the operator has not published a new one in the NAP.","Sin salidas previstas hoy en esta parada.":"No departures expected today at this stop.","NAP · zona de {r} y celdas cargadas":"NAP · {r} area and loaded cells","NAP · solo la zona cargada del mapa":"NAP · only the loaded map area","Automática (la zona que miras)":"Automatic (the area you are viewing)","paradas":"stops","{n} paradas de toda España (NAP), por zonas: solo se baja lo que miras.":"{n} stops across Spain (NAP), by area: only what you view is downloaded.","Región precargada (offline y búsqueda)":"Preloaded region (offline and search)","Sin región fija":"No fixed region","La búsqueda cubre solo las zonas ya cargadas del mapa.":"Search only covers map areas already loaded.","Precargada":"Preloaded","Precargar":"Preload","Precargando {r}… {a}/{b}":"Preloading {r}… {a}/{b}","No se ha podido descargar el manifiesto del NAP.":"Could not download the NAP manifest."}
        };

        // Català per defecte: només una elecció guardada vàlida el canvia.
        // No es dedueix de navigator.language, perquè la primera obertura
        // ha de ser en català encara que el dispositiu estigui en un altre idioma.
        let lang = 'ca';
        try { lang = localStorage.getItem('busbcn_lang') || 'ca'; } catch {}
        if (!LANGS[lang]) lang = 'ca';

        Object.assign(I18N.ca, {
            'Alta velocidad': 'Alta velocitat',
            'Alta velocidad y larga distancia': 'Alta velocitat i llarga distància',
            'Vías y salidas en Adif': 'Vies i sortides a Adif',
            'Directo': 'Directe',
            '1 parada intermedia': '1 parada intermèdia',
            '{n} paradas intermedias': '{n} parades intermèdies',
            'Horario': 'Horari',
            'Llegada': 'Arribada',
            'Salida': 'Sortida',
            'Previsión anterior': 'Previsió anterior',
            'Próximo paso programado de la línea en {p}': 'Proper pas programat de la línia a {p}',
            'Previsión FGC': 'Previsió FGC',
            'Horario FGC': 'Horari FGC',
            'Sin previsión de paso': 'Sense previsió de pas',
            'Actualizado a las {h}': 'Actualitzat a les {h}',
            'Datos parciales': 'Dades parcials',
            'Dirección': 'Direcció',
            'Estaciones': 'Estacions',
            'Sin tiempos de paso en la app': 'Sense temps de pas a l’aplicació',
            'Horarios y avisos oficiales': 'Horaris i avisos oficials',
            'Próxima llegada': 'Propera arribada',
            'Entre {a} y {b}': 'Entre {a} i {b}',
            'Llegada a {x}': 'Arribada a {x}',
            'Sin posición confirmada': 'Sense posició confirmada',
            'Toca un tiempo para ver el detalle. — Sin previsión.': 'Toca un temps per veure’n el detall. — Sense previsió.',

            'Última posición conocida': 'Última posició coneguda',
            'Inicio': 'Inici', 'Llegada': 'Arribada', 'Ver pasos': 'Mostra els passos', 'Ocultar pasos': 'Amaga els passos',
            'Tren {n}': 'Tren {n}', 'Sube en': 'Puja a', 'Baja en': 'Baixa a',
            'Ruta': 'Ruta', 'Mapa': 'Mapa', 'Ruta a {nombre}': 'Ruta a {nombre}',
            'Buscando paradas…': 'Cercant parades…', 'Resultados: {n}': 'Resultats: {n}',
            'Buscar parada o destino': 'Cerca una parada o destinació'
        });
        Object.assign(I18N.en, {
            'Alta velocidad': 'High-speed rail',
            'Alta velocidad y larga distancia': 'High-speed and long-distance',
            'Vías y salidas en Adif': 'Platforms and departures at Adif',
            'Directo': 'Nonstop',
            '1 parada intermedia': '1 intermediate stop',
            '{n} paradas intermedias': '{n} intermediate stops',
            'Horario': 'Timetable',
            'Llegada': 'Arrival',
            'Salida': 'Departure',
            'Previsión anterior': 'Last prediction',
            'Próximo paso programado de la línea en {p}': 'Next scheduled service at {p}',
            'Previsión FGC': 'FGC forecast',
            'Horario FGC': 'FGC timetable',
            'Sin previsión de paso': 'No arrival forecast',
            'Actualizado a las {h}': 'Updated at {h}',
            'Datos parciales': 'Partial data',
            'Dirección': 'Towards',
            'Estaciones': 'Stations',
            'Sin tiempos de paso en la app': 'No arrival times in the app',
            'Horarios y avisos oficiales': 'Official timetables and alerts',
            'Próxima llegada': 'Next arrival',
            'Entre {a} y {b}': 'Between {a} and {b}',
            'Llegada a {x}': 'Arrival at {x}',
            'Sin posición confirmada': 'Position unavailable',
            'Toca un tiempo para ver el detalle. — Sin previsión.': 'Tap a time for details. — No prediction.',

            'Última posición conocida': 'Last known position',
            'Inicio': 'Start', 'Llegada': 'Arrival', 'Ver pasos': 'Show steps', 'Ocultar pasos': 'Hide steps',
            'Tren {n}': 'Train {n}', 'Sube en': 'Board at', 'Baja en': 'Get off at',
            'Ruta': 'Route', 'Mapa': 'Map', 'Ruta a {nombre}': 'Route to {nombre}',
            'Buscando paradas…': 'Searching stops…', 'Resultados: {n}': 'Results: {n}',
            'Buscar parada o destino': 'Find a stop or destination'
        });

        Object.assign(I18N.en, {
            'Espera en {x}': 'Wait at {x}',
            'Sin posición en directo': 'Live position unavailable',
            'Cámara no disponible': 'Camera unavailable',
            'Brújula no disponible': 'Compass unavailable',
            'No se han encontrado paradas a 300 m.': 'No stops found within 300 m.',
            'No se pudieron consultar las paradas.': 'Could not load stops.',
            '{n} min a pie': '{n} min walk',
            'Llegadas': 'Arrivals',
            'Reintentar': 'Retry',
            'Consultando llegadas…': 'Loading arrivals…',
            'No se pudieron consultar todas las llegadas.': 'Some arrivals are unavailable.',
            'Gira a la izquierda hacia {s}': 'Turn left towards {s}',
            'Gira a la derecha hacia {s}': 'Turn right towards {s}',
            'A menos de 300 m': 'Within 300 m'
        });
        Object.assign(I18N.ca, {
            'Espera en {x}': 'Espera a {x}',
            'Sin posición en directo': 'Sense posició en directe',
            'Cámara no disponible': 'Càmera no disponible',
            'Brújula no disponible': 'Brúixola no disponible',
            'No se han encontrado paradas a 300 m.': 'No s’han trobat parades a 300 m.',
            'No se pudieron consultar las paradas.': 'No s’han pogut consultar les parades.',
            '{n} min a pie': '{n} min a peu',
            'Llegadas': 'Arribades',
            'Reintentar': 'Torna-ho a provar',
            'Consultando llegadas…': 'Consultant arribades…',
            'No se pudieron consultar todas las llegadas.': 'No s’han pogut consultar totes les arribades.',
            'Gira a la izquierda hacia {s}': 'Gira a l’esquerra cap a {s}',
            'Gira a la derecha hacia {s}': 'Gira a la dreta cap a {s}',
            'A menos de 300 m': 'A menys de 300 m'
        });
        Object.assign(I18N.en, {
            'Camina {d} m ({m} min) hasta {s}.': 'Walk {d} m ({m} min) to {s}.',
            'Puedes llegar {n} min antes': 'Arrive {n} min earlier',
            'Llegada prevista': 'Expected arrival',
            '{d} m a pie en total': '{d} m walking in total',
            'Ver alternativa a pie': 'View walking option',
            'Volver a la ruta con menos caminata': 'Back to the route with less walking'
        });
        Object.assign(I18N.ca, {
            'Camina {d} m ({m} min) hasta {s}.': 'Camina {d} m ({m} min) fins a {s}.',
            'Puedes llegar {n} min antes': 'Pots arribar {n} min abans',
            'Llegada prevista': 'Arribada prevista',
            '{d} m a pie en total': '{d} m a peu en total',
            'Ver alternativa a pie': 'Mostra l’alternativa a peu',
            'Volver a la ruta con menos caminata': 'Torna a la ruta amb menys trajecte a peu'
        });
        // t('texto en castellano', { clave: valor }) -> texto en el idioma activo
        Object.assign(I18N.ca, {
            "Comparar rutas": "Compara les rutes",
            "Llegar antes": "Arribar abans",
            "Andar menos": "Caminar menys",
            "Menos cambios": "Menys transbordaments",
            "Recomendada": "Recomanada",
            "Directo": "Directe",
            "1 transbordo": "1 transbordament",
            "{n} transbordos": "{n} transbordaments",
            "{d} m a pie": "{d} m a peu",
            "Sal a las {h} para tener 2 min de margen": "Surt a les {h} per tenir 2 min de marge",
            "Falta tiempo para llegar a pie": "No hi ha prou temps per arribar-hi a peu",
            "Sal ya · margen justo": "Surt ara · poc marge",
            "En vivo": "En directe",
            "Previsión": "Previsió",
            "Previsión de parada": "Previsió de la parada",
            "Según horario": "Segons l’horari",
            "Sin hora": "Sense hora",
            "Comprueba la salida": "Comprova la sortida",
            "Ahora": "Ara",
            "Sin previsión de paso": "Sense previsió de pas",
            "En {s}": "A {s}",
            "Próxima: {s}": "Següent parada · {s}",
            "{d} en línea recta": "{d} en línia recta",
            "Posición calculada": "Posició calculada",
            "GPS hace {n} s": "GPS de fa {n} s",
            "Otra opción · {l} {h} → {f}": "Una altra opció · {l} {h} → {f}",
            "Sin hora de llegada": "Sense hora d’arribada"
        });
        Object.assign(I18N.en, {
            "Comparar rutas": "Compare routes",
            "Llegar antes": "Earliest arrival",
            "Andar menos": "Least walking",
            "Menos cambios": "Fewest transfers",
            "Recomendada": "Recommended",
            "Directo": "Direct",
            "1 transbordo": "1 transfer",
            "{n} transbordos": "{n} transfers",
            "{d} m a pie": "{d} m walk",
            "Sal a las {h} para tener 2 min de margen": "Leave at {h} for a 2 min buffer",
            "Falta tiempo para llegar a pie": "Not enough time to walk there",
            "Sal ya · margen justo": "Leave now · tight timing",
            "En vivo": "Live",
            "Previsión": "Estimate",
            "Previsión de parada": "Stop estimate",
            "Según horario": "Scheduled",
            "Sin hora": "Time unknown",
            "Comprueba la salida": "Check departure",
            "Ahora": "Now",
            "Sin previsión de paso": "No arrival estimate",
            "En {s}": "At {s}",
            "Próxima: {s}": "Next stop · {s}",
            "{d} en línea recta": "{d} straight-line distance",
            "Posición calculada": "Estimated position",
            "GPS hace {n} s": "GPS {n} s ago",
            "Otra opción · {l} {h} → {f}": "Also stops there · {l} {h} → {f}",
            "Sin hora de llegada": "Arrival unknown"
        });
        Object.assign(I18N.ca, {
            '{l} {h} → {f} · {m} min antes': '{l} {h} → {f} · {m} min abans',
            'Vía {n}': 'Via {n}'
        });
        Object.assign(I18N.en, {
            '{l} {h} → {f} · {m} min antes': '{l} {h} → {f} · {m} min earlier',
            'Vía {n}': 'Track {n}'
        });
        Object.assign(I18N.ca, {
            'Cargando transporte de la zona…': 'Carregant transport de la zona…',
            'Paradas': 'Parades',
            'Líneas y vehículos': 'Línies i vehicles',
            'Recorrido aproximado · Posición según horario': 'Recorregut aproximat · Posició segons horari',
            'Transporte cargado · {zona}': 'Transport carregat · {zona}',
            'Transporte cargado': 'Transport carregat',
            'No se pudieron cargar todos los datos.': 'No s’han pogut carregar totes les dades.',
            'Sin datos de transporte en esta zona.': 'Sense dades de transport en aquesta zona.',
            'Acceso a andén': 'Accés a l’andana',
            'Cargando transporte en {zona}…': 'Carregant transport a {zona}…',
            'No se pudieron cargar todos los datos de {zona}.': 'No s’han pogut carregar totes les dades de {zona}.',
            'Sin datos de transporte para esta zona de {zona}.': 'Sense dades de transport per a aquesta zona de {zona}.',
            'Cataluña': 'Catalunya', 'Comunidad de Madrid': 'Comunitat de Madrid',
            'Comunidad Valenciana': 'Comunitat Valenciana', 'Islas Baleares': 'Illes Balears',
            'Islas Canarias': 'Illes Canàries', 'Aragón': 'Aragó', 'Andalucía': 'Andalusia',
            'Galicia': 'Galícia', 'País Vasco': 'País Basc', 'Castilla y León': 'Castella i Lleó',
            'Castilla-La Mancha': 'Castella-la Manxa', 'Región de Murcia': 'Regió de Múrcia',
            'Cantabria': 'Cantàbria', 'Asturias': 'Astúries', 'Navarra': 'Navarra'
        });
        Object.assign(I18N.en, {
            'Cargando transporte de la zona…': 'Loading local transport…',
            'Paradas': 'Stops',
            'Líneas y vehículos': 'Routes and vehicles',
            'Recorrido aproximado · Posición según horario': 'Approximate route · Scheduled position',
            'Transporte cargado · {zona}': 'Transport loaded · {zona}',
            'Transporte cargado': 'Transport loaded',
            'No se pudieron cargar todos los datos.': 'Some data could not be loaded.',
            'Sin datos de transporte en esta zona.': 'No transport data for this area.',
            'Acceso a andén': 'Platform access',
            'Cargando transporte en {zona}…': 'Loading transport in {zona}…',
            'No se pudieron cargar todos los datos de {zona}.': 'Some transport data for {zona} could not be loaded.',
            'Sin datos de transporte para esta zona de {zona}.': 'No transport data for this area of {zona}.',
            'Cataluña': 'Catalonia', 'Comunidad de Madrid': 'Community of Madrid',
            'Comunidad Valenciana': 'Valencian Community', 'Islas Baleares': 'Balearic Islands',
            'Islas Canarias': 'Canary Islands', 'Aragón': 'Aragon', 'Andalucía': 'Andalusia',
            'País Vasco': 'Basque Country', 'Castilla y León': 'Castile and León',
            'Castilla-La Mancha': 'Castile-La Mancha', 'Región de Murcia': 'Region of Murcia'
        });
        Object.assign(I18N.ca, {
            'No pudimos usar tu ubicación. Puedes elegir desde dónde salir.': 'No hem pogut fer servir la teva ubicació. Pots triar des d’on sortir.',
            'Elegir origen': 'Tria l’origen', 'Busca tu punto de salida…': 'Cerca el punt de sortida…',
            'Destino: {x}': 'Destinació: {x}', 'Elige una parada o lugar con ubicación.': 'Tria una parada o un lloc amb ubicació.',
            'Horarios de {x}': 'Horaris de {x}', 'Sin línea publicada': 'Sense línia publicada'
        });
        Object.assign(I18N.en, {
            'No pudimos usar tu ubicación. Puedes elegir desde dónde salir.': 'We could not use your location. You can choose where to start.',
            'Elegir origen': 'Choose starting point', 'Busca tu punto de salida…': 'Search for a starting point…',
            'Destino: {x}': 'Destination: {x}', 'Elige una parada o lugar con ubicación.': 'Choose a stop or place with a location.',
            'Horarios de {x}': 'Timetables for {x}', 'Sin línea publicada': 'No published line code'
        });
        Object.assign(I18N.ca, {
            'Paradas y horarios': 'Parades i horaris', 'Consultando TMB': 'Consultant TMB', 'Última consulta · {s} s': 'Última consulta · {s} s',
            'La conexión tarda más de lo habitual': 'La connexió triga més del que és habitual'
        });
        Object.assign(I18N.en, {
            'Paradas y horarios': 'Stops and timetables', 'Consultando TMB': 'Checking TMB', 'Última consulta · {s} s': 'Last check · {s} s',
            'La conexión tarda más de lo habitual': 'The connection is taking longer than usual'
        });
        I18N.ca['Sale en'] = 'surt en';
        I18N.en['Sale en'] = 'departs in';
        Object.assign(I18N.ca, { 'Acceso': 'Accés', 'Acceso: {x}': 'Accés: {x}', 'Con ascensor': 'Amb ascensor' });
        Object.assign(I18N.en, { 'Acceso': 'Entrance', 'Acceso: {x}': 'Entrance: {x}', 'Con ascensor': 'With lift' });
        function t(str, vars) {
            let out = (lang === 'es' ? null : (I18N[lang] || {})[str]) || str;
            if (vars) for (const k in vars) out = out.split('{' + k + '}').join(vars[k]);
            return out;
        }
        // Los módulos de fuera (paradas, vehículos, estimados) también escriben
        // en pantalla: sin esto se quedaban en castellano con la app en catalán.
        window.t = t;
        // v160 (AR solo con icono, pantalla interior, buscador España, capas)
        Object.assign(I18N.ca, {
            'Siguiente: {t} · en {m} min': 'Següent: {t} · d\'aquí a {m} min',
            'Sin resultados para «{q}»: prueba con la ciudad o una parada cercana.': 'Sense resultats per a «{q}»: prova amb la ciutat o una parada propera.',
            'Lista': 'Llista', 'Salir': 'Sortir',
            'Destino · {d}': 'Destí · {d}', 'baja en {x}': 'baixa a {x}',
            'siguiente punto': 'següent punt', 'destino': 'destí',
            'Paradas a tu alrededor': 'Parades al teu voltant',
            'Cargando líneas… toca para reintentar': 'Carregant línies… toca per reintentar',
            'Ver en el mapa': 'Veure al mapa', 'Horario caducado': 'Horari caducat',
            'Ver vehículo {l} hacia {x}': 'Veure vehicle {l} cap a {x}',
            'hacia {x}': 'cap a {x}', 'hacia {x} · {m} min': 'cap a {x} · {m} min',
            'Vista interior del trayecto': 'Vista interior del trajecte',
            'Cerrar vista interior': 'Tanca la vista interior', 'Interior': 'Interior',
            'Tu parada de bajada': 'La teva parada de baixada',
            'Espera en {x} · sube al {l}': 'Espera a {x} · puja al {l}',
            'Prepárate para bajar en {x}': 'Prepara\'t per baixar a {x}',
            'Próxima parada: {x}': 'Pròxima parada: {x}',
            'Quedan {n} paradas': 'Queden {n} parades'
        });
        Object.assign(I18N.en, {
            'Siguiente: {t} · en {m} min': 'Next: {t} · in {m} min',
            'Sin resultados para «{q}»: prueba con la ciudad o una parada cercana.': 'No results for “{q}”: try the city or a nearby stop.',
            'Lista': 'List', 'Salir': 'Exit',
            'Destino · {d}': 'Destination · {d}', 'baja en {x}': 'get off at {x}',
            'siguiente punto': 'next point', 'destino': 'destination',
            'Paradas a tu alrededor': 'Stops around you',
            'Cargando líneas… toca para reintentar': 'Loading lines… tap to retry',
            'Ver en el mapa': 'View on map', 'Horario caducado': 'Expired timetable',
            'Ver vehículo {l} hacia {x}': 'View vehicle {l} towards {x}',
            'hacia {x}': 'towards {x}', 'hacia {x} · {m} min': 'towards {x} · {m} min',
            'Vista interior del trayecto': 'On-board trip view',
            'Cerrar vista interior': 'Close on-board view', 'Interior': 'On board',
            'Tu parada de bajada': 'Your stop',
            'Espera en {x} · sube al {l}': 'Wait at {x} · board the {l}',
            'Prepárate para bajar en {x}': 'Get ready to get off at {x}',
            'Próxima parada: {x}': 'Next stop: {x}',
            'Quedan {n} paradas': '{n} stops to go'
        });

        // v167 (directo fijado parada→transporte→destino en la misma línea)
        Object.assign(I18N.ca, {
            'Sí, este mismo': 'Sí, aquest mateix',
            'Cuando subas al {l}, pulsa OK y empieza tu trayecto hasta {x}. Sin recalcular ni cambiar de transporte.':
                'Quan pugis al {l}, prem OK i comença el teu trajecte fins a {x}. Sense recalcular ni canviar de transport.',
            'Espera en {x} el {l} hacia {d}. Cuando subas, pulsa OK.':
                'Espera a {x} el {l} cap a {d}. Quan pugis, prem OK.',
            'OK · Ya he subido': 'OK · Ja he pujat',
            'Ya voy en él': 'Ja hi vaig',
            'en marcha · salió hace {m} min': 'en marxa · va sortir fa {m} min',
            'OK · He subido al {l}': 'OK · He pujat al {l}',
            'Espera el {l} · pulsa OK al subir': 'Espera el {l} · prem OK en pujar',
            '✓ Viaje fijado en el {l} hasta {x}: pulsa OK al subir':
                '✓ Trajecte fixat al {l} fins a {x}: prem OK en pujar',
            '✓ Ya vas en el {l} hasta {x}': '✓ Ja vas al {l} fins a {x}'
        });
        Object.assign(I18N.en, {
            'Sí, este mismo': 'Yes, this one',
            'Cuando subas al {l}, pulsa OK y empieza tu trayecto hasta {x}. Sin recalcular ni cambiar de transporte.':
                'When you board the {l}, tap OK and your trip to {x} starts. No replanning, no changing transport.',
            'Espera en {x} el {l} hacia {d}. Cuando subas, pulsa OK.':
                'Wait at {x} for the {l} towards {d}. When you board, tap OK.',
            'OK · Ya he subido': 'OK · I have boarded',
            'Ya voy en él': 'I am on it',
            'en marcha · salió hace {m} min': 'under way · left {m} min ago',
            'OK · He subido al {l}': 'OK · I boarded the {l}',
            'Espera el {l} · pulsa OK al subir': 'Wait for the {l} · tap OK when boarding',
            '✓ Viaje fijado en el {l} hasta {x}: pulsa OK al subir':
                '✓ Trip set on the {l} to {x}: tap OK when boarding',
            '✓ Ya vas en el {l} hasta {x}': '✓ You are on the {l} to {x}'
        });

        // Graves del viaje (confirmación, origen manual, caducado)
        Object.assign(I18N.ca, {
            'No': 'No',
            'Salir desde aquí': 'Sortir des d\'aquí',
            'Quitar origen': 'Treu l\'origen',
            'Desde {x} · {t}': 'Des de {x} · {t}',
            'Elige ahora el destino: la ruta saldrá de {x}, sin GPS.':
                'Tria ara el destí: la ruta sortirà de {x}, sense GPS.',
            'Horario caducado: se puede mirar, pero no arranca ninguna guía de hoy.':
                'Horari caducat: es pot mirar, però no arrenca cap guia d\'avui.',
            'No he podido situar tu parada en este recorrido.':
                'No he pogut situar la teva parada en aquest recorregut.'
        });
        Object.assign(I18N.en, {
            'No': 'No',
            'Salir desde aquí': 'Start from here',
            'Quitar origen': 'Remove origin',
            'Desde {x} · {t}': 'From {x} · {t}',
            'Elige ahora el destino: la ruta saldrá de {x}, sin GPS.':
                'Now choose the destination: the route will start from {x}, without GPS.',
            'Horario caducado: se puede mirar, pero no arranca ninguna guía de hoy.':
                'Expired timetable: you can look at it, but it will not start a guide for today.',
            'No he podido situar tu parada en este recorrido.':
                'I could not place your stop on this route.'
        });

        // v214 («Voy a cogerlo»: dos toques, sin exceso de información)
        Object.assign(I18N.ca, {
            'Voy a cogerlo': 'El vull agafar',
            'Subida': 'Pujada',
            'Último GPS hace {n} s': 'Últim GPS fa {n} s',
            'Última posición en {s}': 'Última posició a {s}',
            '¿Dónde bajas?': 'On baixes?',
            'Sube en {x}': 'Puja a {x}',
            'Cerrar': 'Tanca',
            'No tengo el recorrido de este transporte para elegir destino.':
                'No tinc el recorregut d\'aquest transport per triar destí.'
        });
        Object.assign(I18N.en, {
            'Voy a cogerlo': 'I\'ll take this one',
            '¿Dónde bajas?': 'Where do you get off?',
            'Subida': 'Boarding',
            'Último GPS hace {n} s': 'Last GPS fix {n} s ago',
            'Última posición en {s}': 'Last position at {s}',
            'Sube en {x}': 'Board at {x}',
            'Cerrar': 'Close',
            'No tengo el recorrido de este transporte para elegir destino.':
                'I do not have this vehicle\'s route to choose a destination.'
        });

        // v216 (auditorías: cogible con clave, He baixat)
        Object.assign(I18N.ca, {
            'He bajado': 'He baixat',
            'Ese vehículo ya no está: vuelve a tocarlo en el mapa.':
                'Aquest vehicle ja no hi és: torna a tocar-lo al mapa.',
            'Ese {l} no pasa por donde estás: toca el que te viene.':
                'Aquest {l} no passa per on ets: toca el que et ve.',
            'transporte': 'transport',
            'No sé por dónde vas en este {l}: el GPS cae lejos de su recorrido':
                'No sé per on vas en aquest {l}: el GPS cau lluny del seu recorregut'
        });
        Object.assign(I18N.en, {
            'He bajado': 'I have got off',
            'Ese vehículo ya no está: vuelve a tocarlo en el mapa.':
                'That vehicle is gone: tap it on the map again.',
            'Ese {l} no pasa por donde estás: toca el que te viene.':
                'That {l} does not pass where you are: tap the one coming your way.',
            'transporte': 'service',
            'No sé por dónde vas en este {l}: el GPS cae lejos de su recorrido':
                'I cannot tell where you are on this {l}: the GPS is far from its route'
        });

        // v184 (ficha de vehículo: salida con hora y cuenta atrás viva)
        Object.assign(I18N.ca, {
            'Salió de': 'Va sortir de',
            'llega a las {t}': 'arriba a les {t}'
        });
        Object.assign(I18N.en, {
            'Salió de': 'Left',
            'llega a las {t}': 'arrives at {t}'
        });

        // v191 (botón de tres posiciones: transportes / paradas / todo)
        Object.assign(I18N.ca, {
            'Qué ver en el mapa': 'Què veure al mapa',
            'Ver solo transportes': 'Veure només transports',
            'Ver solo paradas': 'Veure només parades',
            'Ver transportes y paradas': 'Veure transports i parades',
            'Paradas': 'Parades', 'Todo': 'Tot'
        });
        Object.assign(I18N.en, {
            'Qué ver en el mapa': 'What to show on the map',
            'Ver solo transportes': 'Show transport only',
            'Ver solo paradas': 'Show stops only',
            'Ver transportes y paradas': 'Show transport and stops',
            'Paradas': 'Stops', 'Todo': 'Both'
        });

        // v194 (barra izquierda plegable, plegada por defecto)
        Object.assign(I18N.ca, {
            'Menú': 'Menú',
            'Desplegar el menú izquierdo': 'Desplega el menú esquerre',
            'Plegar el menú izquierdo': 'Plega el menú esquerre',
            'Qué ver del NAP': 'Què veure del NAP'
        });
        Object.assign(I18N.en, {
            'Menú': 'Menu',
            'Desplegar el menú izquierdo': 'Expand the left menu',
            'Plegar el menú izquierdo': 'Collapse the left menu'
        });

        function renderLangUI() {
            const btn = document.getElementById('langBtn');
            if (!btn) return;
            btn.innerHTML = LANGS[lang].flag;
            document.getElementById('langMenu').innerHTML = Object.entries(LANGS).map(([k, v]) =>
                `<button class="lang-opt ${k === lang ? 'active' : ''}" onclick="setLang('${k}')">${v.flag}<span>${v.name}</span></button>`).join('') +
                `<button class="lang-opt ${sinEscaleras() ? 'active' : ''}" onclick="event.stopPropagation(); cambiaSinEscaleras()">♿<span>${esc(t('Sin escaleras'))}</span></button>` +
                `<button class="lang-opt" onclick="event.stopPropagation(); olvidaPaso()">🚶<span>${esc(pasoMedido() >= 3
                    ? t('Tu paso: {v} km/h', { v: pasoKmh() }) : t('Tu paso: aún midiendo'))}</span></button>`;
            document.documentElement.lang = lang;
        }

        // Modo "sin escaleras": evita estaciones sin ascensor, transbordos con
        // escaleras y calles con escalones. Para quien va con bastón, con
        // cochecito o con maletas.
        const ESCALERAS_KEY = 'busbcn_sinescaleras';
        let sinEscalerasMem = null;
        function sinEscaleras() {
            if (sinEscalerasMem === null) {
                try { sinEscalerasMem = localStorage.getItem(ESCALERAS_KEY) === '1'; } catch { sinEscalerasMem = false; }
            }
            return sinEscalerasMem;
        }
        function cambiaSinEscaleras() {
            sinEscalerasMem = !sinEscaleras();
            try { localStorage.setItem(ESCALERAS_KEY, sinEscalerasMem ? '1' : '0'); } catch {}
            pieMemo.clear();                       // las caminatas se vuelven a medir
            renderLangUI();
            showToast(sinEscalerasMem ? t('♿ Sin escaleras: activado') : t('♿ Sin escaleras: desactivado'));
            if (currentStop) renderStopCard(currentStop);
            if (journeyDest && journeyItins.length) replanJourney();
        }

        function toggleLangMenu(e) {
            if (e) e.stopPropagation();
            const m = document.getElementById('langMenu');
            const abierto = m.classList.toggle('open');
            document.getElementById('langBtn').setAttribute('aria-expanded', String(abierto));
        }
        document.addEventListener('click', () => {
            const m = document.getElementById('langMenu');
            if (m && m.classList.contains('open')) toggleLangMenu();
        });

        // Traduce lo que está escrito en el HTML (marcado con data-i18n)
        function applyI18n() {
            document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
            document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
            document.querySelectorAll('[data-i18n-label]').forEach(el => {
                const txt = t(el.dataset.i18nLabel);
                el.setAttribute('aria-label', txt);
                if (el.hasAttribute('title')) el.title = txt;
            });
            document.title = t('¡Vamos! En transporte público');
            renderLangUI();
            // El botón de día/noche se pinta solo (su texto cambia con el
            // tema, no con el HTML), así que hay que repasarlo al traducir.
            if (typeof pintaBotonTema === 'function') pintaBotonTema();
            try { if (typeof pintaInterior === 'function') pintaInterior(); } catch {}
        }

        function setLang(code) {
            if (!LANGS[code]) return;
            lang = code;
            try { localStorage.setItem('busbcn_lang', code); } catch {}
            applyI18n();
            redrawForLang();
            const m = document.getElementById('langMenu');
            if (m) m.classList.remove('open');
        }

        // Lo que está pintado a partir de datos (llegadas, rutas, chips) se repinta
        function redrawForLang() {
            try {
                renderFavs();
                // la bienvenida se quedaba en el idioma con el que se abrió la app
                if (document.querySelector('.welcome')) showWelcome();
                renderHomeRow(); if (homeCardDatos) pintarHomeCard();
                if (journeyItins.length && journeyDest) renderJourneys();
                if (currentStop) fetchArrivals(currentStop, true);
            } catch (e) { /* si algo no está listo todavía, se pintará al usarlo */ }
        }

        // --- 2. CONSTANTES Y ESTADO ---
        // TMB va SIEMPRE por el relé propio (/tmb/v1/…, allowlist en
        // relay/worker.js): APP_ID/APP_KEY viven como secretos del Worker,
        // nunca en esta web pública. La clave que estuvo aquí sigue en el
        // historial de git: hay que rotarla en TMB y actualizar los secretos.
        const REFRESH_SECONDS = 20;

        const OVERPASS_ENDPOINTS = [
            "https://overpass-api.de/api/interpreter",
            "https://overpass.openstreetmap.fr/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter",
            "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
        ];

        // Ni el TRAM ni Renfe envían cabeceras CORS: hay que pasar por un proxy
        // público. Ojo con el orden: muchos proxies solo reenvían GET y se comen
        // el cuerpo del POST, así que Renfe solo puede usar los marcados post:true.
        // corsproxy.io pasó a exigir API key en 2025, por eso va el último.
        // Relé propio (relay/worker.js, un Cloudflare Worker): la vía fiable para
        // todo lo que no tiene CORS, y el único sitio donde vive la clave de la API
        // de AMB —nunca en esta web pública—. Si se cae, la app tira de horarios y
        // de los proxies públicos. localStorage 'busbcn_relay' lo sobrescribe (pruebas).
        const RELAY = (() => {
            try {
                const x = localStorage.getItem('busbcn_relay');
                if (x) {
                    const u = new URL(x);
                    // Override solo https (o localhost para pruebas): un
                    // valor manipulado no debe desviar las consultas.
                    if (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
                        return x.replace(/\/+$/, '');
                    }
                }
            } catch {}
            return 'https://transport-bcn-relay.mr-d0nut.workers.dev';
        })();
        // Solo el relé propio. Los proxies públicos de terceros recibían las
        // consultas (con paradas y posibles destinos) de cada usuario; si el
        // relé cae, la app tira de horarios compilados, que para eso están.
        const PROXIES = [
            { post: true, relay: true, wrap: u => RELAY + '/?url=' + encodeURIComponent(u) }
        ];

        // Paradas del TRAM (red estable, incrustada para no depender del proxy al buscarlas)
        // [nombre, lat, lon, código ida, código vuelta]
        const TRAM_STOPS = [["Francesc Macià",41.3922,2.14317,1001,1101],["L'Illa",41.39056,2.1365,1002,1102],["Numància",41.38934,2.13195,1003,1103],["Maria Cristina",41.38797,2.12651,1004,1104],["Pius XII",41.38672,2.1216,1005,1105],["Palau Reial",41.38592,2.11846,1008,1108],["Zona Universitària",41.38427,2.11444,1009,1109],["Avinguda de Xile",41.38074,2.11484,1010,1110],["Ernest Lluch",41.37648,2.11079,1011,1111],["Can Rigal",41.37612,2.10593,1012,1112],["Ca n'Oliveres",41.37661,2.09841,1013,1113],["Can Clota",41.37696,2.09352,1213,1313],["Pont d'Esplugues",41.37683,2.08861,1014,1114],["La Sardana",41.37279,2.084,1015,1115],["Montesa",41.36956,2.08093,1016,1116],["El Pedró",41.36532,2.07667,1017,1117],["Ignasi Iglésias",41.36124,2.07267,1018,1118],["Cornellà Centre",41.35744,2.06992,1019,1119],["Les Aigües",41.35667,2.06607,1020,1120],["Fontsanta | Fatjó",41.36034,2.06222,1021,1121],["Bon Viatge",41.36461,2.05882,1022,1122],["Centre Miquel Martí i Pol",41.36866,2.0712,1026,1126],["La Fontsanta",41.36779,2.06295,1025,1125],["Llevant - Les planes",41.37087,2.07612,1027,1127],["Hospital Sant Joan Despí | TV3",41.37239,2.07568,1028,1128],["Rambla de Sant Just",41.37883,2.07505,1029,1129],["Walden",41.37972,2.0669,1030,1130],["Torreblanca",41.37976,2.06082,1031,1131],["Sant Feliu | Consell Comarcal",41.37936,2.05337,1032,1132],["Ciutadella | Vila Olímpica",41.38762,2.19192,2020,2120],["Wellington | UPF",41.39017,2.18848,2021,2121],["Marina",41.39406,2.18692,2022,2122],["Auditori | Teatre Nacional",41.39754,2.18689,2002,2102],["Glòries",41.40168,2.1869,2003,2103],["Ca l'Aranyó",41.40445,2.1915,2004,2104],["Pere IV",41.40614,2.19825,2005,2105],["Fluvià",41.40782,2.20491,2006,2106],["Selva de Mar",41.40919,2.21045,2007,2107],["El Maresme",41.41049,2.21563,2008,2108],["Fòrum",41.41183,2.21985,2009,2109],["Campus Diagonal - Besòs",41.41525,2.22293,2010,2110],["Port Fòrum",41.41887,2.22616,2029,2129],["Estació de Sant Adrià",41.42395,2.23055,2030,2130],["Can Jaumandreu",41.40811,2.1936,2023,2123],["Espronceda",41.41136,2.19794,2024,2124],["Sant Martí de Provençals",41.41647,2.20474,2025,2125],["Besòs",41.42007,2.20956,2026,2126],["Alfons el Magnànim",41.41719,2.21357,2027,2127],["Parc del Besòs",41.41943,2.21763,2028,2128],["La Catalana",41.42265,2.22195,2013,2113],["Sant Joan Baptista",41.42739,2.2254,2014,2114],["Encants de Sant Adrià",41.43024,2.22261,2016,2116],["Sant Roc",41.43494,2.2276,2017,2117],["Gorg",41.43997,2.23322,2019,2119],["La Mina",41.41838,2.221,2111,2011],["Verdaguer",41.39843,2.16743,2034,2134],["Sicília",41.40015,2.17429,2033,2133],["Monumental",41.4019,2.18117,2032,2132]];

        // Recorridos de cada línea de TRAM en orden (estáticos, así el itinerario
        // no depende del proxy): { línea: [[nombre, lat, lon], ...] }
        const TRAM_LINES = {"1":[["Francesc Macià",41.3922,2.14317],["L'Illa",41.39056,2.1365],["Numància",41.38934,2.13195],["Maria Cristina",41.38797,2.12651],["Pius XII",41.38672,2.1216],["Palau Reial",41.38592,2.11846],["Zona Universitària",41.38427,2.11444],["Avinguda de Xile",41.38074,2.11484],["Ernest Lluch",41.37648,2.11079],["Can Rigal",41.37612,2.10593],["Ca n'Oliveres",41.37661,2.09841],["Can Clota",41.37696,2.09352],["Pont d'Esplugues",41.37683,2.08861],["La Sardana",41.37279,2.084],["Montesa",41.36956,2.08093],["El Pedró",41.36532,2.07667],["Ignasi Iglésias",41.36124,2.07267],["Cornellà Centre",41.35744,2.06992],["Les Aigües",41.35667,2.06607],["Fontsanta | Fatjó",41.36034,2.06222],["Bon Viatge",41.36461,2.05882]],"2":[["Francesc Macià",41.3922,2.14317],["L'Illa",41.39056,2.1365],["Numància",41.38934,2.13195],["Maria Cristina",41.38797,2.12651],["Pius XII",41.38672,2.1216],["Palau Reial",41.38592,2.11846],["Zona Universitària",41.38427,2.11444],["Avinguda de Xile",41.38074,2.11484],["Ernest Lluch",41.37648,2.11079],["Can Rigal",41.37612,2.10593],["Ca n'Oliveres",41.37661,2.09841],["Can Clota",41.37696,2.09352],["Pont d'Esplugues",41.37683,2.08861],["La Sardana",41.37279,2.084],["Montesa",41.36956,2.08093],["El Pedró",41.36532,2.07667],["Ignasi Iglésias",41.36124,2.07267],["Cornellà Centre",41.35744,2.06992],["Les Aigües",41.35667,2.06607],["Fontsanta | Fatjó",41.36034,2.06222],["Bon Viatge",41.36461,2.05882],["La Fontsanta",41.36779,2.06295],["Centre Miquel Martí i Pol",41.36866,2.0712],["Llevant - Les planes",41.37087,2.07612]],"3":[["Francesc Macià",41.3922,2.14317],["L'Illa",41.39056,2.1365],["Numància",41.38934,2.13195],["Maria Cristina",41.38797,2.12651],["Pius XII",41.38672,2.1216],["Palau Reial",41.38592,2.11846],["Zona Universitària",41.38427,2.11444],["Avinguda de Xile",41.38074,2.11484],["Ernest Lluch",41.37648,2.11079],["Can Rigal",41.37612,2.10593],["Ca n'Oliveres",41.37661,2.09841],["Can Clota",41.37696,2.09352],["Pont d'Esplugues",41.37683,2.08861],["La Sardana",41.37279,2.084],["Montesa",41.36956,2.08093],["Hospital Sant Joan Despí | TV3",41.37239,2.07568],["Rambla de Sant Just",41.37883,2.07505],["Walden",41.37972,2.0669],["Torreblanca",41.37976,2.06082],["Sant Feliu | Consell Comarcal",41.37936,2.05337]],"4":[["Verdaguer",41.39843,2.16743],["Sicília",41.40015,2.17429],["Monumental",41.4019,2.18117],["Glòries",41.40168,2.1869],["Ca l'Aranyó",41.40445,2.1915],["Pere IV",41.40614,2.19825],["Fluvià",41.40782,2.20491],["Selva de Mar",41.40919,2.21045],["El Maresme",41.41049,2.21563],["Fòrum",41.41183,2.21985],["Campus Diagonal - Besòs",41.41525,2.22293],["Port Fòrum",41.41887,2.22616],["Estació de Sant Adrià",41.42395,2.23055]],"5":[["Ciutadella | Vila Olímpica",41.38762,2.19192],["Wellington | UPF",41.39017,2.18848],["Marina",41.39406,2.18692],["Auditori | Teatre Nacional",41.39754,2.18689],["Glòries",41.40168,2.1869],["Can Jaumandreu",41.40811,2.1936],["Espronceda",41.41136,2.19794],["Sant Martí de Provençals",41.41647,2.20474],["Besòs",41.42007,2.20956],["Alfons el Magnànim",41.41719,2.21357],["Parc del Besòs",41.41943,2.21763],["La Catalana",41.42265,2.22195],["Sant Joan Baptista",41.42739,2.2254],["Encants de Sant Adrià",41.43024,2.22261],["Sant Roc",41.43494,2.2276],["Gorg",41.43997,2.23322]],"6":[["Ciutadella | Vila Olímpica",41.38762,2.19192],["Wellington | UPF",41.39017,2.18848],["Marina",41.39406,2.18692],["Auditori | Teatre Nacional",41.39754,2.18689],["Glòries",41.40168,2.1869],["Can Jaumandreu",41.40811,2.1936],["Espronceda",41.41136,2.19794],["Sant Martí de Provençals",41.41647,2.20474],["Besòs",41.42007,2.20956],["Alfons el Magnànim",41.41719,2.21357],["Parc del Besòs",41.41943,2.21763],["La Mina",41.41838,2.221],["Port Fòrum",41.41887,2.22616],["Estació de Sant Adrià",41.42395,2.23055]]};

        // Estaciones de Rodalies/Renfe (Cercanías + regionales-MD) del área de Barcelona,
        // extraídas del GTFS oficial de Renfe: [código, nombre, lat, lon, [[línea, códTerminal, nombreTerminal],...]]
        const RENFE_STATIONS = [["04104","Camp de Tarragona",41.19207,1.27267,[]],["04307","Figueres-Vilafant",42.26477,2.94355,[]],["65314","Ulldecona-Alcanar-La Sénia",40.59593,0.44927,[["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"]]],["65400","Tortosa",40.80733,0.52301,[["R16","79400","Barcelona Estació De França"]]],["65401","Camp-Redó",40.75916,0.55584,[["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"]]],["65402","L'Aldea-Amposta-Tortosa",40.75356,0.61431,[["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"]]],["65403","Camarles-Deltebre",40.77476,0.67176,[["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"]]],["65404","L'Ampolla-El Perelló-Deltebre",40.81199,0.70826,[["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"]]],["65405","L'Ametlla De Mar",40.8862,0.80045,[["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"]]],["65411","Salou-Port Aventura",41.08848,1.14605,[["RT2","71500","Tarragona"],["R17","79400","Barcelona Estació De França"]]],["65420","L'Hospitalet De L'Infant",40.99939,0.91254,[["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"]]],["65422","Cambrils",41.08156,1.04604,[["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"]]],["71206","Fabara",41.23441,0.14328,[["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71207","Nonaspe",41.21379,0.24247,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71208","Faió-La Pobla De Massaluca",41.22506,0.3511,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71209","Riba-Roja D'Ebre",41.24856,0.48103,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71210","Flix",41.22937,0.5401,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71211","Ascó",41.18237,0.56903,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71300","Móra La Nova",41.10658,0.65322,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71302","Capçanes",41.10209,0.78036,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71303","Marçà-Falset",41.13094,0.81042,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71304","Pradell",41.13336,0.85865,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71305","Duesaigües-L'Argentera",41.14369,0.92087,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71306","Riudecanyes-Botarell",41.14006,0.97575,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71307","Les Borges Del Camp",41.16651,1.02213,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71400","Reus",41.16052,1.10009,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["RT1","71500","Tarragona"],["RT1","73100","La Plana-Picamoixons"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R15","79400","Barcelona Estació De França"]]],["71401","Vila-Seca",41.11282,1.15038,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"],["RT1","71500","Tarragona"],["RT1","73100","La Plana-Picamoixons"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71500","Tarragona",41.11156,1.25323,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"],["RT2","65411","Salou-Port Aventura"],["RT1","73100","La Plana-Picamoixons"],["R17","79400","Barcelona Estació De França"],["R17","65411","Salou-Port Aventura"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71502","Altafulla-Tamarit",41.13665,1.37341,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"],["R17","79400","Barcelona Estació De França"],["R17","65411","Salou-Port Aventura"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71503","Torredembarra",41.14279,1.40578,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"],["R17","79400","Barcelona Estació De França"],["R17","65411","Salou-Port Aventura"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71600","Sant Vicenç De Calders",41.18621,1.5248,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"],["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"],["R17","79400","Barcelona Estació De França"],["R17","65411","Salou-Port Aventura"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71601","Calafell",41.18967,1.57501,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71602","Segur De Calafell",41.19258,1.60644,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71603","Cunit",41.19504,1.63194,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71604","Cubelles",41.20432,1.67598,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71700","Vilanova I La Geltrú",41.22032,1.73077,[["R2S","79400","Barcelona Estació De França"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"],["R17","79400","Barcelona Estació De França"],["R17","65411","Salou-Port Aventura"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71701","Sitges",41.23913,1.80969,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71703","Garraf",41.25459,1.9025,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71704","Platja De Castelldefels",41.26698,1.95714,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71705","Castelldefels",41.27905,1.97915,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","79100","Granollers Centre"]]],["71706","Gavà",41.30347,2.01053,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71707","El Prat De Llobregat",41.33094,2.08934,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71708","Bellvitge ¨ Gornal",41.35492,2.11527,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71709","Viladecans",41.30951,2.02742,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["71801","Barcelona-Sants",41.37986,2.14102,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","79315","Portbou"],["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"],["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"],["R17","79400","Barcelona Estació De França"],["R17","65411","Salou-Port Aventura"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["71802","Barcelona-Passeig De Gràcia",41.39209,2.16534,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["R16","65400","Tortosa"],["R16","79400","Barcelona Estació De França"],["R17","79400","Barcelona Estació De França"],["R17","65411","Salou-Port Aventura"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"],["R15","79400","Barcelona Estació De França"],["R15","71400","Reus"]]],["72101","Roda De Mar",41.18642,1.45521,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["72201","El Vendrell",41.22101,1.53791,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72202","L'Arboç",41.2734,1.60052,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72203","Els Monjos",41.31471,1.65988,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72204","Vilafranca Del Penedès",41.34481,1.7032,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72205","La Granada",41.37095,1.72508,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72206","Lavern-Subirats",41.39573,1.76817,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72207","Sant Sadurní D'Anoia",41.42052,1.79469,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72208","Gelida",41.44854,1.86553,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72209","Martorell Central",41.47929,1.92533,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"],["R8","79100","Granollers Centre"]]],["72210","Castellbisbal",41.47342,1.96757,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"],["R8","79100","Granollers Centre"],["R8","72209","Martorell Central"]]],["72211","El Papiol",41.43537,2.00258,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72300","Molins De Rei",41.4099,2.02077,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72301","Sant Feliu De Llobregat",41.383,2.04792,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72302","Sant Joan Despí",41.36858,2.06021,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72303","Cornellà",41.35752,2.07055,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72305","L'Hospitalet De Llobregat",41.3642,2.10092,[["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["72400","El Prat Aeroport",41.30418,2.0734,[["R2N","79104","Sant Celoni"]]],["72501","Rubí Can Vallhonrat",41.47518,2.03708,[["R8","79100","Granollers Centre"],["R8","72209","Martorell Central"]]],["72502","Sant Cugat Coll Favà",41.48109,2.07968,[["R8","79100","Granollers Centre"],["R8","72209","Martorell Central"]]],["72503","Cerdanyola Universitat",41.49699,2.11538,[["R8","79100","Granollers Centre"],["R8","72209","Martorell Central"]]],["72508","Santa Perpètua De Mogoda Riera De Caldes",41.52623,2.18634,[["R8","79100","Granollers Centre"],["R8","72209","Martorell Central"]]],["73001","Puigverd De Lleida-Artesa De Lleida",41.5537,0.73343,[["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73002","Juneda",41.54393,0.82554,[["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73003","Les Borges Blanques",41.5214,0.87791,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73004","La Floresta",41.5042,0.92443,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73005","Vinaixa",41.42514,0.97037,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73006","Vimbodí I Poblet",41.40273,1.04603,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73007","L'Espluga De Francolí",41.40066,1.10336,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73008","Montblanc",41.37663,1.16555,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73009","Vilaverd",41.33766,1.17653,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73010","La Riba",41.31849,1.18131,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73100","La Plana-Picamoixons",41.3062,1.19488,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["RT1","71500","Tarragona"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["73101","Alcover",41.26161,1.17416,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["RT1","71500","Tarragona"],["RT1","73100","La Plana-Picamoixons"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"]]],["73102","La Selva Del Camp",41.21115,1.14396,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["RT1","71500","Tarragona"],["RT1","73100","La Plana-Picamoixons"],["R14","78400","Lleida-Pirineus"],["R14","79400","Barcelona Estació De França"]]],["76001","Salomó",41.22344,1.37663,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["76002","Vilabella",41.23955,1.31749,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["76003","Nulles-Bràfim",41.25032,1.2975,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["76004","Valls",41.28961,1.25865,[["R2S","79400","Barcelona Estació De França"],["R2S","71700","Vilanova I La Geltrú"],["R13","78400","Lleida-Pirineus"],["R13","79400","Barcelona Estació De França"]]],["77002","Montcada-Ripollet",41.4968,2.18193,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77003","Santa Perpètua De Mogoda La Florida",41.5262,2.18623,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77004","Mollet-Santa Rosa",41.53666,2.20617,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77005","Parets Del Vallès",41.55627,2.226,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77006","Granollers-Canovelles",41.61146,2.27686,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77100","Les Franqueses Del Vallès",41.62979,2.29516,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77102","La Garriga",41.68463,2.2888,[["R3","77109","Vic"]]],["77103","Figaró",41.72135,2.2716,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77104","Sant Martí De Centelles",41.76057,2.2489,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77105","Centelles",41.79939,2.22264,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77106","Balenyà-Els Hostalets",41.81495,2.23332,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77107","Balenyà-Tona-Seva",41.84191,2.24744,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77109","Vic",41.9311,2.24886,[["R3","77102","La Garriga"]]],["77110","Manlleu",41.99986,2.2693,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77111","Torelló",42.05201,2.25997,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77112","Borgonyà",42.06466,2.24201,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77113","Sant Quirze De Besora-Montesquiu",42.10485,2.21773,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77114","La Farga De Bebié",42.13007,2.20394,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77200","Ripoll",42.19613,2.19584,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77301","Campdevànol",42.22171,2.16576,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77303","Ribes De Freser",42.30021,2.1662,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77304","Planoles",42.31447,2.09973,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77305","Toses",42.32096,2.01526,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77306","La Molina",42.34465,1.95595,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77307","Urtx-Alp",42.37686,1.89685,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77309","Puigcerdà",42.42963,1.92458,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["77310","La Tor De Querol-Enveig",42.45903,1.90438,[["R3","77109","Vic"],["R3","77102","La Garriga"]]],["78400","Lleida-Pirineus",41.62013,0.63365,[["R14","79400","Barcelona Estació De França"],["R13","79400","Barcelona Estació De França"],["RL3","78500","Cervera"],["RL4","78506","Rajadell"]]],["78402","Bell-Lloc D'Urgell",41.63162,0.78155,[["RL3","78500","Cervera"],["RL3","78400","Lleida-Pirineus"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78403","Mollerussa",41.63178,0.89677,[["RL3","78500","Cervera"],["RL3","78400","Lleida-Pirineus"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78404","Golmés",41.63593,0.93086,[["RL3","78500","Cervera"],["RL3","78400","Lleida-Pirineus"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78405","Castellnou De Seana",41.63746,0.96774,[["RL3","78500","Cervera"],["RL3","78400","Lleida-Pirineus"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78406","Bellpuig",41.63255,1.01299,[["RL3","78500","Cervera"],["RL3","78400","Lleida-Pirineus"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78407","Anglesola",41.64645,1.07919,[["RL3","78500","Cervera"],["RL3","78400","Lleida-Pirineus"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78408","Tàrrega",41.65039,1.13896,[["RL3","78500","Cervera"],["RL3","78400","Lleida-Pirineus"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78500","Cervera",41.67361,1.27477,[["RL3","78400","Lleida-Pirineus"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78501","Sant Guim De Freixenet",41.65592,1.42053,[["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78502","Sant Martí Sesgueioles",41.70122,1.4862,[["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78503","Calaf",41.73033,1.5151,[["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78504","Seguers-Sant Pere Sallavinera",41.74799,1.57417,[["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78505","Aguilar De Segarra",41.73892,1.62372,[["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78506","Rajadell",41.73316,1.69627,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"],["RL4","78400","Lleida-Pirineus"]]],["78600","Manresa",41.72039,1.82649,[["R4","78700","Terrassa Estació Del Nord"],["RL4","78400","Lleida-Pirineus"],["RL4","78506","Rajadell"]]],["78604","Sant Vicenç De Castellet",41.66883,1.86264,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78605","Castellbell I El Vilar-Monist Montserrat",41.62868,1.86882,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78606","Vacarisses",41.60193,1.89409,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78607","Vacarisses-Torreblanca",41.58692,1.91648,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78609","Viladecavalls",41.5638,1.95727,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78610","Sant Miquel De Gonteres",41.56887,1.97428,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78700","Terrassa Estació Del Nord",41.56978,2.01435,[["R4","78600","Manresa"]]],["78703","Sabadell Sud",41.52871,2.10539,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78704","Sabadell Centre",41.54642,2.11561,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78705","Barberà Del Vallès",41.51366,2.11845,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78706","Cerdanyola Del Vallès",41.49256,2.14752,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78707","Montcada I Reixac-Santa Maria",41.48114,2.16699,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78708","Montcada I Reixac-Manresa",41.48394,2.1854,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78709","Sabadell Nord",41.56198,2.09623,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78710","Terrassa Est",41.56753,2.03964,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78800","Montcada-Bifurcació",41.46984,2.18002,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78801","Barcelona Torre Baró ¨Vallbona",41.46097,2.18102,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78802","Barcelona Fabra I Puig",41.43035,2.18333,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"],["R3","77109","Vic"],["R3","77102","La Garriga"]]],["78804","Barcelona Arc De Triomf",41.3919,2.18064,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78805","Barcelona Plaça De Catalunya",41.38792,2.1697,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["78806","Barcelona La Sagrera-Meridiana",41.42185,2.18711,[["R4","78700","Terrassa Estació Del Nord"],["R4","78600","Manresa"]]],["79004","Barcelona Sant Andreu",41.43613,2.1932,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"]]],["79005","Montcada I Reixac",41.48423,2.18809,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["79006","Mollet-Sant Fost",41.53356,2.21767,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R8","79100","Granollers Centre"],["R8","72209","Martorell Central"]]],["79007","Montmeló",41.54965,2.24544,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R8","79100","Granollers Centre"],["R8","72209","Martorell Central"]]],["79009","Barcelona El Clot",41.4093,2.1872,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"]]],["79011","La Llagosta",41.51046,2.19973,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["79100","Granollers Centre",41.59974,2.29127,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["R8","72209","Martorell Central"]]],["79101","Cardedeu",41.6367,2.35626,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["79102","Llinars Del Vallès",41.63804,2.40446,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["79103","Palautordera",41.67195,2.45421,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["79104","Sant Celoni",41.68579,2.49073,[["R2N","72400","El Prat Aeroport"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"]]],["79105","Gualba",41.71819,2.53878,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"]]],["79106","Riells I Viabrea-Breda",41.72636,2.5689,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"]]],["79107","Hostalric",41.74779,2.63165,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"]]],["79109","Les Franqueses-Granollers Nord",41.61725,2.29443,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"]]],["79200","Maçanet-Massanes",41.77242,2.67386,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2","71705","Castelldefels"],["R2","79100","Granollers Centre"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79309","Figueres"]]],["79202","Sils",41.8076,2.74501,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79203","Caldes De Malavella",41.84111,2.80077,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79204","Riudellots",41.8963,2.81157,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79205","Fornells De La Selva",41.93504,2.80978,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79300","Girona",41.97936,2.81694,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79301","Celrà",42.0272,2.87491,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79302","Bordils-Juià",42.03706,2.9153,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79303","Flaçà",42.04748,2.9574,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79304","Sant Jordi Desvalls",42.0683,2.96448,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79305","Camallera",42.12233,2.96537,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79306","Sant Miquel De Fluvià",42.1721,2.9896,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79308","Vilamalla",42.21636,2.97776,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79309","Figueres",42.26511,2.9688,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"]]],["79311","Vilajuïga",42.32567,3.08755,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79312","Llançà",42.36662,3.14897,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79314","Colera",42.40688,3.15434,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79315","Portbou",42.42459,3.15802,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["RG1","79200","Maçanet-Massanes"],["RG1","79309","Figueres"]]],["79316","Cerbère",42.44166,3.16315,[["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"]]],["79400","Barcelona Estació De França",41.38449,2.18535,[["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R2S","71700","Vilanova I La Geltrú"],["R16","65400","Tortosa"],["R17","65411","Salou-Port Aventura"],["R14","78400","Lleida-Pirineus"],["R13","78400","Lleida-Pirineus"],["R15","71400","Reus"]]],["79403","Sant Adrià De Besòs",41.42443,2.23048,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79404","Badalona",41.44588,2.24892,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79405","Montgat",41.46302,2.27216,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79406","Montgat-Nord",41.46879,2.2867,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79407","El Masnou",41.47704,2.31038,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79408","Ocata",41.47902,2.31953,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79409","Premià De Mar",41.48775,2.35486,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79410","Vilassar De Mar",41.50063,2.38986,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79412","Cabrera De Mar-Vilassar De Mar",41.50677,2.40162,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79500","Mataró",41.53339,2.44553,[["R1","72305","L'Hospitalet De Llobregat"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79501","Sant Andreu De Llavaneres",41.55555,2.49826,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79502","Caldes D'Estrac",41.56861,2.52598,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79600","Arenys De Mar",41.5777,2.54934,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79601","Canet De Mar",41.58667,2.58129,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79602","Sant Pol De Mar",41.60175,2.6246,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79603","Calella",41.61469,2.666,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79604","Pineda De Mar",41.62244,2.69355,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79605","Malgrat De Mar",41.6416,2.74128,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79606","Blanes",41.67362,2.76927,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]],["79607","Tordera",41.70717,2.71957,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"],["R11","71801","Barcelona-Sants"],["R11","79315","Portbou"]]],["79608","Santa Susanna",41.6301,2.71597,[["R1","72305","L'Hospitalet De Llobregat"],["R1","79500","Mataró"],["R2N","72400","El Prat Aeroport"],["R2N","79104","Sant Celoni"]]]];
        const RENFE_COLORS = {"R1":"7DBCEC","R2N":"D0DF00","R2S":"146520","R2":"26A741","R11":"0069AA","R4":"F7A30D","R3":"E54A3C","RG1":"409EF5","R16":"B52B46","RT2":"F965DE","RT1":"39D4CC","R17":"F3B12E","R14":"6C60A8","R13":"146520","R15":"978571","R8":"88016A","RL3":"B6AE33","RL4":"F7A30D"};

        // Estaciones de FGC (Vallès + Llobregat-Anoia + Lleida) del open data oficial
        // de FGC (dadesobertes.fgc.cat, con CORS abierto): [código, nombre, lat, lon]
        // Qué líneas para en cada estación de FGC (del open data oficial). Las dos
        // redes —Vallès y Llobregat-Anoia— no se tocan: sin esto, para ir del centro
        // a Santa Coloma de Cervelló se miraba Pl. Catalunya (S1/S2) y nunca salía
        // Pl. Espanya (R6/S4/S8), que es la que enlaza de verdad.
        const FGC_LINES_BY_ST = {"NA":["S1"],"AB":["R5","R50","R53","S4"],"AE":["R5","R53"],"AL":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"AR":["RL2"],"AT":["RL1","RL2"],"BE":["R6","R63"],"BG":["RL1","RL2"],"BN":["L6","S1","S2"],"BO":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"BT":["S2"],"CA":["R6","R60","R63"],"CB":["R5","R53"],"CF":["S2"],"CG":["R53","R63","S3","S4","S8","S9"],"CL":["R53","R6","R60","R63","S3","S4","S8","S9"],"CO":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"CP":["R6","R63"],"CR":["R5","R53","R6","R63","S3","S4","S8","S9"],"CT":["S2"],"EN":["S1"],"EP":["L7"],"EU":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"FN":["S1"],"GB":["RL2"],"GO":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"GR":["L6","L7","S1","S2"],"GT":["RL2"],"HG":["S1"],"IC":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"IG":["R6","R60","R63"],"LE":["RL1","RL2"],"LF":["S1","S2"],"LH":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"LL":["RL2"],"LP":["S1","S2"],"LS":["RL2"],"MA":["R5","R50","R53"],"MB":["R5","R50","R53"],"MC":["R5","R50","R53","R6","R60","R63","S4","S8"],"ME":["R5","R53","R6","R63","S4","S8"],"MG":["L8","R5","R53","R6","R63","S3","S4","S8","S9"],"ML":["L8","R5","R53","R6","R63","S3","S4","S8","S9"],"MM":["MM"],"MN":["L6","S1","S2"],"MO":["MM","R5","R50","R53"],"MP":["MM"],"MQ":["R6","R60","R63"],"MS":["S1"],"MV":["R53","R63","S4","S8"],"NO":["S2"],"OL":["R5","R50","R53","S4"],"PA":["R5","R50","R53","R6","R63","S4","S8"],"PC":["L6","L7","S1","S2"],"PD":["L7"],"PE":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"PF":["S1","S2"],"PG":["RL1","RL2"],"PI":["R6","R60","R63"],"PJ":["S2"],"PL":["R5","R53","R6","R63","S4","S8"],"PM":["L7"],"PN":["S2"],"PO":["R6","R60","R63"],"PR":["L6","L7","S1","S2"],"PS":["RL2"],"PT":["RL2"],"QC":["R5","R53","R6","R63","S4","S8","S9"],"RB":["S1"],"RE":["L12"],"RM":["RL1","RL2"],"SA":["R5","R50","R53","R6","R60","R63","S4","S8"],"SC":["S1","S2"],"SD":["RL2"],"SE":["R6","R60","R63"],"SG":["L6","S1","S2"],"SJ":["S2"],"SM":["RL2"],"SN":["RL2"],"SP":["L8","R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"SQ":["S2"],"SR":["L12","L6","S1","S2"],"SV":["R5","R50","R53"],"TB":["L7"],"TP":["RL2"],"TR":["S1"],"TT":["L6","S1","S2"],"UN":["S2"],"VA":["R6","R60","R63"],"VB":["RL1","RL2"],"VD":["S1","S2"],"VF":["RL1","RL2"],"VH":["R5","R50","R53","R6","R60","R63","S3","S4","S8","S9"],"VI":["R5","R50","R53"],"VL":["S1","S2"],"VN":["R6","R60","R63"],"VO":["S2"],"VP":["S1"],"VR":["FV"],"VS":["FV"]};

        const FGC_STATIONS = [["NA","Terrassa Nacions Unides",41.58013,2.01346],["AB","Abrera",41.52256,1.90681],["AT","Alcoletge",41.65474,0.68646],["AL","Almeda",41.35307,2.08525],["TB","Av. Tibidabo",41.40965,2.13716],["VL","Baixador de Vallvidrera",41.42009,2.09694],["BG","Balaguer",41.78922,0.81476],["PC","Barcelona - Plaça Catalunya",41.38563,2.16872],["PE","Barcelona - Plaça Espanya",41.37472,2.14846],["BT","Bellaterra",41.50086,2.09056],["CF","Can Feu - Gràcia",41.54252,2.10046],["CP","Can Parellada",41.50222,1.83081],["CR","Can Ros",41.39882,2.00535],["CA","Capellades",41.52154,1.69513],["CB","Castellbell i El Vilar",41.64052,1.85479],["LL","Cellers-Llimiana",42.05863,0.88271],["CG","Colònia Güell",41.36386,2.03186],["CO","Cornellà Riera",41.35148,2.07126],["PL","El Palau",41.45588,1.96229],["EP","El Putxet",41.40583,2.13915],["EU","Europa | Fira",41.35656,2.1242],["GB","Gerb",41.8233,0.81208],["GO","Gornal",41.35489,2.11743],["GR","Gràcia",41.3991,2.15266],["GT","Guardia de Tremp",42.1014,0.88809],["HG","Hospital General",41.47621,2.04651],["IG","Igualada",41.57803,1.62995],["IC","Ildefons Cerdà",41.36091,2.13002],["LH","L'Hospitalet Av. Carrilet",41.35793,2.10271],["BE","La Beguda",41.50176,1.83879],["BN","La Bonanova",41.39782,2.13643],["CT","La Creu Alta",41.55495,2.10038],["LF","La Floresta",41.44487,2.07317],["PO","La Pobla de Claramunt",41.55461,1.67791],["PS","La Pobla de Segur",42.23988,0.96592],["FN","Les Fonts",41.52847,2.03358],["LP","Les Planes",41.4274,2.09162],["TT","Les Tres Torres",41.3978,2.13081],["LE","Lleida",41.6201,0.63367],["MG","Magòria La Campana",41.36749,2.13888],["VI","Manresa Viladordis",41.72437,1.83399],["MA","Manresa-Alta",41.73224,1.83299],["MB","Manresa-Baixador",41.73146,1.8279],["MC","Martorell Central",41.47928,1.92529],["ME","Martorell Enllaç",41.48397,1.91868],["MV","Martorell Vila",41.47587,1.93896],["MQ","Masquefa",41.50288,1.81263],["MS","Mira-Sol",41.46937,2.06138],["ML","Molí Nou - Ciutat Cooperativa",41.35751,2.03528],["MO","Monistrol de Montserrat",41.61036,1.84919],["MP","Monistrol-Vila",41.61563,1.84372],["MM","Montserrat",41.59225,1.8365],["AE","Montserrat-Aeri",41.5912,1.85336],["MN","Muntaner",41.39853,2.14235],["OL","Olesa de Montserrat",41.54106,1.88862],["PT","Palau de Noguera",42.147,0.89244],["PA","Pallejà",41.42079,1.99568],["PF","Peu del Funicular",41.40922,2.11118],["PI","Piera",41.52591,1.7545],["PM","Pl. Molina",41.40169,2.14675],["PG","Polígon industrial del Segre",41.62281,0.65281],["PR","Provença",41.39281,2.15803],["PD","Pàdua",41.40351,2.14276],["QC","Quatre Camins",41.40629,2.00172],["RE","Reina Elisenda",41.39875,2.11893],["RB","Rubí Centre",41.48629,2.03136],["NO","Sabadell Nord",41.56123,2.09666],["PN","Sabadell Parc del Nord",41.57129,2.0895],["PJ","Sabadell Plaça Major",41.54742,2.10888],["SD","Salàs de Pallars",42.20683,0.94046],["SA","Sant Andreu de la Barca",41.44648,1.97367],["BO","Sant Boi",41.34856,2.04286],["SC","Sant Cugat Centre",41.46791,2.0782],["SE","Sant Esteve Sesrovires",41.49768,1.87244],["SG","Sant Gervasi",41.40107,2.14713],["SJ","Sant Joan",41.49015,2.0765],["SP","Sant Josep",41.3607,2.10992],["SQ","Sant Quirze",41.52999,2.08872],["VH","Sant Vicenç dels Horts",41.38811,2.0124],["SV","Sant Vicenç-Castellgalí",41.66791,1.85961],["CL","Santa Coloma de Cervelló",41.37065,2.02352],["SN","Santa Linya",41.93156,0.85231],["SR","Sarrià",41.3985,2.12557],["SM","St. Llorenç de Montgai",41.86638,0.83257],["EN","Terrassa  Estació del nord",41.57017,2.01549],["TR","Terrassa - Rambla",41.55975,2.00753],["TP","Tremp",42.16735,0.89106],["RM","Térmens",41.71764,0.7649],["UN","Universitat Autònoma",41.50285,2.10251],["VA","Vallbona d'Anoia",41.52026,1.70901],["VD","Valldoreix",41.45784,2.06831],["VF","Vallfogona de Balaguer",41.75509,0.80525],["VP","Vallparadís Universitat",41.56331,2.01905],["VR","Vallvidrera Inferior",41.40933,2.11126],["VS","Vallvidrera Superior",41.41411,2.10582],["VB","Vilanova de la Barca",41.68735,0.7279],["LS","Vilanova de la Sal",41.91207,0.8304],["VN","Vilanova del Camí",41.57331,1.64201],["VO","Volpelleres",41.48125,2.07293],["AR","Àger",42.00674,0.8516]];

        let map, markersLayer, userMarkerLayer, routeLayer, tileLayer;
        let userPos = null;              // última posición GPS conocida
        let countdownInterval = null;
        let secondsLeft = REFRESH_SECONDS;
        let currentStop = null;          // { type:'bus'|'metro'|'tram', name, ... }
        let origenManual = null;         // { lat, lon, name } parada elegida como origen, sin GPS
        let nearbyStops = [];
        let stopMarkers = {};            // stopKey -> L.marker
        let activeRoute = null;          // { key, ... } itinerario desplegado
        let activeRouteHTML = "";
        let fetchSeq = 0;                // descarta respuestas obsoletas

        const MODE_ICON = { bus: '🚌', metro: 'Ⓜ️', tram: '🚊', train: '🚆', fgc: '🚞', hbus: '🚐', cbus: '🚌', nap: '🚌' };
        const MODE_NAME = { bus: 'Bus', metro: 'Metro', tram: 'Tram', train: 'Rodalies · Renfe', fgc: 'FGC', hbus: 'Bus', cbus: 'Bus', nap: 'España · NAP' };
        const HBUS_COLOR = '#7b3fa0';
        const renfeColor = line => '#' + (RENFE_COLORS[line] || ({
            'AVE':'602069','AVE Euromed':'8b275e','AVANT':'154a81','AVANT EXP':'154a81',
            'AVLO':'99318c','Intercity':'295569'
        })[line] || 'EC0000');

        // Colores oficiales TMB por familia de línea de bus
        function busColor(line) {
            const l = String(line).toUpperCase();
            if (l.startsWith('H')) return '#003888';
            if (l.startsWith('V')) return '#6ab023';
            if (l.startsWith('D')) return '#93107e';
            if (l.startsWith('X')) return '#1a1a1a';
            return '#da291c';
        }
        // Colores oficiales de las líneas de metro
        const METRO_COLORS = { L1:'#CE1126', L2:'#93248F', L3:'#1EB53A', L4:'#F7A30E', L5:'#005A97', L9:'#FB712B', L9N:'#FB712B', L9S:'#FB712B', L10:'#00A6D6', L10N:'#00A6D6', L10S:'#00A6D6', L11:'#89B94C', FM:'#004C38' };
        const metroColor = l => METRO_COLORS[String(l).toUpperCase()] || '#CE1126';
        const TRAM_COLOR = '#008e78';

        // --- 3. MAPA (OpenFreeMap: teselas vectoriales gratis, sin API key ni
        // límites de uso. CARTO dejó de servir sus basemaps de forma anónima y
        // ahora estampa "API KEY REQUIRED" sobre cada tesela) ---
        const darkScheme = window.matchMedia('(prefers-color-scheme: dark)');

        // --- DÍA / NOCHE -----------------------------------------------------
        // Hasta que no se toca el botón, la app va con el sistema (es lo que
        // espera cualquiera y de noche el móvil ya lo pide). En cuanto se
        // pulsa, manda la persona y se recuerda. El <head> ya ha escrito
        // data-tema antes de pintar: aquí solo se mantiene al día.
        const TEMA_LLAVE = 'somhi_tema';
        const esDeNoche = () => document.documentElement.dataset.tema === 'fosc';

        function ponTema(cual, recordar) {
            document.documentElement.dataset.tema = cual;
            document.documentElement.dataset.temaModo = recordar ? cual : 'auto';
            if (recordar) { try { localStorage.setItem(TEMA_LLAVE, cual); } catch {} }
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta) meta.setAttribute('content', cual === 'fosc' ? '#0c0f13' : '#da291c');
            pintaBotonTema();
            applyMapTheme();
        }

        // El icono enseña a dónde vas, no dónde estás: es lo que se entiende
        // sin pensar en un botón de un solo golpe.
        function pintaBotonTema() {
            const b = document.getElementById('temaBtn');
            if (!b) return;
            const noche = esDeNoche();
            b.textContent = noche ? '☀️' : '🌙';
            const txt = typeof t === 'function'
                ? t(noche ? 'Pasar a modo claro' : 'Pasar a modo oscuro')
                : (noche ? 'Pasar a modo claro' : 'Pasar a modo oscuro');
            b.setAttribute('aria-label', txt);
            b.title = txt;
        }

        function cambiaTema() {
            ponTema(esDeNoche() ? 'clar' : 'fosc', true);
        }

        const MAP_ATTRIB = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://openfreemap.org">OpenFreeMap</a>';
        const SAT_ATTRIB = '© Esri · Maxar · Earthstar Geographics · © OpenStreetMap';
        const CAPAS_MAPA = ['plano', 'callejero', 'satelite'];
        // v223: de salida, el callejero. El plano de transporte es precioso
        // para ver la red entera, pero quien abre la app está en una calle y
        // necesita reconocerla: portales, parques, comercios. La red se le
        // pinta encima igual. Quien prefiera el plano lo elige y se le respeta.
        let mapaBase = 'callejero';
        try {
            const g = localStorage.getItem('somhi_mapa_base');
            if (CAPAS_MAPA.includes(g)) mapaBase = g;
        } catch {}
        window.mapaBaseActual = mapaBase;

        // Positron/dark para el plano limpio de transporte; liberty para el
        // callejero completo con edificios, parques y comercios.
        function mapStyleURL() {
            if (mapaBase === 'callejero') return 'https://tiles.openfreemap.org/styles/liberty';
            return document.documentElement.dataset.tema === 'fosc'
                ? 'https://tiles.openfreemap.org/styles/dark'
                : 'https://tiles.openfreemap.org/styles/positron';
        }

        function createBaseLayer() {
            window.mapaBaseActual = mapaBase;
            if (mapaBase === 'satelite') {
                return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
                    attribution: SAT_ATTRIB, maxZoom: 20, maxNativeZoom: 19
                });
            }
            const glReady = window.maplibregl && L.maplibreGL &&
                (typeof maplibregl.supported !== 'function' || maplibregl.supported());
            if (glReady) {
                try {
                    return L.maplibreGL({ style: mapStyleURL(), attribution: MAP_ATTRIB });
                } catch (e) { /* cae al raster */ }
            }
            return mapaRaster();
        }

        function mapaRaster() {
            return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: MAP_ATTRIB, maxZoom: 20, maxNativeZoom: 19
            });
        }

        function montaCapaBase() {
            const capa = createBaseLayer();
            try { return capa.addTo(map); }
            catch {
                // MapLibre puede fallar en addTo, al crear el contexto WebGL.
                // Quitar la capa incompleta conserva el mapa y sus paradas.
                try { map.removeLayer(capa); }
                catch {
                    // Leaflet registra los eventos antes de onAdd. Si el
                    // adaptador tampoco tolera onRemove sin WebGL, retira solo
                    // esa capa incompleta y deja que Leaflet quite sus eventos.
                    capa.getContainer?.()?.remove();
                    capa.onRemove = () => {};
                    map.removeLayer(capa);
                }
                return mapaRaster().addTo(map);
            }
        }

        function pintaBotonCapaMapa() {
            const b = document.getElementById('mapLayerFab');
            if (!b) return;
            // El icono es SVG con una variante por capa: se cambia el estado,
            // no se reescribe el botón con un emoji.
            b.dataset.capa = mapaBase;
            b.setAttribute('aria-label', t('Cambiar capa del mapa') + ': ' + t(
                mapaBase === 'callejero' ? '🗺️ Mapa callejero'
                : mapaBase === 'satelite' ? '🛰️ Vista satélite' : '🚇 Plano de transporte'));
        }

        function applyMapTheme() {
            window.mapaBaseActual = mapaBase;
            pintaBotonCapaMapa();
            if (!map) return;
            const gl = tileLayer && tileLayer.getMaplibreMap ? tileLayer.getMaplibreMap() : null;
            if (gl && mapaBase !== 'satelite') {
                try {
                    gl.setStyle(mapStyleURL());
                    // v180: cambiar tema/capa jamás tapa los trazados.
                    if (window.Red && window.Red.reafirma) setTimeout(() => window.Red.reafirma(), 0);
                    return;
                } catch (e) { /* recrea debajo */ }
            }
            if (tileLayer) { try { map.removeLayer(tileLayer); } catch {} }
            tileLayer = montaCapaBase();
            window.tileLayer = tileLayer;
            if (window.Red && window.Red.reafirma) setTimeout(() => window.Red.reafirma(), 0);
            if (mapaBase !== 'satelite' && window.Red && typeof window.Red.enganchaFondo === 'function') {
                setTimeout(() => window.Red.enganchaFondo(), 60);
            }
        }

        function cambiaCapaMapa() {
            const idx = (CAPAS_MAPA.indexOf(mapaBase) + 1) % CAPAS_MAPA.length;
            mapaBase = CAPAS_MAPA[idx];
            window.mapaBaseActual = mapaBase;
            try { localStorage.setItem('somhi_mapa_base', mapaBase); } catch {}
            applyMapTheme();
            const msg = mapaBase === 'callejero' ? t('🗺️ Mapa callejero')
                : mapaBase === 'satelite' ? t('🛰️ Vista satélite')
                : t('🚇 Plano de transporte');
            showToast(msg);
        }

        function initMap() {
            map = L.map('map', { 
                zoomControl: false,   // el + y el − viven en el raíl de la derecha 
                maxZoom: 20
            }).setView([41.3879, 2.1699], 14);
            tileLayer = montaCapaBase();
            markersLayer = L.layerGroup().addTo(map);
            userMarkerLayer = L.layerGroup().addTo(map);
            routeLayer = L.featureGroup().addTo(map);
            
            // Ya no cargamos todas las líneas de fondo por defecto para evitar saturación
            // loadBackgroundTransit();
            
            darkScheme.addEventListener('change', e => {
                if (document.documentElement.dataset.temaModo === 'auto') ponTema(e.matches ? 'fosc' : 'clar', false);
                else applyMapTheme();
            });
            pintaBotonTema();
            pintaBotonCapaMapa();
            /* Esta asignación es la señal de salida de TODOS los módulos:
             * paradas, vehículos en vivo, red, capas y bicing esperan a que
             * window.map exista. Por eso se retiene hasta que la intro se
             * va: un solo punto, y todo lo demás viene detrás. */
            const sueltaElMapa = () => { window.map = map; };
            if (!document.getElementById('splash-screen')
                || (window.IntroVamos && window.IntroVamos.fuera)) sueltaElMapa();
            else {
                window.addEventListener('introfuera', sueltaElMapa, { once: true });
                setTimeout(sueltaElMapa, 5000);   // red de seguridad
            }
            window.tileLayer = tileLayer;
            window.markersLayer = markersLayer;   // y capas.js, para filtrar paradas por modo

            // Tocar el mapa (en hueco, no en una parada) recoge la hoja: el mapa
            // vuelve a ocupar la pantalla entera, que es como se mira un mapa.
            // Tocar el mapa fuera de una parada cierra su ficha: el panel
            // solo está mientras hay algo que mirar. Arrastrar NO la cierra,
            // que mover el mapa para ver por dónde queda la parada no es
            // querer perderla.
            map.on('click', () => { cierraFicha(); cierraBuscador(); });

            // La aureola de la parada elegida se dibuja al tamaño de su señal,
            // y la señal crece con el zoom: hay que rehacerla al acercarse.
            map.on('zoomend', () => { try { highlightMarkers(); } catch {} });
            // v236: el municipio del centro, al vuelo, para que el buscador
            // sepa dónde estás antes de que escribas.
            map.on('moveend', () => { try { municipioDelCentro(); } catch {} });
            // …y cuando paradas.js pinta o quita señales, porque de eso depende
            // que el pin viejo sobre o haga falta.
            window.addEventListener('paradaspintadas', () => { try { highlightMarkers(); } catch {} });

            // Mantener pulsado (o clic derecho) en el mapa = ir a ese punto
            map.on('contextmenu', e => {
                const { lat, lng } = e.latlng;
                L.popup({ closeButton: false })
                    .setLatLng(e.latlng)
                    .setContent(`<div class="explore-pop">
                        <button class="btn btn-search" style="padding:8px 14px; font-size:.85rem"
                            onclick="map.closePopup(); planTo(${lat.toFixed(6)}, ${lng.toFixed(6)}, t('este punto del mapa'))">${esc(t('🧭 Cómo llegar aquí'))}</button></div>`)
                    .openOn(map);
            });
        }

        // Señales tipo cartel, una forma y color por modo para que se distingan
        // de un vistazo: Ⓜ cuadrado rojo, Ⓣ cuadrado verde, bus redondo rojo
        // La señal de la parada. YA NO HAY ICONO VIEJO: el cartel con la marca
        // del operador y su poste (paradas.js) es el único que se dibuja, aquí
        // y allí. Donde paradas.js ya tiene puesta la señal de esta parada,
        // app.js no pinta nada encima: se veían dos paradas donde hay una.
        function stopPinIcon(stop, selected, anulada) {
            const P = window.Paradas;
            const vacio = L.divIcon({ className: '', html: '', iconSize: [0, 0], iconAnchor: [0, 0] });
            if (!P || !P.icono || !stop) return vacio;
            const clave = `${stop.type}:${stop.type === 'metro' ? (stop._realId || stop.id) : (stop.type === 'tram' ? stop.out : stop.code)}`;
            const duplicada = !!(P.pintada && P.pintada(clave, stop.lat, stop.lon));
            // Con poco zoom las paradas de una misma calle caen en el mismo
            // píxel y se amontonan unas encima de otras. paradas.js ya no las
            // dibuja por debajo de su umbral, y esto hace lo mismo: solo se
            // queda la elegida (y el aviso de una anulada), que es la que hay
            // que poder ver siempre.
            const lejos = !!(P.desde && window.map && map.getZoom
                && map.getZoom() < P.desde(stop.type));
            if (!selected && !anulada && (lejos || (P.omitida && P.omitida(stop)))) return vacio;
            // La elegida: una aureola que late y va cambiando de color alrededor
            // de la señal, sin taparla ni duplicarla.
            const aureola = selected ? '<i class="pd-aureola"><i class="stop-halo"></i></i>' : '';
            const aviso = anulada ? `<i class="pd-anulada" title="${esc(t('parada anulada'))}">⚠️</i>` : '';
            if (duplicada) {
                // Solo lo que paradas.js no dibuja: el aro y el aviso, colgados
                // en el mismo sitio que la señal (de ahí el cartel invisible).
                if (!aureola && !aviso) return vacio;
                const g = P.grandor();
                return L.divIcon({
                    className: 'pd-wrap',
                    html: `<div class="pd pd-past pd-fantasma${g >= 1 ? ' pd-xl' : ''}${g >= 2 ? ' pd-xxl' : ''}">${aureola}${aviso}</div>`,
                    iconSize: [0, 0], iconAnchor: [0, 0]
                });
            }
            return P.icono(stop, P.grandor(), aureola + aviso);
        }
        // v201: UNA sola marca tuya en todo el mapa. Antes convivían el
        // marcador GPS general y otro de la guía: dos personas, una en el
        // tren y otra donde el GPS te había dejado al buscar. Ahora el
        // mismo marcador se mueve y cambia de dibujo: persona a pie y,
        // a bordo, el vehículo en el que vas con un pulse de colores.
        function claveVehiculo(modo) {
            const m = String(modo || '').toUpperCase();
            if (m === 'RAIL' || m === 'TRAIN' || m === 'FGC') return 'tren';
            if (m === 'SUBWAY' || m === 'METRO') return 'metro';
            if (m === 'TRAM') return 'tram';
            if (m === 'FERRY') return 'ferry';
            if (m === 'BUS' || m === 'AMB' || m === 'HBUS' || m === 'NAP') return 'bus';
            return 'vehiculo';
        }
        function iconoMiPosicion(clave, estimado) {
            if (!clave || clave === 'persona') return L.divIcon({
                className: '',
                html: '<div class="user-dot-wrap"><div class="user-dot-halo"></div><div class="user-dot-core">' +
                      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="4.6" r="2.9" fill="#fff"/>' +
                      '<path d="M8.6 9.2c0-1 .8-1.7 1.8-1.7h3.2c1 0 1.8.8 1.8 1.7v5.4h-1.8V22h-3.2v-7.4H8.6z" fill="#fff"/></svg></div></div>',
                iconSize: [32, 32], iconAnchor: [16, 16]
            });
            const cuerpo = {
                tren: '<path d="M7 4h10a2 2 0 0 1 2 2v8.5a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 14.5V6a2 2 0 0 1 2-2z" fill="#fff"/><path d="M5 10h14v3H5z" fill="#123a6d"/><circle cx="8.6" cy="15.4" r="1.25" fill="#123a6d"/><circle cx="15.4" cy="15.4" r="1.25" fill="#123a6d"/><path d="M8 18l-2.2 3M16 18l2.2 3M7.2 19.6h9.6" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>',
                metro: '<path d="M7 4h10a2 2 0 0 1 2 2v8.5a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 14.5V6a2 2 0 0 1 2-2z" fill="#fff"/><path d="M5 10h14v3H5z" fill="#7b1fa2"/><path d="M8 15.8V8.7l4 3.4 4-3.4v7.1" fill="none" stroke="#123a6d" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 18l-2.2 3M16 18l2.2 3" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>',
                tram: '<path d="M12 2.5 8.5 6h7z" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M7 7h10a2 2 0 0 1 2 2v6.5a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 15.5V9a2 2 0 0 1 2-2z" fill="#fff"/><path d="M5 11.5h14V14H5z" fill="#008e78"/><circle cx="8.6" cy="16.4" r="1.2" fill="#123a6d"/><circle cx="15.4" cy="16.4" r="1.2" fill="#123a6d"/><path d="M6 21h12" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>',
                bus: '<path d="M6 3.5h12a2 2 0 0 1 2 2V16a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16V5.5a2 2 0 0 1 2-2z" fill="#fff"/><path d="M4 8.5h16v4H4z" fill="#da291c"/><circle cx="8" cy="15.8" r="1.35" fill="#123a6d"/><circle cx="16" cy="15.8" r="1.35" fill="#123a6d"/><path d="M6.5 18.5v2M17.5 18.5v2" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
                ferry: '<path d="M7 5h10v5H7zM5 12h14l-2 6H7z" fill="#fff"/><path d="M4 20c2-1.4 4-1.4 6 0s4 1.4 6 0 3-1.2 4-.4" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>',
                vehiculo: '<path d="M7 4h10a2 2 0 0 1 2 2v8.5a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 14.5V6a2 2 0 0 1 2-2z" fill="#fff"/><path d="M5 10h14v3H5z" fill="#123a6d"/><circle cx="8.6" cy="15.4" r="1.25" fill="#123a6d"/><circle cx="15.4" cy="15.4" r="1.25" fill="#123a6d"/>'
            }[clave] || '';
            return L.divIcon({
                className: '',
                html: `<div class="user-vehicle-wrap user-vehicle-${clave}${estimado ? ' user-vehicle-estimado' : ''}"><div class="user-vehicle-pulse"></div><div class="user-vehicle-pulse user-vehicle-pulse-2"></div><div class="user-vehicle-core"><svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true">${cuerpo}</svg></div></div>`,
                iconSize: [38, 38], iconAnchor: [19, 19]
            });
        }
        let miMarcador = null, miMarcadorClave = '', miMarcadorEstimado = false;
        function claveMiPosicionActual() {
            const estado = (typeof activeTrip !== 'undefined' && activeTrip) ? activeTrip.estado : null;
            if (estado && (estado.fase === 'bordo' || estado.fase === 'bajada')) {
                const leg = activeTrip.it.legs[estado.legIdx];
                if (leg && leg.transitLeg) return claveVehiculo(leg.mode);
            }
            return 'persona';
        }
        function pintaMiPosicion(lat, lon, clave, estimado) {
            if (lat == null || lon == null || !userMarkerLayer) return null;
            const c = clave || claveMiPosicionActual();
            const est = !!estimado && c !== 'persona';
            const textoMarca = `<b>${t(c === 'persona' ? 'Estás aquí' : 'Vas en este vehículo')}</b>` +
                (est ? `<br>${t('Posición calculada')}` : '');
            if (!miMarcador) {
                userMarkerLayer.clearLayers();   // fuera cualquier marca vieja
                miMarcador = L.marker([lat, lon], { icon: iconoMiPosicion(c, est), zIndexOffset: 3000, keyboard: false, interactive: false })
                    .addTo(userMarkerLayer)
                    .bindPopup(textoMarca);
                miMarcadorClave = c; miMarcadorEstimado = est;
            } else {
                miMarcador.setLatLng([lat, lon]);
                if (miMarcadorClave !== c || miMarcadorEstimado !== est) {
                    miMarcador.setIcon(iconoMiPosicion(c, est));
                    if (miMarcador.setPopupContent) miMarcador.setPopupContent(textoMarca);
                    miMarcadorClave = c; miMarcadorEstimado = est;
                }
            }
            return miMarcador;
        }
        function repintaMiPosicion() {
            if (!miMarcador || !miMarcador.getLatLng) return;
            const p = miMarcador.getLatLng();
            pintaMiPosicion(p.lat, p.lng, null, miMarcadorEstimado);
        }

        // v202: a bordo, tu marca vive en el centro de la parte VISIBLE
        // del mapa: el HUD del viaje tapa arriba y el contador abajo,
        // así que el centro geométrico no es el centro que se ve.
        function desplazamientoCentroVisible(altoMapa, hudArriba, hudAbajo) {
            const h = Math.max(1, altoMapa || 1);
            const arriba = Math.max(0, Math.min(h * .45, hudArriba || 0));
            const abajo = Math.max(0, Math.min(h * .45, hudAbajo || 0));
            return (abajo - arriba) / 2;
        }
        function aBordoAhora() {
            const e = (typeof activeTrip !== 'undefined' && activeTrip) ? activeTrip.estado : null;
            return !!(e && (e.fase === 'bordo' || e.fase === 'bajada'));
        }
        function centraEnVisible(pt, animado) {
            if (!pt || typeof map === 'undefined' || !map || !map.project || !map.unproject) return false;
            try {
                const cont = map.getContainer && map.getContainer();
                const mr = cont && cont.getBoundingClientRect ? cont.getBoundingClientRect() : null;
                const alto = mr ? mr.height : (window.innerHeight || 600);
                let arriba = 0, abajo = 0;
                const panel = document.getElementById('tripPanel');
                if (panel && mr && panel.style.display !== 'none') {
                    const r = panel.getBoundingClientRect();
                    if (r.height && panel.classList?.contains('espera-directa')) abajo = Math.max(0, mr.bottom - r.top);
                    else if (r.height) arriba = Math.max(0, r.bottom - mr.top);
                }
                const contador = document.getElementById('envivo-estado');
                if (contador && mr) {
                    const r = contador.getBoundingClientRect();
                    if (r.height && r.top < mr.bottom) abajo = Math.max(abajo, mr.bottom - r.top);
                }
                const zoom = map.getZoom();
                const punto = map.project(pt, zoom);
                const centro = map.unproject([punto.x, punto.y + desplazamientoCentroVisible(alto, arriba, abajo)], zoom);
                map.panTo(centro, { animate: animado !== false, duration: .5 });
                return true;
            } catch { return false; }
        }

        // --- 4. INICIO ---
        // Enlace directo: #p=bus:1265:Nombre | metro:328:Diagonal | tram:2003:2103:Glòries
        const napTrozoSeguro = x => /^-?\d+_-?\d+(?:-\d+)?$/.test(String(x || '')) ? String(x) : '';
        function parseDeepLink() {
            const sig = location.hash.match(/^#sigue=([^:]+):([^:]+):([^:]*):([^:]*):?(.*)$/);
            if (sig) {
                history.replaceState(null, '', location.pathname + location.search);
                sigueVehiculo(sig[1], sig[2], sig[3], decodeURIComponent(sig[4] || ''), decodeURIComponent(sig[5] || ''));
                return null;
            }
            const m = location.hash.match(/^#p=([^]+)/);
            if (!m) return null;
            try {
                const parts = decodeURIComponent(m[1]).split(':');
                if (parts[0] === 'bus' && parts[1]) return { type: 'bus', code: parts[1], name: parts.slice(2).join(':') || t('Parada') + ' ' + parts[1] };
                if (parts[0] === 'amb' && parts[1]) return { type: 'bus', amb: true, code: parts[1], name: parts.slice(2).join(':') || t('Parada') + ' ' + parts[1] };
                if (parts[0] === 'metro' && /^\d+(?:,\d+)*$/.test(parts[1] || ''))
                    return { type: 'metro', id: parts[1].includes(',') ? parts[1] : Number(parts[1]),
                             name: parts.slice(2).join(':') || t('Estación') };
                if (parts[0] === 'tram' && parts[1] && parts[2]) return { type: 'tram', out: parseInt(parts[1], 10), ret: parseInt(parts[2], 10), name: parts.slice(3).join(':') || t('Parada TRAM') };
                if (parts[0] === 'train' && parts[1]) return renfeStation(parts[1]) || { type: 'train', code: parts[1], name: parts.slice(2).join(':') || t('Estación') };
                if (parts[0] === 'fgc' && parts[1]) return fgcStation(parts[1]) || { type: 'fgc', code: parts[1], name: parts.slice(2).join(':') || t('Estación FGC') };
                if (parts[0] === 'hbus' && parts[1]) return { type: 'hbus', code: parts[1], name: parts.slice(2).join(':') || t('Parada de bus') };
                if (parts[0] === 'cbus' && parts[1]) return { type: 'cbus', code: parts[1], name: parts.slice(2).join(':') || t('Parada de bus') };
                // El código NAP lleva «conjunto:parada»: en el enlace va con ~.
                // La versión 2 lleva el trozo del horario y el tipo de
                // parada, para que el enlace funcione sin haber abierto su
                // ciudad antes. El formato anterior sigue siendo válido.
                if (parts[0] === 'nap2' && parts[1]) {
                    const stop = { type: 'nap', code: decodeURIComponent(parts[1]),
                        shard: napTrozoSeguro(parts[2]), name: parts.slice(6).join(':') || t('Parada') };
                    if (['train', 'metro', 'tram', 'nap'].includes(parts[3])) stop.modoIcono = parts[3];
                    const lat = Number(parts[4]), lon = Number(parts[5]);
                    if (parts[4] && parts[5] && Number.isFinite(lat) && Number.isFinite(lon)
                        && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { stop.lat = lat; stop.lon = lon; }
                    return stop;
                }
                if (parts[0] === 'nap' && parts[1]) return { type: 'nap', code: parts[1].replace('~', ':'), name: parts.slice(2).join(':') || t('Parada de bus') };
            } catch {}
            return null;
        }

        // El panel del trayecto se pega justo debajo de la cabecera, que cambia
        // de alto con la muesca del móvil
        function midoCabecera() {
            const h = document.querySelector('.topbar');
            if (h) document.documentElement.style.setProperty('--topbar-h', h.offsetHeight + 'px');
        }
        window.addEventListener('resize', midoCabecera);

        window.onload = () => {
            applyI18n();
            tmbAvisos().catch(() => {});   // lo que hoy está cortado, listo antes de buscar
            ensureAccesos().catch(() => {});
            setInterval(() => { if (!document.hidden) renderCommute(); }, 120000);
            midoCabecera();
            // v216: la hint pill se retira sola (6 s) o al primer toque del mapa.
            const hintPill = document.querySelector('.map-hint-pill');
            if (hintPill) {
                const retiraHint = () => hintPill.classList.add('fuera');
                setTimeout(retiraHint, 6000);
                document.addEventListener('pointerdown', retiraHint, { once: true, passive: true });
            }
            prepararBotonCasa();
            pintaFabs();
            renderHomeRow();
            // La vuelta a casa YA NO SALTA SOLA al abrir la app. Abres el
            // mapa para mirar el mapa; una tarjeta que lo tapa nada más
            // arrancar, todas las tardes a partir de las siete, es lo
            // contrario de ayudar. Ahora sale cuando la pides: el botón 🏠.

            /* Nada de cargar datos mientras la intro está en pantalla. El
             * mapa sí se crea (sus teselas las baja el navegador y apenas
             * tocan el hilo principal), pero las paradas, los vehículos en
             * vivo, el GPS y los feeds esperan: si arrancan a la vez, la
             * intro da tirones y la firma sonora se corta. Con red de
             * seguridad: si por lo que fuera no llegara el aviso, la app
             * arranca igual a los 5 s en vez de quedarse esperando. */
            function conLaIntroFuera(fn) {
                const yaEsta = !document.getElementById('splash-screen')
                    || (window.IntroVamos && window.IntroVamos.fuera);
                if (yaEsta) { fn(); return; }
                let hecho = false;
                const lanza = () => { if (hecho) return; hecho = true; fn(); };
                window.addEventListener('introfuera', lanza, { once: true });
                setTimeout(lanza, 5000);
            }

            try {
                initMap();
                renderFavs();
                const linked = parseDeepLink();
                if (linked) {
                    history.replaceState(null, '', location.pathname + location.search);
                    conLaIntroFuera(() => {
                        if (linked.type === 'nap' && linked.lat != null && linked.lon != null)
                            map.setView([linked.lat, linked.lon], 16);
                        fetchArrivals(linked);
                    });
                } else {
                    // v232: al ARRANCAR se localiza, pero sin desplegar la lista
                    // de «qué puedes coger ahora»: al abrir la app lo que quieres
                    // es ver el mapa o escribir a dónde vas, y un panel lleno de
                    // salidas encima es ruido que no has pedido. La lista sale
                    // cuando TÚ pides tu ubicación.
                    conLaIntroFuera(() => searchGPS(false));
                }
            } catch (error) {
                console.error("Error crítico al iniciar:", error);
                showError(t("Error al cargar el mapa. Intenta refrescar la página."));
            }
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
                    .then(reg => {
                        // Instal·lada a l'escriptori, l'app pot passar dies
                        // sense recarregar: comprova si hi ha versió nova en
                        // tornar a primer pla, no només en obrir.
                        const comprova = () => { if (!document.hidden) reg.update().catch(() => {}); };
                        comprova(); // sin esperar a volver a primer pla: versión nueva ya
                        document.addEventListener('visibilitychange', comprova);
                        setInterval(comprova, 60 * 60 * 1000);
                    }).catch(() => {});
                // Con una versión nueva, el sw entra al momento (skipWaiting +
                // clients.claim), pero la pestaña abierta se queda con el
                // código viejo hasta que se recarga: por eso se seguían viendo
                // cambios de hace dos versiones. Al tomar el mando el sw nuevo,
                // se recarga una vez (y nunca en mitad de un trayecto).
                let yaRecargada = false;
                let controladorAnterior = navigator.serviceWorker.controller;
                navigator.serviceWorker.addEventListener('controllerchange', () => {
                    const controladorNuevo = navigator.serviceWorker.controller;
                    // La primera instalación toma control de una página
                    // recién cargada, no es una actualización. Recargar
                    // ahí borra una ficha o un destino que ya se abrió.
                    if (!controladorAnterior) { controladorAnterior = controladorNuevo; return; }
                    if (yaRecargada || (typeof activeTrip !== 'undefined' && activeTrip)) return;
                    yaRecargada = true;
                    location.reload();
                });
            }
        };

        // --- 5. UTILIDADES ---
        // El cuadro de error SE CIERRA. El de «no has dado permiso de
        // ubicación» sale al arrancar sin GPS, ocupa media pantalla y se
        // quedaba ahí para siempre: no era un error pasajero, era un cartel
        // clavado encima de lo que querías ver. Lleva su ✕ como todo lo demás.
        function showError(msg, retryFn, actionLabel = 'Reintentar') {
            const errBox = document.getElementById('errorBox');
            errBox.innerHTML = `<button class="err-cerrar" onclick="hideError()" aria-label="${esc(t('Cerrar'))}">✕</button>`
                + msg + (retryFn ? `<br><button class="btn" onclick="${retryFn}()">${esc(t(actionLabel))}</button>` : '');
            errBox.style.display = 'block';
            setLoading(null);
            stopCountdown();
        }
        function hideError() {
            document.getElementById('errorBox').style.display = 'none';
            if (window.Sheet && window.Sheet.repasa) window.Sheet.repasa();
        }
        function setLoading(msg) {
            const el = document.getElementById('loading');
            el.style.display = msg ? 'block' : 'none';
            el.innerText = msg || '';
        }
        function showSkeleton(n = 3) {
            document.getElementById('results').innerHTML = Array.from({length: n}, () => `
                <div class="skeleton-card">
                    <div class="sk" style="width:54px;height:34px;border-radius:10px"></div>
                    <div style="flex:1"><div class="sk" style="height:9px;width:35%;margin-bottom:7px"></div><div class="sk" style="height:12px;width:70%"></div></div>
                    <div class="sk" style="width:46px;height:26px"></div>
                </div>`).join('');
        }

        function getDistance(lat1, lon1, lat2, lon2) {
            const R = 6371e3;
            const p1 = lat1 * Math.PI/180, p2 = lat2 * Math.PI/180;
            const dp = (lat2-lat1) * Math.PI/180, dl = (lon2-lon1) * Math.PI/180;
            const a = Math.sin(dp/2)**2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl/2)**2;
            return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        }
        // Tu paso, medido con el GPS en las caminatas de tus propios trayectos
        // (mediana de las últimas veinte). Sin medidas, 1,25 m/s, que es el paso
        // "de manual": quien va con bastón o con cochecito no anda a eso.
        const PASO_KEY = 'busbcn_paso_v1';
        let pasoMem = null;
        function pasoDatos() {
            if (pasoMem === null) {
                let g = null;
                try { g = JSON.parse(localStorage.getItem(PASO_KEY)); } catch {}
                pasoMem = (g && Array.isArray(g.m)) ? g : { m: [] };
            }
            return pasoMem;
        }
        function pasoMs() {
            let speed = 1.25; // 1.25 m/s por defecto
            const m = pasoDatos().m;
            if (m.length >= 3) {
                const orden = [...m].sort((a, b) => a - b);
                speed = Math.min(1.9, Math.max(0.5, orden[Math.floor(orden.length / 2)]));
            }
            
            // Ajustar según el perfil seleccionado
            if (window._routingProfile === 'atleta') return Math.max(speed, 1.8); // 1.8 m/s = muy rápido
            if (window._routingProfile === 'relajado') return Math.min(speed, 0.8); // 0.8 m/s = relajado
            return speed;
        }
        const pasoKmh = () => +(pasoMs() * 3.6).toFixed(1);
        const pasoMedido = () => pasoDatos().m.length;
        function apuntaPaso(velocidad) {
            if (!(velocidad > 0.35 && velocidad < 2.6)) return;     // ni parado ni en vehículo
            const d = pasoDatos();
            d.m.push(+velocidad.toFixed(2));
            if (d.m.length > 20) d.m = d.m.slice(-20);
            try { localStorage.setItem(PASO_KEY, JSON.stringify(d)); } catch {}
        }
        function olvidaPaso() {
            pasoMem = { m: [] };
            try { localStorage.removeItem(PASO_KEY); } catch {}
            pieMemo.clear();
            renderLangUI();
            showToast(t('🚶 Paso olvidado: se vuelve a medir'));
        }

        const fmtDist = m => m < 1000 ? `${Math.round(m)} m` : `${(m/1000).toFixed(1)} km`;
        // Hasta dónde tiene sentido dar una distancia «a pie». Media hora
        // andando es ya el límite de lo que alguien se plantea; más allá, el
        // número no informa de nada y hace dudar del dato que acompaña.
        const A_PIE_MAX = 2500;

        // Andando no se va en línea recta. En el Eixample las calles son una
        // cuadrícula girada 45°: lo que se anda es la distancia "de taxi" en los
        // ejes de las calles (de Passeig de Gràcia a Diagonal 335: 749 m en recta,
        // 1.004 m así; el planner de TMB, que va por la calle, dice 997). Fuera de
        // la cuadrícula, un 30 % más que la recta, que es lo que se desvían de
        // media las calles. Con la recta, la app decía 10 min donde eran 14.
        const EIXAMPLE = { s: 41.374, n: 41.405, o: 2.138, e: 2.192 };
        function metrosAPie(lat1, lon1, lat2, lon2) {
            const recta = getDistance(lat1, lon1, lat2, lon2);
            if (recta < 60) return recta;                  // la parada de enfrente
            const enCuadricula = (la, lo) => la > EIXAMPLE.s && la < EIXAMPLE.n && lo > EIXAMPLE.o && lo < EIXAMPLE.e;
            if (enCuadricula(lat1, lon1) && enCuadricula(lat2, lon2)) {
                const dy = (lat2 - lat1) * 111320;
                const dx = (lon2 - lon1) * 111320 * Math.cos(lat1 * Math.PI / 180);
                const u = (dx + dy) * Math.SQRT1_2, v = (dx - dy) * Math.SQRT1_2;   // ejes de las calles
                return Math.max(recta, Math.abs(u) + Math.abs(v));
            }
            return recta * 1.3;
        }
        const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

        // Identificador único de una parada (para chips, marcadores y favoritos)
        const stopKey = s => `${s.type}:${s.type === 'metro' ? (s._realId || s.id) : (s.type === 'tram' ? s.out : s.code)}`;

        // Recupera los datos completos de una estación de Renfe por código
        function renfeStation(code) {
            const s = RENFE_STATIONS.find(x => x[0] == code);
            return s ? { type: 'train', code: s[0], name: s[1], lat: s[2], lon: s[3], dirs: s[4] } : null;
        }
        // Ídem para FGC
        function fgcStation(code) {
            const s = FGC_STATIONS.find(x => x[0] == code);
            return s ? { type: 'fgc', code: s[0], name: s[1], lat: s[2], lon: s[3] } : null;
        }

        // --- 6. AUTO-REFRESCO ---
        function startCountdown() {
            stopCountdown();
            secondsLeft = REFRESH_SECONDS;
            updateProgress();
            countdownInterval = setInterval(() => {
                if (document.hidden) return;   // v216: en fondo ni cuenta ni pide
                secondsLeft--;
                if (secondsLeft <= 0) {
                    secondsLeft = REFRESH_SECONDS;
                    if (currentStop) fetchArrivals(currentStop, true);
                }
                updateProgress();
            }, 1000);
        }
        function stopCountdown() {
            clearInterval(countdownInterval);
            countdownInterval = null;
            document.getElementById('refreshText').innerText = '';
            document.getElementById('progressFill').style.width = '0%';
        }
        function updateProgress() {
            const pct = ((REFRESH_SECONDS - secondsLeft) / REFRESH_SECONDS) * 100;
            document.getElementById('progressFill').style.width = pct + '%';
            document.getElementById('refreshText').innerText = `${secondsLeft}s`;
        }
        function refreshNow() {
            if (currentStop) {
                secondsLeft = REFRESH_SECONDS;
                fetchArrivals(currentStop, true);
            }
        }
        // v190: sin cobertura se dice, no se disimula. La pastilla avisa de
        // que lo que se ve son horarios guardados y, al volver la red, todo
        // lo vivo se refresca al instante sin esperar al siguiente ciclo.
        let conexionTimer = null;
        function pintaConexion(recuperada) {
            const pill = document.getElementById('offlinePill');
            if (!pill) return;
            clearTimeout(conexionTimer);
            if (!navigator.onLine) {
                pill.textContent = '📴 ' + t('Sin conexión: se muestran los horarios guardados');
                pill.classList.remove('ok'); pill.hidden = false;
            } else if (recuperada) {
                pill.textContent = '✓ ' + t('Conexión recuperada');
                pill.classList.add('ok'); pill.hidden = false;
                conexionTimer = setTimeout(() => { pill.hidden = true; }, 2600);
            } else pill.hidden = true;
        }
        window.addEventListener('offline', () => pintaConexion(false));
        window.addEventListener('online', () => {
            pintaConexion(true);
            refreshNow();
            try { if (window.Estimados) window.Estimados.refresca(); } catch {}
            try { if (window.Vehiculos) window.Vehiculos.refresca(); } catch {}
            try { if (window.Paradas) window.Paradas.refresca(); } catch {}
        });
        pintaConexion(false);

        // Pausa el refresco cuando la app está en segundo plano
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) { clearInterval(countdownInterval); countdownInterval = null; }
            else if (currentStop) { fetchArrivals(currentStop, true); startCountdown(); }
        });

        // --- 7. FAVORITOS (localStorage) ---
        function getFavs() {
            try {
                const favs = JSON.parse(localStorage.getItem('busbcn_favs') || '[]');
                return favs.map(f => f.type ? f : { type: 'bus', code: f.code, name: f.name }); // migra favoritos antiguos
            } catch { return []; }
        }
        function saveFavs(favs) { localStorage.setItem('busbcn_favs', JSON.stringify(favs)); }
        function isFav(stop) { return getFavs().some(f => stopKey(f) === stopKey(stop)); }
        function compactStop(stop) {
            const out = {};
            for (const k of ['type', 'name', 'code', 'id', 'out', 'ret', 'amb', 'lat', 'lon', 'shard', 'lines', 'operadores', 'modoIcono', 'modos']) {
                if (stop[k] !== undefined && stop[k] !== '') out[k] = stop[k];
            }
            return out;
        }
        function toggleFav() {
            if (!currentStop) return;
            let favs = getFavs();
            if (isFav(currentStop)) favs = favs.filter(f => stopKey(f) !== stopKey(currentStop));
            else favs.push(compactStop(currentStop));
            saveFavs(favs);
            updateFavBtn();
            renderFavs();
        }
        function updateFavBtn() {
            const b = document.getElementById('favBtn');
            const activa = !!currentStop && isFav(currentStop);
            b.classList.toggle('faved', activa);
            b.setAttribute('aria-pressed', String(activa));
        }
        function renderFavs() {
            const favs = getFavs();
            const section = document.getElementById('favSection');
            section.style.display = favs.length ? 'block' : 'none';
            document.getElementById('favChips').innerHTML = favs.map((f, i) => `
                <div class="chip ${currentStop && stopKey(currentStop) === stopKey(f) ? 'active' : ''}" onclick="selectFav(${i})">
                    <span class="chip-star">★</span>
                    <span class="chip-mode">${MODE_ICON[f.type] || '🚏'}</span>
                    <span class="chip-name">${esc(f.name)}</span>
                </div>`).join('');
        }
        // v234: la estrella del buscador. Las favoritas se pintan en la MISMA
        // lista que los resultados de buscar, con las mismas filas y el mismo
        // toque: no hay una segunda manera de elegir sitio, que es justo lo
        // que sobraba en otras partes de la app.
        function muestraFavoritos() {
            const btn = document.getElementById('favsBtn');
            if (btn.classList.contains('abierto')) {
                onDestInput();
                return;
            }
            const favs = getFavs();
            abreBuscador();
            if (!favs.length) {
                // Nada que listar: se dice CÓMO se guardan, que si no la
                // estrella parece rota.
                if (window.showToast) showToast(t('Aún no tienes favoritas: abre una parada y toca su ★'));
                return;
            }
            reiniciaSugerencias();
            window._destSugs = favs.map(f => ({
                name: f.name, detail: t('Favorita'), stop: f, lat: f.lat, lon: f.lon,
                icono: MODE_ICON[f.type] || '🚏', favorita: true
            }));
            btn.classList.add('abierto');
            btn.setAttribute('aria-expanded', 'true');
            renderSuggestions();
        }
        window.muestraFavoritos = muestraFavoritos;

        function selectFav(i) {
            const f = getFavs()[i];
            if (!f) return;
            if (f.lat != null && f.lon != null && window.Sheet && window.Sheet.focus) {
                window.Sheet.focus(f.lat, f.lon, 16);
            }
            fetchArrivals(f);
        }

        // --- RECIENTES (últimas 6 paradas consultadas; ya no se pintan: ocupaban
        // media pantalla del móvil, y las cercanas y las favoritas bastan) ---
        function getRecents() {
            try { return JSON.parse(localStorage.getItem('busbcn_recents') || '[]'); } catch { return []; }
        }
        function pushRecent(stop) {
            const entry = compactStop(stop);
            let recents = getRecents().filter(r => stopKey(r) !== stopKey(entry));
            recents.unshift(entry);
            try { localStorage.setItem('busbcn_recents', JSON.stringify(recents.slice(0, 6))); } catch {}
            logUso(stop);
        }

        // --- 8. PARADAS CERCANAS (marcadores) ---
        // La fila de botones con las cercanas se quitó: el mapa ya las marca todas
        // y la más cercana con servicio se abre sola.
        function highlightMarkers() {
            Object.entries(stopMarkers).forEach(([key, marker]) => {
                if (!marker._stop) return;
                const elegida = !!(currentStop && stopKey(currentStop) === key);
                const punto = elegida && currentStop.boca && map.getZoom() >= zoomBocasMetro()
                    ? currentStop : marker._stop;
                if (marker._puntoAcceso !== punto.bocaId) {
                    marker.setLatLng([punto.lat, punto.lon]);
                    marker._puntoAcceso = punto.bocaId;
                }
                marker.setIcon(stopPinIcon(punto, elegida, marker._anulada));
            });
        }

        // --- 9. LLEGADAS: DESPACHO POR TIPO ---
        // Las salidas de una parada, sin pintar nada. Antes esto vivía dentro
        // de fetchArrivals y por eso solo se podía preguntar por una parada: la
        // que estabas mirando. La lista «què puc agafar ara» pregunta por varias
        // a la vez, así que el conmutador de redes vive aquí.
        /* LA ALTA VELOCIDAD, QUE SE ESTABA TIRANDO.
         *
         * En Barcelona Sants, el NAP trae dos paradas: una con las R de
         * Rodalies y el TGV de OUIGO, y otra con AVE, AVLO, AVANT, AVANT
         * EXP, Euromed, Intercity y LAV. Las dos caen pegadas a la parada
         * propia de Rodalies, y paradas.js las descartaba por duplicadas
         * para no enseñar dos señales donde hay una estación. Resultado: en
         * toda Catalunya NO SE VEÍA UN SOLO TREN DE ALTA VELOCIDAD, con el
         * horario compilado y a mano. Igual en Camp de Tarragona, Girona o
         * Lleida.
         *
         * Ahora la parada propia absorbe esas paradas (paradas.js) y aquí se
         * juntan sus salidas con las suyas, quitando las líneas que la
         * fuente en vivo ya da: los R de Rodalies mandan con su hora real y
         * lo que se añade es justo lo que faltaba. */
        async function salidasAbsorbidas(stop, yaEstan) {
            const abs = stop && stop.napAbsorbidas;
            if (!abs || !abs.length || !window.Nap || !window.Nap.salidas) return [];
            const listas = await Promise.all(abs.map(n =>
                window.Nap.salidas({ ...n, type: 'nap' }).then(l => l || [], () => [])));
            return listas.flat().filter(x =>
                !yaEstan.has(String(x.line || '').toUpperCase().trim()));
        }

        // La misma expedición regional se publica en el NAP y en el GTFS
        // comercial. Contrastar estación, posición en el recorrido, minuto
        // programado y terminal. Una coincidencia de hora a solas no basta.
        function regionalesSinCopia(stop, propias, extras) {
            if (stop.type !== 'train') return extras;
            return extras.filter(f => {
                if (!esRotuloRegional(f.line) || f.itin?.mode !== 'nap' ||
                    f.itin.vehiculo !== 'tren' || !/^renfe\b/i.test(f.op || '') ||
                    !Number.isInteger(f.itin.k) || !Number.isFinite(f.arriveAt) ||
                    !f.dest || String(f.itin.code).split(':').pop().replace(/^reg_/, '') !== String(stop.code)) return true;
                const candidatas = propias.filter(x => x.regionalRenfe && x.numeroTren &&
                    x.arriveAt === f.arriveAt && x.itin?.k === f.itin.k &&
                    normBusca(x.dest) === normBusca(f.dest));
                return candidatas.length !== 1;
            });
        }

        async function salidasDe(stop) {
            /* Si la fuente en vivo falla (Renfe devolvió 403 al probarlo),
             * NO se pierde lo absorbido: es justo cuando más falta hace,
             * porque el horario compilado es lo único que queda. El fallo se
             * vuelve a lanzar solo si tampoco hay nada que ofrecer. */
            let falloPropio = null;
            const propias = await (async () => {
                if (stop.type === 'bus') return await fetchBusArrivals(stop);
                if (stop.type === 'metro') return await fetchMetroArrivals(stop);
                if (stop.type === 'train') return await fetchTrainArrivals(stop);
                if (stop.type === 'fgc') return await fetchFgcArrivals(stop);
                if (stop.type === 'hbus') return await fetchHbusArrivals(stop);
                if (stop.type === 'cbus') return await catArrivals(stop);
                if (stop.type === 'nap') return window.Nap ? await window.Nap.salidas(stop) : [];
                return await fetchTramArrivals(stop);
            })().catch(e => { falloPropio = e; return []; });
            const lista = Array.isArray(propias) ? propias : [];
            if (!stop || !stop.napAbsorbidas) {
                if (falloPropio) throw falloPropio;
                return propias;
            }
            const yaEstan = new Set(lista.map(x => String(x.line || '').toUpperCase().trim()));
            const extra = regionalesSinCopia(stop, lista, await salidasAbsorbidas(stop, yaEstan))
                .filter(x => !(lista.some(d => d.av) && /^LAV$/i.test(x.line) && /^renfe/i.test(x.op)));
            if (!extra.length) {
                if (falloPropio) throw falloPropio;
                return propias;
            }
            // Por hora, que es como se lee un panel de salidas.
            const cuando = x => (x.arriveAt != null ? x.arriveAt
                : (x.mins != null ? Date.now() + x.mins * 60000 : Infinity));
            const juntas = lista.concat(extra).sort((a, b) => cuando(a) - cuando(b));
            if (propias && propias.aviso) juntas.aviso = propias.aviso;
            if (lista.tramDirecto) juntas.tramDirecto = lista.tramDirecto.then(vivas => {
                if (!vivas.length) return vivas;
                const lineas = new Set(vivas.map(x => String(x.line || '').toUpperCase().trim()));
                return vivas.concat(extra.filter(x => !lineas.has(String(x.line || '').toUpperCase().trim())))
                    .sort((a, b) => cuando(a) - cuando(b));
            });
            return juntas;
        }

        // Abrir una estación no debe dejar las entradas a un zoom más.
        // No reduce el zoom si ya se miraba una boca a pie de calle.
        const zoomBocasMetro = () => window.Paradas?.zoomAccesos || 17;
        function encuadraBocasMetro(stop, seq) {
            if (stop.type !== 'metro' || !map?.setView) return;
            const centra = e => {
                if (!e || seq !== fetchSeq) return;
                const z = Math.max(map.getZoom(), zoomBocasMetro());
                if (stop.lat == null || map.getZoom() < z) map.setView([e.lat, e.lon], z);
                if (stop.lat == null) { stop.lat = e.lat; stop.lon = e.lon; stop.lines ||= e.lines; }
            };
            if (stop.lat != null && stop.lon != null) centra(stop);
            else {
                const ids = String(stop.id || '').split(',');
                getMetroStations().then(es => centra(es.find(e =>
                    String(e.id).split(',').some(id => ids.includes(id))))).catch(() => {});
            }
        }

        async function fetchArrivals(stop, isSilent = false) {
            const seq = ++fetchSeq;
            const av = codigoAV(stop);
            if (av && stop.type === 'nap') stop = {...stop, ...renfeStation(av)};
            currentStop = stop;
            // v211: estimados.js necesita saber qué parada miras para
            // sondear también las siguientes de sus líneas: el bus que
            // está EN tu parada ya no sale en iTransit de esa parada
            // (solo el siguiente, a 18:51 en la foto del 47), pero sí
            // sale en la parada siguiente y se retrocede hasta ti.
            window.paradaSeleccionada = stop;
            if (!isSilent && stop.type === 'metro') encuadraBocasMetro(stop, seq);
            if (!isSilent && window.Paradas) window.Paradas.refresca();
            if (!isSilent && window.Estimados && window.Estimados.refresca) window.Estimados.refresca();

            if (!isSilent) {
                hideError();
                setLoading(null);
                renderStopCard(stop);   // el nombre de la nueva ya, mientras cargan sus llegadas
                showSkeleton();
                routeLayer.clearLayers();
                activeRoute = null;
                activeRouteHTML = "";
            }

            const pinta = (departures, silencioso) => {
                renderStopCard(stop, departures);
                renderDepartures(departures, silencioso);
                if (window.Vehiculos && window.Vehiculos.destaca) window.Vehiculos.destaca();
                if (window.Estimados && window.Estimados.destaca) window.Estimados.destaca();
                if (!silencioso) pushRecent(stop);
                renderFavs();
                highlightMarkers();
                startCountdown();
                if (!isSilent) drawStopContext(stop, departures);
            };
            try {
                // Un favorito o enlace llega sin las estaciones que el mapa
                // agrupa al pintar. Reconstruirlas también en la ficha.
                if (!isSilent && (stop.type === 'train' || (stop.type === 'nap' && (!stop.modoIcono || stop.modoIcono === 'train')))
                    && window.Nap?.aseguraZona && window.Paradas?.filtroNapRail
                    && Number.isFinite(stop.lat) && Number.isFinite(stop.lon)) {
                    try {
                        await window.Nap.aseguraZona(stop.lat, stop.lon);
                        if (seq !== fetchSeq) return;
                        const cargadas = window.Nap.paradasCargadas();
                        if (stop.type === 'nap' && !stop.modoIcono)
                            Object.assign(stop, cargadas.find(p => p.code === stop.code) || {});
                        const agrupa = window.Paradas.filtroNapRail([stop]);
                        if (stop.type === 'nap') agrupa(stop);
                        cargadas.filter(p => p.modoIcono === 'train').forEach(agrupa);
                    } catch { /* se conservan los horarios propios */ }
                }
                const departures = await salidasDe(stop);
                if (seq !== fetchSeq) return; // el usuario ya pidió otra parada
                pinta(departures, isSilent);
                // Si primero salió el horario, pinta esa misma respuesta en
                // directo al recibirla, sin otra petición ni cambiar de ficha.
                if (departures.tramDirecto) {
                    departures.tramDirecto.then(vivas => {
                        if (seq === fetchSeq && currentStop === stop && vivas.length) pinta(vivas, true);
                    }).catch(() => {});
                }
            } catch (err) {
                if (seq !== fetchSeq) return;
                if (!isSilent) {
                    document.getElementById('results').innerHTML = '';
                    renderStopCard(stop);
                    showError("No se han podido obtener los tiempos: " + err.message);
                }
            }
        }

        // La ficha de la parada y su marco "Parada seleccionada" van juntos
        function muestraParada(si) {
            // Al abrirse una ficha, el buscador se pliega: ya has encontrado
            // lo que buscabas y la barra solo quita sitio.
            if (si && typeof cierraBuscador === 'function') cierraBuscador();
            document.getElementById('stopCard').style.display = si ? 'block' : 'none';
            document.getElementById('stopSection').classList.toggle('on', si);
            // v229: el marco dice «parada seleccionada». Con la lista suelta
            // de «qué puedes coger ahora» no hay ninguna, así que ese rótulo
            // sobra; al elegir una de verdad, vuelve.
            if (si) document.getElementById('stopSection').classList.remove('suelto');
            // Hay algo que leer: la hoja sube a media altura ella sola.
            if (si && window.Sheet) window.Sheet.reveal();
        }

        function renderStopCard(stop, salidas) {
            muestraParada(true);
            document.getElementById('stopName').innerText = stop.name || (t('Parada') + ' ' + (stop.code || ''));
            const trainLines = stop.type === 'train'
                ? [...new Set(((stop.dirs || (renfeStation(stop.code) || {}).dirs) || []).map(d => d[0]).concat((salidas || []).filter(d => (d.av || d.itin?.vehiculo === 'tren') && !esRotuloRegional(d.line)).map(d => d.line)))].join(' · ')
                : '';
            // Fuera del área de TMB la gente no conoce las líneas por su código
            // («L268»), sino por quién las lleva: la Hispano Igualadina, Autocars
            // Plana… Si en esta parada paran varios operadores no se puede poner
            // uno solo sin mentir, así que se dice cuántos son.
            const ops = [...new Set((salidas || []).map(d => d.op).filter(Boolean))];
            const quienes = ops.length === 1 ? nombreOperador(ops[0])
                          : ops.length > 1 ? t('{n} operadores', { n: ops.length })
                          : '';
            const sub = stop.type === 'bus' ? `Bus ${stop.amb ? 'AMB' : 'TMB'} · ${t('Parada')} ${stop.code}`
                      : stop.type === 'metro' ? `Metro${stop.lines ? ' · ' + stop.lines : ''}`
                      : stop.type === 'train' ? `${codigoAV(stop) ? 'Renfe' : 'Rodalies · Renfe'}${trainLines ? ' · ' + trainLines : ''}`
                      : stop.type === 'fgc' ? 'FGC'
                      : (stop.type === 'hbus' || stop.type === 'cbus' || stop.type === 'nap')
                          // v245: una estación de metro de Madrid decía «Bus».
                          // Todas las paradas del NAP se rotulaban igual, aunque
                          // el propio dato traiga su modo (route_type: 1 metro,
                          // 0/9xx tranvía, 2/1xx tren). Fuera de Catalunya eso
                          // es media red: el metro, el tranvía y el cercanías de
                          // cada ciudad entraban como «Bus · <operador>».
                          ? (() => {
                              const q = quienes ? ' · ' + quienes : '';
                              const m = stop.modoIcono;
                              if (m === 'metro') return 'Metro' + (stop.lines ? ' · ' + stop.lines : '') + q;
                              if (m === 'tram') return 'Tram' + (stop.lines ? ' · ' + stop.lines : '') + q;
                              if (m === 'train') return t('Tren') + (stop.lines ? ' · ' + stop.lines : '') + q;
                              if (window.Nap?.rutasCuenca?.(stop)) return 'Líneas Urbanas Cuenca';
                              return quienes ? 'Bus · ' + quienes : t('Bus · según horario oficial');
                            })()
                      : 'Tram';
            // Debajo del nombre, la marca de quien lleva la estación: el rombo
            // del metro con el color de su línea, el anagrama de FGC, el
            // isotipo de Renfe… el mismo que ves en la calle (logos.js).
            const lin1 = stop.type === 'metro' ? (String(stop.lines || '').match(/L\d+[NS]?|FM/) || [])[0] : null;
            // TMB y AMB comparten el tipo 'bus', así que la marca sale de
            // quién lleva la parada, no del tipo: si no, las dos enseñaban TMB.
            const quien = stop.type === 'bus' ? (stop.amb ? 'amb' : 'tmb') : stop.type === 'nap'
                ? (['train', 'metro', 'tram'].includes(stop.modoIcono) ? stop.modoIcono : 'cbus') : stop.type;
            const marca = window.Logos
                ? window.Logos.insignia(quien, lin1 ? metroColor(lin1) : null, sub) : '';
            const subEl = document.getElementById('stopCodeLabel');
            subEl.classList.add('con-marca');
            subEl.innerHTML = marca + '<span>' + esc(sub) + '</span>';
            const bocaEl = document.getElementById('stopBoca');
            if (bocaEl) {
                const nombre = stop.boca;
                bocaEl.hidden = !nombre;
                bocaEl.textContent = nombre
                    ? t('Acceso: {x}', { x: nombre }) + (stop.asc ? ' · ' + t('Con ascensor') : '') : '';
            }
            const walkEl = document.getElementById('walkHint');
            if (stop.dist && stop.walkable) {
                walkEl.style.display = 'block';
                walkEl.innerText = t('🚶 a {d} · unos {m} min andando', { d: fmtDist(stop.pie || stop.dist), m: Math.max(1, Math.ceil((stop.pie || stop.dist) / (pasoMs() * 60))) });
                // y en cuanto contesta el servidor de rutas a pie, lo de verdad
                if (userPos && stop.lat != null && !stop._pieReal) midePies([[[userPos.lat, userPos.lon], [stop.lat, stop.lon]]]).then(([m]) => {
                    if (!m || currentStop !== stop) return;
                    stop._pieReal = true; stop.pie = m.d;
                    walkEl.innerText = t('🚶 a {d} · unos {m} min andando', { d: fmtDist(m.d), m: Math.max(1, Math.round(m.s / 60)) });
                }).catch(() => {});
            } else {
                walkEl.style.display = 'none';
            }
            // en el metro, acceso directo a ver la línea entera en vivo
            const lv = document.getElementById('liveLines');
            if (lv) {
                const lineas = stop.type === 'metro'
                    ? (String(stop.lines || '').match(/L\d+[NS]?|FM/g) || []) : [];
                lv.innerHTML = lineas.map(l =>
                    `<button class="live-chip" style="--c:${metroColor(l)}" onclick="openLiveLine('${l}', '${metroColor(l)}')">
                        <span class="live-dot"></span>${esc(t('{l} en vivo', { l }))}</button>`).join('');
            }
            pintaAvisoParada(stop);
            pintaAcceso(stop);
            pintaTipoParada(stop);
            updateFavBtn();
        }

        // --- COMPARTIR PARADA ---
        function stopLink(stop) {
            const base = location.origin + location.pathname;
            const p = stop.type === 'bus' ? `${stop.amb ? 'amb' : 'bus'}:${stop.code}:${stop.name || ''}`
                    : stop.type === 'metro' ? `metro:${stop.id}:${stop.name || ''}`
                    : stop.type === 'train' ? `train:${stop.code}:${stop.name || ''}`
                    : stop.type === 'fgc' ? `fgc:${stop.code}:${stop.name || ''}`
                    : stop.type === 'hbus' ? `hbus:${stop.code}:${stop.name || ''}`
                    : stop.type === 'cbus' ? `cbus:${stop.code}:${stop.name || ''}`
                    : stop.type === 'nap' ? `nap2:${encodeURIComponent(String(stop.code || ''))}:${napTrozoSeguro(stop.shard)}:${stop.modoIcono || ''}:${stop.lat ?? ''}:${stop.lon ?? ''}:${stop.name || ''}`
                    : `tram:${stop.out}:${stop.ret}:${stop.name || ''}`;
            return `${base}#p=${encodeURIComponent(p)}`;
        }
        function showToast(msg) {
            let t = document.querySelector('.toast');
            if (!t) { t = document.createElement('div'); t.className = 'toast';
                t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite');
                t.setAttribute('aria-atomic', 'true'); document.body.appendChild(t); }
            t.innerText = msg;
            requestAnimationFrame(() => t.classList.add('show'));
            clearTimeout(t._timer);
            t._timer = setTimeout(() => t.classList.remove('show'), 2500);
        }
        // Las pastillas de fichas.js se explican al tocarlas y necesitan el aviso.
        window.showToast = showToast;
        // Horario compilado que ya no cubre hoy: se declara, una vez por red,
        // en vez de dejar la parada vacía como si no pasara nada. No se
        // inventa ninguna salida: el tiempo real, si llega, sigue mandando.
        const caducadosAvisados = new Set();
        function avisaHorarioCaducado(red, ultimoDia) {
            if (caducadosAvisados.has(red)) return;
            caducadosAvisados.add(red);
            console.warn('[datos] horario caducado:', red, 'último día', ultimoDia || '?');
            showToast(t('Horario caducado') + ' · ' + red);
        }
        async function shareStop() {
            if (!currentStop) return;
            const url = stopLink(currentStop);
            const title = `${MODE_NAME[currentStop.type]} · ${currentStop.name}`;
            try {
                if (navigator.share) {
                    const texto = currentStop.type === 'nap' ? 'Horarios de {x}' : 'Tiempos en directo de {x}';
                    await navigator.share({ title, text: t(texto, { x: title }), url }); return;
                }
            } catch (e) { if (e?.name === 'AbortError') return; /* cancelar no copia nada */ }
            try {
                await navigator.clipboard.writeText(url);
                showToast(t('🔗 Enlace copiado'));
            } catch (e) {
                // último recurso: textarea temporal + execCommand
                const ta = document.createElement('textarea');
                ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select();
                const ok = document.execCommand('copy');
                ta.remove();
                showToast(ok ? t('🔗 Enlace copiado') : url);
            }
        }

        const esRotuloRegional = linea => /^reg(?:ional)?(?:[.\s]|$)/i.test(String(linea || ''));
        function lineaVisibleTramo(l, alternativa = '') {
            const linea = l.routeShortName || l.mode || alternativa;
            return (l.mode === 'RAIL' || l.mode === 'TRAIN') && esRotuloRegional(linea) ? 'MD' : linea;
        }

        // Modelo unificado de salida:
        // { line, color, dest, mins, arriveAt (epoch ms), next, occ, itin }
        function etaHTML(arriveAt, sched, caducado, enMarcha, obsoleto) {
            const secs = Math.round((arriveAt - Date.now()) / 1000);
            // Un horario no es tiempo real: manda la hora prevista. Antes salía
            // "LLEGANDO" en rojo parpadeando para un bus que quizá no venía.
            if (sched) {
                const hora = new Date(arriveAt).toLocaleTimeString(lang === 'en' ? 'en-GB' : lang === 'ca' ? 'ca-ES' : 'es-ES', { hour: '2-digit', minute: '2-digit' });
                if (caducado) return `<div class="bus-time sched">${hora}</div><div class="sched-tag">${t('Horario caducado')}</div>`;
                // v200: tren ya salido pero aún en marcha (Josep dentro
                // del R15 10:05 a las 10:12): su tarjeta no desaparece.
                if (enMarcha || secs < -30) return `<div class="bus-time sched">${hora}</div><div class="sched-tag">${esc(t('en marcha · salió hace {m} min', { m: Math.max(1, Math.round(-secs / 60)) }))}</div>`;
                return `<div class="bus-time sched">${hora}</div><div class="sched-tag">${Math.max(0, Math.ceil(secs / 60))} ${t('min')} · ${t('horario')}</div>`;
            }
            // Copia del relé con el origen caído (X-Transport-Stale): la
            // hora absoluta aún orienta, pero no es un directo y no se
            // pinta «Llegando» en rojo con un dato de hace minutos.
            if (obsoleto) {
                const hora = new Date(arriveAt).toLocaleTimeString(lang === 'en' ? 'en-GB' : lang === 'ca' ? 'ca-ES' : 'es-ES', { hour: '2-digit', minute: '2-digit' });
                return `<div class="bus-time sched">${hora}</div><div class="sched-tag">${t('Dato obsoleto')}</div>`;
            }
            const tag = '';
            if (secs <= 30) return `<div class="bus-time now" data-arrive="${arriveAt}">${t('Llegando')}</div>${tag}`;
            const mins = Math.ceil(secs / 60);
            return `<div class="bus-dest-label bus-sale">${t('Sale en')}</div><div class="bus-time ${mins <= 3 ? 'soon' : ''}" data-arrive="${arriveAt}">${mins}<small>${t('min')}</small></div>${tag}`;
        }

        // Una ruta cuyo primer transporte ya se ha ido deja de ser una opción: se
        // quita de la lista (antes seguía la primera, con "salió hace 4 min")
        setInterval(() => {
            if (!journeyItins.length || activeTrip || document.getElementById('journeySection').style.display !== 'block') return;
            const vivas = journeyItins.filter(it => {
                const t1 = it.legs.find(l => l.transitLeg);
                return !t1 || t1.startTime > Date.now() - 60000;
            });
            // si se han ido TODAS, la lista entera es mentira: se vuelve a buscar
            if (!vivas.length) { if (!document.hidden) replanJourney(); return; }
            if (vivas.length !== journeyItins.length) {
                const actuales = vivas.map(({ _ahorroPie, ...it }) => it);
                pintaRutas(actuales, false, false);
            }
        }, 20000);

        // Cuenta atrás de los tramos de una ruta ("en 6 min", "¡sale ya!")
        setInterval(() => {
            if (document.hidden) return;
            document.querySelectorAll('.journey-leave[data-salir]').forEach(el => {
                const { salir, limite } = el.dataset;
                const aviso = avisoSalida(+salir, +limite, Date.now(), el.textContent);
                if (aviso !== el.textContent) el.textContent = aviso;
            });
            document.querySelectorAll('.leg-eta[data-leave]').forEach(el => {
                const at = parseInt(el.dataset.leave, 10);
                const txt = leaveText(at);
                if (el.innerText !== txt) el.innerText = txt;
                el.classList.toggle('gone', at < Date.now() - 90000);
            });
        }, 5000);

        // Cuenta atrás en vivo: entre refresco y refresco, los tiempos avanzan solos
        setInterval(() => {
            if (document.hidden) return;
            document.querySelectorAll('.bus-time[data-arrive]').forEach(el => {
                const arriveAt = parseInt(el.dataset.arrive, 10);
                const secs = Math.round((arriveAt - Date.now()) / 1000);
                if (secs <= 30) {
                    if (!el.classList.contains('now')) { el.className = 'bus-time now'; el.innerText = t('Llegando'); }
                } else {
                    const mins = Math.ceil(secs / 60);
                    const txt = `${mins}<small>${t('min')}</small>`;
                    if (el.innerHTML !== txt) {
                        el.className = 'bus-time' + (mins <= 3 ? ' soon' : '');
                        el.innerHTML = txt;
                    }
                }
                el.dataset.arrive = arriveAt;
            });
            if (window.Timeline && typeof window.Timeline.reloj === 'function') window.Timeline.reloj();
        }, 1000);

        // ¿Da tiempo a llegar andando? (≈1,25 m/s) — solo si la distancia es desde tu posición real
        function walkSeconds() {
            return (currentStop && currentStop.walkable && currentStop.dist) ? (currentStop.pie || currentStop.dist) / pasoMs() : null;
        }

        // Los próximos minutos de un vistazo: cada salida en su sitio sobre una
        // regla de tiempo. Lo que la lista no enseña es la FORMA: tres buses
        // seguidos y luego media hora sin nada, o si te da tiempo a llegar a pie.
        // La regla de llegadas está APAGADA: era vistosa, pero ocupaba el
        // alto que necesitan las tarjetas de debajo, que es donde está la
        // información que de verdad se usa. Para recuperarla, REGLA = true
        // (el dibujo, el arrastre y el pellizco siguen en timeline.js).
        const REGLA = false;

        function timelineHTML(departures) {
            if (!REGLA) return '';
            const ahora = Date.now();
            const futuras = departures
                .map((d, i) => ({ d, i, min: (d.arriveAt - ahora) / 60000 }))
                .filter(x => x.min >= -1 && x.min <= 95)
                .sort((a, b) => a.min - b.min);
            if (futuras.length < 2) return '';        // con una sola salida no aporta nada

            const wSecs = walkSeconds();
            const walkMin = wSecs ? wSecs / 60 : 0;

            // Las pastillas salen SIN sitio: quién va en qué fila y a qué
            // altura lo decide timeline.js, que puede medirlas de verdad.
            // Aquí solo se dice a qué minuto pertenece cada una.
            const pastillas = futuras.map(x => {
                const inalcanzable = walkMin > 0.6 && x.min < walkMin - 0.5;
                return `<button class="tl-dep${inalcanzable ? ' miss' : ''}"
                    data-min="${x.min.toFixed(3)}" data-arrive="${x.d.arriveAt}"
                    style="background:${x.d.color}${x.d.textColor ? ';color:' + x.d.textColor : ''}"
                    onclick="toggleItinerary(${x.i}, this.closest('.bus-list').querySelectorAll('.bus-card')[${x.i}])"
                    title="${esc(x.d.dest || '')}${inalcanzable ? ' · ' + esc(t('no te da tiempo a pie')) : ''}">
                    ${esc(x.d.line)} <small>${inalcanzable ? '🏃' : ''}${x.min < 1 ? esc(t('ya')) : Math.round(x.min) + "'"}</small></button>`;
            }).join('');

            const parada = (currentStop && (currentStop.type + ':' + currentStop.code)) || '';
            return `<div class="timeline" data-parada="${esc(parada)}" data-andar="${walkMin > 0.6 ? walkMin.toFixed(2) : 0}">
                <div class="tl-vp">
                    <div class="tl-track">
                        ${walkMin > 0.6 ? `<div class="tl-walk"></div>
                            <div class="tl-walk-tag">🚶 ${Math.round(walkMin)}'</div>` : ''}
                        <div class="tl-axis"></div>
                        <div class="tl-marcas"></div>
                        <div class="tl-now"></div>
                        ${pastillas}
                    </div>
                </div>
                <div class="tl-legend"></div>
            </div>`;
        }

        // Lo lleno que viene cada coche del tren (TMB y FGC lo publican). No se
        // dice cuál es la cabeza: en abierto no consta el orden de los coches.
        function barrasCoches(coches) {
            const v = (coches || []).filter(x => x != null && x !== '');
            if (v.length < 2) return '';
            return `<span class="occ-bars" title="${esc(t('Ocupación por coche'))}">` +
                v.map(x => `<i style="height:${Math.max(3, Math.min(14, Math.round(Number(x) / 7) + 3))}px; background:${Number(x) >= 60 ? 'var(--primary)' : Number(x) >= 30 ? 'var(--amber)' : 'var(--green)'}"></i>`).join('') +
                '</span>';
        }

        // Los nombres del NAP vienen con ruido: el código delante («25 Osona
        // Bus»), la forma jurídica detrás («…, SA») o las siglas metidas entre
        // guiones. Esto deja lo que la gente dice de verdad; el nombre entero
        // se guarda en el title por si alguien quiere comprobarlo.
        function nombreOperador(bruto) {
            let s = String(bruto || '').trim();
            if (!s) return '';
            s = s.replace(/^\d+\s+/, '');
            const sigla = s.match(/-\s*([A-ZÀ-Ü]{3,8})\s*-/);
            if (sigla) return sigla[1];
            const parentesis = s.match(/\(([A-ZÀ-Ü]{2,8})\)/);
            if (parentesis) return parentesis[1];
            s = s.replace(/,?\s*S\.?A\.?\s*$/i, '').replace(/^S\.?A\.?\s+/i, '').trim();
            const trozos = s.split(',').map(x => x.trim()).filter(Boolean);
            if (trozos.length > 1) {
                const empresa = trozos.find(x => /^empresa\b/i.test(x));
                return empresa || trozos.reduce((a, b) => (b.length < a.length ? b : a));
            }
            return s;
        }

        function infoCuenca() {
            return `<div class="cuenca-info">${esc(t('Sin tiempos de paso en la app'))}
                <a href="https://transviago.com/lineas-urbanas-cuenca/" target="_blank" rel="noopener">${esc(t('Horarios y avisos oficiales'))} ↗</a>
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap · ODbL</a></div>`;
        }

        function fichaCuenca(rutas) {
            return rutas.map(r => `<details class="cuenca-ruta"><summary><b>${esc(r.line)}</b> ${esc(t('hacia'))} ${esc(r.dest)}</summary>
                <ol>${r.stops.map(p => `<li${p.actual ? ' aria-current="location"' : ''}>${esc(p.name)}</li>`).join('')}</ol>
                </details>`).join('') + infoCuenca();
        }

        function paradasCuenca(cont, locales) {
            window._ahoraFilas = locales.map(stop => ({stop}));
            cont.innerHTML = '<div class="ahora-cab">Líneas Urbanas Cuenca</div>' + locales.map((st,i) =>
                `<button class="ahora-fila cuenca-fila" style="--line:#036b80;--i:${i}" onclick="abreDesdeAhora(${i})">
                <span class="ahora-linea" style="background:#036b80">Bus</span>
                <span class="ahora-info"><span class="ahora-dest">${esc(st.name)}</span>
                <span class="ahora-parada">${window.Nap.rutasCuenca(st).map(r => esc(r.line + ' → ' + r.dest)).join('<br>')}</span></span>
                <span class="ahora-eta">${esc(fmtDist(st.dist))}</span></button>`).join('') + infoCuenca();
            muestraPanelSuelto();
        }

        // Los enlaces de Adif incluyen otros operadores y la información
        // actualizada de la estación. El horario descargado no incluye vías.
        const estacionesAV = {
            '71801':'barcelona-sants', '04104':'camp-de-tarragona',
            '04307':'figueres-vilafant', '79300':'girona', '78400':'lleida-pirineus'
        };
        function codigoAV(stop) {
            if (!stop || !['train','nap'].includes(stop.type)) return '';
            const codigo = String(stop.code).split(':').pop().replace(/^(ave_|reg_|71(?=\d{5}$))/, '');
            if (!Object.hasOwn(estacionesAV, codigo)) return '';
            if (stop.type === 'nap') {
                const s = renfeStation(codigo);
                if (!s || getDistance(s.lat,s.lon,stop.lat,stop.lon) > 400) return '';
            }
            return codigo;
        }
        const servicioAV = d => !!d.av || (d.itin?.vehiculo === 'tren' &&
            /^(AVE|AVANT|AVLO|EUROMED|ALVIA|INTERCITY|TGV|IRYO|OUIGO|LAV)\b/i.test(d.line));
        let panelAV = null;
        function filtraAV() {
            if (!panelAV || panelAV.stop !== currentStop) return;
            panelAV.solo = !panelAV.solo;
            activeRoute = null;
            activeRouteHTML = '';
            routeLayer.clearLayers();
            renderDepartures(panelAV.lista, false);
            document.querySelector('.av-filtro')?.focus({preventScroll:true});
        }
        function cabeceraAV(code, solo, total) {
            const url = 'https://www.adif.es/w/' + code + '-' + estacionesAV[code];
            return `<div class="av-tools">
                ${total ? `<button class="av-filtro" type="button" aria-pressed="${solo}" onclick="filtraAV()">
                    ${solo ? '✓ ' : ''}${esc(t('Alta velocidad y larga distancia'))}</button>` : ''}
                <a href="${url}" target="_blank" rel="noopener">${esc(t('Vías y salidas en Adif'))} ↗</a>
            </div>`;
        }
        function resumenAV(d) {
            const min = d.av.duracion;
            const dur = min >= 60 ? Math.floor(min / 60) + ' h ' + (min % 60 ? (min % 60) + ' min' : '') : min + ' min';
            const paradas = d.av.intermedias === 0 ? t('Directo') : d.av.intermedias === 1
                ? t('1 parada intermedia') : t('{n} paradas intermedias', {n:d.av.intermedias});
            return `<div class="av-nombre"><span class="bus-line">${esc(d.line)}</span>
                ${d.numeroTren ? `<strong>${esc(d.numeroTren)}</strong>` : ''}<span class="av-operador">Renfe</span></div>
                <div class="bus-dest">${esc(d.dest)}</div>
                <div class="av-horas"><time>${fmtTime(d.arriveAt)}</time><span>→</span><time>${fmtTime(d.arriveAt+min*60000)}</time>
                    <small>${esc(dur)}</small></div>
                <div class="av-detalle">${esc(paradas)}</div><div class="bus-eta">${etaHTML(d.arriveAt, true, d.caducado, d.enMarcha)}</div>`;
        }

        function renderDepartures(departures, isSilent) {
            hideError();
            setLoading(null);
            const container = document.getElementById('results');

            if (!departures || departures.length === 0) {
                // El NAP puede decir por qué: próximo servicio otro día, u
                // horario caducado. Eso vale más que el genérico.
                const rutas = window.Nap?.rutasCuenca?.(currentStop);
                if (rutas) { container.innerHTML = fichaCuenca(rutas); return; }
                const aviso = departures && departures.aviso;
                const av = codigoAV(currentStop);
                if (av) {
                    container.innerHTML = cabeceraAV(av, false, 0) +
                        `<div class="empty-state">${esc(aviso || t('Sin llegadas previstas ahora mismo en esta parada.'))}</div>`;
                    return;
                }
                container.innerHTML = `<div class="empty-state"><div class="big">🌙</div>${esc(aviso || t('Sin llegadas previstas ahora mismo en esta parada.'))}</div>`;
                return;
            }

            // El operador solo se dice donde resuelve algo: en el bus de fuera
            // del área de TMB. En FGC o Renfe pondría «FGC» junto a un tren de FGC.
            // v245: el operador, en cada tarjeta, solo si hay MÁS DE UNO en
            // la parada. Donde solo manda uno —todo Madrid es «Consorcio
            // Regional de Transportes de Madrid»— repetirlo salida tras
            // salida no dice nada nuevo (ya está bajo el nombre de la
            // parada) y se comía la línea del destino. Donde paran varias
            // compañías, que es para lo que se puso, sigue saliendo.
            const opsAquí = new Set((departures || []).map(d => d.op).filter(Boolean));
            const diOperador = !!currentStop && opsAquí.size > 1 &&
                (currentStop.type === 'hbus' || currentStop.type === 'cbus' || currentStop.type === 'nap');
            // Sin listado inicial duplicado: directamente las tarjetas
            // expandibles de cada salida. v218: al abrir la parada manda
            // el próximo a llegar (primer futuro/inminente), no los «en
            // marxa» salidos hace 110/68/47 min tapando la ficha (foto
            // Passeig de Gràcia 11:34). Futuros/inminentes primero por
            // hora; los ya salidos quedan debajo, el más reciente
            // primero, accesibles con scroll y seleccionables igual.
            const ahora = Date.now();
            const yaSalio = d => !(d.arriveAt >= ahora - 30000);
            departures.sort((a, b) => {
                const sa = yaSalio(a), sb = yaSalio(b);
                if (sa !== sb) return sa ? 1 : -1;
                return sa ? b.arriveAt - a.arriveAt : a.arriveAt - b.arriveAt;
            });
            const codigo = codigoAV(currentStop);
            let herramientas = '';
            if (codigo) {
                const av = departures.filter(servicioAV);
                const solo = !!(av.length && panelAV?.stop === currentStop && panelAV.solo);
                panelAV = {stop:currentStop, lista:departures, solo};
                herramientas = cabeceraAV(codigo, solo, av.length);
                if (solo) departures = av;
            } else panelAV = null;
            const iProxima = departures.findIndex(d => !yaSalio(d));
            window._departures = departures; // referencia para los desplegables
            const linea = herramientas + (panelAV?.solo ? '' : timelineHTML(departures));
            const wSecs = walkSeconds();
            let html = '';
            departures.forEach((d, i) => {
                const isExpanded = activeRoute && activeRoute.key === d.itinKey;
                const tren = d.numeroTren ? esc(t('Tren {n}', { n: d.numeroTren })) : '';
                const mdSinLinea = esRotuloRegional(d.line)
                    && (['train', 'rsched'].includes(d.itin?.mode) || d.itin?.vehiculo === 'tren' || currentStop?.modoIcono === 'train');
                const distintivo = mdSinLinea ? 'MD' : d.line;
                const color = mdSinLinea ? 'var(--text-soft)' : d.color;
                const inicioEtiqueta = mdSinLinea ? t('Sin línea publicada') : d.line;
                const tight = wSecs && !d.enMarcha && d.arriveAt > Date.now() && (d.arriveAt - Date.now()) / 1000 < wSecs;
                html += `
                    <div class="bus-card ${isExpanded ? 'open' : ''}${i === iProxima ? ' proxima' : ''}"${i === iProxima ? ' data-proxima="1"' : ''} style="--line:${color}; --i:${i}">
                        <div class="bus-card-content ${d.av ? 'av-servicio' : ''} ${isSilent ? 'blink' : ''}" role="button" tabindex="0" aria-label="${esc(inicioEtiqueta)} ${tren ? tren + ' · ' : ''}${esc(t('hacia'))} ${esc(d.dest)}${i === iProxima ? ' · ' + esc(t('Siguiente')) : ''}" onclick="toggleItinerary(${i}, this.parentElement)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleItinerary(${i}, this.parentElement)}">
                            ${d.av ? resumenAV(d) : `<div class="bus-line${mdSinLinea ? ' sin-linea-publicada' : ''}"${mdSinLinea ? ` title="${esc(inicioEtiqueta)}"` : ''}
                                style="background:${color}${!mdSinLinea && d.textColor ? ';color:' + d.textColor : ''}">${esc(distintivo)}</div>
                            <div class="bus-info">
                                ${tren ? `<div class="bus-numero-tren">${tren}</div>` : ''}
                                <div class="bus-dest-label">${t('hacia')}${
                                    d.op && diOperador ? `<span class="bus-op" title="${esc(d.op)}">${esc(nombreOperador(d.op))}</span>` : ''}</div>
                                <div class="bus-dest">${esc(d.dest)}</div>
                                <!-- v216: sin d.next: cada salida ya es su tarjeta (v213) -->
                                ${d.occ ? `<div class="occ-badge ${d.occ.high ? 'occ-high' : ''}">${d.occ.icon || '👥'} ${esc(d.occ.label)}${barrasCoches(d.occ.coches)}</div>` : ''}
                                ${d.alert ? `<div class="occ-badge occ-high" title="${esc(d.alert)}">⚠️ ${esc(d.alert.length > 64 ? d.alert.slice(0, 63) + '…' : d.alert)}</div>` : ''}
                            </div>
                            <div class="bus-eta">${etaHTML(d.arriveAt, d.sched, d.caducado, d.enMarcha, d.obsoleto)}${tight ? '<span class="catch-warn" title="Justo de tiempo llegando andando">🏃</span>' : ''}</div>
`}
                            ${d.itin ? '<div class="bus-chevron">▼</div>' : ''}
                        </div>
                        <div class="bus-itinerary" style="display:${isExpanded ? 'block' : 'none'}" onclick="event.stopPropagation()">
                            ${isExpanded ? activeRouteHTML : ''}
                        </div>
                    </div>`;
            });
            // Aviso con salidas: horario caducado/futuro declarado delante
            // de sus líneas, nunca en vez de ellas.
            const avisoCon = departures.aviso
                ? `<div class="nap-aviso">🌙 ${esc(departures.aviso)}</div>` : '';
            container.innerHTML = avisoCon + linea + html;
            if (window.Timeline && typeof window.Timeline.monta === 'function') window.Timeline.monta(container);
            // Al abrir (no en refresco silencioso): foco visual en el
            // próximo. El panel vuelve arriba para que se vea bajo la
            // cabecera de la parada, sin robar el foco del teclado.
            if (!isSilent) {
                const enfocaProxima = () => {
                    const panel = container.closest && container.closest('.sheet-content');
                    if (panel) panel.scrollTop = 0;
                    const tarjeta = container.querySelector &&
                        container.querySelector('.bus-card.proxima');
                    if (tarjeta && tarjeta.scrollIntoView)
                        tarjeta.scrollIntoView({ block: 'nearest' });
                };
                if (typeof requestAnimationFrame === 'function')
                    requestAnimationFrame(enfocaProxima);
                else enfocaProxima();
            }
        }

        // --- AVISOS DE TMB: LO QUE HOY NO FUNCIONA ---
        // TMB publica, parada a parada y estación a estación, lo que está cortado:
        // paradas anuladas por obras, fiestas o manifestaciones (con su parada
        // alternativa en el propio texto), enlaces cerrados entre líneas, accesos
        // cerrados y ascensores o escaleras fuera de servicio. Sin esto, la app
        // mandaba a esperar a una parada anulada —el 11/09, por la fiesta de
        // Horta— y la «Alternativa» decía que ibas por la ruta más rápida.
        let avisosMem = null, avisosT = 0, avisosReq = null;
        const sinHtml = x => String(x || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        const VACIO = { paradas: new Map(), estaciones: new Map(), enlaces: [] };

        function tmbAvisos() {
            if (avisosMem && Date.now() - avisosT < 5 * 60000) return Promise.resolve(avisosMem);
            if (avisosReq) return avisosReq;
            const pide = u => fetch(u, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
            avisosReq = Promise.all([
                pide(`${RELAY}/tmb/v1/alerts/bus/channels/WEB`),
                pide(`${RELAY}/tmb/v1/alerts/metro/channels/WEB`)
            ]).then(([bus, metro]) => {
                const ahora = Date.now();
                const vigente = (a, b) => (!a || a <= ahora) && (!b || ahora <= b);
                const enTuIdioma = o => sinHtml(o && (lang === 'ca' ? o.textCa : lang === 'en' ? o.textEn : o.textEs)) || sinHtml(o && o.textEs);
                const paradas = new Map(), estaciones = new Map(), enlaces = [];
                for (const a of (((bus || {}).data || {}).alerts || [])) {
                    if (!vigente(a.begin, a.end)) continue;
                    const ch = a.channelInfoTO || {};
                    const txt = enTuIdioma(ch);
                    // la parada alternativa va escrita en el aviso: "Parada alternativa: 9122"
                    const alt = (sinHtml(ch.textEs).match(/alternativ\w*\s*:?\s*(\d{2,5})/i) || [])[1] || null;
                    const traslado = /trasllat|traslado/i.test(a.typeName || '');
                    for (const l of (a.linesAffected || [])) {
                        const linea = String(l.commercialLineId || l.lineId || '');
                        for (const w of (l.ways || [])) for (const st of (w.stops || [])) {
                            const code = String(st.stopId);
                            if (!paradas.has(code)) paradas.set(code, []);
                            paradas.get(code).push({ linea, sentido: w.wayName || '', causa: a.causeName || '',
                                texto: txt, hasta: a.end || null, alternativa: alt, traslado, parada: st.stopName || '' });
                        }
                    }
                }
                for (const a of (((metro || {}).data || {}).alerts || [])) {
                    const d = (a.disruption_dates || [])[0] || {};
                    if (!vigente(d.begin_date, d.end_date)) continue;
                    const pub = (a.publications || [])[0] || {};
                    const txt = enTuIdioma(pub);
                    const efecto = (a.effect || {}).code || (a.categories || {}).effect_code || '';
                    const lineas = new Set((a.entities || []).map(e => e.line_name).filter(Boolean));
                    (txt.match(/\bL\d+[NS]?\b/g) || []).forEach(x => lineas.add(x));
                    for (const e of (a.entities || [])) {
                        const code = String(e.station_code || '');
                        if (!code) continue;
                        if (!estaciones.has(code)) estaciones.set(code, []);
                        estaciones.get(code).push({
                            efecto, linea: e.line_name || '', estacion: e.station_name || '',
                            sentido: e.direction_name && e.direction_name !== 'ALL' ? e.direction_name : '',
                            acceso: e.entrance_name && e.entrance_name !== 'ALL' ? e.entrance_name : '',
                            texto: txt, hasta: d.end_date || null
                        });
                    }
                    if (efecto === 'NP4' || efecto === 'PP2') enlaces.push({
                        estaciones: new Set((a.entities || []).map(e => String(e.station_code))),
                        nombres: new Set((a.entities || []).map(e => e.station_name)),
                        lineas, texto: txt, hasta: d.end_date || null
                    });
                }
                avisosMem = { paradas, estaciones, enlaces };
                avisosT = Date.now();
                return avisosMem;
            }).catch(() => avisosMem || VACIO).finally(() => { avisosReq = null; });
            return avisosReq;
        }

        // Lo que ya tenemos descargado, sin esperar a la red (para filtrar al vuelo)
        const avisosYa = () => avisosMem || VACIO;
        const mismaLinea = (a, b) => String(a || '').toUpperCase() === String(b || '').toUpperCase();
        // Los códigos de AMB tienen seis cifras y los de TMB cuatro como mucho: sin
        // esa comprobación, la parada 1852 de TMB heredaría los avisos de la 001852
        // de AMB, que está en otro municipio.
        const avisosAmbDe = code => (/^\d{6}$/.test(String(code || '')) && avisosAmbYa().get(String(code))) || [];
        function paradaAnulada(code, linea) {
            const lista = avisosYa().paradas.get(String(code || ''));
            const tmb = lista && lista.find(a => !a.traslado && (!linea || mismaLinea(a.linea, linea)));
            if (tmb) return tmb;
            const amb = avisosAmbDe(code).find(a => a.anulada &&
                (!linea || !a.lineas.length || a.lineas.some(x => mismaLinea(x, linea))));
            return amb ? { linea: linea || amb.lineas.join(', '), texto: amb.texto, detalle: amb.detalle,
                hasta: null, alternativa: amb.alternativas[0] || null, traslado: false, parada: '' } : null;
        }
        function enlaceCerrado(code, nombre, l1, l2) {
            return avisosYa().enlaces.find(e => (e.estaciones.has(String(code || '')) || e.nombres.has(nombre)) &&
                (!e.lineas.size || (e.lineas.has(l1) && e.lineas.has(l2)))) || null;
        }
        // "hasta las 20:30" si es hoy; "hasta el 13/09" si es otro día
        function hastaCuando(ms) {
            if (!ms) return '';
            const f = new Date(ms);
            return f.toDateString() === new Date().toDateString()
                ? t('hasta las {t}', { t: fmtTime(ms) })
                : t('hasta el {d}', { d: f.toLocaleDateString(lang === 'en' ? 'en-GB' : lang === 'ca' ? 'ca-ES' : 'es-ES', { day: '2-digit', month: '2-digit' }) });
        }

        // Rutas que hoy no se pueden hacer: parada anulada o enlace de metro cerrado
        function rutaCortada(it) {
            const av = avisosYa();
            if (!av.paradas.size && !av.enlaces.length) return null;
            const tramos = it.legs.filter(l => l.transitLeg);
            for (const l of tramos) {
                if (l.mode !== 'BUS') continue;
                for (const p of [l.from, l.to]) {
                    const c = p && (p.stopCode || p.code);
                    const a = c && paradaAnulada(c, l.routeShortName);
                    if (a) return a;
                }
            }
            for (let i = 1; i < tramos.length; i++) {
                const a = tramos[i - 1], b = tramos[i];
                if (a.mode !== 'SUBWAY' || b.mode !== 'SUBWAY') continue;
                const e = enlaceCerrado((a.to || {}).stopCode, (a.to || {}).name, a.routeShortName, b.routeShortName);
                if (e) return e;
            }
            return null;
        }

        // Con la parada anulada, el horario miente: se quitan sus pases
        function quitaAnuladas(stop, salidas) {
            const code = String((stop || {}).code || '');
            const lista = avisosYa().paradas.get(code) || [];
            const fuera = new Set(lista.filter(a => !a.traslado).map(a => String(a.linea).toUpperCase()));
            avisosAmbDe(code).filter(a => a.anulada).forEach(a => a.lineas.forEach(l => fuera.add(String(l).toUpperCase())));
            if (!fuera.size) return salidas;
            return salidas.filter(d => !(d.sched && fuera.has(String(d.line).toUpperCase())));
        }

        // Qué hay en la parada (marquesina, poste, banderola): TMB lo publica parada
        // a parada. Esperar 15 min de pie no es lo mismo que sentado.
        const paradaInfoMemo = new Map();
        async function infoParadaTmb(code) {
            const k = String(code);
            if (paradaInfoMemo.has(k)) return paradaInfoMemo.get(k);
            const pr = fetch(`${RELAY}/tmb/v1/transit/parades/${k}`)
                .then(r => r.ok ? r.json() : null)
                .then(d => (((d || {}).features || [])[0] || {}).properties || null)
                .catch(() => null);
            paradaInfoMemo.set(k, pr);
            return pr;
        }
        // Lo mismo en la red metropolitana: AMB también lo publica, pero solo con
        // clave, así que va por el relé (un día de caché: una marquesina no se
        // quita cada mañana). Sin relé, simplemente no se dice nada.
        const paradaAmbMemo = new Map();
        async function infoParadaAmb(code) {
            if (!RELAY) return null;
            const k = String(code);
            if (paradaAmbMemo.has(k)) return paradaAmbMemo.get(k);
            const pr = fetch(`${RELAY}/amb/stops/${parseInt(k, 10)}`)
                .then(r => r.ok ? r.json() : null)
                .catch(() => null);
            paradaAmbMemo.set(k, pr);
            return pr;
        }
        async function pintaTipoParada(stop) {
            const el = document.getElementById('stopCodeLabel');
            if (!el || !stop || stop.type !== 'bus') return;
            const code = String(stop.code || '');
            const base = el.innerText;
            const info = code.length <= 4 ? await infoParadaTmb(code)
                : (/^\d{5,6}$/.test(code) ? await infoParadaAmb(code) : null);
            if (!info || currentStop !== stop || el.innerText !== base) return;
            const tipo = info.NOM_TIPUS_SIMPLE_PARADA || info.furniture;
            if (tipo) el.innerText += ` · ${tipo}`;
        }

        // Por dónde entrar sin escaleras (y si hoy el ascensor no funciona)
        async function pintaAcceso(stop) {
            const el = document.getElementById('stopAcceso');
            if (!el) return;
            el.style.display = 'none';
            el.textContent = '';
            if (!stop || stop.type !== 'metro') return;
            const [e] = await Promise.all([ensureAccesos(), tmbAvisos().catch(() => null)]);
            if (!e || !e.e || currentStop !== stop) return;
            const code = String(stop.id != null ? stop.id : stop.code);
            const ficha = e.e[code];
            if (!ficha) return;
            const acc = accesoAccesible(code);
            const averia = (avisosYa().estaciones.get(code) || []).find(a => a.efecto === 'PP8');
            if (acc && !averia) {
                // Por qué puerta entrar vale siempre; a cuántos metros está,
                // solo si estás cerca. Mirando una estación desde el otro lado
                // de Catalunya salía «accés Avinguda Masnou · 86.6 km», que
                // parece un dato roto aunque el número fuera correcto.
                const m = userPos ? metrosAPie(userPos.lat, userPos.lon, acc[1], acc[2]) : null;
                const d = m != null && m <= A_PIE_MAX ? ' · ' + fmtDist(m) : '';
                el.textContent = `♿ ${t('Ascensor: acceso {x}', { x: acc[0] })}${d}`;
            } else if (acc && averia) {
                el.textContent = `♿ ${t('Ascensor fuera de servicio')} (${acc[0]})`;
            } else if (!acc && sinEscaleras()) {
                el.textContent = `⚠️ ${t('Esta estación no tiene acceso sin escaleras')}`;
            } else return;
            el.style.display = 'block';
        }

        // El aviso dentro de la ficha: qué está anulado y a dónde ir en su lugar
        async function pintaAvisoParada(stop) {
            const caja = document.getElementById('stopAviso');
            if (!caja) return;
            caja.style.display = 'none';
            caja.innerHTML = '';
            if (!stop || (stop.type !== 'bus' && stop.type !== 'metro')) return;
            // El feed de AMB va por proxy y puede tardar (o no llegar nunca si están
            // caídos): la ficha no lo espera. Se pinta con lo que hay y se repinta
            // una sola vez, cuando el feed entra.
            if (stop.type === 'bus' && !(ambAlertsCache && ambAlertsCache.paradas)) {
                ambAlerts().then(() => { if (currentStop === stop) pintaAvisoParada(stop); }).catch(() => {});
            }
            const av = await tmbAvisos().catch(() => null);
            if (!av || currentStop !== stop) return;
            let filas = [];
            if (stop.type === 'bus') {
                const lista = (av.paradas.get(String(stop.code)) || []).filter(a => !a.traslado);
                const porTexto = new Map();   // un aviso por texto, con todas sus líneas juntas
                lista.forEach(a => {
                    const k = a.texto + '|' + (a.hasta || '');
                    if (!porTexto.has(k)) porTexto.set(k, { ...a, lineas: new Set() });
                    porTexto.get(k).lineas.add(a.linea);
                });
                filas = [...porTexto.values()].map(a => ({
                    titulo: `${[...a.lineas].join(', ')}: ${t('parada anulada')} ${hastaCuando(a.hasta)}`.trim(),
                    detalle: a.texto,
                    alts: a.alternativa ? [{ code: a.alternativa, txt: t('Ir a la {n}', { n: a.alternativa }) }] : []
                }));
                filas = filas.concat(await avisosAmbFilas(stop));
            } else {
                filas = (av.estaciones.get(String(stop.id != null ? stop.id : stop.code)) || []).map(a => ({
                    titulo: [a.acceso ? `${t('Acceso')} ${a.acceso}` : '', a.sentido ? t('andén {x}', { x: a.sentido }) : '']
                        .filter(Boolean).join(' · ') || a.linea,
                    detalle: a.texto + (a.hasta ? ' · ' + hastaCuando(a.hasta) : ''), alts: []
                }));
            }
            if (!filas.length || currentStop !== stop) return;
            caja.innerHTML = filas.slice(0, 3).map(f => `
                <div class="stop-aviso-fila">
                    <div><b>⚠️ ${esc(f.titulo)}</b><div class="stop-aviso-txt">${esc(f.detalle)}</div></div>
                    ${f.alts.map(a => `<button onclick="searchManual('${esc(a.code)}')">${esc(a.txt)}</button>`).join('')}
                    ${f.url ? `<a class="stop-aviso-plano" href="${esc(f.url)}" target="_blank" rel="noopener">${esc(t('Ver el plano'))}</a>` : ''}
                </div>`).join('');
            caja.style.display = 'block';
        }

        // Lo mismo para el bus metropolitano: el aviso de AMB dice qué paradas se
        // anulan y cuáles las sustituyen, así que la alternativa se ofrece con su
        // nombre y a cuántos metros está, empezando por la más cercana.
        async function avisosAmbFilas(stop) {
            const avisos = avisosAmbDe(stop.code);
            if (!avisos.length) return [];
            // El aviso escribe el código a seis cifras aunque la parada sea de TMB
            // («009122» es la 9122): se busca en las dos redes y se guarda el código
            // con el que la app sabe abrirla.
            const [amb, tmb] = await Promise.all([ensureAmbStops().catch(() => []), getTmbBusStops().catch(() => [])]);
            const ficha = c => {
                const a = amb.find(x => String(x[0]) === String(c));
                if (a) return { code: a[0], nombre: a[1], lat: a[2], lon: a[3] };
                const corto = String(parseInt(c, 10));
                const b = tmb.find(x => String(x[0]) === corto);
                return b ? { code: b[0], nombre: b[1], lat: b[2], lon: b[3] } : { code: c, nombre: c };
            };
            return avisos.map(a => ({
                titulo: `${a.lineas.join(', ')}${a.lineas.length ? ': ' : ''}${a.anulada ? t('parada anulada') : t('obras en la parada')}`,
                detalle: a.detalle || a.texto, url: a.url,
                alts: a.alternativas.map(c => {
                    const f = ficha(c);
                    f.d = f.lat != null && stop.lat != null ? getDistance(stop.lat, stop.lon, f.lat, f.lon) : null;
                    return f;
                }).sort((x, y) => (x.d == null ? 1e9 : x.d) - (y.d == null ? 1e9 : y.d)).slice(0, 2)
                    .map(x => ({ code: x.code, txt: t('Ir a {n}', { n: x.nombre + (x.d != null ? ' · ' + fmtDist(x.d) : '') }) }))
            }));
        }

        // --- 10. LLEGADAS POR MODO ---
        // iTransit da de cada línea los DOS próximos buses, el identificador del
        // vehículo y el estado de su rampa; iBus solo daba el primero y sin nada
        // más, así que "Siguiente" salía siempre vacío
        async function liveBusArrivals(stop) {
            try {
                const res = await fetch(`${RELAY}/tmb/v1/itransit/bus/parades/${stop.code}`, { cache: 'no-store' });
                if (res.ok) {
                    const frescura = window.FrescuraRele(res);
                    const data = await res.json();
                    const parada = ((data.parades || [])[0]) || {};
                    const out = [];
                    (parada.linies_trajectes || []).forEach(l => {
                        const buses = (l.propers_busos || []).filter(b => b.temps_arribada).slice(0, 2);
                        if (!buses.length) return;
                        const rampa = ((buses[0].info_bus || {}).accessibilitat || {}).estat_rampa || '';
                        out.push({
                            line: l.nom_linia, color: busColor(l.nom_linia), dest: l.desti_trajecte,
                            mins: Math.max(0, Math.round((buses[0].temps_arribada - Date.now()) / 60000)),
                            arriveAt: buses[0].temps_arribada,
                            next: buses[1] ? t('Siguiente: {t} · en {m} min', { t: fmtTime(buses[1].temps_arribada), m: Math.max(0, Math.round((buses[1].temps_arribada - Date.now()) / 60000)) }) : null,
                            occ: null, idBus: buses[0].id_bus, obsoleto: frescura.obsoleto,
                            alert: (rampa && rampa !== 'SENSE_INCIDENCIA' && sinEscaleras()) ? t('rampa con incidencia') : undefined,
                            itinKey: `bus:${l.codi_linia}${l.id_sentit}`,
                            itin: { mode: 'bus', routeId: `${l.codi_linia}${l.id_sentit}`, stopCode: stop.code, idBus: buses[0].id_bus,
                                claveMapa: /^[1-9]\d{1,6}$/.test(String(buses[0].id_bus).trim())
                                    ? `e:B${l.nom_linia}:${l.id_sentit || l.desti_trajecte || ''}:${String(buses[0].id_bus).trim()}` : null }
                        });
                    });
                    if (out.length) return out;
                }
            } catch { /* si iTransit falla, iBus */ }
            const res = await fetch(`${RELAY}/tmb/v1/ibus/stops/${stop.code}`, { cache: 'no-store' });
            if (!res.ok) throw new Error(t('Parada de bus no encontrada en TMB.'));
            const frescura = window.FrescuraRele(res);
            const data = await res.json();
            // «t-in-s» es relativo a cuando nació el dato, no a cuando
            // nos lo sirven de una caché: se fecha desde frescura.desde.
            return (data.data.ibus || []).map(b => ({
                line: b.line, color: busColor(b.line), dest: b.destination,
                mins: Math.max(0, Math.round((frescura.desde + (b['t-in-s'] || b['t-in-min'] * 60) * 1000 - Date.now()) / 60000)),
                arriveAt: frescura.desde + (b['t-in-s'] || b['t-in-min'] * 60) * 1000,
                next: null, occ: null, obsoleto: frescura.obsoleto,
                itinKey: `bus:${b.routeId}`, itin: { mode: 'bus', routeId: b.routeId, stopCode: stop.code }
            }));
        }

        // La red de bus de AMB (metropolitanos B, L, M, SB… y el NitBus) no está
        // ni en iBus ni en la lista de paradas de TMB: otro operador y códigos de
        // seis cifras. Sus horarios se compilan aparte (scripts/build_ambbus.py)
        // y van troceados por zonas: la app baja solo la del sitio que miras.
        let ambStopsMem = null, ambStopsReq = null, ambLinesReq = null;
        const ambShardReq = new Map();

        function ensureAmbStops() {
            if (ambStopsMem && ambStopsMem.length) return Promise.resolve(ambStopsMem);
            const KEY = 'busbcn_ambstops_v1';
            if (!ambStopsReq) {
                let cached = null;
                try { cached = JSON.parse(localStorage.getItem(KEY)); } catch {}
                if (cached && Date.now() - cached.t < 7 * 864e5) {
                    ambStopsMem = cached.s;
                    return Promise.resolve(ambStopsMem);
                }
                ambStopsReq = fetch('./amb-bus/stops.json')
                    .then(r => r.ok ? r.json() : null)
                    .then(d => {
                        if (!d || !d.s) { ambStopsReq = null; return (ambStopsMem = cached ? cached.s : []); }
                        ambStopsMem = d.s;
                        try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), s: ambStopsMem })); } catch {}
                        return ambStopsMem;
                    })
                    .catch(() => { ambStopsReq = null; return (ambStopsMem = cached ? cached.s : []); });
            }
            return ambStopsReq;
        }

        function ambShard(name) {
            if (!ambShardReq.has(name)) {
                ambShardReq.set(name, fetch(`./amb-bus/${name}.json`)
                    .then(r => r.ok ? r.json() : null)
                    .catch(() => null));
            }
            return ambShardReq.get(name);
        }

        function ensureAmbLines() {
            ambLinesReq = ambLinesReq || fetch('./amb-bus/lines.json')
                .then(r => r.ok ? r.json() : null)
                .then(d => { if (!d) ambLinesReq = null; return d; })
                .catch(() => { ambLinesReq = null; return null; });
            return ambLinesReq;
        }

        // La parada AMB que corresponde a esta: por cercanía, no por número, que
        // hay códigos repetidos entre redes que apuntan a sitios distintos
        async function ambStopFor(stop) {
            const all = await ensureAmbStops();
            if (!all.length) return null;
            const code = String(stop.code || '');
            let { lat, lon } = stop;
            if (lat == null && code) {
                const tmb = (await getTmbBusStops()).find(([c]) => String(c) === code);
                if (tmb) { lat = tmb[2]; lon = tmb[3]; }
                else {
                    // código que TMB no conoce: será de la propia red de AMB
                    const exact = all.find(x => parseInt(x[0], 10) === parseInt(code, 10));
                    if (exact) return exact;
                }
            }
            if (lat == null) return null;
            let best = null;
            for (const x of all) {
                if (Math.abs(x[2] - lat) > .0008 || Math.abs(x[3] - lon) > .0011) continue;
                const dist = getDistance(lat, lon, x[2], x[3]);
                if (dist <= 60 && (!best || dist < best.dist)) best = { dist, x };
            }
            return best && best.x;
        }

        // El bus del RESTO de Catalunya: 197 operadores y 30.599 paradas que no
        // están ni en TMB ni en AMB —Alsina Graells, Teisa, Empresa Plana, HIFE,
        // Marfina, Osona Bus, BusManresa, los urbanos de medio país y las líneas
        // de pueblo que no salen en ningún otro sitio—. Vienen del fichero
        // completo que la Generalitat publica en el Punto de Acceso Nacional del
        // Ministerio; se compilan en scripts/build_catgtfs.py y van troceadas por
        // zonas: la app baja el trozo del sitio que miras, no los 15 MB.
        let catStopsMem = null, catStopsReq = null, catLinesReq = null, catPorCodigo = null;
        const catShardReq = new Map();

        function ensureCatStops() {
            if (catStopsMem) return Promise.resolve(catStopsMem);
            if (!catStopsReq) {
                const KEY = 'busbcn_catstops_v1';
                catStopsReq = (async () => {
                    let cached = null;
                    // 2,6 MB: esto no cabe en localStorage, va a IndexedDB
                    try { cached = await window.DB.getJSON(KEY); } catch {}
                    if (cached && Date.now() - cached.t < 7 * 864e5) return (catStopsMem = cached.s);
                    try {
                        const r = await fetch('./cat-bus/stops.json');
                        if (!r.ok) throw new Error('sin fichero');
                        const d = await r.json();
                        catStopsMem = (d && d.s) || [];
                        window.DB.setJSON(KEY, { t: Date.now(), s: catStopsMem });
                        return catStopsMem;
                    } catch {
                        catStopsReq = null;                 // para reintentar luego
                        return (catStopsMem = cached ? cached.s : []);
                    }
                })();
            }
            return catStopsReq;
        }

        function catShard(name) {
            if (!catShardReq.has(name)) {
                catShardReq.set(name, fetch(`./cat-bus/${name}.json`)
                    .then(r => r.ok ? r.json() : null)
                    .catch(() => null));
            }
            return catShardReq.get(name);
        }

        function ensureCatLines() {
            catLinesReq = catLinesReq || fetch('./cat-bus/lines.json')
                .then(r => r.ok ? r.json() : null)
                .catch(() => null);
            return catLinesReq;
        }

        // Tres horas de horizonte y no dos: en un pueblo del Pallars pasan cuatro
        // buses al día y con dos horas la parada sale vacía casi siempre.
        async function catArrivals(stop, horizon = 180) {
            const all = await ensureCatStops();
            if (!all.length) return [];
            if (!catPorCodigo) catPorCodigo = new Map(all.map(x => [x[0], x]));
            let st = stop.code ? catPorCodigo.get(String(stop.code)) : null;
            if (!st && stop.lat != null) {
                let best = null;
                for (const x of all) {
                    if (Math.abs(x[2] - stop.lat) > .0008 || Math.abs(x[3] - stop.lon) > .0011) continue;
                    const dist = getDistance(stop.lat, stop.lon, x[2], x[3]);
                    if (dist <= 70 && (!best || dist < best.dist)) best = { dist, x };
                }
                st = best && best.x;
            }
            if (!st) return [];
            const data = await catShard(st[4]);
            const groups = data && data.stops && data.stops[st[0]];
            if (!groups) return [];
            let deps = shardDepartures(data, groups, horizon, 'cat');
            if (!deps.length && horizon < 480) {
                deps = shardDepartures(data, groups, 480, 'cat');
            }
            // Si el trozo aún no trae el operador en line[4], probamos con catBusData si ya está cargado
            const opMap = (typeof catBusData !== 'undefined' && catBusData && Array.isArray(catBusData.lines))
                ? new Map(catBusData.lines.filter(l => l && l[0] && l[2]).map(l => [String(l[0]).toUpperCase(), l[2]]))
                : null;
            return deps.map(d => ({
                ...d,
                op: d.op || (opMap && opMap.get(String(d.line || '').toUpperCase())) || '',
                itin: { ...d.itin, code: st[0] }
            }));
        }

        // Próximas salidas de una parada a partir de un horario troceado (AMB o
        // TMB: los dos datasets tienen el mismo formato). Dos horas por delante,
        // que más allá es ruido en una parada urbana.
        function shardDepartures(data, groups, horizon, mode) {
            const now = new Date();
            const nowMin = now.getHours() * 60 + now.getMinutes();
            const key = dt => dt.getFullYear() + String(dt.getMonth() + 1).padStart(2, '0') + String(dt.getDate()).padStart(2, '0');
            const today = new Date(now); today.setHours(0, 0, 0, 0);
            const yesterday = new Date(today.getTime() - 864e5);
            // el día de servicio de ayer sigue vivo de madrugada (horas 24-31)
            const days = [
                { start: today, off: 0, active: new Set(data.dates[key(today)] || []) },
                { start: yesterday, off: 1440, active: new Set(data.dates[key(yesterday)] || []) }
            ];
            const fechas = Object.keys(data.dates || {}).sort();
            if (fechas.length && fechas[fechas.length - 1] < key(today)) {
                avisaHorarioCaducado(mode, fechas[fechas.length - 1]);
            }

            const found = [];
            groups.forEach(([li, hi, svc, mins]) => {
                days.forEach(day => {
                    if (!day.active.has(svc)) return;
                    const next = mins.filter(m => m - day.off >= nowMin && m - day.off <= nowMin + horizon).slice(0, 2);
                    if (!next.length) return;
                    const line = data.lines[li];
                    found.push({
                        line: line[0], color: '#' + line[2], textColor: '#' + line[3],
                        op: line[4] || '',
                        dest: data.heads[hi] || '',
                        mins: Math.max(0, next[0] - day.off - nowMin),
                        arriveAt: day.start.getTime() + next[0] * 60000, sched: true,
                        next: next[1] ? t('Siguiente: {t}', { t: fmtSchedMin(next[1]) }) : null,
                        occ: null,
                        itinKey: `${mode}:${line[0]}:${hi}:${next[0]}`,
                        itin: { mode, line: line[0], head: data.heads[hi] || '' }
                    });
                });
            });
            // una sola entrada por línea y destino: la que sale antes
            const best = new Map();
            found.sort((a, b) => a.arriveAt - b.arriveAt).forEach(d => {
                const k = d.line + '|' + d.dest;
                if (!best.has(k)) best.set(k, d);
            });
            return [...best.values()];
        }

        // TMB publica su GTFS completo (scripts/build_tmb.py lo compila a
        // tmb-sched/). Sirve de red de seguridad: bajo tierra sin cobertura, con
        // iBus/iMetro caídos o en la L9 y la L10, que no dan tiempo real.
        let tmbStopsMem = null, tmbStopsReq = null, tmbLinesReq = null, tmbStopsVer = null;
        const tmbShardReq = new Map(), tmbPrefetched = new Set();

        // La lista de paradas dice en qué fichero está el horario de cada una, y
        // ese reparto cambia en cada compilación: con la lista guardada de la
        // semana anterior, la parada se buscaba en el fichero equivocado y no
        // salía su horario. Por eso se guarda con su versión y, si un fichero de
        // horario es de otra compilación, la lista se vuelve a pedir.
        function ensureTmbStops(forzar = false) {
            if (tmbStopsMem && tmbStopsMem.length && !forzar) return Promise.resolve(tmbStopsMem);
            const KEY = 'busbcn_tmbsched_v1';
            if (!tmbStopsReq || forzar) {
                let cached = null;
                if (!forzar) { try { cached = JSON.parse(localStorage.getItem(KEY)); } catch {} }
                if (cached && cached.v && Date.now() - cached.t < 7 * 864e5) {
                    tmbStopsMem = cached.s;
                    tmbStopsVer = cached.v;
                    return Promise.resolve(tmbStopsMem);
                }
                tmbStopsReq = fetch('./tmb-sched/stops.json', forzar ? { cache: 'reload' } : undefined)
                    .then(r => r.ok ? r.json() : null)
                    .then(d => {
                        if (!d || !d.s) { tmbStopsReq = null; return (tmbStopsMem = tmbStopsMem || (cached ? cached.s : [])); }
                        tmbStopsMem = d.s;
                        tmbStopsVer = (d && d.v) || null;
                        try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), v: tmbStopsVer, s: tmbStopsMem })); } catch {}
                        return tmbStopsMem;
                    })
                    .catch(() => { tmbStopsReq = null; return (tmbStopsMem = tmbStopsMem || (cached ? cached.s : [])); });
            }
            return tmbStopsReq;
        }

        function tmbShard(name) {
            if (!tmbShardReq.has(name)) {
                tmbShardReq.set(name, fetch(`./tmb-sched/${name}.json`)
                    .then(r => r.ok ? r.json() : null)
                    .then(d => {
                        // horario de otra compilación que la lista: se renueva la lista
                        if (d && d.v && tmbStopsVer && d.v !== tmbStopsVer) ensureTmbStops(true).catch(() => {});
                        return d;
                    })
                    .catch(() => null));
            }
            return tmbShardReq.get(name);
        }

        // La clave del metro lleva "m" delante: metro y bus numeran por separado
        // y sus códigos chocan (el 523 es Sagrada Família y una parada de bus)
        const tmbKeyFor = stop => stop.type === 'metro' ? 'm' + (stop.id != null ? stop.id : stop.code)
                                                        : String(stop.code || '');

        async function tmbStopFor(stop) {
            const all = await ensureTmbStops();
            if (!all.length) return null;
            const clave = tmbKeyFor(stop);
            const exacta = all.find(x => x[0] === clave);
            if (exacta) return exacta;
            if (stop.lat == null) return null;
            let best = null;                       // sin código: por cercanía
            for (const x of all) {
                if (Math.abs(x[2] - stop.lat) > .0008 || Math.abs(x[3] - stop.lon) > .0011) continue;
                if (stop.type === 'metro' !== x[0].startsWith('m')) continue;
                const dist = getDistance(stop.lat, stop.lon, x[2], x[3]);
                if (dist <= 80 && (!best || dist < best.dist)) best = { dist, x };
            }
            return best && best.x;
        }

        async function tmbSchedArrivals(stop, horizon = 120) {
            // Enlace con varios códigos: el horario de CADA andén, cada
            // salida con el suyo. «m220,320» no existía en la lista y la
            // cercanía elegía un andén cualquiera de la estación.
            const ids = stop.type === 'metro' && String(stop.id || '').includes(',')
                ? String(stop.id).split(',').map(s => s.trim()).filter(Boolean) : null;
            if (ids && ids.length > 1) {
                const tandas = await Promise.all(ids.map(id =>
                    tmbSchedArrivals({ ...stop, id }, horizon).catch(() => [])));
                const vistas = new Set();
                return tandas.flat().filter(d => {
                    const k = d.line + '|' + d.dest + '|' + d.arriveAt + '|' + (d.itin && d.itin.code);
                    return !vistas.has(k) && vistas.add(k);
                }).sort((a, b) => a.arriveAt - b.arriveAt);
            }
            const st = await tmbStopFor(stop);
            if (!st) return [];
            const data = await tmbShard(st[4]);
            const groups = data && data.stops && data.stops[st[0]];
            if (!groups) return [];
            return shardDepartures(data, groups, horizon, 'tmbs')
                .map(d => ({ ...d, itin: { ...d.itin, code: st[0], stopName: stop.name,
                    vehiculo: String(st[0]).startsWith('m') ? 'metro' : null } }));
        }

        // Deja el horario de la zona guardado para cuando no haya cobertura: el
        // service worker lo cachea, así que bajo tierra ya está descargado
        function prefetchTmbSched(stop) {
            if (!navigator.onLine) return;
            setTimeout(async () => {
                try {
                    const st = await tmbStopFor(stop);
                    if (st && !tmbPrefetched.has(st[4])) { tmbPrefetched.add(st[4]); await tmbShard(st[4]); }
                } catch { /* si no se puede, no pasa nada */ }
            }, 2500);
        }

        // --- AMB EN TIEMPO REAL (GTFS-RT) ---------------------------------------
        // AMB publica los tiempos de paso reales en protobuf (GTFS-RT). Son dos
        // ficheros públicos, sin clave; la clave de su API REST solo da metadatos
        // (líneas y paradas) y limita a las pocas peticiones, así que esa se usa
        // al compilar, no desde el móvil.
        const AMB_RT = {
            trips: 'https://www.ambmobilitat.cat/transit/trips-updates/trips.bin',
            alerts: 'https://www.ambmobilitat.cat/transit/alerts/alerts.bin'
        };

        // Lector de protobuf al mínimo: solo lo que necesita GTFS-RT. Traer una
        // librería del CDN por esto son 200 KB y una dependencia que se puede caer.
        function pbRead(buf) {
            const out = [];
            let i = 0;
            const varint = () => {
                let r = 0, s = 0, b;
                do { b = buf[i++]; r += (b & 0x7f) * Math.pow(2, s); s += 7; } while (b & 0x80 && i < buf.length);
                return r;
            };
            while (i < buf.length) {
                const key = varint(), f = key >>> 3, w = key & 7;
                if (w === 0) out.push([f, varint()]);
                else if (w === 2) { const n = varint(); out.push([f, buf.subarray(i, i + n)]); i += n; }
                else if (w === 5) { out.push([f, null]); i += 4; }
                else if (w === 1) { out.push([f, null]); i += 8; }
                else break;
            }
            return out;
        }
        const pbTxt = v => new TextDecoder().decode(v);
        const pbOne = (fields, num) => { const x = fields.find(([f]) => f === num); return x && x[1]; };

        // Los .bin tampoco llevan CORS. Primero el relé propio (si está configurado)
        // y la petición directa; si no, los proxies públicos en carrera —de uno en
        // uno, con dos caídos por timeout, eran 18 s colgados por panel—. Si todo
        // falla, cortacircuitos: cinco minutos sin volver a intentarlo.
        let binFailUntil = 0;
        async function fetchBinProxied(url) {
            if (Date.now() < binFailUntil) return null;
            const uno = async wrap => {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 6000);
                try {
                    const res = await fetch(wrap(url), { signal: ctrl.signal });
                    if (!res.ok) throw new Error(res.status);
                    const buf = new Uint8Array(await res.arrayBuffer());
                    // un proxy caído devuelve "error code: 522" con un 200 encima
                    if (buf.length <= 512) throw new Error('vacío');
                    buf.frescura = window.FrescuraRele(res);
                    return buf;
                } finally { clearTimeout(timer); }
            };
            const tandas = [
                [u => u, ...PROXIES.filter(p => p.relay).map(p => p.wrap)],
                PROXIES.filter(p => !p.relay).map(p => p.wrap)
            ];
            for (const tanda of tandas) {
                if (!tanda.length) continue;
                try { return await Promise.any(tanda.map(uno)); } catch { /* siguiente tanda */ }
            }
            binFailUntil = Date.now() + 5 * 60000;
            return null;
        }

        let ambRoutesReq = null;
        function ensureAmbRoutes() {
            ambRoutesReq = ambRoutesReq || fetch('./amb-bus/routes.json')
                .then(r => r.ok ? r.json() : null).then(d => (d && d.r) || {}).catch(() => ({}));
            return ambRoutesReq;
        }

        let ambRtCache = null;   // { t, idx: Map(codiParada -> [{line, at}]) }
        let ambRtInflight = null;
        function ambRt() {
            if (ambRtCache && Date.now() - ambRtCache.t < 30000) return Promise.resolve(ambRtCache.idx);
            return ambRtInflight || (ambRtInflight = ambRtFetch().finally(() => { ambRtInflight = null; }));
        }
        async function ambRtFetch() {
            {
                const [buf, rutas] = await Promise.all([fetchBinProxied(AMB_RT.trips), ensureAmbRoutes()]);
                const idx = new Map();
                if (buf) {
                    for (const [f, v] of pbRead(buf)) {
                        if (f !== 2) continue;                       // FeedEntity
                        const tu = pbOne(pbRead(v), 3);              // TripUpdate
                        if (!tu) continue;
                        const campos = pbRead(tu);
                        let ruta = null;
                        const td = pbOne(campos, 1);                 // TripDescriptor
                        if (td) {
                            const t2 = pbRead(td);
                            const rid = pbOne(t2, 5), tid = pbOne(t2, 1);
                            // el trip_id empieza por el route_id ("142.20.1.3.39")
                            ruta = rid ? pbTxt(rid) : (tid ? pbTxt(tid).split('.')[0] : null);
                        }
                        const linea = ruta ? (rutas[ruta] || null) : null;
                        if (!linea) continue;
                        for (const [cf, cv] of campos) {
                            if (cf !== 2) continue;                  // StopTimeUpdate
                            const stu = pbRead(cv);
                            const sid = pbOne(stu, 4);
                            const ev = pbOne(stu, 2) || pbOne(stu, 3); // arrival | departure
                            if (!sid || !ev) continue;
                            const secs = pbOne(pbRead(ev), 2);
                            if (!secs) continue;
                            const codi = pbTxt(sid);
                            (idx.get(codi) || idx.set(codi, []).get(codi)).push({ line: linea, at: secs * 1000 });
                        }
                    }
                }
                // Fechada cuando nació el feed, no al recibirlo: una copia
                // stale de hace 2 min no pasa el filtro de «<60 s» de abajo
                // y la parada degrada a horario, en vez de rejuvenecerse
                // en cada refresco.
                ambRtCache = { t: (buf && buf.frescura) ? buf.frescura.desde : Date.now(),
                               obsoleto: !!(buf && buf.frescura && buf.frescura.obsoleto), idx };
                return idx;
            }
        }

        // Alteraciones del servicio (obras, desvíos, líneas cortadas). El aviso de
        // AMB no dice solo qué líneas afecta: trae las paradas anuladas (stop_id en
        // el informed_entity) y, en el texto oficial, el código de las alternativas
        // («Parades alternatives: - 108738 Atlàntida»). Con eso el bus metropolitano
        // recibe el mismo trato que TMB: no se manda a nadie a una parada donde hoy
        // no para el bus, y se ofrece la alternativa más cercana.
        let ambAlertsCache = null, ambAlertsInflight = null;
        function ambAlerts() {
            if (ambAlertsCache && Date.now() - ambAlertsCache.t < 300000) return Promise.resolve(ambAlertsCache.idx);
            return ambAlertsInflight || (ambAlertsInflight = ambAlertsFetch().finally(() => { ambAlertsInflight = null; }));
        }
        const avisosAmbYa = () => (ambAlertsCache && ambAlertsCache.paradas) || new Map();
        // El texto del feed viene con etiquetas y entidades HTML («d&rsquo;obres»)
        const deHtml = s => { const c = document.createElement('textarea'); c.innerHTML = String(s || ''); return sinHtml(c.value); };
        // «…tal y como se indica en el plano siguiente:» sobra: el plano es una
        // imagen que aquí no se ve, y para eso está el enlace al aviso oficial
        const sinColetilla = s => String(s || '').replace(/\s*tal\s+(i\s+com|y\s+como)\s+s[e']?\s*indica[\s\S]*$/i, '').trim();
        function alternativasDe(txt, propias) {
            const m = /alternativ\w*/i.exec(txt || '');
            if (!m) return [];
            const fuera = new Set((propias || []).map(String));
            return [...new Set(txt.slice(m.index, m.index + 400).match(/\b\d{6}\b/g) || [])]
                .filter(c => !fuera.has(c)).slice(0, 4);
        }

        // El feed público solo trae catalán. La clave privada de AMB (en el relé,
        // nunca aquí) devuelve el mismo aviso traducido, indexado por el id que ya
        // trae el feed: si el relé no contesta, se sigue con el texto en catalán.
        let ambTextosMem = null;
        function ambTextosRele() {
            if (!RELAY || lang === 'ca') return Promise.resolve(null);
            if (ambTextosMem && ambTextosMem.lang === lang && Date.now() - ambTextosMem.t < 1800000) {
                return Promise.resolve(ambTextosMem.m);
            }
            const pide = fetch(`${RELAY}/amb/disruptions?lang=${lang}`)
                .then(r => r.ok ? r.json() : null)
                .then(l => {
                    if (!Array.isArray(l) || !l.length) return null;
                    const m = new Map(l.map(x => [String(x.id), x]));
                    ambTextosMem = { lang, t: Date.now(), m };
                    return m;
                }).catch(() => null);
            return Promise.race([pide, new Promise(r => setTimeout(() => r(null), 2500))]);
        }

        async function ambAlertsFetch() {
            const [buf, rutas, textos] = await Promise.all([
                fetchBinProxied(AMB_RT.alerts), ensureAmbRoutes(), ambTextosRele()
            ]);
            const idx = new Map();       // línea -> texto
            const paradas = new Map();   // código de parada -> avisos que la tocan
            const ahora = Date.now() / 1000;
            const traduce = v => {
                if (!v) return '';
                const trs = pbRead(v).filter(([f]) => f === 1).map(([, tv]) => pbRead(tv));
                const pick = trs.find(tr => { const l = pbOne(tr, 2); return l && pbTxt(l).slice(0, 2) === lang; }) || trs[0];
                const txt = pick && pbOne(pick, 1);
                return txt ? pbTxt(txt) : '';
            };
            if (buf) {
                for (const [f, v] of pbRead(buf)) {
                    if (f !== 2) continue;
                    const ent = pbRead(v);
                    const al = pbOne(ent, 5);                        // Alert
                    if (!al) continue;
                    const campos = pbRead(al);
                    // fuera las que aún no han empezado o ya han pasado
                    const periodos = campos.filter(([cf]) => cf === 1).map(([, pv]) => pbRead(pv));
                    if (periodos.length && !periodos.some(p => {
                        const ini = pbOne(p, 1), fin = pbOne(p, 2);
                        return (!ini || ini <= ahora) && (!fin || fin >= ahora);
                    })) continue;
                    const id = pbOne(ent, 1) ? pbTxt(pbOne(ent, 1)) : '';
                    const trad = textos && textos.get(id);
                    const texto = deHtml((trad && trad.t) || traduce(pbOne(campos, 10)) || traduce(pbOne(campos, 11)));
                    if (!texto) continue;
                    const detalle = deHtml((trad && trad.d) || traduce(pbOne(campos, 11)));
                    const lineas = new Set(), suyas = [];
                    campos.filter(([cf]) => cf === 5).forEach(([, sv]) => {      // EntitySelector
                        const sel = pbRead(sv);
                        const rid = pbOne(sel, 2), sid = pbOne(sel, 5);
                        const linea = rid && rutas[pbTxt(rid)];
                        if (linea) { lineas.add(linea); if (!idx.has(linea)) idx.set(linea, texto); }
                        if (sid) suyas.push(pbTxt(sid));
                    });
                    if (!suyas.length) continue;
                    // «l'anul·lació provisional de les parades afectades»: el desvío
                    // deja la parada sin servicio. Si el aviso no lo dice, no se
                    // quita nada: solo se avisa de que ahí hay obras.
                    const anulada = /anul[·.]?l|anulad|suprim/i.test(texto + ' ' + detalle);
                    const alternativas = alternativasDe(detalle, suyas);
                    const url = deHtml(traduce(pbOne(campos, 8)));
                    const aviso = {
                        id, texto, detalle: sinColetilla(detalle), lineas: [...lineas], alternativas, anulada,
                        url: /^https?:\/\//i.test(url) ? url : null
                    };
                    suyas.forEach(c => (paradas.get(c) || paradas.set(c, []).get(c)).push(aviso));
                }
            }
            ambAlertsCache = { t: (buf && buf.frescura) ? buf.frescura.desde : Date.now(), idx, paradas };
            return idx;
        }

        // Tiempo real de la API de AMB por el relé: el mismo dato que su app oficial,
        // con destino y segundos hasta la llegada. null = sin relé o sin respuesta.
        const ambVivoCache = new Map();
        async function ambLiveStop(code) {
            if (!RELAY) return null;
            const hit = ambVivoCache.get(code);
            if (hit && Date.now() - hit.t < 15000) return hit.v;
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 3500);
            try {
                const r = await fetch(`${RELAY}/amb/stops/${encodeURIComponent(code)}/realtimes`, { signal: ctrl.signal });
                if (!r.ok) return null;
                const frescura = window.FrescuraRele(r);
                const d = await r.json();
                const v = (d.times || []).map(x => ({
                    line: x.lineCode, dest: x.destination,
                    // arrivalTime relativo se fecha desde que nació el dato
                    at: x.time || (frescura.desde + (x.arrivalTime || 0) * 1000)
                }));
                v.obsoleto = frescura.obsoleto;
                v.frescura = frescura;   // estimados fecha el dato con esto
                ambVivoCache.set(code, { t: frescura.desde, v });
                return v;
            } catch { return null; } finally { clearTimeout(timer); }
        }

        // Con el directo de AMB cada tarjeta sale del tiempo real; el horario solo
        // aporta color y recorrido. Las líneas sin directo conservan su horario.
        // No se deduce retraso: la API da la hora prevista, no a qué expedición
        // del horario corresponde, y en una línea cada 8 min «+3 tarde» sería inventar.
        function ambFusionVivo(deps, vivo, data, code) {
            const now = Date.now();
            const grupos = new Map();
            vivo.filter(x => x.line && x.at > now - 60000).sort((a, b) => a.at - b.at).forEach(x => {
                const k = x.line + '|' + x.dest;
                (grupos.get(k) || grupos.set(k, []).get(k)).push(x);
            });
            const conVivo = new Set([...grupos.values()].map(g => g[0].line));
            const out = deps.filter(d => !conVivo.has(d.line));
            grupos.forEach(items => {
                const f = items[0];
                const prog = deps.find(d => d.line === f.line);
                const li = ((data && data.lines) || []).find(x => x[0] === f.line);
                out.push({
                    line: f.line,
                    color: prog ? prog.color : (li ? '#' + li[2] : '#FFAA00'),
                    textColor: prog ? prog.textColor : (li ? '#' + li[3] : '#343434'),
                    dest: f.dest,
                    mins: Math.max(0, Math.round((f.at - now) / 60000)), arriveAt: f.at, sched: false,
                    next: items[1] ? t('Siguiente: {m} min', { m: Math.max(1, Math.round((items[1].at - now) / 60000)) }) : null,
                    obsoleto: !!vivo.obsoleto,
                    occ: { icon: '📡', label: t(vivo.obsoleto ? 'Dato obsoleto' : 'En directo'), high: false },
                    itinKey: `amb:${f.line}:${f.dest}`,
                    itin: prog ? prog.itin : { mode: 'amb', line: f.line, head: f.dest, code }
                });
            });
            return out.sort((a, b) => a.arriveAt - b.arriveAt);
        }

        async function ambArrivals(stop, horizon = 120) {
            const st = await ambStopFor(stop);
            if (!st) return [];
            const data = await ambShard(st[4]);
            const groups = data && data.stops && data.stops[st[0]];
            let deps = groups ? shardDepartures(data, groups, horizon, 'amb')
                .map(d => ({ ...d, itin: { ...d.itin, code: st[0] } })) : [];

            // Nada de esto puede retrasar el horario, que ya está listo. El directo por
            // el relé suele tardar 200 ms y se le esperan 1,8 s; las alertas y el
            // GTFS-RT no se esperan nunca: se usa lo que haya en caché y se bajan por
            // detrás para el refresco de dentro de 20 s. (Esperarlos eran 5 s de
            // pantalla vacía cada vez que los proxies públicos estaban caídos.)
            const conPlazo = (p, ms) => Promise.race([p.catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);
            ambAlerts().catch(() => {});
            const alertas = ambAlertsCache ? ambAlertsCache.idx : null;
            // 1) La API de AMB por el relé: lo mejor, trae destino y segundos
            const vivo = RELAY ? await conPlazo(ambLiveStop(st[0]), 1800) : null;
            if (vivo) {
                if (vivo.length) deps = ambFusionVivo(deps, vivo, data, st[0]);
                if (alertas && alertas.size) deps.forEach(d => { const a = alertas.get(d.line); if (a) d.alert = a; });
                return deps;
            }
            // 2) Sin relé: el GTFS-RT (trips.bin), que da hora prevista por parada y
            // expedición pero no el destino, así que se casa con el horario por
            // línea y cercanía (la salida programada más próxima a la real)
            ambRt().catch(() => {});
            // un tiempo real de hace más de un minuto ya no dice dónde está el bus
            const rt = ambRtCache && Date.now() - ambRtCache.t < 60000 ? ambRtCache.idx : null;
            const enParada = rt && rt.get(st[0]);
            if (enParada && enParada.length) {
                const usados = new Set();
                deps.forEach(d => {
                    let mejor = null, mejorDif = Infinity;
                    enParada.forEach((x, i) => {
                        if (usados.has(i) || x.line !== d.line) return;
                        const dif = Math.abs(x.at - d.arriveAt);
                        if (dif < mejorDif) { mejor = i; mejorDif = dif; }
                    });
                    if (mejor === null || mejorDif > 25 * 60000) return;
                    usados.add(mejor);
                    const real = enParada[mejor].at;
                    d.arriveAt = real;
                    d.mins = Math.max(0, Math.round((real - Date.now()) / 60000));
                    d.sched = false;                                  // ya no es "horario"
                    d.obsoleto = !!ambRtCache.obsoleto;
                    // sin retraso deducido: casar por cercanía no dice qué expedición es
                    d.occ = d.obsoleto ? { icon: '📡', label: t('Dato obsoleto'), high: false }
                                       : { icon: '📡', label: t('En directo'), high: false };
                });
                deps.sort((a, b) => a.arriveAt - b.arriveAt);
            }
            if (alertas && alertas.size) {
                deps.forEach(d => { const a = alertas.get(d.line); if (a) d.alert = a; });
            }
            return deps;
        }

        // En una parada pueden convivir las dos redes: tiempo real de TMB para
        // sus líneas y horario de AMB para las metropolitanas y el NitBus. Los
        // códigos de TMB no pasan de cuatro cifras, así que con uno más largo ni
        // se pregunta a iBus.
        // v211 (foto 47 en Pau Claris-Aragó, 15:45): el bus parado
        // delante de Josep ya no salía en iTransit de su parada —solo
        // el siguiente, a 18:51 de cuenta atrás— y como había directo
        // de otras líneas, el horario compilado ni se consultaba: la
        // ficha escondía la llegada inminente. Y el B24 salía dos
        // veces (iTransit ya trae el namespace AMB y encima se sumaba
        // ambArrivals). Fusión: directo manda, pero si el horario dice
        // que un bus de esa línea llega ya (<=3 min o acaba de pasar)
        // y el directo solo trae uno lejano (>10 min), la tarjeta es
        // la inminente según horario y el directo queda como siguiente.
        // Sin duplicados por línea+destino y nada en el pasado.
        function fusionaBusVivoHorario(live, sched, amb, ahora) {
            const clave = d => String(d.line || '').toUpperCase() + '|' +
                String(d.dest || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
            const vigente = d => d && Number.isFinite(d.arriveAt) && d.arriveAt >= ahora - 90000;
            let out = (live || []).filter(vigente).map(d => ({ ...d }));
            for (const s of (sched || []).filter(vigente)) {
                const i = out.findIndex(d => String(d.line).toUpperCase() === String(s.line).toUpperCase());
                if (i < 0) { out.push({ ...s }); continue; }
                const directo = out[i];
                const inminente = s.arriveAt <= ahora + 3 * 60000;
                const lejano = directo.arriveAt > ahora + 10 * 60000;
                if (inminente && lejano) {
                    out[i] = {
                        ...s,
                        arriveAt: Math.max(s.arriveAt, ahora),
                        mins: Math.max(0, Math.round((Math.max(s.arriveAt, ahora) - ahora) / 60000)),
                        next: t('Siguiente: {t} · en {m} min', {
                            t: fmtTime(directo.arriveAt),
                            m: Math.max(0, Math.round((directo.arriveAt - ahora) / 60000))
                        })
                    };
                }
            }
            for (const a of (amb || []).filter(vigente)) {
                const i = out.findIndex(d => clave(d) === clave(a)
                    || String(d.line).toUpperCase() === String(a.line).toUpperCase());
                if (i < 0) { out.push({ ...a }); continue; }
                // mismo bus por dos fuentes: se queda la llegada antes,
                // pero una sola tarjeta (B24 dos veces en la foto)
                if (a.arriveAt < out[i].arriveAt - 2 * 60000) out[i] = { ...a };
            }
            return out.filter(vigente).sort((x, y) => x.arriveAt - y.arriveAt);
        }

        async function fetchBusArrivals(stop) {
            const tmbCode = String(stop.code || '').length <= 4;
            const [liveRes, ambRes] = await Promise.allSettled([
                tmbCode ? liveBusArrivals(stop) : Promise.resolve([]),
                ambArrivals(stop)
            ]);
            const live = liveRes.status === 'fulfilled' ? liveRes.value : [];
            let amb = ambRes.status === 'fulfilled' ? ambRes.value : [];
            // Horario compilado siempre que la parada sea TMB: es local
            // y barato, y v211 lo necesita para no esconder el bus que
            // está en la parada cuando iTransit ya solo trae el
            // siguiente lejano. La fusión decide qué manda por línea.
            let sched = [];
            if (tmbCode) {
                sched = await tmbSchedArrivals(stop).catch(() => []);
                if (!live.length && !sched.length && !amb.length) {
                    // ni en dos horas: al menos decimos cuándo vuelve a haber
                    sched = await tmbSchedArrivals(stop, 480).catch(() => []);
                    amb = await ambArrivals(stop, 480).catch(() => []);
                }
            }
            if (!live.length && !amb.length && !sched.length && liveRes.status === 'rejected') throw liveRes.reason;
            // si TMB ha anulado la parada, su horario ya no vale
            await Promise.race([tmbAvisos(), new Promise(r => setTimeout(r, 800))]);
            return quitaAnuladas(stop, fusionaBusVivoHorario(live, sched, amb, Date.now()));
        }

        async function fetchMetroArrivals(stop) {
            // Soporte para múltiples IDs (Catalunya L1, L3...)
            const ids = String(stop.id).split(',');
            let allData = [];
            
            try {
                const requests = ids.map(id => fetch(`${RELAY}/tmb/v1/imetro/estacions/${id}`, { cache: 'no-store' })
                    .then(async r => r.ok ? { vias: await r.json(), frescura: window.FrescuraRele(r) } : null));
                const results = await Promise.allSettled(requests);
                results.forEach((res, k) => {
                    if (res.status === 'fulfilled' && res.value && Array.isArray(res.value.vias)) {
                        // Cada andén conserva SU código: juntarlos y quedarse
                        // con «220,320» hacía que el recorrido no encontrara
                        // tu estación y cayese a la primera de la línea. Y cada
                        // vía conserva la frescura de SU respuesta del relé.
                        allData = allData.concat(res.value.vias.map(via => ({ ...via, _stationId: ids[k], _frescura: res.value.frescura })));
                    }
                });
            } catch {}
            
            let data = allData;
            if (data.length === 0) {
                const sched = await tmbSchedArrivals(stop).catch(() => []);
                if (sched.length) return sched;
                const tarde = await tmbSchedArrivals(stop, 480).catch(() => []);
                if (tarde.length) return tarde;
                throw new Error(t('Esta estación no ofrece tiempos en tiempo real (líneas automáticas L9/L10).'));
            }
            prefetchTmbSched(stop);
            return data.filter(via => via.propers_trens && via.propers_trens.length > 0).map(via => {
                // temps_restant es relativo a cuando nació el dato
                const frescura = via._frescura || { obsoleto: false, desde: Date.now() };
                // ojo: la variable no puede llamarse t, que es la función de traducción
                const trens = via.propers_trens;
                // TMB manda lo lleno que viene el tren y cada uno de sus coches
                const info = trens[0].info_tren || {};
                const coches = Array.isArray(info.percentatge_ocupacio_cotxes) ? info.percentatge_ocupacio_cotxes : null;
                const occPct = info.percentatge_ocupacio != null ? info.percentatge_ocupacio
                    : (via.ocupacio_estacio_sortida && via.ocupacio_estacio_sortida.percentatge_ocupacio);
                return {
                    line: trens[0].nom_linia, color: metroColor(trens[0].nom_linia), dest: trens[0].desti_trajecte,
                    mins: Math.max(0, Math.round((frescura.desde + trens[0].temps_restant * 1000 - Date.now()) / 60000)),
                    arriveAt: frescura.desde + trens[0].temps_restant * 1000,
                    obsoleto: frescura.obsoleto,
                    next: trens[1] ? t('Siguiente: {m} min', { m: Math.max(1, Math.round((frescura.desde + trens[1].temps_restant * 1000 - Date.now()) / 60000)) }) : null,
                    occ: occPct > 0 ? { label: t('Ocupación ~{p}%', { p: occPct }), high: occPct >= 70, coches } : null,
                    itinKey: `metro:${via.codi_linia}:${via.codi_via}`,
                    itin: { mode: 'metro', lineCode: via.codi_linia, line: trens[0].nom_linia,
                            stationId: via._stationId || stop.id, stationIds: stop.id,
                            claveMapa: trens[0].codi_servei && String(trens[0].codi_servei).trim() !== '0'
                                ? `e:M${trens[0].nom_linia}:${trens[0].codi_trajecte || ''}:${String(trens[0].codi_servei).trim()}` : null,
                            codiVia: via.codi_via, dest: trens[0].desti_trajecte, stopName: stop.name }
                };
            });
        }

        // El open data del TRAM no manda CORS: primero el relé, luego los proxies
        // públicos en carrera (de uno en uno, con los caídos esperando 9 s cada uno,
        // eran 18 s de pantalla vacía) y, si nada contesta, cortacircuitos de 5 min
        let tramFailUntil = 0;
        async function fetchTramProxy(path) {
            if (Date.now() < tramFailUntil) throw new Error(t('El servicio del TRAM no responde ahora mismo. Vuelve a intentarlo.'));
            const target = 'https://opendata.tram.cat/api/v1/' + path;
            const uno = async wrap => {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 6000);
                try {
                    const res = await fetch(wrap(target), { signal: ctrl.signal });
                    if (!res.ok) throw new Error(res.status);
                    const j = await res.json();
                    if (!Array.isArray(j)) throw new Error('formato');
                    j.frescura = window.FrescuraRele(res);
                    return j;
                } finally { clearTimeout(timer); }
            };
            const tandas = [PROXIES.filter(p => p.relay).map(p => p.wrap), PROXIES.filter(p => !p.relay).map(p => p.wrap)];
            for (const tanda of tandas) {
                if (!tanda.length) continue;
                try { return await Promise.any(tanda.map(uno)); } catch { /* siguiente tanda */ }
            }
            tramFailUntil = Date.now() + 5 * 60000;
            throw new Error(t('El servicio del TRAM no responde ahora mismo. Vuelve a intentarlo.'));
        }

        // Horario oficial del TRAM de hoy, compilado cada madrugada desde la API de
        // AMB (scripts/build_tram.py → tram-sched.json). Es lo que se enseña cuando
        // el tiempo real no llega: sin él, sin relé, la parada era un error.
        let tramSchedReq = null;
        function ensureTramSched() {
            tramSchedReq = tramSchedReq || fetch('./tram-sched.json').then(r => r.ok ? r.json() : null).catch(() => null);
            return tramSchedReq;
        }
        async function tramScheduleArrivals(stop, horizon = 90) {
            const d = await ensureTramSched();
            if (!d || !d.hoy) return [];
            let lat = stop.lat, lon = stop.lon;
            if (lat == null) { // favoritos y enlaces guardan solo los códigos
                const ts = TRAM_STOPS.find(s => s[3] == stop.out || s[4] == stop.out);
                if (!ts) return [];
                lat = ts[1]; lon = ts[2];
            }
            const cerca = dia => {
                let best = null, bd = Infinity;
                ((dia && dia.s) || []).forEach(e => { const x = getDistance(lat, lon, e[0], e[1]); if (x < bd) { bd = x; best = e; } });
                return bd <= 150 ? best : null;
            };
            const clave = dt => dt.getFullYear() + String(dt.getMonth() + 1).padStart(2, '0') + String(dt.getDate()).padStart(2, '0');
            const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
            const hoy0 = new Date(now); hoy0.setHours(0, 0, 0, 0);
            const ayer0 = new Date(hoy0.getTime() - 864e5);
            // el servicio de ayer sigue vivo de madrugada (sus horas 24:xx-26:xx)
            const dias = [];
            if (d.hoy.fecha === clave(hoy0)) dias.push({ e: cerca(d.hoy), inicio: hoy0, off: 0 });
            if (d.ayer && d.ayer.fecha === clave(ayer0)) dias.push({ e: cerca(d.ayer), inicio: ayer0, off: 1440 });
            if (!dias.length) avisaHorarioCaducado('TRAM', d.hoy.fecha);
            // un tranvía que termina en esta misma parada no se puede coger
            // (los destinos van con el nombre de AMB, «Ciutadella|V.O.»: se compara con
            // ese y con el de la app, «Ciutadella | Vila Olímpica»)
            const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
            const nombres = [stop.name, ...dias.map(x => x.e && x.e[2])].filter(Boolean).map(norm);
            const terminaAqui = dest => {
                const n = norm(dest);
                return !!n && nombres.some(a => a === n || a.startsWith(n) || n.startsWith(a));
            };
            const grupos = new Map();
            dias.forEach(({ e, inicio, off }) => {
                if (!e) return;
                e[3].forEach(([linea, dest, mins]) => {
                    if (terminaAqui(dest)) return;
                    mins.forEach(m => {
                        const rel = m - off;
                        if (rel < nowMin || rel > nowMin + horizon) return;
                        const k = linea + '|' + dest;
                        (grupos.get(k) || grupos.set(k, []).get(k)).push(inicio.getTime() + m * 60000);
                    });
                });
            });
            const salidas = [...grupos.entries()].map(([k, ts]) => {
                ts.sort((a, b) => a - b);
                const linea = k.slice(0, k.indexOf('|')), dest = k.slice(k.indexOf('|') + 1);
                return {
                    line: linea, color: TRAM_COLOR, dest,
                    mins: Math.max(0, Math.round((ts[0] - Date.now()) / 60000)), arriveAt: ts[0], sched: true,
                    next: ts[1] ? t('Siguiente: {t}', { t: new Date(ts[1]).toTimeString().slice(0, 5) }) : null,
                    occ: null,
                    itinKey: `tram:${linea}:${dest}`,
                    itin: { mode: 'tram', lineId: parseInt(linea.replace(/\D/g, ''), 10), stopName: stop.name, dest }
                };
            }).sort((a, b) => a.arriveAt - b.arriveAt);
            // la parada está en el horario de hoy pero sin ningún tranvía: cortada
            const hoyE = dias.length && dias[0].off === 0 ? dias[0].e : null;
            salidas.sinServicio = !!hoyE && hoyE[3].length === 0;
            return salidas;
        }

        const TRAM_OCC = {
            'EMPTY': { label: t('Vacío'), high: false },
            'MANY_SEATS_AVAILABLE': { label: t('Asientos libres'), high: false },
            'FEW_SEATS_AVAILABLE': { label: t('Pocos asientos'), high: false },
            'STANDING_ROOM_ONLY': { label: t('Solo de pie'), high: true },
            'CRUSHED_STANDING_ROOM_ONLY': { label: t('Muy lleno'), high: true },
            'FULL': { label: 'Lleno', high: true }
        };

        // Tiempo real de toda la red del TRAM, cacheado 15 s: un único fichero para
        // todas las paradas, y el que llega tarde lo aprovecha el siguiente refresco
        let tramLiveCache = null, tramLiveInflight = null;
        function tramStopTimes() {
            if (tramLiveCache && Date.now() - tramLiveCache.t < 15000) return Promise.resolve(tramLiveCache.data);
            // varias paradas a la vez comparten una sola descarga
            return tramLiveInflight || (tramLiveInflight = fetchTramProxy('stopTimes')
                .then(data => { tramLiveCache = { t: data.frescura ? data.frescura.desde : Date.now(), data }; return data; })
                .finally(() => { tramLiveInflight = null; }));
        }

        // stopTimes publica horas civiles de Barcelona, sin zona en el campo
        // arrivalTime. Leerlas con new Date(cadena) usaba la zona del móvil.
        const horaCivilTram = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit',
            day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
            hourCycle: 'h23'
        });
        function tramHoraEpoch(value, now) {
            if (typeof value !== 'string') return NaN;
            const iso = value.trim().replace(' ', 'T');
            if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(iso)) return NaN;
            if (/Z$|[+-]\d{2}:?\d{2}$/.test(iso)) return Date.parse(iso);
            const nominal = Date.parse(iso + 'Z');
            if (!Number.isFinite(nominal)) return NaN;
            const pared = ms => {
                const p = Object.fromEntries(horaCivilTram.formatToParts(ms).map(({ type, value }) => [type, value]));
                return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
            };
            const candidato = ref => {
                const segundo = Math.floor(ref / 1000) * 1000;
                return nominal - (Date.parse(pared(segundo) + 'Z') - segundo);
            };
            // Al cambiar de hora se prueban ambos offsets y se descarta
            // una hora inexistente. En la hora repetida, se elige la más
            // cercana al instante en que se consulta la previsión.
            const validos = [candidato(nominal - 864e5), candidato(nominal + 864e5)]
                .filter(ms => pared(ms) === iso.slice(0, 19));
            return validos.sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0] ?? NaN;
        }

        function tramLlegadasDelFeed(stop, all, now = Date.now()) {
            if (!Array.isArray(all)) return [];
            const codigos = new Set([stop.out, stop.ret].filter(c => c != null && c !== '').map(String));
            const mine = all.filter(t => t && codigos.has(String(t.code)));
            // agrupa por línea + destino y se queda con las 2 próximas llegadas
            const groups = {};
            mine.forEach(t => {
                // arrivalTime es la previsión del operador; scheduledTime es
                // el horario teórico y nunca se muestra como tiempo real.
                const when = tramHoraEpoch(t.arrivalTime, now);
                if (!Number.isFinite(when) || when < now - 30000) return;
                const lineRaw = String(t.lineName || '').replace(/^T/i, '');
                const dest = typeof t.destination === 'string' ? t.destination.trim() : '';
                if (!/^[1-6]$/.test(lineRaw) || !dest) return;
                const k = `${lineRaw}|${dest}`;
                // El andén (ida/vuelta) y el destino entero viajan con la
                // salida: partir la clave por «|» mutilaba destinos como
                // «Ciutadella | Vila Olímpica» y el sentido se perdía.
                (groups[k] = groups[k] || []).push({ when, occ: t.occupancy, code: t.code, vehiculoTram: t.vehicleId,
                    lineRaw, dest });
            });
            return Object.values(groups).map(items => {
                items.sort((a, b) => a.when - b.when);
                const { lineRaw, dest } = items[0];
                const lineName = lineRaw;
                return {
                    line: 'T' + lineName, color: TRAM_COLOR, dest,
                    mins: Math.max(0, Math.round((items[0].when - now) / 60000)),
                    arriveAt: items[0].when,
                    obsoleto: !!(all.frescura && all.frescura.obsoleto),
                    next: items[1] ? t('Siguiente: {m} min', { m: Math.max(1, Math.round((items[1].when - now) / 60000)) }) : null,
                    occ: TRAM_OCC[items[0].occ] || null,
                    itinKey: `tram:${lineName}:${dest}`,
                    itin: { mode: 'tram', lineId: parseInt(lineName, 10), stopName: stop.name,
                            dest, stopCode: items[0].code, vehiculoTram: items[0].vehiculoTram }
                };
            });
        }

        async function fetchTramArrivals(stop) {
            const vivo = tramStopTimes().then(
                all => ({ filas: tramLlegadasDelFeed(stop, all), obsoleto: !!all.frescura?.obsoleto }),
                () => null
            );
            let timer;
            const pronto = await Promise.race([
                vivo, new Promise(r => { timer = setTimeout(r, 2500); })
            ]).finally(() => clearTimeout(timer));
            if (pronto && pronto.filas.length && !pronto.obsoleto) return pronto.filas;

            const sched = await tramScheduleArrivals(stop);
            if (sched.length) {
                if (pronto === undefined) {
                    sched.tramDirecto = vivo.then(r => r && !r.obsoleto ? r.filas : []);
                }
                return sched;
            }

            // Si no hay ni horario, espera la descarga antes de anunciar que
            // no hay servicio. Una copia obsoleta nunca se etiqueta en vivo.
            const final = pronto === undefined ? await vivo : pronto;
            if (final?.filas.length && !final.obsoleto) return final.filas;
            if (sched.sinServicio) throw new Error(t('Hoy no pasa el TRAM por esta parada (obras o servicio especial).'));
            if (final?.filas.length) return final.filas;
            if (final && !final.obsoleto) return [];
            const d = await ensureTramSched();
            if (d && d.hoy) throw new Error(t('Sin salidas previstas en las próximas 2 horas.'));
            throw new Error(t('El servicio del TRAM no responde ahora mismo. Vuelve a intentarlo.'));
        }

        // --- 10B. RODALIES / RENFE (HorariosServlet oficial, con tiempo real) ---
        const renfeCache = new Map(); // clave petición -> { t, data } (45 s)

        async function fetchRenfeOD(origen, destino, whenMs) {
            const key = origen + '>' + destino + '@' + (whenMs ? Math.floor(whenMs / 600000) : 'now');
            const hit = renfeCache.get(key);
            if (hit && Date.now() - hit.t < 45000) return hit.data;
            const now = new Date(whenMs || Date.now());
            const body = JSON.stringify({
                nucleo: "50", origen: String(origen), destino: String(destino),
                fchaViaje: now.toISOString().slice(0, 10).replace(/-/g, ''),
                validaReglaNegocio: true, tiempoReal: true, servicioHorarios: "VTI",
                horaViajeOrigen: String(now.getHours()).padStart(2, '0'), horaViajeLlegada: "26",
                accesibilidadTrenes: false
            });
            // El servlet de Renfe exige POST con cuerpo JSON (por GET responde
            // CER02), así que solo sirven los proxies que reenvían el cuerpo
            const target = 'https://horarios.renfe.com/cer/HorariosServlet';
            let lastErr = null;
            for (const proxy of PROXIES.filter(p => p.post)) {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 7000);
                try {
                    const res = await fetch(proxy.wrap(target), {
                        method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: ctrl.signal
                    });
                    if (!res.ok) throw new Error('http ' + res.status);
                    const data = await res.json();
                    // Un proxy que se traga el cuerpo hace que Renfe conteste con
                    // CdgoError: no vale como respuesta, se prueba el siguiente
                    if (!data || data.CdgoError) throw new Error((data && data.DescError) || 'renfe');
                    renfeCache.set(key, { t: Date.now(), data });
                    return data;
                } catch (e) { lastErr = e; }
                finally { clearTimeout(timer); }
            }
            throw lastErr || new Error('renfe');
        }

        // Convierte "HH:MM" (hoy) a epoch ms; los horarios de madrugada pasan a mañana
        function renfeTimeToEpoch(hhmm) {
            if (!hhmm) return null;
            const [h, m] = hhmm.split(':').map(Number);
            const d = new Date();
            d.setHours(h, m, 0, 0);
            if (d.getTime() < Date.now() - 20 * 60000) d.setDate(d.getDate() + 1);
            return d.getTime();
        }

        // Salidas de una estación de Renfe según el horario oficial compilado
        // (renfe-md.json: Rodalies, Regionales, MD, Avant, AVE). Es la base de la
        // estación: el tiempo real de horarios.renfe.com no lo puede leer ninguna
        // web (no manda CORS) y su CDN bloquea los servidores en la nube, así que
        // desde el navegador casi nunca llega. Antes, sin él, salía un error.
        async function renfeScheduleArrivals(stop, horizon = 180) {
            const d = await ensureRenfeMD();
            const code = String(stop.code);
            const idxs = [];
            d.stops.forEach((s, i) => { if (String(s[0]).split(':').pop() === code) idxs.push(i); });
            if (!idxs.length) return [];
            const todos = idxs.flatMap(idx => scheduleDepartures(d, idx, { color: '#EC0000', mode: 'rsched', horizon, individuales: true, recientesMin: 120 }))
                .sort((a, b) => a.arriveAt - b.arriveAt);
            // El mismo tren sale en los dos horarios con nombres distintos (R15 en
            // Rodalies, REG.EXP. en Media Distancia): uno solo, con el de Rodalies,
            // que es el que ponen las pantallas de la estación.
            //
            // v245: y además con nombres de DESTINO distintos, que es lo que
            // rompía esto. El de las 09:35 de Altafulla sale dos veces:
            // Rodalies lo da como «R15 a Sant Vicenç de Calders» (su horario
            // acaba ahí) y Media Distancia como «Regional a Barcelona Estació
            // de França», que es hasta donde llega de verdad. Mismo tren, misma
            // vía, mismo minuto. Emparejarlos por destino solo acertaba cuando
            // las dos fuentes coincidían en el nombre: los demás días salían
            // DOS tarjetas del mismo tren, y la que sí llegaba a Barcelona se
            // llamaba «Regional» aunque la pantalla de la estación ponga R15.
            //
            // Se emparejan por lo que no puede diferir: misma hora y misma
            // estación SIGUIENTE (por la misma vía no salen dos trenes en el
            // mismo minuto). Y solo si lo que le queda a uno es el principio
            // de lo que le queda al otro: si no, son trenes distintos y se
            // quedan los dos. Del par: el nombre de Rodalies y el recorrido
            // del que llega más lejos.
            const esR = l => /^R[A-Z]?\d/.test(l);
            // Por el CÓDIGO de estación, no por su índice: la misma estación
            // tiene una entrada por fuente ('RNF:71502' y 'RCE:71502'), así
            // que comparar índices no empareja nunca entre horarios.
            const cod = i => String((d.stops[i] || [])[0] || i).split(':').pop();
            const resto = x => {
                const p = x.itin && d.pats[x.itin.pi];
                return p ? p[2].slice(x.itin.k).map(cod) : null;
            };
            const esPrefijo = (a, b) => !!a && !!b && a.length <= b.length &&
                a.every((v, i) => v === b[i]);
            const porTren = new Map();
            todos.forEach(x => {
                const rx = resto(x);
                const k = Math.round(x.arriveAt / 60000) + '@' + (rx ? rx[1] : x.dest);
                const grupo = porTren.get(k) || porTren.set(k, []).get(k);
                // Puede haber varios trenes en el mismo minuto y sentido.
                // Busca primero el número confirmado entre TODO el grupo,
                // no solo en el primero (Altafulla 18189 y dos fuentes
                // para el 18055). Sin un número, solo un recorrido que
                // encaja de forma inequívoca puede absorber la otra fila.
                const compatibles = grupo.map((y, i) => {
                    const ry = resto(y);
                    const mismo = !!x.numeroTren && x.numeroTren === y.numeroTren;
                    const numeroDistinto = !!x.numeroTren && !!y.numeroTren && x.numeroTren !== y.numeroTren;
                    if (numeroDistinto) return null;
                    // Dos líneas identificadas pueden compartir las últimas paradas.
                    if (!mismo && esR(x.line) && esR(y.line) && x.line !== y.line) return null;
                    const encaja = esPrefijo(rx, ry) || esPrefijo(ry, rx);
                    if (!encaja && !(mismo && rx && ry && rx.at(-1) === ry.at(-1))) return null;
                    return { y, i, ry, mismo };
                }).filter(Boolean);
                const porNumero = compatibles.find(c => c.mismo);
                const encontrado = porNumero || (compatibles.length === 1 ? compatibles[0] : null);
                if (!encontrado) { grupo.push(x); return; }
                const { y, i, ry } = encontrado;
                const lejos = (rx ? rx.length : 0) >= (ry ? ry.length : 0) ? x : y;
                const cerca = lejos === x ? y : x;
                const line = esR(cerca.line) && !esR(lejos.line) ? cerca.line : lejos.line;
                grupo[i] = { ...lejos, line, regionalRenfe: lejos.regionalRenfe || cerca.regionalRenfe, numeroTren: lejos.numeroTren || cerca.numeroTren };
            });
            // v197: cada tren, su tarjeta. Antes se quedaba una por línea
            // y destino y Altafulla escondía el R15 de las 10:05, 11:05 y
            // 12:05 tras el de las 09:35, aunque el horario los traía.
            return [...porTren.values()].flat()
                .sort((a, b) => a.arriveAt - b.arriveAt)
                .map(x => ({ ...x, color: renfeColor(x.line) }));
        }

        // Hay regionales que Rodalies parte en dos servicios con otro
        // número de circulación. Para nombrar la línea exigimos la vuelta
        // completa y, en la ida, el mismo tramo hasta la terminal con los
        // mismos tiempos entre estaciones. Nunca usar el bloque como tren.
        function lineaRegional(d, pi, activos) {
            const p = d.pats[pi];
            const ids = p[2].map(i => String(d.stops[i][0]));
            if (ids.length < 6 || !ids.every(id => id.startsWith('RNF:'))) return null;
            const ruta = ids.map(id => id.replace(/^RNF:/, 'RCE:'));
            const ida = new Set(), vuelta = new Set();
            for (const q of d.pats) {
                const nombre = d.lines[q[0]][0];
                if (!/^R[A-Z]?\d/.test(nombre)) continue;
                const inicio = ruta.length - q[2].length;
                if (inicio < 0 || inicio > 2 || q[2].length < 5) continue;
                const primera = d.stops[q[2][0]][0];
                if (primera !== ruta[inicio] && primera !== ruta[ruta.length - 1]) continue;
                if (!q[4].some((svc, i) => i % 2 === 0 && activos.has(svc))) continue;
                if (!inicio && q[2].every((v, i) => d.stops[v][0] === ruta[ruta.length - 1 - i]))
                    vuelta.add(nombre);
                if (q[2].every((v, i) => d.stops[v][0] === ruta[inicio + i])
                    && q[3].every((min, i) => min === p[3][inicio + i])) ida.add(nombre);
            }
            if (ida.size !== 1) return null;
            const [linea] = ida;
            return vuelta.has(linea) ? linea : null;
        }

        // Cortacircuitos del directo de Renfe: si no contesta, cinco minutos sin
        // volver a intentarlo (cada intento eran varias peticiones fallidas)
        let renfeLiveFailUntil = 0;

        function completaLineasRenfeDirecto(filas, horarios) {
            for (const f of filas) {
                if (!/^reg/i.test(f.line) || !f.numeroTren || !Number.isFinite(f.previstaRenfe)) continue;
                const lineas = new Set(horarios.filter(x => String(x.numeroTren) === String(f.numeroTren)
                    && /^R[A-Z]?\d/.test(x.line)
                    && Math.round(x.arriveAt / 60000) === Math.round(f.previstaRenfe / 60000)).map(x => x.line));
                if (lineas.size !== 1) continue;
                f.line = [...lineas][0];
                f.color = renfeColor(f.line);
                if (f.itin) f.itin.line = f.line;
            }
            return filas;
        }

        async function fetchTrainArrivals(stop) {
            const dirs = stop.dirs || (renfeStation(stop.code) || {}).dirs || [];
            const av = codigoAV(stop);
            const horario = () => renfeScheduleArrivals(stop, av ? 720 : 180).then(sched => {
                if (av) sched = sched.filter(x => x.av || x.mins <= 180);
                if (sched.length || av) return sched;
                throw new Error(t('Sin salidas previstas en las próximas 2 horas.'));
            });
            if (dirs.length === 0 || Date.now() < renfeLiveFailUntil) return horario();

            // una consulta por dirección (terminal), en tandas de 4 para no saturar el proxy
            const targets = [...new Map(dirs.map(d => [d[1], d])).values()];
            const results = [];
            for (let i = 0; i < targets.length; i += 4) {
                const chunk = targets.slice(i, i + 4);
                const settled = await Promise.allSettled(chunk.map(d => fetchRenfeOD(stop.code, d[1])));
                settled.forEach((s, j) => { if (s.status === 'fulfilled') results.push({ dir: chunk[j], data: s.value }); });
                if (i === 0 && !results.length) break; // si la primera tanda falla entera, no insistas
            }
            if (results.length === 0) {
                renfeLiveFailUntil = Date.now() + 5 * 60000;
                return horario();
            }

            // agrupa por línea + dirección, quedándose con los 2 próximos trenes
            const groups = new Map();
            const seenTrains = new Set();
            const now = Date.now();
            results.forEach(({ dir, data }) => {
                ((data && data.horario) || []).forEach(t => {
                    const dep = renfeTimeToEpoch(t.horaSalidaReal || t.horaSalida);
                    if (!dep || dep < now - 120 * 60000 || dep > now + 3 * 3600000) return; // v200: el tren en marcha sigue seleccionable
                    const trainKey = t.cdgoTren + '@' + t.horaSalida;
                    if (seenTrains.has(trainKey)) return;
                    seenTrains.add(trainKey);
                    const sched = renfeTimeToEpoch(t.horaSalida);
                    const delayMin = (t.horaSalidaReal && sched) ? Math.round((dep - sched) / 60000) : 0;
                    const k = (t.linea || dir[0]) + '|' + dir[2];
                    (groups.get(k) || groups.set(k, []).get(k)).push({ dep, delayMin, real: !!t.horaSalidaReal, line: t.linea || dir[0], destName: dir[2], termCode: dir[1], tren: t.cdgoTren || '', previstaRenfe: sched });
                });
            });

            // v197: también en directo cada tren es una tarjeta; agrupar
            // por línea+destino escondía trenes reales tras el primero.
            const departures = [];
            groups.forEach(items => {
                items.sort((a, b) => a.dep - b.dep);
                // Solo el último ya salido por línea+destino: el que
                // puede llevarte dentro, sin llenar la ficha de pasado.
                const pasados = items.filter(f => f.dep < now - 30000);
                const elegidos = [...pasados.slice(-1), ...items.filter(f => f.dep >= now - 30000)];
                elegidos.forEach(f => departures.push({
                    line: f.line, color: renfeColor(f.line), dest: f.destName, numeroTren: f.tren || null,
                    previstaRenfe: f.previstaRenfe,
                    mins: Math.round((f.dep - now) / 60000),
                    enMarcha: f.dep < now - 30000,
                    arriveAt: f.dep,
                    next: f.tren ? `Tren ${f.tren}` : null,
                    occ: f.delayMin >= 2 ? { label: `Retraso +${f.delayMin} min`, high: true }
                        : (f.real ? { label: t('En hora ✓'), high: false } : null),
                    itinKey: `train:${f.line}:${f.termCode}:${f.tren || f.dep}`,
                    itin: { mode: 'train', claveMapa: f.tren ? 'v:renfe:' + f.tren : null, line: f.line, termCode: f.termCode, stopCode: stop.code }
                }));
            });
            if (av || departures.some(f => /^reg/i.test(f.line) && f.numeroTren)) {
                const previstas = await horario().catch(() => []);
                completaLineasRenfeDirecto(departures, previstas);
                if (av) departures.push(...previstas.filter(x => x.av && !departures.some(y =>
                    x.numeroTren && y.numeroTren === x.numeroTren && y.arriveAt === x.arriveAt)));
            }
            return departures.sort((a, b) => a.arriveAt - b.arriveAt);
        }

        // --- 10C. FGC (open data oficial con CORS: horario de hoy + trenes en vivo) ---
        const FGC_API = 'https://dadesobertes.fgc.cat/api/explore/v2.1/catalog/datasets';
        let fgcLiveCache = null; // { t, byLine: { S1: {delayed, occ} } }

        async function fgcLiveStatus() {
            if (fgcLiveCache && Date.now() - fgcLiveCache.t < 30000) return fgcLiveCache.byLine;
            try {
                const res = await fetch(`${FGC_API}/posicionament-dels-trens/records?limit=100&select=lin,en_hora,ocupacio_mi_percent,ocupacio_ri_percent,ocupacio_m1_percent,ocupacio_m2_percent`);
                const data = await res.json();
                const byLine = {};
                (data.results || []).forEach(r => {
                    const e = byLine[r.lin] = byLine[r.lin] || { delayed: 0, occSum: 0, occN: 0 };
                    if (String(r.en_hora) === 'False') e.delayed++;
                    ['ocupacio_mi_percent', 'ocupacio_ri_percent', 'ocupacio_m1_percent', 'ocupacio_m2_percent'].forEach(k => {
                        const v = parseFloat(r[k]);
                        if (!isNaN(v)) { e.occSum += v; e.occN++; }
                    });
                });
                fgcLiveCache = { t: Date.now(), byLine };
                return byLine;
            } catch { return {}; }
        }

        // --- FGC EN DIRECTO: CADA TREN, CON SU HORA Y SU VÍA ---
        // FGC publica GTFS-RT con CORS: para cada viaje en marcha, la hora
        // prevista en cada andén (SC2 = Sant Cugat, vía 2). El fichero cambia de
        // URL en cada actualización, así que primero se pregunta cuál es.
        const FGC_RT_URL = `${FGC_API}/trip-updates-gtfs_realtime/records?limit=1`;
        let fgcRtMem = null, fgcRtT = 0, fgcRtReq = null, fgcRtFichero = null;

        async function fgcRt() {
            if (fgcRtMem && Date.now() - fgcRtT < 30000) return fgcRtMem;
            if (fgcRtReq) return fgcRtReq;
            fgcRtReq = (async () => {
                const baja = async () => {
                    if (!fgcRtFichero) {
                        const r = await fetch(FGC_RT_URL);
                        const d = r.ok ? await r.json() : null;
                        fgcRtFichero = (((d || {}).results || [])[0] || {}).file;
                        fgcRtFichero = fgcRtFichero && fgcRtFichero.url;
                    }
                    if (!fgcRtFichero) return null;
                    const res = await fetch(fgcRtFichero);
                    if (!res.ok) { fgcRtFichero = null; return null; }
                    return new Uint8Array(await res.arrayBuffer());
                };
                let buf = await baja();
                if (!buf) { fgcRtFichero = null; buf = await baja(); }   // fichero caducado: se vuelve a preguntar
                if (!buf) return fgcRtMem || [];
                const viajes = [];
                for (const [f, v] of pbRead(buf)) {
                    if (f !== 2 || !v) continue;                       // entity
                    const ent = pbRead(v);
                    const tu = pbOne(ent, 3);
                    if (!tu) continue;
                    const campos = pbRead(tu);
                    const trip = pbOne(campos, 1);
                    const viaje = { id: trip ? pbTxt(pbOne(pbRead(trip), 1) || new Uint8Array()) : '', paradas: [] };
                    for (const [g, w] of campos) {
                        if (g !== 2 || !w) continue;                   // stop_time_update
                        const stu = pbRead(w);
                        const anden = pbTxt(pbOne(stu, 4) || new Uint8Array());
                        const hora = ev => { const x = pbOne(stu, ev); if (!x) return null; const e = pbRead(x); const seg = pbOne(e, 2); return seg ? seg * 1000 : null; };
                        if (!anden) continue;
                        viaje.paradas.push({ anden, estacion: anden.replace(/\d+$/, ''), via: (anden.match(/\d+$/) || [''])[0],
                                             llega: hora(2), sale: hora(3) });
                    }
                    if (viaje.paradas.length) viajes.push(viaje);
                }
                fgcRtMem = viajes;
                fgcRtT = Date.now();
                return viajes;
            })().catch(() => fgcRtMem || []).finally(() => { fgcRtReq = null; });
            return fgcRtReq;
        }

        // FGC publica también alertas GTFS-RT, y las suyas no van por línea sino
        // por TREN y estación: «Enllaç amb autobús amb destinació Igualada» (ese
        // tren no llega en tren: el último tramo se hace en bus) o «Els tres
        // primers cotxes» (el tren se parte y solo los tres primeros van a tu
        // destino). Eso no está en ningún horario y es justo lo que te deja
        // tirado. Se casan por el trip_id, el mismo que ya empareja cada salida
        // con su tren en directo.
        const FGC_AVISOS_URL = `${FGC_API}/alerts-gtfs_realtime/records?limit=1`;
        let fgcAvMem = null, fgcAvT = 0, fgcAvReq = null, fgcAvFichero = null;
        async function fgcAvisos() {
            if (fgcAvMem && Date.now() - fgcAvT < 60000) return fgcAvMem;
            if (fgcAvReq) return fgcAvReq;
            const textoDe = v => {
                const trs = pbRead(v).filter(([f]) => f === 1).map(([, tv]) => pbRead(tv));
                const pick = trs.find(tr => { const l = pbOne(tr, 2); return l && pbTxt(l).slice(0, 2) === lang; }) || trs[0];
                const x = pick && pbOne(pick, 1);
                return x ? pbTxt(x) : '';
            };
            fgcAvReq = (async () => {
                const baja = async () => {
                    if (!fgcAvFichero) {
                        const r = await fetch(FGC_AVISOS_URL);
                        const d = r.ok ? await r.json() : null;
                        const f = (((d || {}).results || [])[0] || {}).file;
                        fgcAvFichero = f && f.url;
                    }
                    if (!fgcAvFichero) return null;
                    const res = await fetch(fgcAvFichero);
                    if (!res.ok) { fgcAvFichero = null; return null; }
                    return new Uint8Array(await res.arrayBuffer());
                };
                let buf = await baja();
                if (!buf) { fgcAvFichero = null; buf = await baja(); }   // el fichero cambia de URL al actualizarse
                if (!buf) return fgcAvMem || new Map();
                const ahora = Date.now() / 1000;
                const porViaje = new Map();
                for (const [f, v] of pbRead(buf)) {
                    if (f !== 2 || !v) continue;
                    const al = pbOne(pbRead(v), 5);
                    if (!al) continue;
                    const campos = pbRead(al);
                    const periodos = campos.filter(([cf]) => cf === 1).map(([, pv]) => pbRead(pv));
                    if (periodos.length && !periodos.some(p => {
                        const ini = pbOne(p, 1), fin = pbOne(p, 2);
                        return (!ini || ini <= ahora) && (!fin || fin >= ahora);
                    })) continue;
                    const cab = pbOne(campos, 10);
                    const texto = cab ? textoDe(cab) : '';
                    if (!texto) continue;
                    campos.filter(([cf]) => cf === 5).forEach(([, sv]) => {
                        const sel = pbRead(sv);
                        const trip = pbOne(sel, 4), sid = pbOne(sel, 5);
                        const tid = trip ? pbTxt(pbOne(pbRead(trip), 1) || new Uint8Array()) : '';
                        if (!tid) return;
                        const lista = porViaje.get(tid) || porViaje.set(tid, []).get(tid);
                        if (!lista.some(x => x.texto === texto)) lista.push({ texto, estacion: sid ? pbTxt(sid) : '' });
                    });
                }
                fgcAvMem = porViaje;
                fgcAvT = Date.now();
                return porViaje;
            })().catch(() => fgcAvMem || new Map()).finally(() => { fgcAvReq = null; });
            return fgcAvReq;
        }

        // Ocupación por coche del tren concreto (el id del posicionamiento es el
        // mismo trip_id del GTFS-RT), no la media de toda la línea
        let fgcTrenesMem = null, fgcTrenesT = 0;
        async function fgcTrenes() {
            if (fgcTrenesMem && Date.now() - fgcTrenesT < 30000) return fgcTrenesMem;
            try {
                const res = await fetch(`${FGC_API}/posicionament-dels-trens/records?limit=100&select=id,lin,dir,en_hora,ocupacio_m1_percent,ocupacio_ri_percent,ocupacio_mi_percent,ocupacio_m2_percent`);
                const data = res.ok ? await res.json() : null;
                const porViaje = new Map();
                (((data || {}).results) || []).forEach(x => { if (x.id) porViaje.set(String(x.id), x); });
                fgcTrenesMem = porViaje;
                fgcTrenesT = Date.now();
            } catch { fgcTrenesMem = fgcTrenesMem || new Map(); }
            return fgcTrenesMem;
        }

        const ocupacionCoches = tren => tren ? [tren.ocupacio_m1_percent, tren.ocupacio_ri_percent,
            tren.ocupacio_mi_percent, tren.ocupacio_m2_percent].map(x => (x == null ? null : Number(x))) : null;

        // El horario de HOY de FGC, en vivo (su open data ya trae los cambios del
        // día). Si el portal no contesta, se tira del horario compilado, que es
        // el que permite además funcionar sin cobertura.
        async function fgcSalidasHoy(stop) {
            const now = new Date();
            const h = now.getHours() < 4 ? now.getHours() + 24 : now.getHours();
            const horas = [h, h + 1, h + 2].map(x => `startswith(departure_time,"${String(x).padStart(2, '0')}:")`).join(' OR ');
            // Algunas cabeceras llegan sin parent_station (NA1, NA2…).
            const where = `(parent_station="${stop.code}" OR (parent_station IS NULL AND startswith(stop_id,"${stop.code}"))) AND (${horas})`;
            const url = `${FGC_API}/viajes-de-hoy/records?select=date,route_short_name,trip_headsign,departure_time,route_color,platform_code,shape_id,stop_sequence,parent_station,stop_id` +
                `&where=${encodeURIComponent(where)}&order_by=departure_time,route_short_name,shape_id&limit=100`;
            const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
            const salidas = new Map();
            for (let offset = 0; ; offset += 100) {
                const res = await fetch(url + '&offset=' + offset, { cache: 'no-store' });
                if (!res.ok) throw new Error('FGC');
                const data = await res.json();
                for (const x of data.results || []) {
                    if (!x.parent_station && x.stop_id && x.stop_id.replace(/\d+$/, '') !== stop.code) continue;
                    if (!x.departure_time || norm(x.trip_headsign) === norm(stop.name)) continue;
                    const [hh, mm, ss = 0] = x.departure_time.split(':').map(Number);
                    const dep = new Date(x.date + 'T00:00:00');
                    dep.setHours(hh, mm, ss, 0);
                    const at = dep.getTime();
                    if (!Number.isFinite(at) || at < now.getTime() || at > now.getTime() + 120 * 60000) continue;
                    const key = `fgc:${x.route_short_name}:${x.trip_headsign}:${at}:${x.shape_id}:${x.platform_code ?? ''}`;
                    salidas.set(key, {
                        line: x.route_short_name, color: '#' + (x.route_color || 'f07d00'), dest: x.trip_headsign,
                        mins: Math.round((at - now.getTime()) / 60000), arriveAt: at,
                        sched: true, via: x.platform_code || null, next: null, occ: null,
                        itinKey: key, itin: { mode: 'fgc', line: x.route_short_name, headsign: x.trip_headsign,
                            code: stop.code, shapeId: x.shape_id, secuencia: x.stop_sequence }
                    });
                }
                if (!data.results?.length || offset + data.results.length >= data.total_count || data.results.length < 100) break;
            }
            return [...salidas.values()].sort((a, b) => a.arriveAt - b.arriveAt);
        }

        async function fetchFgcArrivals(stop) {
            const envivo = await fgcSalidasHoy(stop).catch(() => null);
            if (envivo && envivo.length) return fgcConDirecto(stop, envivo);
            return fgcConDirecto(stop, await fgcSalidasCompiladas(stop));
        }

        async function fgcSalidasCompiladas(stop) {
            const d = await ensureFgcSched();
            const idxs = [];
            d.stops.forEach((x, i) => { if (String(x[0]).split(':').pop() === String(stop.code)) idxs.push(i); });
            if (!idxs.length) throw new Error(t('Parada no encontrada en los horarios.'));
            const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
            const salidas = idxs.flatMap(idx => scheduleDepartures(d, idx, {
                color: '#f07d00', mode: 'fgcsched', horizon: 120, individuales: true
            })).filter(x => norm(x.dest) !== norm(stop.name));
            const unicas = new Map();
            for (const x of salidas) {
                x.color = '#' + ((d.lines[x.itin.li] || [])[4] || 'f07d00');
                unicas.set(x.itinKey, x);
            }
            return [...unicas.values()].sort((a, b) => a.arriveAt - b.arriveAt);
        }

        // Encima del horario, el tren de verdad: su hora prevista, su vía y lo
        // lleno que viene cada coche
        async function fgcConDirecto(stop, salidas) {
            if (!salidas || !salidas.length) throw new Error(t('Sin salidas previstas en las próximas 2 horas.'));
            const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
            const [rt, trenes, d, avisos] = await Promise.all([
                fgcRt().catch(() => []), fgcTrenes().catch(() => new Map()),
                ensureFgcSched().catch(() => null), fgcAvisos().catch(() => new Map())
            ]);
            const codigo = String(stop.code);
            const nombreDe = cod => { const e = d && d.stops.find(x => String(x[0]).split(':').pop() === cod); return e ? e[1] : ''; };
            // Una predicción solo puede actualizar una salida. Resolver por
            // proximidad global impide que la primera se quede la del tren siguiente.
            const pares = [];
            for (const v of rt) {
                const p = v.paradas.find(q => q.estacion === codigo);
                const hora = p && (p.sale || p.llega);
                if (!hora) continue;
                const destino = norm(nombreDe(v.paradas.at(-1).estacion));
                for (const x of salidas) {
                    const diferencia = Math.abs(hora - x.arriveAt);
                    if (destino && destino === norm(x.dest) && diferencia < 12 * 60000)
                        pares.push({ v, p, hora, x, diferencia });
                }
            }
            const usados = new Set(), asignados = new Set();
            pares.sort((a,b) => a.diferencia - b.diferencia);
            for (const cand of pares) {
                const x = cand.x;
                if (usados.has(cand.v) || asignados.has(x)) continue;
                usados.add(cand.v);
                asignados.add(x);
                const retraso = Math.round((cand.hora - x.arriveAt) / 60000);
                x.horarioFgc = x.arriveAt;
                x.pasosFgc = cand.v.paradas;
                x.arriveAt = cand.hora;
                x.mins = Math.max(0, Math.round((cand.hora - Date.now()) / 60000));
                x.sched = false;
                x.via = cand.p.via || x.via || null;
                if (retraso) x.delay = retraso * 60;
                const aviso = (avisos.get(cand.v.id) || [])[0];
                if (aviso) {
                    const donde = aviso.estacion && aviso.estacion !== codigo ? nombreDe(aviso.estacion) : '';
                    x.alert = donde ? `${donde}: ${aviso.texto}` : aviso.texto;
                }
                const coches = ocupacionCoches(trenes.get(cand.v.id));
                if (coches && coches.some(c => c != null)) {
                    const media = Math.round(coches.filter(c => c != null).reduce((a, b) => a + b, 0) / coches.filter(c => c != null).length);
                    x.occ = { label: t('Ocupación ~{p}%', { p: media }), high: media >= 60, coches };
                }
            }
            return salidas.sort((a, b) => a.arriveAt - b.arriveAt);
        }

        async function loadSchedule(url, errMsg) {
            const res = await fetch(url);
            if (!res.ok) throw new Error(errMsg);
            const d = await res.json();
            // minutos acumulados desde la primera parada de cada patrón
            d._cum = d.pats.map(p => {
                const c = [0];
                for (let i = 0; i < p[3].length; i++) c.push(c[i] + p[3][i]);
                return c;
            });
            // y en qué patrones (y en qué posición) aparece cada parada
            d._at = new Map();
            d.pats.forEach((p, pi) => {
                const paradas = p[2];
                for (let k = 0; k < paradas.length - 1; k++) {   // en la última ya no se sube
                    let v = d._at.get(paradas[k]);
                    if (!v) d._at.set(paradas[k], v = []);
                    v.push(pi, k);
                }
            });
            return d;
        }
        let renfeMDData = null, renfeMDReq = null;
        function ensureRenfeMD() {
            if (renfeMDData) return Promise.resolve(renfeMDData);
            renfeMDReq = renfeMDReq || loadSchedule('./renfe-md.json', t('Horarios de Renfe no disponibles.'))
                .then(d => (renfeMDData = d))
                .catch(e => { renfeMDReq = null; throw e; });
            return renfeMDReq;
        }

        let fgcSchedData = null, fgcSchedReq = null;
        function ensureFgcSched() {
            if (fgcSchedData) return Promise.resolve(fgcSchedData);
            fgcSchedReq = fgcSchedReq || loadSchedule('./fgc-sched.json', t('Horarios de FGC no disponibles.'))
                .then(d => (fgcSchedData = d))
                .catch(e => { fgcSchedReq = null; throw e; });
            return fgcSchedReq;
        }

        // OJO: esta declaración se perdió una vez al añadir la de FGC justo encima
        // y ensureCatBus() reventaba en su primera línea con ReferenceError. Como
        // ensureRed() se traga el error, la app se quedaba sin TODO el bus
        // interurbano sin decir nada: de Altafulla al cine de les Gavarres
        // proponía tren y 6,5 km a pie.
        let catBusData = null, catBusReq = null;
        function ensureCatBus() {
            if (catBusData) return Promise.resolve(catBusData);
            catBusReq = catBusReq || loadSchedule('./catbus.json',
                t('Horarios del bus interurbano no disponibles.'))
                .then(d => (catBusData = d))
                .catch(e => { catBusReq = null; throw e; });
            return catBusReq;
        }
        const hbusLine = short => short.replace(/^L0+/, 'L');
        const fmtSchedMin = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

        // El horario largo suele decir «Regional» y el de Rodalies puede
        // terminar antes. Solo tomar la línea, nunca recortar el recorrido.
        function datosExpedicion(d, pi, k, e, activos) {
            const p = d.pats[pi];
            const routeShortName = hbusLine(d.lines[p[0]][0]);
            const numero = d.trenes?.[pi]?.[e / 2];
            if (!numero) return { routeShortName };
            // El bloque de Rodalies identifica material, no necesariamente
            // el tren comercial. Mostrar solo el trip_short_name de Renfe.
            const esRCE = String(d.stops[p[2][k]][0]).startsWith('RCE:');
            const datos = esRCE ? { routeShortName } : { routeShortName, numeroTren: numero };
            if (!esRCE && !/^reg/i.test(routeShortName)) return datos;
            const codigo = i => String(d.stops[i][0]).split(':').pop();
            const id = (esRCE ? 'RNF:' : 'RCE:') + codigo(p[2][k]);
            const estacion = d.stops.findIndex(s => s[0] === id);
            const at = d._at.get(estacion) || [];
            const minuto = p[4][e + 1] + d._cum[pi][k];
            const candidatas = new Set(), porRecorrido = new Set();
            for (let a = 0; a < at.length; a += 2) {
                const otra = at[a], pos = at[a + 1], q = d.pats[otra];
                const linea = d.lines[q[0]][0];
                if (esRCE ? !/^reg/i.test(linea) : !/^R[A-Z]?\d/.test(linea)) continue;
                if (codigo(q[2][pos + 1]) !== codigo(p[2][k + 1])) continue;
                // Algunos bloques RCE no coinciden con el nº comercial.
                // Exigir tres estaciones, dos horas y recorrido compatible.
                const comunes = Math.min(q[2].length - pos, p[2].length - k);
                const coincide = comunes >= 3 && q[3][pos] === p[3][k] &&
                    q[2].slice(pos, pos + comunes).every((v, i) => codigo(v) === codigo(p[2][k + i]));
                for (let j = 0; j < q[4].length; j += 2) {
                    if (q[4][j + 1] + d._cum[otra][pos] !== minuto || !activos.has(q[4][j])) continue;
                    const otro = d.trenes[otra]?.[j / 2];
                    const valor = esRCE ? otro : linea;
                    if (otro === numero) candidatas.add(valor);
                    else if (coincide && valor) {
                        // Si el número del otro feed ya identifica a un
                        // segundo tren aquí, no le robes la línea aunque
                        // los dos salgan en el mismo minuto y compartan vía.
                        const propias = !esRCE && otro ? (d._at.get(p[2][k]) || []) : [];
                        let reservado = false;
                        for (let b = 0; b < propias.length && !reservado; b += 2) {
                            const piPropio = propias[b], posPropia = propias[b + 1], pat = d.pats[piPropio];
                            if (piPropio === pi || codigo(pat[2][posPropia + 1]) !== codigo(q[2][pos + 1])) continue;
                            reservado = pat[4].some((svc, z) => z % 2 === 0 && activos.has(svc)
                                && d.trenes?.[piPropio]?.[z / 2] === otro
                                && pat[4][z + 1] + d._cum[piPropio][posPropia] === minuto);
                        }
                        if (!reservado) porRecorrido.add(valor);
                    }
                }
            }
            // En obras, el GTFS de Rodalies puede empezar más tarde
            // que el de Media Distancia. Su línea sigue identificando al
            // mismo tren si coinciden numero, día, recorrido y horas del
            // tramo común. Tiene más peso que un tren vecino sin número.
            const porNumero = !esRCE && !candidatas.size
                ? lineasDelTrenRegional(d, pi, e, numero, activos) : new Set();
            const opciones = candidatas.size ? candidatas : porNumero.size ? porNumero : porRecorrido;
            if (!opciones.size && !esRCE && p[2].length >= 6)
                datos.routeShortName = lineaRegional(d, pi, activos) || routeShortName;
            if (opciones.size === 1) datos[esRCE ? 'numeroTren' : 'routeShortName'] = [...opciones][0];
            return datos;
        }

        const rodaliesPorNumero = new WeakMap();
        function lineasDelTrenRegional(d, pi, e, numero, activos) {
            let indice = rodaliesPorNumero.get(d);
            if (!indice) {
                indice = new Map();
                d.pats.forEach((q, qi) => {
                    const linea = d.lines[q[0]][0];
                    if (!/^R[A-Z]?\d/.test(linea) || !String(d.stops[q[2][0]]?.[0]).startsWith('RCE:')) return;
                    d.trenes?.[qi]?.forEach((n, i) => {
                        if (n) (indice.get(n) || indice.set(n, []).get(n)).push([qi, 2 * i, linea]);
                    });
                });
                rodaliesPorNumero.set(d, indice);
            }
            const p = d.pats[pi], resultado = new Set();
            const codigos = q => q[2].map(z => String(d.stops[z][0]).split(':').pop());
            const origen = codigos(p);
            for (const [qi, j, linea] of indice.get(numero) || []) {
                const q = d.pats[qi];
                if (!activos.has(q[4][j])) continue;
                const destino = codigos(q);
                // Uno de los dos itinerarios debe encajar enteramente en
                // el otro, en el mismo sentido. Tres estaciones como mínimo
                // y como mucho tres minutos por parada (el GTFS puede
                // distinguir llegada y salida en el mismo andén).
                const pCorto = origen.length <= destino.length;
                const corta = pCorto ? origen : destino, larga = pCorto ? destino : origen;
                if (corta.length < 3) continue;
                for (let k = 0; k + corta.length <= larga.length; k++) {
                    if (!corta.every((c, i) => c === larga[k + i])) continue;
                    if (corta.every((_, i) => {
                        const tP = p[4][e + 1] + d._cum[pi][i + (pCorto ? 0 : k)];
                        const tQ = q[4][j + 1] + d._cum[qi][i + (pCorto ? k : 0)];
                        // Cuando Rodalies termina antes, su llegada final puede
                        // preceder la salida comercial tras una parada larga.
                        // Exigir el mismo origen y todas las horas anteriores.
                        const finParcial = !pCorto && k === 0 && corta.length >= 5 &&
                            corta.length < larga.length && i === corta.length - 1 &&
                            tP >= tQ && tP - tQ <= 10 &&
                            corta.slice(0, -1).every((_, z) =>
                                p[4][e + 1] + d._cum[pi][z] === q[4][j + 1] + d._cum[qi][z]);
                        return Math.abs(tP - tQ) <= 3 || finParcial;
                    })) resultado.add(linea);
                }
            }
            return resultado;
        }

        // Próximas salidas de una parada según horario. Mira el día de servicio de
        // hoy y el de ayer a la vez: los nocturnos codifican la madrugada como
        // horas 24-31 del día anterior, pero también hay viajes escritos como 01:30
        // del día siguiente, y de madrugada conviven los dos.
        function scheduleDepartures(d, idx, { color, mode, horizon = 480, lineFmt = (x => x), individuales = false, recientesMin = 0 }) {
            const now = new Date();
            const nowMin = now.getHours() * 60 + now.getMinutes();
            const dayKey = dt => dt.getFullYear() + String(dt.getMonth() + 1).padStart(2, '0') + String(dt.getDate()).padStart(2, '0');
            const today = new Date(now); today.setHours(0, 0, 0, 0);
            const yesterday = new Date(today.getTime() - 864e5);
            const days = [
                { start: today, off: 0, active: new Set(d.dates[dayKey(today)] || []) },
                { start: yesterday, off: 1440, active: new Set(d.dates[dayKey(yesterday)] || []) }
            ];

            const groups = new Map();
            const at = d._at.get(idx) || [];
            for (let n = 0; n < at.length; n += 2) {
                const pi = at[n], k = at[n + 1], p = d.pats[pi], cum = d._cum[pi];
                const desde = cum[k], hastaFinal = cum[cum.length - 1], sal = p[4];
                for (let e = 0; e < sal.length; e += 2) {
                    const svc = sal[e], dep = sal[e + 1] + desde;
                    for (const day of days) {
                        if (!day.active.has(svc)) continue;
                        const rel = dep - day.off;      // minutos desde la medianoche de hoy
                        if (rel < nowMin - recientesMin || rel > nowMin + horizon) continue;
                        const tren = mode === 'rsched' && d.trenes?.[pi]?.[e / 2]
                            ? datosExpedicion(d, pi, k, e, day.active) : null;
                        const regional = mode === 'rsched' && /^reg/i.test(d.lines[p[0]][0])
                            ? (tren?.routeShortName || lineaRegional(d, pi, day.active)) : null;
                        const clave = p[0] + '|' + p[1];
                        (groups.get(clave) || groups.set(clave, []).get(clave))
                            .push({ dep, rel, regional, estancia: d.estancias?.[pi]?.[e / 2], arrEnd: sal[e + 1] + hastaFinal, numeroTren: tren?.numeroTren, li: p[0], hi: p[1], pi, k,
                                    at: day.start.getTime() + dep * 60000 });
                    }
                }
            }

            const departures = [];
            groups.forEach(items => {
                items.sort((a, b) => a.rel - b.rel);
                // individuales (tren): una tarjeta por salida, no solo la
                // primera de cada línea+destino con la siguiente en letra
                // pequeña. El bus frecuente sigue agrupado por línea.
                const pasados = items.filter(f => f.rel < nowMin);
                const futuros = items.filter(f => f.rel >= nowMin);
                const elegidos = individuales
                    ? [...pasados.slice(-1), ...futuros]
                    : futuros.slice(0, 1);
                elegidos.forEach((f, fi) => {
                departures.push({
                    ...(f.regional ? { regionalRenfe: true } : {}),
                    ...(f.estancia ? {av:{duracion:f.arrEnd-f.dep, intermedias:f.estancia.length-f.k-2}} : {}),
                    numeroTren: f.numeroTren, line: f.regional || lineFmt(d.lines[f.li][0]), color, dest: d.heads[f.hi],
                    // Quién lleva la línea. Fuera de Barcelona nadie dice «L268»:
                    // dicen «la Hispano Igualadina». Viene en los horarios
                    // compilados (lines[2]) de FGC, Renfe y el bus de Catalunya.
                    op: (d.lines[f.li] || [])[2] || '',
                    mins: f.rel - nowMin, enMarcha: f.rel < nowMin,
                    arriveAt: f.at, sched: true,
                    next: (f.numeroTren ? t('Tren {n}', { n: f.numeroTren }) + ' · ' : '') +
                        t('Llegada a destino: {t}', { t: fmtSchedMin(f.arrEnd) }) +
                        (!individuales && items[1] ? ' · ' + t('Siguiente: {t}', { t: fmtSchedMin(items[1].dep) }) : ''),
                    occ: null,
                    itinKey: `${mode}:${f.pi}:${f.k}:${f.dep}`,
                    itin: { mode, li: f.li, hi: f.hi, dep: f.dep, pi: f.pi, k: f.k, idx, estancia:f.estancia }
                });
                });
            });
            return departures.sort((a, b) => a.arriveAt - b.arriveAt);
        }

        async function fetchHbusArrivals(stop) {
            const d = await ensureCatBus();
            let idx = stop.idx;
            if (idx === undefined) {
                idx = d.stops.findIndex(s => s[0] == stop.code);
                if (idx < 0) throw new Error(t('Parada no encontrada en los horarios.'));
                stop.idx = idx; stop.name = stop.name || d.stops[idx][1];
            }
            const departures = scheduleDepartures(d, idx, { color: HBUS_COLOR, mode: 'hbus', lineFmt: hbusLine });
            if (departures.length === 0) throw new Error(t('Sin salidas previstas en las próximas 8 horas en esta parada.'));
            return departures;
        }

        // --- 10D. CUÁNTO FALTA PARA CADA TRAMO, Y SI VA CON RETRASO ---
        // El planner de TMB da horarios teóricos (devuelve realTime: false), así
        // que el retraso hay que preguntárselo a la parada: iBus, iMetro o el
        // TRAM. Solo tiene sentido para lo que sale pronto; más allá de 20
        // minutos ninguna de esas fuentes sabe nada todavía.
        const LIVE_HORIZON_MIN = 20;
        const SAME_TRIP_MIN = 8;    // un paso más lejos que esto ya es otro vehículo

        function leaveText(at) {
            const secs = Math.round((at - Date.now()) / 1000);
            if (secs <= -90) return t('⏱ salió hace {m} min', { m: Math.round(-secs / 60) });
            if (secs <= 45) return t('⏱ ¡sale ya!');
            const mins = Math.round(secs / 60);
            return mins >= 90 ? t('⏱ sale en {h} h {m} min', { h: Math.floor(mins / 60), m: mins % 60 })
                              : t('⏱ sale en {m} min', { m: mins });
        }

        function legEtaHTML(leg, live) {
            const at = live ? live.at : leg.startTime;
            const gone = at < Date.now() - 90000;
            let tag = '';
            if (live) {
                const delay = Math.round((live.at - leg.startTime) / 60000);
                tag = delay >= 1 ? `<span class="leg-delay late">${t('+{m} min tarde', { m: delay })}</span>`
                    : (delay <= -1 ? `<span class="leg-delay early">${t('{m} min antes', { m: -delay })}</span>`
                                   : `<span class="leg-delay ok">${t('en hora')}</span>`);
            } else if (leg._lineDelays) {
                tag = `<span class="leg-delay late">${t('retrasos en la línea')}</span>`;
            }
            return `<span class="leg-eta${gone ? ' gone' : ''}" data-leave="${at}">${leaveText(at)}</span>${tag ? ' ' + tag : ''}`;
        }

        function nearestTramStop(lat, lon) {
            let best = null;
            TRAM_STOPS.forEach(([name, slat, slon, out, ret]) => {
                const dist = getDistance(lat, lon, slat, slon);
                if (dist <= 250 && (!best || dist < best.dist)) best = { dist, stop: { name, out, ret } };
            });
            return best && best.stop;
        }

        // Paso real de este tramo según la parada de subida, o null si no se sabe
        async function legLive(leg) {
            const mins = (leg.startTime - Date.now()) / 60000;
            if (!(mins > -3 && mins <= LIVE_HORIZON_MIN)) return null;
            // FGC publica cada viaje en directo: se busca el mismo tren (misma
            // estación, mismo destino) y se da su hora prevista
            if (leg.agencyName === 'FGC') {
                const cod = String((leg.from || {}).codigo || '').split(':').pop();
                if (!cod) return null;
                const rt = await fgcRt().catch(() => []);
                const d = fgcSchedData;
                const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
                const nombreDe = c => { const e = d && d.stops.find(x => String(x[0]).split(':').pop() === c); return e ? e[1] : ''; };
                let best = null;
                rt.forEach(v => {
                    const p = v.paradas.find(q => q.estacion === cod);
                    const hora = p && (p.sale || p.llega);
                    if (!hora) return;
                    if (norm(nombreDe(v.paradas[v.paradas.length - 1].estacion)) !== norm(leg.headsign)) return;
                    const diff = Math.abs(hora - leg.startTime);
                    if (!best || diff < best.diff) best = { diff, at: hora, id: v.id };
                });
                if (!best || best.diff > SAME_TRIP_MIN * 60000) return null;
                // ya sabemos qué tren es: si lleva aviso (enlace en bus, solo los
                // tres primeros coches), se dice aquí y no solo en la parada
                const av = ((await fgcAvisos().catch(() => new Map())).get(best.id) || [])[0];
                return { at: best.at, aviso: av ? av.texto : null };
            }
            let deps = null;
            try {
                if (leg.mode === 'BUS' && leg.from.stopCode) {
                    deps = await liveBusArrivals({ code: leg.from.stopCode });
                } else if (leg.mode === 'SUBWAY' && leg.from.stopCode) {
                    deps = await fetchMetroArrivals({ id: leg.from.stopCode });
                } else if (leg.mode === 'TRAM' && leg.from.lat != null) {
                    const st = nearestTramStop(leg.from.lat, leg.from.lon);
                    if (st) deps = await fetchTramArrivals(st);
                }
            } catch { return null; }        // L9/L10 y compañía no dan tiempo real
            if (!deps || !deps.length) return null;

            const line = String(leg.routeShortName || '').toUpperCase();
            const pool = deps.filter(d => String(d.line).toUpperCase() === line);
            if (!pool.length) return null;
            // con dos sentidos en la misma parada, manda el destino del tramo
            const head = String(leg.headsign || '').toLowerCase().slice(0, 8);
            const byDest = head ? pool.filter(d => String(d.dest || '').toLowerCase().includes(head)) : [];
            const cands = byDest.length ? byDest : pool;

            let best = null;
            cands.forEach(d => {
                const diff = Math.abs(d.arriveAt - leg.startTime);
                if (!best || diff < best.diff) best = { diff, at: d.arriveAt, occ: d.occ };
            });
            // si el paso más cercano se va a más de 8 minutos del horario, es otro
            // vehículo distinto del que propone la ruta: mejor no decir nada
            return (best && best.diff <= SAME_TRIP_MIN * 60000) ? { at: best.at, occ: best.occ } : null;
        }

        // Rellena la cuenta atrás real de cada tramo en cuanto se resuelve
        function fillLegLive(it, container) {
            it.legs.forEach(async (l, i) => {
                if (!l.transitLeg) return;
                const slot = container.querySelector(`.jstep-live[data-leg="${i}"]`);
                if (!slot) return;
                const live = await legLive(l).catch(() => null);
                if (live && container.isConnected) {
                    const coches = live.occ && live.occ.coches ? barrasCoches(live.occ.coches) : '';
                    slot.innerHTML = legEtaHTML(l, live)
                        + (coches ? ` <span class="occ-badge">${live.occ.icon || '👥'} ${esc(live.occ.label)}${coches}</span>` : '')
                        + (live.aviso ? ` <span class="occ-badge occ-high">⚠️ ${esc(live.aviso)}</span>` : '');
                }
            });
        }

        // --- 10E. USO: QUÉ PARADAS ABRES Y A QUÉ HORAS ---
        // Se guarda en el propio móvil. El panel "Ahora mismo" que lo pintaba se
        // quitó (ocupaba media pantalla); queda para saber si ya habías usado la
        // app y no recibirte con la bienvenida de la primera vez.
        const USO_KEY = 'busbcn_uso_v1';
        const franja = h => Math.floor(h / 2);          // franjas de dos horas
        const tipoDia = d => (d.getDay() === 0 || d.getDay() === 6) ? 'f' : 'l';

        function getUso() {
            try { return JSON.parse(localStorage.getItem(USO_KEY)) || {}; } catch { return {}; }
        }

        function logUso(stop) {
            if (!stop || !stop.type) return;
            const uso = getUso();
            const k = stopKey(stop);
            const ahora = new Date();
            const e = uso[k] || { n: 0, h: {}, d: {}, stop: null };
            e.n++;
            e.h[franja(ahora.getHours())] = (e.h[franja(ahora.getHours())] || 0) + 1;
            e.d[tipoDia(ahora)] = (e.d[tipoDia(ahora)] || 0) + 1;
            e.t = Date.now();
            e.stop = { type: stop.type, name: stop.name, code: stop.code, id: stop.id,
                       out: stop.out, ret: stop.ret, lat: stop.lat, lon: stop.lon,
                       dirs: stop.dirs, lines: stop.lines, idx: stop.idx };
            uso[k] = e;
            // nos quedamos con las 25 paradas más usadas: esto no debe crecer sin fin
            const top = Object.entries(uso).sort((a, b) => b[1].n - a[1].n).slice(0, 25);
            try { localStorage.setItem(USO_KEY, JSON.stringify(Object.fromEntries(top))); } catch {}
        }

        // --- 10F. VUELTA A CASA: HASTA CUÁNDO PUEDES QUEDARTE ---
        // La pregunta de cualquier noche no es "¿cómo vuelvo?" sino "¿cuánto me
        // queda de metro?" y "¿hasta qué hora hay algo?". Con el planner se puede
        // responder: se busca a ojo de buen cubero, por bisección, la última
        // salida que llega a casa sin NitBus, y la última de la noche.
        const HOME_KEY = 'busbcn_home_v1';
        let homePickMode = false, homeInfoMemo = null;

        // El otro sitio de siempre: el trabajo. Con los dos guardados, la app sabe
        // el trayecto que haces cada día sin que escribas nada.
        const WORK_KEY = 'busbcn_work_v1';
        function getWork() {
            try { return JSON.parse(localStorage.getItem(WORK_KEY)); } catch { return null; }
        }
        function setWork(w) {
            try { localStorage.setItem(WORK_KEY, JSON.stringify(w)); } catch {}
            renderHomeRow();
            showToast(t('💼 Trabajo guardado'));
            renderCommute();
            avisaParadasTuyas().catch(() => {});
        }

        function getHome() {
            try { return JSON.parse(localStorage.getItem(HOME_KEY)); } catch { return null; }
        }
        function setHome(h) {
            try { localStorage.setItem(HOME_KEY, JSON.stringify(h)); } catch {}
            homeInfoMemo = null;
            renderHomeRow();
            showToast(t('🏠 Casa guardada'));
            renderCommute();
            avisaParadasTuyas().catch(() => {});
        }
        function clearHome() {
            try { localStorage.removeItem(HOME_KEY); } catch {}
            homeInfoMemo = null;
            renderHomeRow();
        }

        const esNocturna = it => it.legs.some(l => l.transitLeg && /^N\d/i.test(l.routeShortName || ''));

        // El planner de TMB tarda de 3 a 5 s por pregunta. La misma pregunta en el
        // mismo minuto (recalcular, la Alternativa, los relevos) no se repite.
        // Y nunca de la caché del navegador: TMB lo sirve con max-age=10800, y la
        // misma URL "para ahora" devolvía el plan de hace tres horas, con todas
        // las rutas en el pasado (al recalcular, desaparecían).
        const planMemo = new Map();   // url → { t, p }
        function planPedido(url) {
            const ahora = Date.now();
            const hit = planMemo.get(url);
            if (hit && ahora - hit.t < 60000) return hit.p.then(l => l.map(it => ({ ...it })));
            if (planMemo.size > 80) for (const [k, v] of planMemo) if (ahora - v.t > 60000) planMemo.delete(k);
            const p = fetch(url, { cache: 'no-store' }).then(r => r.ok ? r.json() : null)
                .then(d => (d && d.plan && d.plan.itineraries) || [])
                .catch(() => { planMemo.delete(url); return []; });
            planMemo.set(url, { t: ahora, p });
            return p.then(l => l.map(it => ({ ...it })));
        }

        async function planAt(origin, dest, whenMs) {
            const d = new Date(whenMs), p2 = n => String(n).padStart(2, '0');
            const url = `${RELAY}/tmb/v1/planner/plan` +
                `?fromPlace=${origin.lat},${origin.lon}&toPlace=${dest.lat},${dest.lon}` +
                `&mode=TRANSIT,WALK&numItineraries=3&locale=es&showIntermediateStops=true` +
                `&date=${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${d.getFullYear()}&time=${p2(d.getHours())}:${p2(d.getMinutes())}`;
            return (await planPedido(url)).filter(x => x.legs.some(l => l.transitLeg));
        }

        // Bisección: la última salida, dentro de `horas`, que cumple el filtro
        async function ultimaSalida(origin, dest, horas, filtro) {
            let lo = Date.now(), hi = Date.now() + horas * 3600000, mejor = null;
            for (let i = 0; i < 6; i++) {
                const mid = Math.round((lo + hi) / 2);
                let its = [];
                try { its = (await planAt(origin, dest, mid)).filter(filtro); } catch {}
                if (its.length) {
                    const cand = its.reduce((a, b) => a.startTime <= b.startTime ? a : b);
                    if (!mejor || cand.startTime > mejor.startTime) mejor = cand;
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            return mejor;
        }

        // La primera salida, dentro de `horas`, que cumple el filtro
        async function primeraSalida(origin, dest, horas, filtro) {
            let lo = Date.now(), hi = Date.now() + horas * 3600000, mejor = null;
            for (let i = 0; i < 6; i++) {
                const mid = Math.round((lo + hi) / 2);
                let its = [];
                try { its = (await planAt(origin, dest, mid)).filter(filtro); } catch {}
                if (its.length) {
                    const cand = its.reduce((a, b) => a.startTime <= b.startTime ? a : b);
                    if (!mejor || cand.startTime < mejor.startTime) mejor = cand;
                    hi = mid;
                } else {
                    lo = mid;
                }
            }
            return mejor;
        }

        // Todo lo que hace falta para la tarjeta, cacheado 10 minutos
        async function homeInfo(origin, home) {
            const clave = `${origin.lat.toFixed(3)},${origin.lon.toFixed(3)}|${Math.floor(Date.now() / 600000)}`;
            if (homeInfoMemo && homeInfoMemo.clave === clave) return homeInfoMemo.datos;
            // gatherJourneys y no planAt: desde Altafulla la vuelta a casa existe,
            // pero la arman Renfe, la Hispano o un relevo, no el planner de TMB
            const ahoraIts = await gatherJourneys(origin, home).catch(() => []);
            const lejos = getDistance(origin.lat, origin.lon, home.lat, home.lon) > 30000;
            const datos = { ahora: ahoraIts[0] || null, rapido: undefined, primero: undefined, lejos };
            homeInfoMemo = { clave, datos };
            // fuera del área de TMB, la cuenta atrás del último metro no significa
            // nada: ni se pregunta (son doce peticiones para nada)
            if (lejos) { datos.rapido = null; datos.primero = null; return datos; }
            // la búsqueda va después, para no hacer esperar a la tarjeta
            (async () => {
                datos.rapido = await ultimaSalida(origin, home, 5, it => !esNocturna(it)).catch(() => null);
                pintarHomeCard();
                if (!datos.rapido) {
                    // ya ha cerrado: lo útil ahora es a qué hora vuelve a abrir
                    datos.primero = await primeraSalida(origin, home, 9, it => !esNocturna(it)).catch(() => null);
                } else {
                    datos.primero = null;
                }
                pintarHomeCard();
            })();
            return datos;
        }

        let homeCardDatos = null;
        let homeCardSeq = 0;   // cerrar casa invalida cálculos que aún vuelan
        function ocultaHomeCard() {
            homeCardSeq++;
            homeCardDatos = null;
            const caja = document.getElementById('homeCard');
            if (caja) caja.style.display = 'none';
        }
        function pintarHomeCard() {
            const caja = document.getElementById('homeCard');
            if (!caja || !homeCardDatos) return;
            const { home, datos } = homeCardDatos;
            const linea = it => it.legs.filter(l => l.transitLeg).map(l => l.routeShortName || l.mode).join(' + ');

            let cuerpo = '';
            if (datos.ahora) {
                cuerpo += `<div class="home-row">
                    <span class="home-k">${esc(t('Ahora'))}</span>
                    <span class="home-v"><b>${Math.round(datos.ahora.duration / 60)} ${esc(t('min'))}</b> · ${esc(linea(datos.ahora))}</span>
                </div>`;
            }
            // la clave: cuánto queda de transporte "normal" antes de tirar de nocturnos
            if (datos.lejos) {
                cuerpo += `<div class="home-row"><span class="home-k">${esc(t('Llegada'))}</span>
                    <span class="home-v">${datos.ahora ? `<b>${fmtTime(datos.ahora.endTime)}</b>` : esc(t('sin combinación ahora mismo'))}</span></div>`;
            } else if (datos.rapido === undefined) {
                cuerpo += `<div class="home-row"><span class="home-k">${esc(t('Último sin NitBus'))}</span>
                    <span class="home-v home-load"><span class="loader-small"></span></span></div>`;
            } else if (datos.rapido) {
                const t0 = datos.rapido.startTime;
                const quedan = Math.round((t0 - Date.now()) / 60000);
                const urgencia = quedan <= 10 ? 'urge' : (quedan <= 30 ? 'pronto' : 'ok');
                cuerpo += `<div class="home-row">
                    <span class="home-k">${esc(t('Último sin NitBus'))}</span>
                    <span class="home-v"><b>${fmtTime(t0)}</b> · ${esc(linea(datos.rapido))}</span>
                </div>
                <div class="home-deadline ${urgencia}">
                    <span class="leg-eta" data-leave="${t0}">${leaveText(t0)}</span>
                    <span class="home-hint">${esc(quedan <= 30 ? t('si lo pierdes, toca NitBus') : t('después, NitBus'))}</span>
                </div>`;
            } else {
                cuerpo += `<div class="home-deadline urge">
                    <span>🌙 ${esc(t('El metro y el bus de día ya han cerrado'))}</span>
                    ${datos.ahora && esNocturna(datos.ahora) ? `<span class="home-hint">${esc(t('vuelves en NitBus'))}</span>` : ''}
                </div>`;
            }
            // con el metro cerrado, lo que de verdad quieres saber es cuándo vuelve
            if (datos.lejos) {
                // nada que añadir: el último metro no pinta nada a 100 km
            } else if (datos.rapido === null && datos.primero === undefined) {
                cuerpo += `<div class="home-row"><span class="home-k">${esc(t('Primer metro'))}</span>
                    <span class="home-v home-load"><span class="loader-small"></span></span></div>`;
            } else if (datos.primero) {
                const p = datos.primero;
                cuerpo += `<div class="home-row">
                    <span class="home-k">${esc(t('Primer metro'))}</span>
                    <span class="home-v"><b>${fmtTime(p.startTime)}</b> · ${esc(linea(p))} · ${Math.round(p.duration / 60)} ${esc(t('min'))}</span>
                </div>`;
            }

            caja.innerHTML = `
                <div class="home-head">
                    <span class="home-ico">🏠</span>
                    <div class="home-title">${esc(t('Vuelta a casa'))}
                        <div class="home-sub">${esc(home.name || '')}</div></div>
                    <button class="home-edit" onclick="event.stopPropagation(); pedirCasa()" aria-label="${esc(t('Cambiar casa'))}">✎</button>
                    <button class="home-cerrar" onclick="event.stopPropagation(); cierraCasa()" aria-label="${esc(t('Cerrar'))}">✕</button>
                </div>
                ${cuerpo}
                <button class="btn btn-search home-go" onclick="planTo(${home.lat}, ${home.lon}, ${JSON.stringify(home.name || 'Casa').replace(/"/g, '&quot;')})">${esc(t('Ver la ruta a casa'))}</button>`;
        }

        /* SE PUEDE CERRAR. La tarjeta de la vuelta a casa salta sola a partir
           de las siete de la tarde y no tenía ninguna forma de quitarla de en
           medio: arrancabas la app y te tapaba el mapa, que es justo lo que
           habías ido a mirar. Ahora se cierra con la ✕ y no vuelve en ocho
           horas, el tiempo de una noche. Y no se pierde nada: el botón 🏠 del
           buscador sigue calculando la ruta a casa cuando la quieras. */
        const CASA_MUDA_KEY = 'somhi_casa_oculta';
        const CASA_MUDA_H = 8;
        function casaSilenciada() {
            try {
                const t0 = +localStorage.getItem(CASA_MUDA_KEY) || 0;
                return Date.now() - t0 < CASA_MUDA_H * 3600000;
            } catch { return false; }
        }
        function cierraCasa() {
            ocultaHomeCard();
            cierraDialogoCasa();
            try { localStorage.setItem(CASA_MUDA_KEY, String(Date.now())); } catch {}
            if (window.Sheet && window.Sheet.repasa) window.Sheet.repasa();
        }

        // --- LA VENTANA DE LA CASA, CENTRADA --------------------------------
        // Dentro del panel lateral, cualquier cosa de la casa abría el panel y
        // apartaba la columna de botones del mapa. Así que lo que hace falta se
        // MUDA aquí mientras la ventana está abierta y vuelve a su sitio al
        // cerrarla: nada se duplica, y el buscador sigue siendo el mismo.
        const casaMudanza = [];
        function alDialogoCasa(el) {
            if (!el || !el.parentNode) return;
            casaMudanza.push({ el, padre: el.parentNode, antes: el.nextSibling });
            document.querySelector('#casaDialog .casa-dialog-cuerpo').appendChild(el);
        }
        function abreDialogoCasa(conBuscador) {
            if (document.getElementById('casaDialog').style.display !== 'none') return;
            if (conBuscador) alDialogoCasa(document.querySelector('.search-bar'));
            alDialogoCasa(document.getElementById('homeRow'));
            alDialogoCasa(document.getElementById('homeCard'));
            document.getElementById('casaDialog').style.display = 'flex';
            if (window.Sheet && window.Sheet.repasa) window.Sheet.repasa();
        }
        function cierraDialogoCasa() {
            // Cerrar la ventana también cierra su tarjeta: si solo se mudaba
            // de vuelta al panel, seguía visible allí y parecía que la ✕ (o
            // «Mostra la ruta a casa») no había cerrado nada (foto v188).
            ocultaHomeCard();
            const d = document.getElementById('casaDialog');
            if (!d || d.style.display === 'none') {
                if (window.Sheet && window.Sheet.repasa) window.Sheet.repasa();
                return;
            }
            d.style.display = 'none';
            // Se devuelve en orden inverso para que cada uno caiga donde estaba
            while (casaMudanza.length) {
                const m = casaMudanza.pop();
                m.padre.insertBefore(m.el, m.antes);
            }
            homePickMode = false;
            casaPendiente = null;
            renderHomeRow();
            cierraBuscador();
            if (window.Sheet && window.Sheet.repasa) window.Sheet.repasa();
        }
        document.addEventListener('keydown', e => { if (e.key === 'Escape') cierraDialogoCasa(); });

        // El botón de casa del mapa: enseña la tarjeta. Si aún no hay casa
        // guardada, lo primero es preguntarla; editarla después se hace con el
        // lápiz de la propia tarjeta.
        function abreCasa() {
            if (!getHome()) { editaCasa(); return; }
            abreDialogoCasa(false);
            renderHomeCard(true);
        }

        async function renderHomeCard(aPeticion) {
            const miTarjeta = ++homeCardSeq;
            const caja = document.getElementById('homeCard');
            const home = getHome();
            if (!caja) return;
            if (!home) { caja.style.display = 'none'; return; }
            // Pedida a mano no se discute: ni la hora ni la ✕ de antes la
            // frenan, porque acabas de pedirla tú.
            if (!aPeticion) {
                const hora = new Date().getHours();
                if (!(hora >= 19 || hora < 6) || casaSilenciada()) { caja.style.display = 'none'; return; }
            }
            caja.style.display = 'block';
            caja.innerHTML = `<div class="home-head"><span class="home-ico">🏠</span>
                <div class="home-title">${esc(t('Vuelta a casa'))}
                    <div class="home-sub">${esc(t('Calculando…'))}</div></div></div>`;
            // Pedida a mano, callarse es el peor desenlace: el botón parece
            // roto. Si no se puede, se dice por qué en el aviso (que se cierra).
            const rinde = motivo => {
                if (miTarjeta !== homeCardSeq) return;   // ya se cerró: no resucitar
                caja.style.display = 'none';
                if (aPeticion) { cierraDialogoCasa(); showError(esc(t(motivo))); }
                if (window.Sheet && window.Sheet.repasa) window.Sheet.repasa();
            };
            let origin;
            try { origin = await ensureOrigin(); }
            catch { rinde('No sé dónde estás: revisa el permiso de ubicación.'); return; }
            if (miTarjeta !== homeCardSeq) return;
            const datos = await homeInfo(origin, home).catch(() => null);
            if (miTarjeta !== homeCardSeq) return;
            // sin planner (o sin red) no hay nada que contar: mejor no dejar una
            // tarjeta vacía ocupando la mitad de la pantalla
            if (!datos || (!datos.ahora && datos.rapido === null)) {
                rinde('Ahora mismo no encuentro ninguna ruta hasta tu casa.'); return;
            }
            homeCardDatos = { home, datos };
            pintarHomeCard();
        }

        // --- 11. CORRESPONDENCIAS EN CADA PARADA DEL RECORRIDO ---
        // correspondencias.json (scripts/build_corresp.py) dice, para cada parada
        // de bus, con qué líneas se enlaza ahí. Se pide al abrir un recorrido.
        let correspData = null, correspReq = null;
        // Accesos de cada estación de metro (nombre, dónde están, ascensores y si
        // son accesibles). Se piden en vivo a TMB —34 KB comprimidos— porque un
        // ascensor nuevo o un acceso cerrado no esperan a la próxima compilación.
        // Queda una copia guardada solo para arrancar rápido y funcionar sin
        // cobertura, y siempre se vuelve a comprobar por detrás.
        const ACCESOS_KEY = 'busbcn_accesos_v1';
        let accesosData = null, accesosReq = null;
        function ensureAccesos() {
            if (accesosData !== null && accesosReq === null) pideAccesos();   // por detrás, lo de ahora
            if (accesosData !== null) return Promise.resolve(accesosData);
            try {
                const guardado = JSON.parse(localStorage.getItem(ACCESOS_KEY));
                if (guardado && guardado.e) accesosData = guardado;
            } catch {}
            const pedido = pideAccesos();
            return accesosData !== null ? Promise.resolve(accesosData) : pedido;
        }
        function pideAccesos() {
            if (accesosReq) return accesosReq;
            const pide = u => fetch(u, { cache: 'no-store' }).then(r => r.ok ? r.json() : null);
            accesosReq = Promise.all([
                pide(`${RELAY}/tmb/v1/transit/linies/metro/estacions`),
                pide(`${RELAY}/tmb/v1/transit/linies/metro/estacions/accessos`)
            ]).then(([estaciones, accesos]) => {
                const e = {};
                ((estaciones || {}).features || []).forEach(f => {
                    const p = f.properties, code = String(p.CODI_ESTACIO);
                    const ficha = e[code] || (e[code] = { n: p.NOM_ESTACIO || '?', l: {}, a: [] });
                    ficha.l[p.NOM_LINIA] = p.NOM_TIPUS_ACCESSIBILITAT === 'Accessible' ? 1 : 0;
                });
                const vistos = new Set();
                ((accesos || {}).features || []).forEach(f => {
                    const p = f.properties, code = String(p.CODI_ESTACIO);
                    const clave = code + '|' + p.NOM_ACCES;
                    const c = (f.geometry || {}).coordinates;
                    if (!e[code] || vistos.has(clave) || !c) return;
                    vistos.add(clave);
                    e[code].a.push([p.NOM_ACCES || '?', +c[1].toFixed(5), +c[0].toFixed(5),
                                    +(p.NUM_ASCENSORS || 0), p.NOM_TIPUS_ACCESSIBILITAT === 'Accessible' ? 1 : 0]);
                });
                if (Object.keys(e).length < 100) return accesosData;      // respuesta a medias: nos quedamos con lo que había
                accesosData = { v: new Date().toISOString().slice(0, 10), e };
                try { localStorage.setItem(ACCESOS_KEY, JSON.stringify(accesosData)); } catch {}
                return accesosData;
            }).catch(() => accesosData).finally(() => { accesosReq = null; });
            return accesosReq;
        }
        const accesosYa = () => (accesosData && accesosData.e) || null;
        // ¿Se puede entrar o salir de esta estación sin escaleras? (con el
        // ascensor averiado, no: eso lo dicen los avisos en tiempo real)
        function estacionAccesible(code) {
            const e = accesosYa();
            const ficha = e && e[String(code)];
            if (!ficha) return null;                       // sin dato: no se penaliza
            const accesible = Object.values(ficha.l || {}).some(x => x) && ficha.a.some(a => a[4]);
            if (!accesible) return false;
            const averia = (avisosYa().estaciones.get(String(code)) || []).some(a => a.efecto === 'PP8');
            return !averia;
        }
        function accesoAccesible(code) {
            const e = accesosYa();
            const ficha = e && e[String(code)];
            if (!ficha) return null;
            return ficha.a.find(a => a[4]) || null;
        }

        function ensureCorresp() {
            if (correspData !== null) return Promise.resolve(correspData);
            correspReq = correspReq || fetch('./correspondencias.json')
                .then(r => r.ok ? r.json() : null)
                .then(d => (correspData = d || false))
                .catch(() => (correspData = false));
            return correspReq;
        }

        // Enlaces de una parada, sin la línea en la que ya vas. Por código de
        // parada, y si no lo tenemos (recorridos que solo traen coordenadas),
        // por cercanía.
        function correspAt(node, skipLine) {
            if (!correspData) return [];
            let entry = node.code != null ? correspData.s[String(node.code)] : null;
            if (!entry && node.lat != null) {
                let best = null;
                for (const k in correspData.s) {
                    const e = correspData.s[k];
                    if (Math.abs(e[0] - node.lat) > .0006 || Math.abs(e[1] - node.lon) > .0008) continue;
                    const dist = getDistance(node.lat, node.lon, e[0], e[1]);
                    if (dist <= 50 && (!best || dist < best.dist)) best = { dist, e };
                }
                entry = best && best.e;
            }
            if (!entry) return [];
            const skip = String(skipLine || '').toUpperCase();
            return entry[2].filter(l => l[0].toUpperCase() !== skip);
        }

        // Las otras líneas de metro de una estación: el listado de estaciones de
        // TMB (cacheado) ya trae los pictogramas de cada una
        function metroLinksAt(pt, skipLine, stations) {
            if (pt.lat == null) return [];
            let best = null;
            (stations || []).forEach(st => {
                const dist = getDistance(pt.lat, pt.lon, st.lat, st.lon);
                if (dist <= 250 && (!best || dist < best.dist)) best = { dist, st };
            });
            if (!best) return [];
            const skip = String(skipLine || '').toUpperCase();
            return (String(best.st.lines || '').match(/L\d+[NS]?|FM/g) || [])
                .filter(l => l.toUpperCase() !== skip)
                .map(l => [l, metroColor(l), 'M']);
        }

        // Distintivos a la derecha de la parada. Los de tren y metro van con la
        // esquina cuadrada y los de bus redondeados, como en la señalética.
        // Se pintan todas las líneas; las que no caben quedan ocultas hasta que
        // pulsas el "+N", y cada distintivo abre el recorrido de esa línea.
        function correspHTML(lines, max = 4) {
            if (!lines || !lines.length) return '';
            const rest = lines.length - max;
            const badges = lines.map(([name, color, kind], i) =>
                `<button class="corresp-badge${kind === 'B' ? ' bus' : ''}${i >= max ? ' extra' : ''}"
                    style="background:${color.startsWith('#') ? color : '#' + color}"
                    onclick="event.stopPropagation(); openLineSheet('${esc(name).replace(/'/g, "\\'")}', '${color}', '${kind}')"
                    title="${esc(t('Ver el recorrido de la línea {l}', { l: name }))}">${esc(name)}</button>`).join('');
            return `<div class="node-corresp">${badges}` +
                (rest > 0 ? `<button class="corresp-more" onclick="event.stopPropagation(); this.parentElement.classList.toggle('open')">+${rest}</button>` : '') +
                '</div>';
        }

        // --- 11A-bis. RECORRIDO COMPLETO DE UNA LÍNEA ---
        // Al tocar el distintivo de una correspondencia se abre su recorrido
        // entero. Cada red guarda sus paradas en un sitio distinto.
        let metroLineCodes = null;

        async function getMetroLineCodes() {
            if (metroLineCodes) return metroLineCodes;
            const res = await fetch(`${RELAY}/tmb/v1/transit/linies/metro`);
            if (!res.ok) throw new Error(t('Línea no disponible'));
            const data = await res.json();
            metroLineCodes = {};
            data.features.forEach(f => { metroLineCodes[String(f.properties.NOM_LINIA).toUpperCase()] = f.properties.CODI_LINIA; });
            return metroLineCodes;
        }

        // Paradas de una línea, sea de la red que sea. Devuelve [{name, lat, lon, stop}]
        async function lineStops(name, kind) {
            const up = String(name).toUpperCase();
            if (kind === 'M') {
                const codes = await getMetroLineCodes();
                if (!codes[up]) throw new Error(t('Línea no disponible'));
                const nodes = await metroItinerary({ lineCode: codes[up], stationId: null });
                const est = await getMetroStations().catch(() => []);
                return nodes.map(n => {
                    const e = est.find(x => getDistance(n.lat, n.lon, x.lat, x.lon) < 200);
                    return { ...n, stop: e ? { type: 'metro', id: e.id, name: e.name, lines: e.lines, lat: e.lat, lon: e.lon } : null };
                });
            }
            if (kind === 'T') {
                const num = up.replace(/\D/g, '');
                const stops = TRAM_LINES[num];
                if (!stops) throw new Error(t('Línea no disponible'));
                return stops.map(([nm, lat, lon]) => {
                    const s = TRAM_STOPS.find(x => x[0] === nm);
                    return { name: nm, lat, lon, stop: s ? { type: 'tram', name: nm, out: s[3], ret: s[4], lat, lon } : null };
                });
            }
            if (kind === 'R') {
                const conLinea = RENFE_STATIONS.filter(st => (st[4] || []).some(d => d[0] === up));
                if (conLinea.length < 2) throw new Error(t('Línea no disponible'));
                // los dos extremos salen de los destinos que publica la propia línea
                const terminales = [...new Set(conLinea.flatMap(st => (st[4] || []).filter(d => d[0] === up).map(d => d[1])))];
                const ini = RENFE_STATIONS.find(st => st[0] === terminales[0]) || conLinea[0];
                const fin = RENFE_STATIONS.find(st => st[0] === terminales[1]) || conLinea[conLinea.length - 1];
                const nodes = renfeChain(
                    { code: ini[0], name: ini[1], lat: ini[2], lon: ini[3] },
                    { code: fin[0], name: fin[1], lat: fin[2], lon: fin[3] }, up);
                return nodes.map(n => {
                    const st = RENFE_STATIONS.find(x => x[1] === n.name);
                    return { ...n, stop: st ? { type: 'train', code: st[0], name: st[1], dirs: st[4], lat: st[2], lon: st[3] } : null };
                });
            }
            if (kind === 'F') {
                // FGC no publica el trazado de la línea, solo los trenes de hoy:
                // se agregan las paradas por las que pasan, ordenadas por su sitio
                // en el recorrido. Puede quedar corto (de madrugada circulan pocos),
                // así que la ventana lo avisa.
                const url = `${FGC_API}/viajes-de-hoy/records?where=${encodeURIComponent(`route_short_name="${up}"`)}` +
                    `&select=${encodeURIComponent('stop_name,stop_lat,stop_lon,max(stop_sequence) as seq')}` +
                    `&group_by=${encodeURIComponent('stop_name,stop_lat,stop_lon')}&order_by=seq&limit=100`;
                const data = await fetch(url).then(r => r.ok ? r.json() : null).catch(() => null);
                const rs = (data && data.results) || [];
                if (rs.length < 2) throw new Error(t('Línea no disponible'));
                const nodos = rs.map(r => {
                    const est = FGC_STATIONS.find(x => x[1] === r.stop_name);
                    return {
                        name: r.stop_name, lat: r.stop_lat, lon: r.stop_lon,
                        stop: est ? { type: 'fgc', code: est[0], name: est[1], lat: est[2], lon: est[3] } : null
                    };
                });
                nodos.parcial = true;   // no es el recorrido oficial, son los trenes de hoy
                return nodos;
            }
            if (kind === 'B') {
                try {   // primero la red de TMB
                    const data = await busLineStops(await getBusLineCode(up));
                    const feats = data.features.filter(f => f.properties.SENTIT === data.features[0].properties.SENTIT);
                    if (feats.length > 1) return feats
                        .sort((a, b) => a.properties.ORDRE - b.properties.ORDRE)
                        .map(f => ({
                            name: f.properties.NOM_PARADA, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
                            stop: { type: 'bus', code: String(f.properties.CODI_PARADA), name: f.properties.NOM_PARADA,
                                    lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }
                        }));
                } catch { /* no es de TMB: probamos con AMB */ }
                const [lineas, paradas] = await Promise.all([ensureAmbLines(), ensureAmbStops()]);
                const ruta = lineas && (lineas.r || []).find(r => String(r[0]).toUpperCase() === up);
                if (!ruta) throw new Error(t('Línea no disponible'));
                const byCode = new Map(paradas.map(x => [x[0], x]));
                return ruta[2].map(c => byCode.get(c)).filter(Boolean).map(x => ({
                    name: x[1], lat: x[2], lon: x[3],
                    stop: { type: 'bus', code: x[0], name: x[1], lat: x[2], lon: x[3] }
                }));
            }
            throw new Error(t('Línea no disponible'));
        }

        // --- METRO EN VIVO ---
        // iMetro dice, estación por estación, en cuántos minutos llega el próximo
        // tren. Cruzando eso con el tiempo que se tarda de una estación a la
        // siguiente (del GTFS), sale DÓNDE está cada tren ahora mismo: si al
        // próximo le faltan 40 s para una estación y el tramo dura 2 min, va por
        // dos tercios del tramo. Ninguna de las dos fuentes lo dice por separado.
        const normDest = x => String(x || '').toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

        async function metroLineState(line) {
            const lines = await ensureTmbLines();
            const dirs = ((lines && lines.r) || []).filter(r => String(r[0]).toUpperCase() === String(line).toUpperCase());
            if (!dirs.length) throw new Error(t('Línea no disponible'));
            const stops = await ensureTmbStops();
            const byCode = new Map(stops.map(x => [x[0], x]));

            // una petición por estación, en paralelo (27 tardan menos de un segundo)
            const codigos = [...new Set(dirs.flatMap(d => d[2]))];
            const vivo = new Map();
            let contestadas = 0;
            /* v250: las ~27 estaciones de la línea, en UNA petición.
             * Abrir este panel costaba 27 viajes al relé de golpe, y se
             * repetía cada 30 s mientras estuviera abierto. Si el relé aún
             * no tiene la ruta agrupada, se vuelve a una por estación. */
            const unaAUna = async () => {
                await Promise.all(codigos.map(async c => {
                    try {
                        const res = await fetch(`${RELAY}/tmb/v1/imetro/estacions/${c.replace(/^m/, '')}`);
                        if (res.ok) {
                            const datos = await res.json(), edad = window.FrescuraRele(res);
                            if (Array.isArray(datos) && !edad.obsoleto) { vivo.set(c, datos); contestadas++; }
                        }
                    } catch { /* una estación sin datos no rompe el resto */ }
                }));
            };
            try {
                const res = await fetch(`${RELAY}/tmb/vivo?metro=${encodeURIComponent(
                    codigos.map(c => c.replace(/^m/, '')).join(','))}`, { cache: 'no-store' });
                const tanda = res.ok ? await res.json() : null;
                if (tanda && tanda.metro) {
                    codigos.forEach(c => {
                        const e = tanda.metro[c.replace(/^m/, '')];
                        if (Array.isArray(e?.d) && !e.obsoleto) { vivo.set(c, e.d); contestadas++; }
                    });
                } else { await unaAUna(); }
            } catch { await unaAUna(); }

            const sentidos = dirs.slice(0, 2).map(([, destino, codes, tiempos]) => {
                const paradas = codes.map(c => {
                    const st = byCode.get(c);
                    return { code: c, name: st ? st[1] : c, lat: st ? st[2] : null, lon: st ? st[3] : null };
                });
                // el próximo tren de ESTE sentido en cada estación
                const etas = codes.map(c => {
                    const vias = vivo.get(c) || [];
                    let mejor = null;
                    vias.forEach(v => {
                        (v.propers_trens || []).forEach(tr => {
                            if (normDest(tr.desti_trajecte) !== normDest(destino)) return;
                            if (tr.nom_linia && normDest(tr.nom_linia) !== normDest(line)) return;
                            if (tr.temps_restant == null || tr.temps_restant === '') return;
                            const min = tr.temps_restant / 60;
                            if (!Number.isFinite(min) || min < 0) return;
                            if (mejor === null || min < mejor) mejor = min;
                        });
                    });
                    return mejor;
                });
                // un tren por tramo ocupado: si llega antes de lo que dura el tramo,
                // es que ya va por dentro
                const trenes = [];
                for (let i = 1; i < codes.length; i++) {
                    const eta = etas[i], dur = Math.max(1, tiempos[i - 1] || 1);
                    if (eta === null || eta > dur) continue;
                    trenes.push({ seg: i - 1, p: Math.max(0, Math.min(1, 1 - eta / dur)), eta, hacia: paradas[i].name });
                }
                return { destino, paradas, tiempos, etas, trenes };
            });
            /* v248: cuántas estaciones han contestado de verdad.
             * Si no contesta NINGUNA (relé caído, TMB caída, 429 por cuota),
             * antes salían cero trenes y el panel afirmaba «0 trens en
             * circulació» a las nueve de la mañana de un viernes. Eso no es
             * un dato: es no haber podido preguntar, y la app no se lo
             * inventa. Una estación muda sigue sin romper el resto. */
            sentidos.sondas = { contestadas, total: codigos.length };
            return sentidos;
        }

        let liveTimer = null, liveLine = null, lineSheetSeq = 0;
        async function openLiveLine(line, color) {
            const miHoja = ++lineSheetSeq;
            clearInterval(liveTimer);
            liveLine = { line, color, sentido: 0, origen: currentStop?.type === 'metro' ? String(currentStop.id).split(',') : [] };
            const sheet = document.getElementById('lineSheet');
            sheet.classList.add('open');
            sheet.innerHTML = `
                <div class="sheet" onclick="event.stopPropagation()">
                    <div class="sheet-head">
                        <span class="sheet-badge" style="background:${color}">${esc(line)}</span>
                        <div class="sheet-title">${esc(t('En vivo'))}
                            <div class="sheet-sub" id="liveSub">${esc(t('Localizando trenes…'))}</div></div>
                        <button class="sheet-close" onclick="closeLiveLine()" aria-label="${esc(t('Cerrar'))}">✕</button>
                    </div>
                    <div class="sheet-body" id="liveBody" style="--lv:${esc(color)}">
                        <div class="sheet-empty"><span class="loader-small"></span></div>
                    </div>
                </div>`;
            await pintarLiveLine();
            if (miHoja !== lineSheetSeq || !liveLine) return;   // se cerró cargando
            clearInterval(liveTimer);
            liveTimer = setInterval(() => { if (!document.hidden) pintarLiveLine(); }, 30000);
        }

        function closeLiveLine() {
            clearInterval(liveTimer); liveTimer = null; liveLine = null;
            closeLineSheet();
        }

        async function pintarLiveLine() {
            const panel = liveLine;
            const body = document.getElementById('liveBody');
            if (!panel || !body || panel.cargando) return;
            panel.cargando = true;
            try {
                const dirs = await metroLineState(panel.line);
                if (panel !== liveLine || !body.isConnected) return;
                panel.dirs = dirs;
                panel.actualizado = Date.now();
                const sondas = dirs.sondas;
                const sinFuente = sondas.total > 0 && sondas.contestadas === 0;
                document.getElementById('liveSub').innerText = sinFuente
                    ? t('Sin respuesta de TMB: no sé qué trenes circulan ahora')
                    : t('Actualizado a las {h}', {h: fmtTime(panel.actualizado)}) +
                        (sondas.contestadas < sondas.total ? ' · ' + t('Datos parciales') : '');
                dibujaMetro();
            } catch (e) {
                if (panel !== liveLine || !body.isConnected) return;
                document.getElementById('liveSub').innerText = t('Sin respuesta de TMB: no sé qué trenes circulan ahora');
                body.innerHTML = `<div class="sheet-empty">${esc(e.message)}</div>`;
            } finally { panel.cargando = false; }
        }

        function tiempoMetro(min) {
            if (!Number.isFinite(min)) return '—';
            if (min <= 0) return t('Llegando');
            return min < 1 ? '<1 min' : Math.ceil(min) + ' min';
        }

        function cambiaSentidoMetro(i) {
            if (!liveLine?.dirs?.[i] || liveLine.sentido === i) return;
            liveLine.sentido = i;
            liveLine.detalle = null;
            dibujaMetro(true);
        }

        function dibujaMetro(cambio = false) {
            const panel = liveLine, body = document.getElementById('liveBody');
            const di = panel.sentido, d = panel.dirs[di];
            const anterior = body.querySelector('.lv-route');
            const foco = body.contains(document.activeElement) ? document.activeElement.dataset.lv : null;
            const etiquetas = panel.dirs.map((dir, i) => `
                <button type="button" class="lv-dir" data-lv="dir-${i}" aria-pressed="${i === di}" onclick="cambiaSentidoMetro(${i})">
                    <small>${i === di ? '✓ ' : ''}${esc(t('Dirección'))}</small>
                    <strong>${esc(dir.destino)}</strong>
                </button>`).join('');
            const estaciones = d.paradas.map((p, i) => {
                const seleccionada = panel.origen.includes(String(p.code).replace(/^m/, ''));
                const eta = d.etas[i], ti = d.trenes.findIndex(tr => tr.seg + 1 === i);
                const tiempo = tiempoMetro(eta);
                const tramo = ti >= 0;
                const abierta = panel.detalle === p.code && Number.isFinite(eta);
                const label = [p.name, t('hacia {x}', {x:d.destino}), tiempo].join(' · ');
                const detalle = tramo
                    ? t('Entre {a} y {b}', {a:d.paradas[i-1].name, b:p.name})
                    : t('Sin posición confirmada');
                return `<li class="lv-row${seleccionada ? ' lv-selected' : ''}" ${seleccionada ? 'aria-current="location"' : ''}>
                    <button class="lv-st" type="button" data-lv="st-${i}" onclick="abrirEstacionViva(liveLine.dirs[${di}].paradas[${i}].code)">
                        <span class="lv-name">${esc(p.name)}</span>
                        ${seleccionada ? `<small>${esc(t('Parada seleccionada'))}</small>` : ''}
                    </button>
                    ${Number.isFinite(eta) ? `<button type="button" class="lv-train${tramo ? ' lv-near' : ''}" data-lv="eta-${i}"
                        aria-label="${esc(label)}" aria-expanded="${abierta}" aria-controls="lv-info-${i}" onclick="fichaTrenVivo(${di}, ${i})">
                        <span>${tramo ? `<svg width="15" height="16" viewBox="0 0 20 22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="2" width="14" height="15" rx="4"/><path d="M3 10h14M6 17l-3 4m11-4 3 4M6 13.5h2m4 0h2"/></svg>` : ''}${esc(tiempo)}</span>
                    </button>
                    <div class="lv-detail" id="lv-info-${i}" ${abierta ? '' : 'hidden'}>
                        <strong>${esc(t('Llegada a {x}', {x:p.name}))} · ${esc(fmtTime(panel.actualizado + eta * 60000))}</strong>
                        <div>${esc(t('hacia {x}', {x:d.destino}))}</div>
                        <div>${tramo ? esc(t('Posición calculada')) + ' · ' : ''}${esc(detalle)}</div>
                    </div>` : `<span class="lv-empty" aria-label="${esc(t('Sin previsión de paso'))}">—</span>`}
                </li>`;
            }).join('');
            body.innerHTML = `<div class="lv-controls">
                <div class="lv-dirs">${etiquetas}</div>
                <div class="lv-columns"><span>↓ ${esc(t('Estaciones'))}</span><span>${esc(t('Próxima llegada'))}</span></div>
            </div><ol class="lv-route">${estaciones}</ol>
            <div class="lv-note">${esc(t('Toca un tiempo para ver el detalle. — Sin previsión.'))}</div>`;
            if (!anterior || cambio) {
                const seleccion = body.querySelector('.lv-selected');
                body.scrollTop = seleccion ? Math.max(0, seleccion.offsetTop - body.querySelector('.lv-controls').offsetHeight - 55) : 0;
            }
            if (foco) body.querySelector('[data-lv="' + (cambio ? 'dir-' + di : foco) + '"]')?.focus({preventScroll:true});
        }

        function fichaTrenVivo(di, i) {
            const panel = liveLine, p = panel?.dirs?.[di]?.paradas[i];
            if (!p || panel.sentido !== di) return;
            panel.detalle = panel.detalle === p.code ? null : p.code;
            dibujaMetro();
            if (panel.detalle) document.getElementById('lv-info-' + i)?.scrollIntoView({block:'nearest'});
        }

        function abrirEstacionViva(code) {
            const id = code.replace(/^m/, '');
            getMetroStations().then(est => {
                const e = est.find(x => String(x.id).split(',').includes(id));
                closeLiveLine();
                if (e) { map.setView([e.lat, e.lon], Math.max(map.getZoom(), zoomBocasMetro())); fetchArrivals({ type: 'metro', id: e.id, name: e.name, lines: e.lines, lat: e.lat, lon: e.lon }); }
            });
        }

        let sheetStops = [];
        async function openLineSheet(name, color, kind) {
            clearInterval(liveTimer); liveTimer = null; liveLine = null;
            const miHoja = ++lineSheetSeq;
            const sheet = document.getElementById('lineSheet');
            const col = color.startsWith('#') ? color : '#' + color;
            sheet.classList.add('open');
            sheet.innerHTML = `
                <div class="sheet" onclick="event.stopPropagation()">
                    <div class="sheet-head">
                        <span class="sheet-badge" style="background:${col}">${esc(name)}</span>
                        <div class="sheet-title">${esc(t('Recorrido de la línea'))}
                            <div class="sheet-sub" id="sheetSub">${esc(t('Trazando ruta...'))}</div></div>
                        ${kind === 'M' ? `<button class="sheet-live" onclick="openLiveLine('${esc(name)}', '${col}')">🔴 ${esc(t('En vivo'))}</button>` : ''}
                        <button class="sheet-close" onclick="closeLineSheet()" aria-label="${esc(t('Cerrar'))}">✕</button>
                    </div>
                    <div class="sheet-body" id="sheetBody">
                        <div class="sheet-empty"><span class="loader-small"></span> ${esc(t('Trazando ruta...'))}</div>
                    </div>
                </div>`;
            try {
                const stops = await lineStops(name, kind);
                if (miHoja !== lineSheetSeq || !sheet.classList.contains('open')) return;
                sheetStops = stops;
                document.getElementById('sheetSub').innerText = t('{n} paradas', { n: stops.length }) +
                    (stops.parcial ? ' · ' + t('según los trenes de hoy') : '');
                document.getElementById('sheetBody').innerHTML = stops.map((s, i) => `
                    <div class="itinerary-node" ${s.stop ? `onclick="openSheetStop(${i})"` : ''}>
                        <div class="node-dot" style="background:${i === 0 || i === stops.length - 1 ? col : 'var(--card)'};
                             box-shadow: 0 0 0 2px ${col}"></div>
                        <div class="node-name ${i === 0 || i === stops.length - 1 ? 'hl' : ''}">${esc(s.name)}</div>
                    </div>`).join('');
            } catch (err) {
                if (miHoja !== lineSheetSeq || !sheet.classList.contains('open')) return;
                document.getElementById('sheetSub').innerText = '';
                document.getElementById('sheetBody').innerHTML = `<div class="sheet-empty">😕 ${esc(err.message)}</div>`;
            }
        }

        function closeLineSheet() {
            clearInterval(liveTimer); liveTimer = null; liveLine = null;
            lineSheetSeq++;   // lo que aún cargaba no pinta sobre el cierre
            document.getElementById('lineSheet').classList.remove('open');
            sheetStops = [];
        }

        // Tocar una parada de la lista abre sus llegadas, como en el resto de la app
        function openSheetStop(i) {
            const s = sheetStops[i];
            if (!s || !s.stop) return;
            closeLineSheet();
            map.setView([s.lat, s.lon], 16);
            fetchArrivals(s.stop);
            document.getElementById('stopCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        // --- 11B. ITINERARIOS DESPLEGABLES ---
        // La vista previa pertenece al trazo. Se retira también al limpiar la
        // capa desde el buscador, la guía o una segunda parada.
        function eligeSalidaMapa(sel, vivos) {
            const { d, parada, red } = sel;
            const normaliza = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
            const linea = normaliza(d.line), destino = normaliza(d.dest);
            const directo = d.itin.vehClave || d.itin.claveMapa || (red === 'renfe' && d.numeroTren ? 'v:renfe:' + d.numeroTren : null);
            const codigo = clave => String(clave).replace(/^v:renfe:0+(?=\d)/, 'v:renfe:');
            let mejor = null, error = Infinity, empate = false;
            for (const [id, x] of vivos) {
                const v = x.datos;
                if (!v || (!directo && normaliza(v.linea) !== linea) || v.obsoletoRele || v.obsoleto) continue;
                if (red === 'bus' || red === 'metro') {
                    const amb = d.itin.mode === 'amb';
                    if (v.modo !== (amb ? 'amb' : red) || v.red !== (amb ? 'amb' : 'tmb')) continue;
                } else if (v.red !== red) continue;
                if (directo) {
                    if (codigo(sel.prefijo + id) === codigo(directo)) return id;
                    continue;
                }
                // Sin matrícula hacen falta sentido, parada y hora. No saltar
                // al siguiente de la línea al pasar el nuestro por la parada.
                if (!destino || normaliza(v.destino) !== destino) continue;
                if (red === 'tram' && d.itin.vehiculoTram != null && !v.horarioTram
                    && v.vehiculoTram !== String(d.itin.vehiculoTram)) continue;
                if (sel.id != null) {
                    if (id === sel.id) return id;
                    continue;
                }
                if (!Number.isFinite(d.arriveAt) || d.arriveAt < Date.now() - 30000) continue;
                const cuando = sel.fuente.etaEnParada(sel.prefijo + id, parada.name);
                if (!Number.isFinite(cuando)) continue;
                const delta = Math.abs(cuando - d.arriveAt);
                if (delta > 90000) continue;
                if (delta === error) empate = true;
                if (delta < error) { mejor = id; error = delta; empate = false; }
            }
            return empate ? null : mejor;
        }

        // Se parte del itinerario completo. Solo cerramos el encuadre cuando
        // la distancia ha disminuido y cabe un nivel más con ambos puntos.
        function sigueAcercamiento(sel, espera) {
            const nodo = map.getContainer();
            const cancelar = () => {
                clearInterval(reloj);
                map.off('dragstart boxzoomstart', cancelar);
                for (const evento of eventos) nodo.removeEventListener(evento, cancelar, true);
            };
            const eventos = ['wheel', 'touchstart', 'dblclick', 'keydown', 'pointerdown'];
            let anterior = null, zoom = null, espacio = null;
            const esperaDato = !sel.marca;
            const paso = () => {
                if (window.salidaMapa !== sel) { cancelar(); return; }
                if (!sel.marca || document.hidden) return;
                const p = L.latLng(sel.parada.lat, sel.parada.lon);
                const v = sel.marca.getLatLng();
                const distancia = p.distanceTo(v);
                if (anterior != null && distancia >= anterior - 2 && zoom == null) return;
                const tam = map.getSize();
                const cx = window.Sheet && window.Sheet.centro ? window.Sheet.centro().x : tam.x / 2;
                const margen = Math.max(-tam.x * .7, Math.min(tam.x * .7, tam.x - 2 * cx));
                const panel = espera && document.getElementById('tripPanel');
                const inferior = panel && panel.classList?.contains('espera-directa');
                const borde = panel && !inferior ? panel.getBoundingClientRect().bottom - nodo.getBoundingClientRect().top : 0;
                const fondo = inferior ? nodo.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + 18 : 0;
                const lateral = inferior ? Math.min(78, tam.x * .22) : 48;
                const sup = L.point(lateral + Math.max(0, -margen), borde > 0
                    ? Math.min(tam.y * .72, borde + 72) : Math.min(tam.y * .32, 125));
                const inf = L.point(lateral + Math.max(0, margen), Math.min(tam.y * .7, fondo || Math.min(tam.y * .15, 60)));
                const bounds = L.latLngBounds([p, v]);
                const cabe = Math.min(18, map.getBoundsZoom(bounds, false, sup.add(inf)));
                if (anterior == null) {
                    anterior = distancia;
                    if (!espera) {
                        if (esperaDato && !map.getBounds().contains(v)) sel.encuadra();
                        return;
                    }
                }
                const actual = map.getZoom();
                if (zoom != null && actual !== zoom) { cancelar(); return; }
                if (!espera && (distancia > 2500 || (cabe <= actual && zoom == null))) return;
                const vista = [tam.x, tam.y, sup.x, sup.y, inf.y].join('/');
                const reajuste = espera && espacio !== vista;
                espacio = vista;
                if (!reajuste && anterior != null && distancia > anterior + 12) return;
                if (!reajuste && zoom != null && cabe < actual) return;
                // En el último tramo se centra suavemente sin oscilar por ruido GPS.
                const objetivo = reajuste ? cabe : Math.min(actual + 1, cabe);
                const centro = map.project(bounds.getCenter(), objetivo).add(inf.subtract(sup).divideBy(2));
                if (zoom === objetivo && centro.distanceTo(map.project(map.getCenter(), objetivo)) < 22) return;
                anterior = distancia;
                zoom = objetivo;
                const animar = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                map.setView(map.unproject(centro, objetivo), objetivo, { animate: animar, duration: .6 });
            };
            const reloj = setInterval(paso, 2000);
            sel.cancelar = cancelar;
            map.on('dragstart boxzoomstart', cancelar);
            for (const evento of eventos) nodo.addEventListener(evento, cancelar, true);
            paso();
        }

        function sueltaSalidaMapa(sel) {
            if (!sel || window.salidaMapa !== sel) return;
            window.salidaMapa = null;
            if (sel.cancelar) sel.cancelar();
            sel.fuente.aplicaCapas();
            if (sel.prefijo === 'e:') sel.fuente.refresca();
        }


        function encuadraSalida(d, parada, trazo) {
            const red = parada.type === 'train' ? 'renfe' : parada.type;
            const estimado = red === 'bus' || red === 'metro' || red === 'tram';
            const fuente = estimado ? window.Estimados : window.Vehiculos;
            const sel = { d, parada, red, fuente, prefijo: estimado ? 'e:' : 'v:', id: null };
            // El tren puede seguir antes del inicio del tramo dibujado.
            if (red === 'renfe') {
                const num = String(d.numeroTren || d.itin.claveMapa || d.itin.vehClave || '').replace(/^v:renfe:/, '');
                if (num) sel.tren = num.replace(/^0+(?=\d)/, '');
            }
            const encuadra = () => {
                const limites = routeLayer.getBounds();
                if (sel.marca) limites.extend(sel.marca.getLatLng());
                const ancho = map.getSize().x;
                const centro = window.Sheet && window.Sheet.centro ? window.Sheet.centro().x : ancho / 2;
                const lateral = Math.max(-ancho * .7, Math.min(ancho * .7, ancho - centro * 2));
                map.fitBounds(limites, { paddingTopLeft: [32 + Math.max(0, -lateral), 90],
                    paddingBottomRight: [32 + Math.max(0, lateral), 35], animate: false });
            };
            if (!fuente || d.obsoleto || d.caducado || !['bus', 'metro', 'renfe', 'fgc', 'tram'].includes(red)) {
                encuadra();
                return;
            }
            sel.actualiza = vivos => {
                const id = eligeSalidaMapa(sel, vivos);
                if (id == null) { sel.marca = null; return null; }
                sel.id = id;
                if (sel.viaje && sel.viaje._vehClave !== sel.prefijo + id) {
                    sel.viaje._vehClave = sel.prefijo + id;
                    window.Espera = { clave: sel.viaje._vehClave, parada: parada.name, hasta: d.arriveAt };
                }
                sel.marca = vivos.get(id).marker;
                return id;
            };
            sel.encuadra = encuadra;
            window.salidaMapa = sel;
            trazo.once('remove', () => sueltaSalidaMapa(sel));
            fuente.aplicaCapas();
            encuadra();
            sigueAcercamiento(sel, false);
            if (!sel.marca) fuente.refresca();
        }

        async function toggleItinerary(index, cardElement) {
            const d = (window._departures || [])[index];
            if (!d || !d.itin) return;
            const itineraryDiv = cardElement.querySelector('.bus-itinerary');

            if (itineraryDiv.style.display === 'block') {
                itineraryDiv.style.display = 'none';
                cardElement.classList.remove('open');
                routeLayer.clearLayers();
                activeRoute = null;
                activeRouteHTML = "";
                return;
            }

            document.querySelectorAll('.bus-itinerary').forEach(el => el.style.display = 'none');
            document.querySelectorAll('.bus-card').forEach(el => el.classList.remove('open'));
            routeLayer.clearLayers();

            const seleccion = activeRoute = { key: d.itinKey };
            const parada = currentStop;
            activeRouteHTML = "";
            cardElement.classList.add('open');
            itineraryDiv.style.display = 'block';
            requestAnimationFrame(() => {
                const cab = (document.querySelector('.topbar') || {}).offsetHeight || 0;
                const y = cardElement.getBoundingClientRect().top + window.scrollY - cab - 10;
                if (Math.abs(y - window.scrollY) > 40) window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
            });
            itineraryDiv.innerHTML = `<div style="text-align:center; color:var(--text-soft); padding:10px;"><div class="loader-small"></div> ${t('Trazando ruta...')}</div>`;

            try {
                let nodes; // [{ name, lat, lon, hl }] en orden de recorrido
                if (d.itin.mode === 'bus') nodes = await busItinerary(d.itin);
                else if (d.itin.mode === 'metro') nodes = await metroItinerary(d.itin);
                else if (d.itin.mode === 'train') nodes = await renfeItinerary(d.itin);
                else if (d.itin.mode === 'fgc') nodes = await fgcItinerary(d.itin, d);
                else if (d.itin.mode === 'amb' || d.itin.mode === 'tmbs') nodes = await ambItinerary(d.itin);
                else if (d.itin.mode === 'hbus') nodes = await hbusItinerary(d.itin);
                else if (d.itin.mode === 'rsched') nodes = await hbusItinerary(d.itin, ensureRenfeMD);
                else if (d.itin.mode === 'fgcsched') nodes = await hbusItinerary(d.itin, ensureFgcSched);
                else if (d.itin.mode === 'cat') nodes = await catItinerary(d.itin);
                else if (d.itin.mode === 'nap') nodes = await napItinerary(d.itin, d);
                else if (d.itin.mode === 'tram') nodes = await tramItinerary(d.itin);
                else throw new Error(t('No encuentro el recorrido de esta línea.'));

                if (activeRoute !== seleccion || currentStop !== parada) return;
                await ensureCorresp();
                if (activeRoute !== seleccion || currentStop !== parada) return;

                // ¿DESDE QUÉ PARADA DEL RECORRIDO SE PUEDE BAJAR? Las que están
                // por delante de donde estás. Si el recorrido no sabe marcar tu
                // parada, se dice: caer al índice 0 te dejaba esperando en la
                // cabecera de la línea (Paral·lel yendo a Sagrada Família).
                const iAqui = nodes.findIndex(n => n.hl);
                if (iAqui < 0 || iAqui >= nodes.length - 1)
                    throw new Error(t('No he podido situar tu parada en este recorrido.'));
                // Los dos horarios ferroviarios dan minutos del día de
                // servicio. Anclar a la salida conserva el día tras las 24 h.
                if ((d.itin.mode === 'rsched' || d.itin.mode === 'fgcsched' || d.itin.vehiculo === 'tren') &&
                    Number.isFinite(d.arriveAt) && Number.isFinite(nodes[iAqui].horaMin)) {
                    for (const n of nodes) if (Number.isFinite(n.horaMin) && !Number.isFinite(n.en))
                        n.en = d.arriveAt + (n.horaMin - nodes[iAqui].horaMin) * 60000;
                }
                if (d.av) nodes.forEach((n,i) => {
                    if (n.espera > 0 && Number.isFinite(n.en)) {
                        n.salidaEn = n.en;
                        n.llegadaEn = n.en - n.espera * 60000;
                        if (i !== iAqui) n.en = n.llegadaEn;
                    }
                });
                if (d.itin.mode === 'fgc' || d.itin.mode === 'fgcsched') {
                    await horasRecorridoFgc(nodes, d);
                    if (activeRoute !== seleccion || currentStop !== parada) return;
                }
                window._itin = { key: d.itinKey, nodes, linea: d.line, dest: d.dest, color: d.color,
                    modo: d.itin.mode, vehiculo: d.itin.vehiculo, arriveAt: d.arriveAt,
                    enMarcha: !!d.enMarcha, caducado: !!d.caducado,
                    origenIdx: iAqui, salida: d, salidas: window._departures, parada };

                // Nada de entrar a bordo sin elegir parada: «ya voy dentro»
                // es una casilla de la pantalla de bajada, no un atajo que se
                // salte la pregunta.
                let html = '<div>' + (nodes.aviso
                    ? `<div style="color:var(--text-soft); padding:8px 10px; font-weight:600;">${esc(nodes.aviso)}</div>` : '');
                const latlngs = [];
                nodes.forEach((n, i) => {
                    const isFirst = i === 0, isLast = i === nodes.length - 1;
                    const dotColor = isFirst ? '#da291c' : (isLast ? '#0a8f4e' : d.color);
                    const porDelante = i > iAqui;
                    latlngs.push([n.lat, n.lon]);
                    const mk = L.circleMarker([n.lat, n.lon], {
                        keyboard: false,
                        radius: (isFirst || isLast || n.hl) ? 7 : 4.5,
                        color: dotColor, fillColor: '#fff', fillOpacity: 1, weight: 3
                    }).bindPopup(`<b>${esc(n.name)}</b>` + (porDelante
                        ? `<br><button class="pop-ir" onclick="bajarEnParada(${i}, true)">${esc(t('Bajo aquí'))}</button>` : ''))
                      .addTo(routeLayer);
                    // las otras líneas que enlazan aquí: del recorrido si las trae
                    // (metro), del dataset de correspondencias si no (bus)
                    const links = n.lines ? n.lines.filter(l => l[0].toUpperCase() !== String(d.line).toUpperCase())
                                          : correspAt(n, d.line);
                    // La hora a la que ese transporte llega a cada parada: la
                    // llevaba la pantalla que se ha quitado y es media respuesta
                    // a «¿me bajo aquí?».
                    const hIt = Number.isFinite(n.en) && !isNaN(new Date(n.en))
                        ? new Date(n.en).toTimeString().slice(0, 5) : '';
                    html += `
                        <div class="itinerary-node${porDelante ? ' tocable' : ''}"${
                            porDelante ? ` onclick="bajarEnParada(${i})" title="${esc(t('Bajo aquí'))}"` : ''}>
                            <div class="node-dot" style="background:${dotColor}"></div>
                            <div class="node-name ${isFirst || isLast || n.hl ? 'hl' : ''}">${esc(n.name)}${n.hl ? ' 📍' : ''}</div>
                            ${n.salidaEn ? `<div class="node-hora av-paso"><span>${esc(t('Llegada'))} <b>${fmtTime(n.llegadaEn)}</b></span><span>${esc(t('Salida'))} <b>${fmtTime(n.salidaEn)}</b></span></div>`
                                : hIt ? `<div class="node-hora">${esc(hIt)}</div>` : ''}
                            ${correspHTML(links)}
                        </div>`;
                });
                html += '</div>';
                // Y el «ya voy dentro», que vivía en la pantalla quitada. Sin
                // él, quien ya está subido no tiene manera de decirlo y la app
                // le pide un OK para subir a un vehículo en el que ya va.
                if (nodes.length > iAqui + 1) {
                    html += `<div class="itin-pie"><button type="button" class="coger-dentro" onclick="marcaYaDentro()">`
                         + `${esc(t('Ya voy dentro'))}</button></div>`;
                }

                // Por la línea real si está registrada; si no, discontinuo
                // con aviso. Unir paradas en sólido era una línea falsa.
                const trazoItin = window.Viaje && window.Viaje.puntosDelTramo
                    ? window.Viaje.puntosDelTramo(nodes.filter(n => n.lat != null), d.line, d.itin.mode) : latlngs;
                const sinTrazoItin = trazoItin._trazado !== 'real';
                const capaItin = L.polyline(trazoItin, sinTrazoItin
                    ? { color: d.color, weight: 4, opacity: .45, dashArray: '3,9' }
                    : { color: d.color, weight: 5, opacity: .75 }).addTo(routeLayer);
                if (sinTrazoItin) capaItin.bindPopup(`<b>${esc(d.line || '')}</b><br><small>${esc(t('Sin trazado en los datos: recorrido aproximado entre paradas'))}</small>`);
                encuadraSalida(d, parada, capaItin);

                itineraryDiv.innerHTML = html;
                activeRouteHTML = html;
                // v223: y el destino se elige donde se elige siempre. La
                // lista de aquí abajo se queda para ver el recorrido con el
                // mapa al lado, pero la pregunta «¿dónde bajas?» la hace una
                // sola pantalla en toda la app, venga de donde venga.
                const iSube = iAqui;
                if (nodes.length > iSube + 1) abreDondeBajas({
                    // La hora REAL de esta salida y su caducidad van con la
                    // selección: sin ellas el directo se reanclaba a «ahora»
                    // (R16 de las 12:35 enseñado saliendo a las 12:14).
                    info: { linea: d.line, destino: d.dest, color: d.color,
                            modo: d.itin.mode, vehiculo: d.itin.vehiculo,
                            arriveAt: d.arriveAt, caducado: !!d.caducado,
                            enMarcha: !!d.enMarcha, desdeParada: true,
                            salida: d, salidas: window._departures, parada,
                            seguimiento: window.salidaMapa || null,
                            clave: (d.itin && d.itin.vehClave) || null },
                    nodes, sube: iSube
                }, true);
            } catch (err) {
                if (activeRoute !== seleccion) return;
                itineraryDiv.innerHTML = `<div style="color:var(--primary); text-align:center; padding:10px; font-weight:600;">❌ ${esc(err.message)}</div>`;
                activeRouteHTML = itineraryDiv.innerHTML;
            }
        }

        /* ------- BAJARSE AQUÍ: del recorrido al viaje planificado ---------
           Abres una parada, eliges el tren que va a Reus y se despliega todo
           su recorrido. Hasta ahora eso era un folleto: lo mirabas y luego
           tenías que volver al buscador y escribir «Reus» a mano para que la
           app te planificara el viaje.

           Ahora la estación del recorrido es el destino: la tocas y el
           trayecto queda FIJADO a ese transporte (orden de Josep): nada de
           recalcular ni mandarte a coger otro. Arranca el guiado en espera
           en tu parada y, cuando subas, pulsas OK («Ja he pujat») y pasas
           a bordo de esa línea hasta tu parada. */
        // La regla de Josep, que v223 se llevó por delante: parada ->
        // transporte -> destino en ese mismo transporte se CONFIRMA
        // («Sí, aquest mateix» / «Ja hi vaig» / «No») y solo entonces
        // arranca, directo en ese transporte y con tu OK al embarcar.
        // Autoarrancar al tocar la parada te metía en un viaje que no
        // habías confirmado, sin salida clara si te habías equivocado.
        function bajarEnParada(i, desdeMapa) {
            const it = window._itin;
            if (!it || !it.nodes[i]) return;
            if (desdeMapa && typeof map !== 'undefined' && map.closePopup) map.closePopup();
            if (it.caducado) {
                showToast(t('Horario caducado: se puede mirar, pero no arranca ninguna guía de hoy.'));
                return;
            }
            abreConfirmacionEmbarque({
                linea: it.linea, destino: it.dest, color: it.color,
                bajada: it.nodes[i].name,
                alConfirmar: yaSubido => {
                    // v234: por el camino completo de «¿dónde bajas?»
                    // (fija ESE vehículo y su cuenta), no la mitad.
                    if (cogerSel && cogerSel.nodes === it.nodes && i > cogerSel.sube) {
                        eligeDestinoCoger(i, yaSubido);
                    } else if (yaSubido) confirmaParadaBajada(i, true);
                    else confirmaParadaBajada(i);
                }
            });
        }

        const mismoSitio = (a, b) => {
            const p = x => String(x || '').toUpperCase().normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, '');
            return !!p(a) && p(a) === p(b);
        };

        // v222: nombre propio. Antes se llamaba confirmaBajada, igual que
        // el «He baixat» del guiado (más abajo): la segunda declaración
        // pisaba a esta en el mismo ámbito y los botones «Sí, aquest
        // mateix» / «Ja hi vaig» llamaban a la función equivocada, que
        // sin viaje activo volvía sin hacer nada.
        async function confirmaParadaBajada(i, yaSubido) {
            const it = window._itin;
            const n = it && it.nodes[i];
            if (!n) return;
            const modo = Viaje.modoDeTransporte(it.modo, it.vehiculo);
            const directo = window.Viaje && Viaje.itinerarioDirecto({
                linea: it.linea, dest: it.dest, color: it.color, mode: modo,
                nodes: it.nodes, desde: it.origenIdx, hasta: i, arriveAt: it.arriveAt,
                caducado: !!it.caducado, vehiculo: it.vehiculo, modo: it.modo
            });
            // Sin directo no se recalcula a otro transporte: se dice y te
            // quedas donde estabas, con la ficha abierta para elegir tú.
            if (!directo) {
                showToast(t(it.caducado
                    ? 'Horario caducado: se puede mirar, pero no arranca ninguna guía de hoy.'
                    : 'No he podido situar tu parada en este recorrido.'));
                return;
            }
            if (it.salida) preparaEspera(directo, it, i - it.origenIdx, it.arriveAt);
            // Feedback visible inmediato y panel fuera antes de que
            // startTrip termine de preparar la guía: el toque se nota ya.
            showToast(t(yaSubido
                ? '✓ Ya vas en el {l} hasta {x}'
                : '✓ Viaje fijado en el {l} hasta {x}: pulsa OK al subir',
                { l: it.linea, x: n.name }));
            cierraPanelDerecho();            // fuera la ficha: la guía manda, sin taparla
            planSeq++;                       // ningún plan en vuelo puede pisarlo
            journeyDest = { name: n.name, lat: n.lat, lon: n.lon };
            journeyItins = [directo];
            journeyManana = false;
            marcaDestino(n.lat, n.lon, n.name);
            await startTrip(0);              // guiado ya, en espera de tu OK al subir
            // v200: si ya vas dentro (tren salido, marcador ausente o
            // fuera de pantalla), tu palabra entra a bordo al momento;
            // el GPS te sitúa donde estés (Torredembarra), no en origen.
            if (yaSubido) {
                confirmaEmbarqueOk();
                if (userPos) map.panTo([userPos.lat, userPos.lon], { animate: true, duration: .5 });
            }
        }


        window.confirmaParadaBajada = confirmaParadaBajada;

        /* ------- v214: «VOY A COGERLO» EN DOS TOQUES ---------------------
           Josep: seleccionas el transporte que se acerca a tu ubicación,
           pulsas «El vull agafar» y solo salen las estaciones de destino
           siguientes de ESE transporte; eliges una y arranca el viaje
           directo en espera, con tu OK al subir. Nada más en pantalla:
           ni listados, ni explicación, ni recalcular a otro transporte.
           La parada de subida es la siguiente del recorrido más cercana
           a tu ubicación (si estás a tiro de ella); sin GPS, la próxima
           parada del vehículo. Los destinos son paradas reales del
           recorrido, nunca inventadas. */
        // INICIO v214 coger
        let cogibleActual = null;   // lo registra la ficha abierta
        let cogerSel = null;        // { info, nodes, sube } mientras eliges
        let cogerEl = null;
        window.registraCogible = (info, clave) => {
            // Limpiar solo si es el tuyo: cerrar la ficha anterior al abrir
            // otra no debe borrar el cogible recién registrado.
            if (!info && clave && cogibleActual && cogibleActual.clave !== clave) return;
            cogibleActual = info || null;
        };

        // Estaciones reales que le quedan a un tren GPS: se encadena
        // estación a estación de su línea hacia la terminal (como
        // renfeChain), sin inventar ninguna.
        function nodosTrenCogible(info) {
            const esRenfe = info.red === 'renfe';
            const lista = esRenfe ? RENFE_STATIONS : FGC_STATIONS;
            const deLinea = x => esRenfe
                ? (x[4] || []).some(dd => dd[0] === info.linea)
                : ((typeof FGC_LINES_BY_ST !== 'undefined' && FGC_LINES_BY_ST[x[0]]) || [])
                    .includes(info.linea);
            const busca = (codigo, nombre) => {
                let e = codigo ? lista.find(x => x[0] == codigo) : null;
                if (!e && nombre) e = lista.find(x => mismoSitio(x[1], nombre));
                if (!e && nombre) e = lista.find(x =>
                    mismoSitio(x[1].replace(/^(Barcelona|BCN)\s*[-–]\s*/i, ''), nombre) ||
                    mismoSitio(nombre.replace(/^(Barcelona|BCN)\s*[-–]\s*/i, ''), x[1]));
                return e ? { code: e[0], name: e[1], lat: e[2], lon: e[3] } : null;
            };
            if (info.red === 'fgc' && info.paradasFgc?.length) {
                const exactas = info.paradasFgc.map(codigo => busca(codigo));
                if (exactas.length < 2 || exactas.some(x => !x)) return null;
                exactas.forEach((x,i) => { x.en = info.horasFgc?.[i] ?? null; });
                exactas[0].en = info.eta || exactas[0].en;
                return exactas;
            }
            const inicio = busca(info.sigCodigo, info.siguiente);
            const term = busca('', info.destino);
            if (!inicio || !term || inicio.code === term.code) return null;
            const quedan = new Map(lista
                .filter(x => x[0] != inicio.code && deLinea(x))
                .map(x => [x[0], { code: x[0], name: x[1], lat: x[2], lon: x[3] }]));
            quedan.set(term.code, term);
            // Parado en Torredembarra, la ETA puede ser de Altafulla.
            // Solo se asigna al nodo que la fuente identifica.
            const nodes = [{ ...inicio }];
            let cur = inicio;
            for (let i = 0; i < 80 && cur.code != term.code; i++) {
                const dCurTerm = getDistance(cur.lat, cur.lon, term.lat, term.lon);
                let best = null, bestD = Infinity;
                quedan.forEach(x => {
                    if (getDistance(x.lat, x.lon, term.lat, term.lon) > dCurTerm - 200) return;
                    const dd = getDistance(cur.lat, cur.lon, x.lat, x.lon);
                    if (dd < bestD) { bestD = dd; best = x; }
                });
                if (!best) break;
                quedan.delete(best.code);
                cur = best;
                nodes.push({ ...best });
            }
            if (cur.code != term.code) nodes.push({ ...term });
            const anunciado = nodes.find(n => info.paradaEta && mismoSitio(n.name, info.paradaEta));
            if (anunciado && Number.isFinite(info.eta)) anunciado.en = info.eta;
            return nodes.length >= 2 ? nodes : null;
        }

        function aseguraCogerEl() {
            if (cogerEl) return cogerEl;
            cogerEl = document.createElement('section');
            cogerEl.id = 'cogerSheet';
            cogerEl.className = 'coger-sheet';
            cogerEl.hidden = true;
            cogerEl.setAttribute('role', 'dialog');
            cogerEl.setAttribute('aria-modal', 'false');
            document.body.appendChild(cogerEl);
            ['pointerdown', 'touchstart', 'mousedown', 'click', 'dblclick', 'wheel'].forEach(ev =>
                cogerEl.addEventListener(ev, e => { if (e && e.stopPropagation) e.stopPropagation(); },
                    { passive: true }));
            document.addEventListener('keydown', e => {
                if (e && e.key === 'Escape' && cogerSel) cierraCoger();
            });
            return cogerEl;
        }

        function cierraCoger() {
            cogerSel = null;
            confirmacionPendiente = null;
            yaDentro = false;
            if (cogerEl) { cogerEl.hidden = true; cogerEl.innerHTML = ''; }
            if (document.body && document.body.classList)
                document.body.classList.remove('coger-abierta');
        }
        window.cierraCoger = cierraCoger;

        // Confirmación de embarque de parada -> transporte -> destino, en
        // la misma sheet y con salida clara: «No» (o la ✕) te devuelve al
        // recorrido sin arrancar nada. La ficha del vehículo se cierra
        // antes: nunca queda detrás de la pregunta ni de la guía.
        let confirmacionPendiente = null;
        function cierraConfirmacionEmbarque() {
            confirmacionPendiente = null;
            if (cogerEl) { cogerEl.hidden = true; cogerEl.innerHTML = ''; }
            if (document.body && document.body.classList)
                document.body.classList.remove('coger-abierta');
        }
        window.cierraConfirmacionEmbarque = cierraConfirmacionEmbarque;
        function confirmaEmbarquePendiente(yaSubido) {
            const pendiente = confirmacionPendiente;
            cierraConfirmacionEmbarque();
            if (pendiente) return pendiente(!!yaSubido);
        }
        window.confirmaEmbarquePendiente = confirmaEmbarquePendiente;
        function abreConfirmacionEmbarque({ linea, destino, color, bajada, alConfirmar }) {
            confirmacionPendiente = alConfirmar;
            if (window.Fichas && window.Fichas.cierraVehiculo) window.Fichas.cierraVehiculo();
            if (typeof map !== 'undefined' && map && map.closePopup) map.closePopup();
            const el = aseguraCogerEl();
            const pregunta = t('¿Coges el {l} hacia {d} y bajas en {x}?',
                { l: linea || '', d: destino || bajada, x: bajada });
            el.setAttribute('aria-label', pregunta);
            el.innerHTML =
                `<button type="button" class="coger-cerrar" aria-label="${esc(t('Cerrar'))}" onclick="cierraConfirmacionEmbarque()">✕</button>`
                + '<div class="coger-cab">'
                + `<span class="coger-linea" style="--c:${esc(color || '#333')}">${esc(linea || '')}</span>`
                + `<div class="coger-tit">${esc(pregunta)}</div>`
                + '</div>'
                + `<div class="coger-lista"><div class="coger-sube" style="margin:0; text-align:left">${esc(t('Cuando subas al {l}, pulsa OK y empieza tu trayecto hasta {x}. Sin recalcular ni cambiar de transporte.', { l: linea || '', x: bajada }))}</div>`
                + `<button type="button" class="coger-dest" onclick="confirmaEmbarquePendiente(false)"><span class="coger-dest-n">${esc(t('Sí, este mismo'))}</span></button>`
                + `<button type="button" class="coger-dest" onclick="confirmaEmbarquePendiente(true)"><span class="coger-dest-n">${esc(t('Ya voy en él'))}</span></button>`
                + `<button type="button" class="coger-dest" onclick="cierraConfirmacionEmbarque()"><span class="coger-dest-n">${esc(t('No'))}</span></button>`
                + '</div>';
            el.hidden = false;
            if (document.body && document.body.classList)
                document.body.classList.add('coger-abierta');
        }

        // v223: UNA SOLA PANTALLA DE «¿DÓNDE BAJAS?».
        // Antes había tres maneras de hacer exactamente lo mismo -elegir en
        // qué parada te bajas- y cada una vivía en un sitio distinto: esta
        // pantalla si tocabas el vehículo, una lista desplegada dentro de la
        // tarjeta si tocabas la parada, y una hoja que ni siquiera dejaba
        // elegir si tocabas el distintivo de la línea. Tres contenedores,
        // tres vocabularios y un número de toques distinto para lo mismo.
        // Ahora los tres caminos acaban aquí.
        // v234: `callada` prepara la elección sin sacar la pantalla. Viniendo
        // del recorrido desplegado de una salida, esa pantalla preguntaba
        // encima «¿dónde bajas?» mientras DEBAJO estaba el recorrido entero
        // con las mismas paradas y tapando el mapa que acababa de dibujarse:
        // la misma pregunta dos veces y la respuesta de atrás escondida. Ahí
        // se prepara callada y contestan las propias paradas de la lista.
        function abreDondeBajas({ info, nodes, sube }, callada) {
            cogerSel = { info, nodes, sube };
            yaDentro = false;
            if (callada) return;
            if (window.Fichas && window.Fichas.cierraVehiculo) window.Fichas.cierraVehiculo();
            if (typeof map !== 'undefined' && map && map.closePopup) map.closePopup();
            const el = aseguraCogerEl();
            const hora = ms => {
                if (!Number.isFinite(ms)) return '';
                const d = new Date(ms);
                return isNaN(d) ? '' : d.toTimeString().slice(0, 5);
            };
            el.setAttribute('aria-label', t('¿Dónde bajas?'));
            el.innerHTML =
                `<button type="button" class="coger-cerrar" aria-label="${esc(t('Cerrar'))}" onclick="cierraCoger()">✕</button>`
                + '<div class="coger-cab">'
                + `<span class="coger-linea" style="--c:${esc(info.color || '#333')}">${esc(info.linea || '')}</span>`
                + `<div class="coger-tit">${esc(t('¿Dónde bajas?'))}</div>`
                + `<div class="coger-sube">${esc(t('Sube en {x}', { x: nodes[sube].name }))}</div>`
                // «Ya voy en él» vivía escondido dentro de un diálogo de uno
                // solo de los tres caminos: si habías llegado por otro, no
                // tenías manera de decir que ya ibas dentro.
                + '</div>'
                + '<div class="coger-lista" role="listbox" aria-label="' + esc(t('¿Dónde bajas?')) + '">'
                + nodes.slice(sube + 1).map((n, k) => {
                    const i = sube + 1 + k;
                    const h = hora(n.en);
                    return `<button type="button" class="coger-dest" role="option" onclick="eligeDestinoCoger(${i})">`
                        + `<span class="coger-dest-n">${esc(n.name)}</span>`
                        + (h ? `<span class="coger-dest-h">${esc(h)}</span>` : '')
                        + '</button>';
                }).join('')
                + '</div>'
                + `<div class="coger-pie"><button type="button" class="coger-dentro" onclick="marcaYaDentro()">`
                + `${esc(t('Ya voy dentro'))}</button></div>`;
            el.hidden = false;
            if (document.body && document.body.classList)
                document.body.classList.add('coger-abierta');
            const primero = el.querySelector('.coger-dest');
            if (primero && primero.focus) {
                try { primero.focus({ preventScroll: true }); } catch (e) { /* foco opcional */ }
            }
        }
        // «Ya voy dentro»: la siguiente parada que elijas se fija como bajada
        // y el viaje arranca a bordo, sin esperar ningún OK.
        let yaDentro = false;
        function marcaYaDentro() {
            yaDentro = true;
            // El botón vive en la lista del recorrido o en la pantalla de
            // «¿dónde bajas?», según de dónde vengas: se marca donde esté.
            document.querySelectorAll('.coger-dentro').forEach(el => {
                el.classList.add('activo');
                el.textContent = t('Vas dentro · elige tu bajada');
            });
        }
        window.marcaYaDentro = marcaYaDentro;

        // Toque 1: «Voy a cogerlo» -> solo destinos siguientes.
        function cogerVehiculo(clave) {
            if (clave && window.Espera?.clave === clave) return;
            const info = cogibleActual;
            // v216 P0: el botón valida la clave de su ficha. Si un refresco
            // registró otro vehículo, no se coge ese otro bus por error.
            if (!info || (clave && info.clave !== clave)) {
                if (typeof showToast === 'function')
                    showToast(t('Ese vehículo ya no está: vuelve a tocarlo en el mapa.'));
                return;
            }
            const nodes = (info.nodes && info.nodes.length >= 2)
                ? info.nodes : nodosTrenCogible(info);
            if (!nodes || nodes.length < 2) {
                if (typeof showToast === 'function')
                    showToast(t('No tengo el recorrido de este transporte para elegir destino.'));
                return;
            }
            // Parada de subida: la del recorrido más cercana a ti, y nunca
            // la última. v251: si lo que le queda a ESE vehículo no pasa
            // cerca de ti, ya no se cae en «súbete en la primera que le
            // queda». Los buses de TMB no publican GPS —sus marcadores son
            // posiciones estimadas—, así que el 47 que tocas puede ser uno
            // que ya te ha pasado; aquel fallback te plantaba 2,2 km por
            // delante de ti mismo, tu parada quedaba a un nodo y el timbre
            // sonaba con ocho paradas por delante (Via Laietana ->
            // Rosselló - Bailèn). Mejor decirlo y que toques el tuyo.
            const subida = window.Viaje && Viaje.paradaDeSubida
                ? Viaje.paradaDeSubida(nodes, userPos) : { i: 0, dist: null };
            if (!subida) {
                if (typeof showToast === 'function')
                    showToast(t('Ese {l} no pasa por donde estás: toca el que te viene.',
                        { l: info.linea || t('transporte') }));
                return;
            }
            const sube = subida.i;
            // Fuera la ficha del vehículo: en pantalla solo la elección.
            // Lo hace abreDondeBajas, que es ya quien abre esa pantalla
            // venga del vehículo, de la parada o de la línea.
            abreDondeBajas({ info, nodes, sube });
        }
        window.cogerVehiculo = cogerVehiculo;

        // Toque 2: destino elegido -> viaje directo en espera, OK al subir.
        async function eligeDestinoCoger(i, yaSubido) {
            const sel = cogerSel;
            const n = sel && sel.nodes[i];
            if (!sel || !n || !(i > sel.sube)) return;
            if (sel.info.caducado) {
                showToast(t('Horario caducado: se puede mirar, pero no arranca ninguna guía de hoy.'));
                return;
            }
            // La salida real de TU parada: la del nodo si el vehículo la
            // trae, si no la de la tarjeta elegida. Antes solo se miraba
            // `en`/`eta`, que un horario con horaMin no tiene, y el viaje
            // nacía anclado a «ahora» con todas las paradas desplazadas.
            const nSube = sel.nodes[sel.sube] || {};
            const horaSubida = [nSube.en, nSube.arrival, sel.info.arriveAt,
                sel.info.paradaEta === undefined ? sel.info.eta : null]
                .find(x => Number.isFinite(x)) || null;
            const directo = window.Viaje && Viaje.itinerarioDirecto({
                linea: sel.info.linea, dest: sel.info.destino, color: sel.info.color,
                mode: Viaje.modoDeTransporte(sel.info.modo, sel.info.vehiculo),
                modo: sel.info.modo, vehiculo: sel.info.vehiculo, nodes: sel.nodes,
                desde: sel.sube, hasta: i,
                arriveAt: horaSubida, caducado: !!sel.info.caducado
            });
            const dentro = yaSubido != null ? !!yaSubido : yaDentro;
            cierraCoger();
            if (!directo) {
                showToast(t('No he podido situar tu parada en este recorrido.'));
                return;
            }
            if (sel.info.salida) preparaEspera(directo, sel.info, i - sel.sube, horaSubida);
            else {
                const leg = directo.legs[0];
                leg._horaSubida = horaSubida;
                leg.numeroTren = sel.info.numeroTren || null;
                if (sel.info.clave) leg._desdeMapa = true;
            }
            // De qué vehículo es este viaje: sin esto, la pantalla de espera
            // no sabe a cuál de los trenes de la línea mirarle la cuenta.
            // v232: si la salida no traía vehículo (el caso normal del bus:
            // la lista de la parada la da el feed de la parada, no la flota),
            // se busca cuál de los de esa línea viene a TU parada. Sin esto,
            // ni foco, ni cuenta en vivo, ni icono único al subir.
            const nSube0 = sel.nodes[sel.sube] || {};
            const seguimiento = sel.info && sel.info.seguimiento;
            directo._vehClave = (sel.info && sel.info.clave)
                || (seguimiento ? (seguimiento.marca ? seguimiento.prefijo + seguimiento.id : null)
                    : claveDelQueEsperas(sel.info && sel.info.linea, nSube0.name, horaSubida))
                || null;
            // Si has dicho que ya vas dentro, no se te pide ningún OK: el
            // viaje arranca a bordo.
            if (dentro) directo._esperaOk = false;
            planSeq++;                       // ningún plan en vuelo puede pisarlo
            journeyDest = { name: n.name, lat: n.lat, lon: n.lon };
            journeyItins = [directo];
            journeyManana = false;
            marcaDestino(n.lat, n.lon, n.name);
            cierraPanelDerecho();            // paneles cerrados: guía mínima
            await startTrip(0);              // espera en tu parada, OK al subir
            // Si vas a esperarlo, encuadra vehículo y parada en el mapa.
            // Si ya vas dentro, no hay nada que
            // esperar: el viaje manda y el mapa se queda en tu posición.
            if (!dentro) {
                const dondeSubes = nSube0.name || (sel.info && sel.info.parada) || '';
                const cuando = horaSubida;
                if (seguimiento) {
                    if (!activeTrip || activeTrip.it !== directo || !enEspera()) return;
                    seguimiento.viaje = directo;
                    window.salidaMapa = seguimiento;
                    window.Espera = { clave: directo._vehClave, parada: dondeSubes, hasta: cuando };
                    seguimiento.fuente.aplicaCapas();
                    sigueAcercamiento(seguimiento, true);
                    seguimiento.fuente.refresca();
                    pintaInterior();
                } else if (directo._vehClave) enfocaElQueEsperas(directo._vehClave, dondeSubes, cuando);
                else enganchaCuandoAparezca(directo, sel.info && sel.info.linea, dondeSubes, cuando);
            } else limpiaEspera();
        }
        window.eligeDestinoCoger = eligeDestinoCoger;
        // FIN v214 coger

        // Recorrido de un tren de Renfe: no hay orden oficial de estaciones en los
        // datos, así que se encadena estación a estación hacia la terminal por
        // vecina más cercana (las líneas son casi lineales; es solo para pintar)
        function renfeChain(cur0, term, line) {
            const left = new Map(RENFE_STATIONS
                .filter(s => s[0] != cur0.code && (s[4] || []).some(dd => dd[0] === line))
                .map(s => [s[0], { code: s[0], name: s[1], lat: s[2], lon: s[3] }]));
            left.set(term.code, { code: term.code, name: term.name, lat: term.lat, lon: term.lon });
            const nodes = [{ name: cur0.name, lat: cur0.lat, lon: cur0.lon, hl: true }];
            let cur = cur0;
            for (let i = 0; i < 80 && cur.code != term.code; i++) {
                const dCurTerm = getDistance(cur.lat, cur.lon, term.lat, term.lon);
                let best = null, bestD = Infinity;
                left.forEach(s => {
                    // solo hacia delante: la siguiente parada acerca a la terminal
                    if (getDistance(s.lat, s.lon, term.lat, term.lon) > dCurTerm - 200) return;
                    const dd = getDistance(cur.lat, cur.lon, s.lat, s.lon);
                    if (dd < bestD) { bestD = dd; best = s; }
                });
                if (!best) break;
                left.delete(best.code);
                cur = best;
                nodes.push({ name: best.name, lat: best.lat, lon: best.lon, hl: best.code == term.code });
            }
            if (cur.code != term.code) nodes.push({ name: term.name, lat: term.lat, lon: term.lon, hl: true });
            return nodes;
        }

        // Recorrido de una salida NAP. Con datos v198+ viene el patrón
        // exacto de la expedición. Con datos anteriores (sin patrón),
        // si es Renfe se rescata del horario compilado propio casando
        // estación + hora + destino: Altafulla R15 10:05 (captura
        // 2026-12-12) caía en tramItinerary y decía «Línia no
        // disponible» teniendo el recorrido en renfe-md.json.
        async function napItinerary(itin, salida) {
            const exacto = window.Nap && window.Nap.itinerario
                ? await window.Nap.itinerario({...itin, completo: itin.vehiculo === 'tren'}).catch(() => null) : null;
            if (exacto && exacto.length >= 2) return exacto;
            // v199: la misma estación llega con códigos distintos según
            // el conjunto NAP que ganó la ficha. Captura 2026-12-12
            // 10:01: «Altafulla - Tamarit» es 1536:reg_71502, mientras
            // renfe-md la guarda como RNF:71502 / RCE:71502. Comparar
            // el sufijo tal cual (reg_71502 ≠ 71502) dejaba el rescate
            // sin candidatos y salía la degradación origen-destino,
            // aunque la fuente sí publica todo el recorrido. Se
            // normaliza el código (prefijos tipo reg_ fuera, quedan
            // los dígitos de estación) y, por si el código no casa,
            // también son candidatas las estaciones con el mismo
            // nombre o a menos de 300 m: manda luego hora+destino+
            // línea, así que no se inventa ningún recorrido.
            const codigoEstacion = c => {
                const sufijo = String(c || '').split(':').pop();
                const digitos = sufijo.replace(/\D/g, '');
                return digitos.length >= 4 ? digitos : sufijo;
            };
            const codigo = codigoEstacion(itin.code);
            const d = await ensureRenfeMD().catch(() => null);
            if (d) {
                const cerca = x => itin.lat != null && x[2] != null &&
                    Math.abs(x[2] - itin.lat) < 0.003 &&
                    Math.abs(x[3] - itin.lon) < 0.004;
                const idxs = d.stops.map((x, i) => [x, i])
                    .filter(([x]) => (codigo && codigoEstacion(x[0]) === codigo) ||
                        mismoSitio(x[1], itin.name) || cerca(x))
                    .map(([, i]) => i);
                let mejor = null;
                idxs.forEach(idx => {
                    (d._at.get(idx) || []).forEach((pi, j, at) => {
                        if (j % 2) return;
                        const k = at[j + 1], pat = d.pats[pi];
                        const linea = (d.lines[pat[0]] || [])[0] || '';
                        const destino = d.heads[pat[1]] || '';
                        const salidasPat = pat[4] || [];
                        for (let e = 1; e < salidasPat.length; e += 2) {
                            const dep = salidasPat[e] + d._cum[pi][k];
                            // ±2 min de tolerancia: NAP y horario propio
                            // redondean la misma salida a veces distinto.
                            const difMin = itin.salidaMin == null ? 0
                                : Math.abs(dep - itin.salidaMin);
                            if (difMin > 2) continue;
                            let puntos = 3 - difMin;
                            if (mismoSitio(destino, itin.head)) puntos += 4;
                            if (String(linea).toUpperCase() === String(itin.line || '').toUpperCase()) puntos += 2;
                            if (/renfe|rodalies/i.test(itin.op || '')) puntos += 1;
                            if (!mejor || puntos > mejor.puntos) mejor = { pi, k, puntos, dep };
                        }
                    });
                });
                if (mejor && mejor.puntos >= 7) {
                    const pat = d.pats[mejor.pi];
                    const cum = d._cum[mejor.pi] || [];
                    const nodes = pat[2].slice(mejor.k).map((si, j, arr) => {
                        const x = d.stops[si];
                        // v206: hora real por parada (horario Renfe),
                        // anclada a tu salida NAP si la trae
                        const horaMin = cum[mejor.k + j] != null && cum[mejor.k] != null
                            ? (itin.salidaMin != null ? itin.salidaMin : mejor.dep) + (cum[mejor.k + j] - cum[mejor.k])
                            : null;
                        return { name: x[1], lat: x[2], lon: x[3], horaMin,
                                 hl: j === 0 || j === arr.length - 1 };
                    });
                    if (nodes.length >= 2) return nodes;
                }
            }
            // Degradación honesta y útil, nunca callejón: origen y
            // destino reales si el destino está en la zona cargada.
            const destino = window.Nap && window.Nap.paradasCargadas
                ? window.Nap.paradasCargadas().find(x => mismoSitio(x.name, itin.head)) : null;
            if (itin.lat != null && destino && destino.lat != null &&
                !mismoSitio(destino.name, itin.name)) {
                const nodes = [
                    { name: itin.name || salida.dest, lat: itin.lat, lon: itin.lon, hl: true },
                    { name: destino.name, lat: destino.lat, lon: destino.lon, hl: true }
                ];
                nodes.aviso = t('La fuente no publica las paradas intermedias de esta expedición: se muestra origen y destino.');
                return nodes;
            }
            throw new Error(t('La fuente no publica el recorrido de esta expedición.'));
        }

        async function renfeItinerary(itin) {
            const cur0 = renfeStation(itin.stopCode), term = renfeStation(itin.termCode);
            if (!cur0 || !term) throw new Error(t('No tengo el trazado de esta línea.'));
            return renfeChain(cur0, term, itin.line);
        }

        // Recorrido de un tren de FGC: paradas reales del patrón (shape) según el
        // open data del día, desde esta estación hasta el final
        // Los viajes del día identifican el trazado pero no llevan el
        // trip_id. Solo aceptar tiempos del mismo recorrido y salida.
        async function horasRecorridoFgc(nodes, salida) {
            if (!salida || !nodes.length) return;
            const itin = salida.itin, rt = salida.pasosFgc || [];
            const inicio = nodes.findIndex(n => n.hl);
            if (inicio < 0) return;
            const resto = nodes.slice(inicio);
            const k = rt.findIndex(p => p.estacion === resto[0].code);
            if (k >= 0 && resto.length === rt.length - k &&
                resto.every((n,i) => n.code === rt[k+i].estacion)) {
                resto.forEach((n,i) => {
                    const p = rt[k+i];
                    n.en = i === 0 ? salida.arriveAt : p.llega ?? p.sale;
                });
                return;
            }
            if (itin.mode !== 'fgc') return;
            const d = await ensureFgcSched().catch(() => null);
            if (!d) return;
            const idx = d.stops.findIndex(s => s[0] === 'FGC:' + itin.code);
            if (idx < 0) return;
            const opciones = scheduleDepartures(d, idx, {
                mode:'fgcsched', individuales:true, recientesMin:15, horizon:150
            }).filter(x => {
                if (x.line !== salida.line || Math.abs(x.arriveAt - (salida.horarioFgc ?? salida.arriveAt)) > 60000) return false;
                const {pi,k} = x.itin, sec = d.pats[pi][2].slice(k);
                return sec.length === resto.length &&
                    sec.every((si,i) => d.stops[si][0] === 'FGC:' + resto[i].code);
            });
            if (opciones.length !== 1) return;
            const {pi, k: pos} = opciones[0].itin, cum = d._cum[pi];
            resto.forEach((n,i) => { n.en = salida.arriveAt + (cum[pos+i] - cum[pos]) * 60000; });
        }

        // El identificador de trazado se comparte entre trenes completos
        // y parciales. Resolver cada posición por su secuencia oficial,
        // nunca intercalar dos servicios (p. ej. R5 desde Espanya y Olesa).
        async function ordenFgc(filas, me, itin, salida) {
            const posiciones = new Map();
            for (const r of filas) {
                if (r.stop_sequence <= me.stop_sequence) continue;
                if (!posiciones.has(r.stop_sequence)) posiciones.set(r.stop_sequence, new Map());
                posiciones.get(r.stop_sequence).set(r.parent_station, r);
            }
            const opciones = [...posiciones.values()];
            if (opciones.every(m => m.size === 1)) return [me, ...opciones.map(m => m.values().next().value)];
            const d = await ensureFgcSched();
            const idx = d.stops.findIndex(s => s[0] === 'FGC:' + itin.code);
            const hora = salida?.horarioFgc ?? salida?.arriveAt;
            const patrones = new Set();
            if (Number.isFinite(hora)) {
                for (const v of scheduleDepartures(d, idx, {mode:'fgcsched', individuales:true, recientesMin:15, horizon:150})) {
                    if (v.line === itin.line && Math.abs(v.arriveAt - hora) <= 60000) patrones.add(v.itin.pi);
                }
            }
            const validas = new Map();
            d.pats.forEach(([li,hi,seq], pi) => {
                if (d.lines[li][0] !== itin.line || (patrones.size && !patrones.has(pi))) return;
                const inicio = seq.indexOf(idx);
                if (inicio < 0 || inicio + 1 !== me.stop_sequence || inicio === seq.length-1) return;
                const resto = seq.slice(inicio+1).map(i => d.stops[i][0].replace(/^FGC:/, ''));
                const tramos = resto.map((code,i) => opciones[i]?.get(code));
                if (tramos.every(Boolean)) validas.set(resto.join(','), [me,...tramos]);
            });
            if (validas.size !== 1) throw new Error(t('No tengo el recorrido de este tren ahora mismo.'));
            return validas.values().next().value;
        }

        async function fgcItinerary(itin, salida) {
            const now = new Date();
            let h = now.getHours();
            if (h < 4) h += 24;
            const hourFilters = [h, h + 1].map(x => `startswith(departure_time,"${String(x).padStart(2, '0')}:")`).join(' OR ');
            // El trayecto de esta salida puede continuar fuera de la franja consultada.
            const filtro = Number.isInteger(itin.shapeId) ? `shape_id=${itin.shapeId}` : `(${hourFilters})`;
            const where = `route_short_name="${itin.line}" AND trip_headsign="${itin.headsign}" AND ${filtro}`;
            const url = `${FGC_API}/viajes-de-hoy/records?select=shape_id,stop_sequence,stop_name,stop_lat,stop_lon,parent_station,stop_id&where=${encodeURIComponent(where)}` +
                `&group_by=shape_id,stop_sequence,stop_name,stop_lat,stop_lon,parent_station,stop_id&order_by=stop_sequence&limit=100`;
            const res = await fetch(url);
            if (!res.ok) throw new Error(t('El open data de FGC no responde ahora mismo.'));
            const rows = ((await res.json()).results || []).map(r => ({
                ...r, parent_station: r.parent_station || r.stop_id?.replace(/\d+$/, '')
            }));
            // el patrón con más paradas distintas es el de este tren
            const byShape = new Map();
            rows.forEach(r => (byShape.get(r.shape_id) || byShape.set(r.shape_id, []).get(r.shape_id)).push(r));
            const shapeRows = [...byShape.values()].sort((a, b) => b.length - a.length)[0];
            if (!shapeRows || shapeRows.length < 2) throw new Error(t('No tengo el recorrido de este tren ahora mismo.'));
            const me = shapeRows.find(r => r.parent_station === itin.code && (itin.secuencia == null || r.stop_sequence === itin.secuencia));
            if (!me) throw new Error(t('No he podido situar tu parada en este recorrido.'));
            const orden = await ordenFgc(shapeRows, me, itin, salida);
            const nodes = orden.map(r => ({ code: r.parent_station, name: r.stop_name,
                lat: r.stop_lat, lon: r.stop_lon, hl: r === me }));
            if (nodes.length < 2) throw new Error(t('No tengo el recorrido de este tren ahora mismo.'));
            nodes._shapeId = shapeRows[0].shape_id; // para pintar el trazado real de la vía
            return nodes;
        }

        // Recorrido de un bus de la Hispano: el patrón exacto del viaje, del GTFS local
        // Recorrido de una línea de AMB: el trazado va en lines.json y el nombre
        // y las coordenadas de cada parada, en stops.json
        function ensureTmbLines() {
            tmbLinesReq = tmbLinesReq || fetch('./tmb-sched/lines.json')
                .then(r => r.ok ? r.json() : null)
                .then(d => { if (!d) tmbLinesReq = null; return d; })
                .catch(() => { tmbLinesReq = null; return null; });
            return tmbLinesReq;
        }

        // Recorrido CAT: patrón de cat-bus/lines.json (línea+destino+paradas
        // en orden). mode='cat' no lo manejaba nadie: tocar un bus catalán
        // acababa en «No encuentro el recorrido». Si hay varios patrones con
        // la misma línea y destino, manda el que contiene tu parada y más
        // recorrido deja por delante, no el primero del fichero.
        async function catItinerary(itin) {
            const [lines, stops] = await Promise.all([ensureCatLines(), ensureCatStops()]);
            const candidatos = ((lines && lines.r) || [])
                .filter(r => r[0] === itin.line && r[1] === itin.head)
                .map(r => ({ r, desde: (r[2] || []).indexOf(itin.code) }))
                .filter(x => x.desde >= 0)
                .sort((x, y) => (y.r[2].length - y.desde) - (x.r[2].length - x.desde));
            const elegido = candidatos[0]
                || ((lines && lines.r) || []).filter(r => r[0] === itin.line && r[1] === itin.head)
                    .map(r => ({ r, desde: 0 }))[0];
            if (!elegido) throw new Error(t('No encuentro el recorrido de esta línea.'));
            const byCode = new Map((stops || []).map(x => [x[0], x]));
            const deltas = elegido.r[3] || [];
            let acum = 0;
            const nodes = elegido.r[2].slice(elegido.desde).map((code, j, arr) => {
                if (j) acum += deltas[elegido.desde + j - 1] || 0;
                const x = byCode.get(code);
                return x ? { name: x[1], lat: x[2], lon: x[3], code,
                             hl: j === 0 || j === arr.length - 1,
                             horaMin: itin.dep != null ? itin.dep + acum : null } : null;
            }).filter(Boolean);
            if (nodes.length < 2) throw new Error(t('No encuentro el recorrido de esta línea.'));
            return nodes;
        }

        async function ambItinerary(itin) {
            const esTmb = itin.mode === 'tmbs';
            const [lines, stops] = await Promise.all([
                esTmb ? ensureTmbLines() : ensureAmbLines(),
                esTmb ? ensureTmbStops() : ensureAmbStops()
            ]);
            const route = lines && (lines.r || []).find(r => r[0] === itin.line && r[1] === itin.head);
            if (!route) throw new Error(t('No encuentro el recorrido de esta línea.'));
            const byCode = new Map(stops.map(x => [x[0], x]));
            const from = route[2].indexOf(itin.code);
            // Sin tu andén en ese sentido no se empieza en la cabecera.
            if (from < 0) throw new Error(t('No he podido situar tu parada en este recorrido.'));
            const nodes = route[2].slice(from).map((code, j, arr) => {
                const x = byCode.get(code);
                return x ? { name: x[1], lat: x[2], lon: x[3], hl: j === 0 || j === arr.length - 1 } : null;
            }).filter(Boolean);
            if (nodes.length < 2) throw new Error(t('No encuentro el recorrido de esta línea.'));
            return nodes;
        }

        // Recorrido de una salida por horario: bus interurbano (catbus.json) o, con
        // ensureRenfeMD, tren de Renfe (renfe-md.json, mismo formato)
        async function hbusItinerary(itin, cargar = ensureCatBus) {
            const d = await cargar();
            const p = d.pats[itin.pi];
            if (!p) throw new Error(t('No encuentro el recorrido de este bus.'));
            const cum = d._cum[itin.pi] || [];
            const k = Math.max(0, itin.k || 0);
            const tren = itin.mode === 'rsched' || itin.mode === 'fgcsched';
            const inicio = tren ? 0 : k;
            const nodes = p[2].slice(inicio).map((si, j, arr) => {
                const s = d.stops[si];
                const horaMin = itin.dep != null && cum[inicio + j] != null && cum[k] != null
                    ? itin.dep + (cum[inicio + j] - cum[k]) : null;
                return { name: s[1], lat: s[2], lon: s[3],
                    ...(itin.estancia ? {espera:itin.estancia[inicio+j]} : {}),
                    ...(itin.mode === 'fgcsched' ? {code: String(s[0]).replace(/^FGC:/, '')} : {}),
                    hl: tren ? j === k : j === 0 || j === arr.length - 1, horaMin };
            });
            if (nodes.length < 2) throw new Error(t('No encuentro el recorrido de este bus.'));
            return nodes;
        }

        // Topología de una línea de bus (paradas con orden y sentido), cacheada
        const busLineCache = new Map();
        // El endpoint de paradas quiere el código numérico: "47" vale, pero "V15"
        // no (es la línea 215). Cacheamos el listado para poder traducir el nombre.
        let busLineCodes = null;
        async function getBusLineCode(nombre) {
            const up = String(nombre).toUpperCase();
            if (/^\d+$/.test(up)) return up;
            if (!busLineCodes) {
                const res = await fetch(`${RELAY}/tmb/v1/transit/linies/bus`);
                if (!res.ok) return up;
                const data = await res.json();
                busLineCodes = {};
                data.features.forEach(f => { busLineCodes[String(f.properties.NOM_LINIA).toUpperCase()] = f.properties.CODI_LINIA; });
            }
            return busLineCodes[up] || up;
        }

        async function busLineStops(lineCode) {
            if (busLineCache.has(lineCode)) return busLineCache.get(lineCode);
            const res = await fetch(`${RELAY}/tmb/v1/transit/linies/bus/${lineCode}/parades`);
            if (!res.ok) throw new Error(t('Ruta no disponible'));
            const data = await res.json();
            busLineCache.set(lineCode, data);
            return data;
        }

        // El routeId del iBus incluye línea y sentido: "2151" = línea 215, sentido 1
        async function busItinerary({ routeId, stopCode }) {
            const rid = parseInt(routeId, 10);
            const lineCode = Math.floor(rid / 10);
            const sentit = rid % 10;

            const data = await busLineStops(lineCode);

            const current = data.features.find(f => f.properties.CODI_PARADA == stopCode && f.properties.SENTIT == sentit)
                         || data.features.find(f => f.properties.CODI_PARADA == stopCode);
            if (!current) throw new Error(t('No se ha podido localizar el recorrido'));

            return data.features
                .filter(f => f.properties.SENTIT === current.properties.SENTIT && f.properties.ORDRE >= current.properties.ORDRE)
                .sort((a, b) => a.properties.ORDRE - b.properties.ORDRE)
                .map(f => ({
                    name: f.properties.NOM_PARADA, code: f.properties.CODI_PARADA,
                    lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
                    hl: f.properties.CODI_PARADA == stopCode && f.properties.ORDRE === current.properties.ORDRE
                }));
        }

        async function metroItinerary({ lineCode, stationId, stationIds, dest, stopName }) {
            const res = await fetch(`${RELAY}/tmb/v1/transit/linies/metro/${lineCode}/estacions`);
            if (!res.ok) throw new Error(t('Línea no disponible'));
            const data = await res.json();
            if (!data.features || data.features.length === 0) throw new Error(t('Línea no disponible'));
            const nodes = data.features
                .sort((a, b) => a.properties.ORDRE_ESTACIO - b.properties.ORDRE_ESTACIO)
                .map(f => ({
                    name: f.properties.NOM_ESTACIO, code: f.properties.CODI_ESTACIO,
                    lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
                    hl: false,
                    // PICTO_GRUP ("L2L3L4") lista las líneas que paran en la estación
                    lines: (String(f.properties.PICTO_GRUP || '').match(/L\d+[NS]?|FM/g) || [])
                        .map(l => [l, metroColor(l), 'M'])
                }));
            // La hoja de la línea la quiere entera; una salida concreta,
            // en su sentido, desde tu andén y hasta su destino.
            if (!dest && stationId == null) return nodes;
            const enSentido = window.Viaje && Viaje.recorridoEnSentido(nodes, {
                origenCodigos: [stationId, stationIds].filter(x => x != null).join(','),
                origenNombre: stopName, destinoNombre: dest });
            if (!enSentido) throw new Error(t('No he podido situar tu parada en este recorrido.'));
            return enSentido;
        }

        async function tramItinerary({ lineId, stopName, dest }) {
            if (dest && stopName && window.Estimados?.tramoTram) {
                const tramo = await window.Estimados.tramoTram(lineId, stopName, dest);
                if (tramo) return tramo;
            }
            const stops = TRAM_LINES[String(lineId)];
            if (!stops) throw new Error(t('Línea no disponible'));
            const nodes = stops.map(([name, lat, lon]) => ({ name, lat, lon, hl: false }));
            if (!dest && !stopName) return nodes;
            const enSentido = window.Viaje && Viaje.recorridoEnSentido(nodes, {
                origenNombre: stopName, destinoNombre: dest });
            if (!enSentido) throw new Error(t('No he podido situar tu parada en este recorrido.'));
            return enSentido;
        }

        // --- 11B. ¿CABEZA O COLA? EN QUÉ PARTE DEL TREN CONVIENE IR ---
        // andenes-metro.json (generado desde OpenStreetMap por scripts/build_andenes.py)
        // trae el eje de cada andén, sus accesos a la calle y sus escaleras. Con el
        // sentido de la marcha sabemos dónde queda la cabeza del tren, y con eso en
        // qué vagón colocarse para bajar justo delante del transbordo o de la salida.
        let andenesData = null, andenesReq = null;
        function ensureAndenes() {
            if (andenesData !== null) return Promise.resolve(andenesData);
            if (!andenesReq) andenesReq = fetch('./andenes-metro.json')
                .then(r => r.ok ? r.json() : null)
                .then(d => (andenesData = d || false))
                .catch(() => (andenesData = false));
            return andenesReq;
        }

        // L9 Nord, L9N, l9 nord… todo al mismo saco
        const lineKey = s => String(s || '').toUpperCase().replace(/[\s.]/g, '')
            .replace('NORD', 'N').replace('SUD', 'S').replace('SUR', 'S');
        const isMetroLine = l => /^L\d+[NS]?$/.test(lineKey(l));

        function andenStation(lat, lon, line) {
            if (!andenesData || lat == null) return null;
            const want = lineKey(line);
            let best = null;
            for (const st of andenesData.s) {
                const d = getDistance(lat, lon, st.c[0], st.c[1]);
                if (d > 500) continue;
                if (want && !Object.keys(st.p).some(k => lineKey(k) === want)) continue;
                if (!best || d < best.d) best = { st, d };
            }
            return best && best.st;
        }

        function stationAxis(st, line) {
            const want = lineKey(line);
            for (const k in st.p) if (lineKey(k) === want) return st.p[k];
            const ks = Object.keys(st.p);
            return ks.length === 1 ? st.p[ks[0]] : null;   // estación de una sola línea
        }

        // Coordenadas locales en metros para proyectar sobre el eje del andén
        function axisFrame(axis) {
            const mx = 111320 * Math.cos(axis[0][0] * Math.PI / 180);
            const rel = p => [(p[1] - axis[0][1]) * mx, (p[0] - axis[0][0]) * 110540];
            const v = rel(axis[1]);
            const len2 = v[0] * v[0] + v[1] * v[1];
            return {
                v, len: Math.sqrt(len2),
                frac: p => len2 ? (rel(p)[0] * v[0] + rel(p)[1] * v[1]) / len2 : .5,
                at: t => [axis[0][0] + (axis[1][0] - axis[0][0]) * t,
                          axis[0][1] + (axis[1][1] - axis[0][1]) * t]
            };
        }

        // Orienta el eje en el sentido de la marcha: [cola, cabeza]. Si el tren
        // entra casi de lado (andén en curva o datos raros) devolvemos null.
        function orientAxis(axis, from, to) {
            const mx = 111320 * Math.cos(axis[0][0] * Math.PI / 180);
            const v = [(to.lon - from.lon) * mx, (to.lat - from.lat) * 110540];
            const a = axisFrame(axis).v;
            const nv = Math.hypot(v[0], v[1]), na = Math.hypot(a[0], a[1]);
            if (nv < 30 || !na) return null;
            const cos = (v[0] * a[0] + v[1] * a[1]) / (nv * na);
            if (Math.abs(cos) < .35) return null;
            return cos > 0 ? axis : [axis[1], axis[0]];
        }

        // Parada anterior a la bajada: da el rumbo con el que llega el tren
        function prevStop(leg) {
            const seq = (leg.intermediateStops && leg.intermediateStops.length) ? leg.intermediateStops
                : (leg._stops && leg._stops.length ? leg._stops : null);
            if (seq) {
                for (let i = seq.length - 1; i >= 0; i--) {
                    const s = seq[i];
                    if (s.lat != null && getDistance(s.lat, s.lon, leg.to.lat, leg.to.lon) > 120)
                        return { lat: s.lat, lon: s.lon };
                }
            }
            return (leg.from && leg.from.lat != null) ? { lat: leg.from.lat, lon: leg.from.lon } : null;
        }

        // Punto del andén A más cercano al andén B (muestreo: 100 m no dan para más)
        function closestOnAxis(axisA, axisB) {
            const fa = axisFrame(axisA), fb = axisFrame(axisB);
            let best = null;
            for (let i = 0; i <= 20; i++) {
                const pa = fa.at(i / 20);
                for (let j = 0; j <= 20; j++) {
                    const pb = fb.at(j / 20);
                    const d = getDistance(pa[0], pa[1], pb[0], pb[1]);
                    if (!best || d < best.d) best = { d, a: pa, b: pb };
                }
            }
            return best;
        }

        // Si el andén tiene escaleras o ascensores dibujados, se sale por la que
        // cae más cerca del destino: es más fino que el rumbo al andén de al lado
        function stairsToward(st, axis, target) {
            const f = axisFrame(axis);
            let best = null;
            for (const s of (st.x || [])) {
                const t = f.frac(s);
                if (t < -.12 || t > 1.12) continue;
                const onAxis = f.at(Math.max(0, Math.min(1, t)));
                if (getDistance(s[0], s[1], onAxis[0], onAxis[1]) > 25) continue;
                const d = getDistance(s[0], s[1], target[0], target[1]);
                if (!best || d < best.d) best = { d, pt: s };
            }
            return best && best.pt;
        }

        // Acceso a la calle más cercano a donde seguimos después de bajar
        function bestEntrance(st, to) {
            let best = null;
            for (const e of (st.e || [])) {
                const d = getDistance(e[0], e[1], to.lat, to.lon);
                if (!best || d < best.d) best = { d, e };
            }
            return best && best.e;
        }

        const WAGON_ZONES = {
            cabeza: { key: 'cabeza', label: 'cabeza', txt: 'en los primeros vagones', cars: [3, 4] },
            centro: { key: 'centro', label: 'centro', txt: 'por el centro del tren', cars: [2] },
            cola:   { key: 'cola',   label: 'cola',   txt: 'en los últimos vagones', cars: [0, 1] }
            // label y txt se traducen al pintarlos, con t()
        };
        const wagonZone = f => f >= .62 ? WAGON_ZONES.cabeza : (f <= .38 ? WAGON_ZONES.cola : WAGON_ZONES.centro);

        // Consejo para el tramo de metro `i`: en qué parte del tren ir y por qué.
        // Devuelve null si no hay datos suficientes (mejor callar que inventar).
        function wagonTip(it, i) {
            const leg = it && it.legs[i];
            if (!andenesData || !leg || !leg.transitLeg) return null;
            if (leg.mode !== 'SUBWAY' && !isMetroLine(leg.routeShortName) && leg.agencyName !== 'FGC') return null;
            if (leg.to.lat == null) return null;

            const st = andenStation(leg.to.lat, leg.to.lon, leg.routeShortName);
            const raw = st && stationAxis(st, leg.routeShortName);
            const prev = raw && prevStop(leg);
            const axis = prev && orientAxis(raw, prev, leg.to);
            if (!axis) return null;

            // ¿qué hacemos al bajar? el siguiente tramo de transporte manda
            let j = i + 1, walk = 0;
            while (j < it.legs.length && !it.legs[j].transitLeg) { walk += it.legs[j].distance || 0; j++; }
            const next = it.legs[j];

            let target = null, kind = 'salida', toLine = null, exitName = null;
            const sameStation = next && next.from.lat != null &&
                getDistance(leg.to.lat, leg.to.lon, next.from.lat, next.from.lon) < 450;

            if (next && sameStation && walk <= 400 &&
                (next.mode === 'SUBWAY' || isMetroLine(next.routeShortName))) {
                const stB = andenStation(next.from.lat, next.from.lon, next.routeShortName) || st;
                const axisB = stationAxis(stB, next.routeShortName);
                if (axisB) {
                    const cp = closestOnAxis(axis, axisB);
                    target = stairsToward(st, axis, cp.b) || cp.a;
                    kind = 'transbordo';
                    toLine = next.routeShortName;
                }
            }
            if (!target) {
                // salimos a la calle: el acceso que pilla de camino a lo siguiente
                let onward = next && next.from.lat != null ? next.from
                    : (journeyDest && journeyDest.lat != null ? journeyDest : null);
                if (!onward) return null;
                // sin escaleras, el vagón que deja más cerca del ascensor
                if (sinEscaleras()) {
                    const acc = accesoAccesible(codigoEstacion(leg.to));
                    if (acc) onward = { lat: acc[1], lon: acc[2] };
                }
                const ent = bestEntrance(st, onward);
                if (!ent) return null;
                exitName = ent[2] || null;
                target = stairsToward(st, axis, ent) || ent;
                kind = next ? 'enlace' : 'salida';
            }

            const f = Math.max(0, Math.min(1, axisFrame(axis).frac(target)));
            return { zone: wagonZone(f), f, kind, toLine, exitName, station: st.n };
        }

        function wagonTipHTML(tip) {
            if (!tip) return '';
            const cars = [0, 1, 2, 3, 4].map(n =>
                `<span class="wg-car${tip.zone.cars.includes(n) ? ' on' : ''}${n === 4 ? ' head' : ''}"></span>`).join('');
            const why = tip.kind === 'transbordo'
                ? t('el paso al {l} queda por ahí', { l: `<b>${esc(tip.toLine)}</b>` })
                : (tip.exitName ? t('la salida {s} queda por ahí', { s: `<b>${esc(tip.exitName)}</b>` })
                                : t('la salida queda por ahí'));
            return `<div class="wagon-tip">
                <div class="wg-train" aria-hidden="true">${cars}<span class="wg-arrow">▸</span></div>
                <div class="wg-text">${t('Ve {z}', { z: `<b>${t(tip.zone.txt)}</b>` })}
                    <span class="wg-why">· ${t('al bajar en {e}, {p}', { e: esc(tip.station), p: why })}</span></div>
            </div>`;
        }

        // Rellena los consejos de vagón del detalle en cuanto está el dataset
        function fillWagonTips(it, container) {
            ensureAndenes().then(() => {
                if (!andenesData) return;
                it.legs.forEach((l, i) => {
                    const slot = container.querySelector(`.jstep-wagon[data-leg="${i}"]`);
                    if (slot) slot.innerHTML = wagonTipHTML(wagonTip(it, i));
                });
            });
        }

        // FGC publica el itinerario accesible OFICIAL de cada par origen-destino:
        // por qué acceso entrar, con qué ascensores, en qué coche situarse y por
        // dónde salir. Con «Sin escaleras» puesto, eso vale más que cualquier
        // cálculo nuestro, así que se pregunta a su open data (75 estaciones,
        // 2.762 combinaciones) y se resume en una línea.
        const fgcAccMemo = new Map();
        const normFgcEst = s => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/^BARCELONA\s*-\s*/, '').replace(/\bPLACA\b/g, 'PL').replace(/\bSANTA\b/g, 'STA')
            .replace(/\bSANT\b/g, 'ST').replace(/[^A-Z0-9]/g, '');
        let fgcEstAcc = null;
        function ensureFgcEstAcc() {
            fgcEstAcc = fgcEstAcc || fetch(`${FGC_API}/accesibilidad-itinerarios/records?select=origen&group_by=origen&limit=100`)
                .then(r => r.ok ? r.json() : null)
                .then(d => (((d || {}).results) || []).map(x => x.origen).filter(Boolean))
                .catch(() => []);
            return fgcEstAcc;
        }
        // "PLAÇA CATALUNYA" para "Barcelona - Plaça Catalunya"; "MOLÍ NOU" para
        // "Molí Nou - Ciutat Cooperativa" (el dataset usa el nombre corto)
        async function nombreFgcAcc(nombre) {
            const lista = await ensureFgcEstAcc();
            const n = normFgcEst(nombre);
            if (!n) return null;
            return lista.find(x => normFgcEst(x) === n)
                || lista.find(x => n.startsWith(normFgcEst(x)) || normFgcEst(x).startsWith(n)) || null;
        }
        async function fgcAccesible(desde, hasta) {
            const [o, d] = await Promise.all([nombreFgcAcc(desde), nombreFgcAcc(hasta)]);
            if (!o || !d || o === d) return null;
            const k = o + '→' + d;
            if (fgcAccMemo.has(k)) return fgcAccMemo.get(k);
            const pr = (async () => {
                const where = `origen="${o.replace(/"/g, '')}" AND destino="${d.replace(/"/g, '')}"`;
                const r = await fetch(`${FGC_API}/accesibilidad-itinerarios/records?limit=1&where=${encodeURIComponent(where)}`);
                const j = r.ok ? await r.json() : null;
                const sol = (((j || {}).results) || [])[0];
                if (!sol || !sol.solucion_1) return null;
                const txt = String(sol.solucion_1).replace(/\s+/g, ' ').trim();
                const entrada = (txt.match(/Entrada per ([^:]{2,60}):/i) || [])[1] || null;
                const coche = /embarcament de l'últim cotxe|embarcament de l'ultim cotxe/i.test(txt) ? 'ultimo'
                    : (/embarcament del primer cotxe/i.test(txt) ? 'primero' : null);
                const salida = (txt.match(/Per sortir per ([^:]{2,60}):/i) || [])[1] || null;
                return { entrada, coche, salida, texto: txt };
            })().catch(() => null);
            fgcAccMemo.set(k, pr);
            return pr;
        }
        function fillFgcAccesible(it, container) {
            if (!sinEscaleras()) return;
            it.legs.forEach(async (l, i) => {
                if (!l.transitLeg || !esLegFgc(l)) return;
                const a = await fgcAccesible(l.from.name, l.to.name);
                const slot = container.querySelector(`.jstep-acceso[data-leg="${i}"]`);
                if (!a || !slot) return;
                const trozos = [
                    a.entrada ? t('entra por {x}', { x: `<b>${esc(a.entrada)}</b>` }) : '',
                    a.coche ? `<b>${t(a.coche === 'primero' ? 'sube en el primer coche' : 'sube en el último coche')}</b>` : '',
                    a.salida ? t('sal por {x}', { x: `<b>${esc(a.salida)}</b>` }) : ''
                ].filter(Boolean);
                if (!trozos.length) return;
                slot.innerHTML = `<div class="acceso-fgc" title="${esc(a.texto)}">♿ ${trozos.join(' · ')}
                    <span class="acceso-fuente">${esc(t('itinerario accesible de FGC'))}</span></div>`;
            });
        }

        // --- 11C. PLANIFICADOR DE RUTAS (TMB Planner: bus + metro + tram) ---
        let journeyDest = null;   // { name, lat, lon }
        let journeyItins = [];
        let destDebounce = null;
        let destMarkerLayer = null, destinoMarcado = null;
        window.destinoMapaVisible = () => destMarkerLayer?.getLayers().length ? destinoMarcado : null;

        const fmtTime = ts => new Date(ts).toLocaleTimeString(lang === 'en' ? 'en-GB' : lang === 'ca' ? 'ca-ES' : 'es-ES', { hour: '2-digit', minute: '2-digit' });

        // Decodificador estándar de polilíneas codificadas (Google/OTP)
        
        function decodePolyline6(str) {
            const pts = []; let index = 0, lat = 0, lon = 0;
            while (index < str.length) {
                for (const which of [0, 1]) {
                    let result = 0, shift = 0, b;
                    do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
                    const delta = (result & 1) ? ~(result >> 1) : (result >> 1);
                    if (which === 0) lat += delta; else lon += delta;
                }
                pts.push([lat / 1e6, lon / 1e6]);
            }
            return pts;
        }

        function decodePolyline(str) {
            const pts = []; let index = 0, lat = 0, lon = 0;
            while (index < str.length) {
                for (const which of [0, 1]) {
                    let result = 0, shift = 0, b;
                    do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
                    const delta = (result & 1) ? ~(result >> 1) : (result >> 1);
                    if (which === 0) lat += delta; else lon += delta;
                }
                pts.push([lat / 1e5, lon / 1e5]);
            }
            return pts;
        }

        // Un solo buscador: un número es una parada (el que pone en el poste) y
        // lo demás, un destino (Photon/Komoot: gratis, sin key)
        const esNumParada = q => /^\d{1,6}$/.test(q);
        let buscaSeq = 0;
        // Cada consulta es dueña de sus dos listas. Cerrar, elegir o ver
        // favoritas invalida ambas, aunque se vuelva a escribir lo mismo.
        function reiniciaSugerencias() {
            clearTimeout(destDebounce);
            buscaSeq++;
            sugSel = -1;
            window._destSugs = [];
            const btn = document.getElementById('favsBtn');
            btn.classList.remove('abierto');
            btn.setAttribute('aria-expanded', 'false');
            renderSuggestions();
        }

        function onDestInput() {
            reiniciaSugerencias();
            const entrada = document.getElementById('destInput');
            const q = entrada.value.trim();
            document.getElementById('destClear').style.display = entrada.value ? 'block' : 'none';
            const miSeq = buscaSeq;
            if (esNumParada(q) && !homePickMode) { sugerenciaParada(q, miSeq); return; }
            if (q.length < 2) return;

            let paradas = [], buscandoParadas = true, sitios = q.length < 3 ? [] : null;
            const vigente = () => miSeq === buscaSeq && entrada.value.trim() === q;
            function publica() {
                if (!vigente()) return;
                const foco = document.activeElement?.closest?.('.dest-accion');
                const actual = window._destSugs[foco ? foco.dataset.indice : sugSel];
                const lugares = (sitios || []).filter(s => !paradas.some(p => p.esAV &&
                    normBusca(s.name).replace(/^(estacio|estacion) /, '') === normBusca(p.name) &&
                    getDistance(s.lat, s.lon, p.stop.lat, p.stop.lon) < 180));
                const visibles = /\b\d{1,4}\b/.test(q) ? [...lugares, ...paradas]
                    : [...paradas.slice(0, 4), ...lugares, ...paradas.slice(4)];
                window._destSugs = visibles;
                sugSel = visibles.indexOf(actual);
                const estado = buscandoParadas ? t('Buscando paradas…')
                    : sitios === null ? t('Buscando direcciones…')
                    : !visibles.length ? t('Sin resultados para «{q}»: prueba con la ciudad o una parada cercana.', { q }) : '';
                renderSuggestions(estado);
                if (foco && sugSel >= 0) {
                    document.querySelector('.dest-accion[data-indice="' + sugSel + '"]')?.focus();
                }
            }
            publica();
            paradasPorNombre(q, parciales => {
                paradas = parciales;
                publica();
            }).catch(() => paradas).then(r => {
                buscandoParadas = false;
                paradas = r;
                publica();
            });
            if (q.length >= 3) {
                destDebounce = setTimeout(async () => {
                    if (!vigente()) return;
                    sitios = await buscaDirecciones(q, parciales => { sitios = parciales; publica(); }).catch(() => []);
                    publica();
                }, 260);
            }
        }

        // Las direcciones las da Photon, que es gratis y sin clave, pero hay
        // días que tarda medio minuto en contestar. Esperarle sin más deja el
        // buscador aparentemente muerto justo cuando escribes tu calle. Así que
        // se le da un margen corto y, si no llega, se pregunta a Nominatim: el
        // primero que conteste algo, manda.
        const CAJA_CAT = s => s.lat > 27.4 && s.lat < 44.6 && s.lon > -18.6 && s.lon < 4.6; // España entera (incl. Balears, Canarias, Ceuta y Melilla), no solo Catalunya
        function conTope(url, ms) {
            const corta = new AbortController();
            const reloj = setTimeout(() => corta.abort(), ms);
            return fetch(url, { signal: corta.signal })
                .then(r => r.ok ? r.json() : null)
                .catch(() => null)
                .finally(() => clearTimeout(reloj));
        }
        function dePhoton(data) {
            return ((data || {}).features || []).map(f => {
                const p = f.properties;
                const detail = [p.street ? `${p.street}${p.housenumber ? ' ' + p.housenumber : ''}` : null, p.district, p.city]
                    .filter(Boolean).join(' · ');
                // v236: con el número, el número. Buscando «Carrer de Mallorca
                // 401» la fila decía «Carrer de Mallorca» a secas: el punto
                // era el portal correcto, pero en pantalla parecía que te
                // mandaba a la calle entera, que son dos kilómetros.
                const conNumero = p.street && p.housenumber
                    ? `${p.street} ${p.housenumber}` : null;
                return { name: p.name || conNumero || p.street || t('Sin nombre'), detail,
                         lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], portal: Number(p.housenumber) || null,
                         lugar: p.osm_value || p.type || '',
                         osm: (p.osm_type && p.osm_id) ? { tipo: p.osm_type, id: p.osm_id } : null };
            });
        }
        function deNominatim(data) {
            return (Array.isArray(data) ? data : []).map(x => {
                const a = x.address || {};
                const calle = a.road ? `${a.road}${a.house_number ? ' ' + a.house_number : ''}` : '';
                // Igual que en Photon: si hay número, va en el nombre.
                return { name: (a.house_number && calle) || a.amenity || a.shop || calle
                               || (x.display_name || '').split(',')[0] || t('Sin nombre'),
                         detail: [a.suburb || a.quarter, a.city || a.town || a.village].filter(Boolean).join(' · '),
                         lat: +x.lat, lon: +x.lon, portal: Number(a.house_number) || null, lugar: x.type || '', osm: null };
            });
        }
        /* v236: las direcciones, del IGN (CartoCiudad), que es el callejero
         * oficial de TODA España y sabe el portal exacto. OpenStreetMap va
         * bien para sitios con nombre -el Camp Nou, la Pedrera- pero en
         * direcciones depende de quién haya mapeado ese barrio, y eso hace
         * que la app vaya fina en un sitio y mal en otro. Esto tiene que
         * funcionar igual en Barcelona que en Oviedo.
         *
         * Las dos fuentes a la vez y se juntan: direcciones del IGN y sitios
         * de Photon, como ves las dos cosas en cualquier buscador de mapas.
         * Sin clave y sin relé: responde con CORS abierto. */
        const CARTO = 'https://www.cartociudad.es/geocoder/api/geocoder/candidates';
        const CARTO_REV = 'https://www.cartociudad.es/geocoder/api/geocoder/reverseGeocode';
        /* En qué municipio está el centro del mapa. Hace falta porque ninguna
         * de las dos fuentes ordena por cercanía de verdad: con el mapa en
         * Madrid, «Gran Vía 1» devolvía un estanco de Salamanca y un portal
         * de Mula (Murcia). Diciendo el municipio, el IGN acierta a la
         * primera, que es justo lo que haría una persona al preguntar.
         * Se pregunta al MOVER el mapa, no al escribir: cuando escribes ya
         * está sabido y no se paga ninguna espera. */
        let muniCentro = null;    // { muni, lat, lon }
        function municipioDelCentro() {
            if (typeof map === 'undefined' || !map || !map.getCenter) return null;
            const c = map.getCenter();
            if (muniCentro && getDistance(c.lat, c.lng, muniCentro.lat, muniCentro.lon) < 3000)
                return muniCentro.muni;
            conTope(`${CARTO_REV}?lat=${c.lat}&lon=${c.lng}`, 4000).then(d => {
                if (d && d.muni) muniCentro = { muni: String(d.muni), lat: c.lat, lon: c.lng };
            });
            // Lo que haya por ahora: si aún no ha contestado, se busca sin
            // municipio, que es como se buscaba antes.
            return muniCentro ? muniCentro.muni : null;
        }
        function tituloCalle(s) {
            // El IGN lo da todo en mayúsculas: «CALLE DE MALLORCA 401».
            const menores = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'i', "d'", 'da', 'dos']);
            return String(s || '').toLowerCase().split(/\s+/).map((w, i) => {
                if (i && menores.has(w)) return w;
                return w.replace(/^([a-zà-ÿ])/, c => c.toUpperCase());
            }).join(' ').trim();
        }
        function deCarto(lista) {
            return (Array.isArray(lista) ? lista : []).filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lng))
                .map(x => {
                    // «CALLE DE MALLORCA 40, Andratx» -> calle y municipio aparte
                    const trozos = String(x.address || '').split(',');
                    const calle = tituloCalle(trozos[0].replace(/"/g, '’'));
                    const muni = x.muni || (trozos[1] || '').trim();
                    return { name: calle || tituloCalle(x.muni), lat: x.lat, lon: x.lng,
                             portal: /^\d+$/.test(x.portalNumber) ? Number(x.portalNumber) : null,
                             detail: [muni, x.province && x.province !== muni ? x.province : null]
                                 .filter(Boolean).join(' · '),
                             lugar: x.type || '', osm: null };
                });
        }

        async function buscaDirecciones(q, avance) {
            const limpia = lista => {
                const visto = new Set();
                return lista.filter(CAJA_CAT).filter(s => {
                    const k = [s.name, s.detail, s.lat, s.lon].join('|');
                    if (visto.has(k)) return false;
                    visto.add(k); return true;
                });
            };
            const centro = (typeof map !== 'undefined' && map && map.getCenter) ? map.getCenter() : { lat: 41.39, lng: 2.17 };
            const photon = conTope(`https://photon.komoot.io/api?q=${encodeURIComponent(q)}&lat=${centro.lat}&lon=${centro.lng}&limit=8`, 9000)
                .then(d => limpia(dePhoton(d)));
            // El IGN no ordena por cercanía: buscando «mallorca 40» lo primero
            // que da es un portal de Andratx. Se ordena aquí, que cada
            // candidato trae sus coordenadas.
            // Con el municipio delante, el IGN da el portal bueno; sin él,
            // da el mismo nombre de calle de cualquier pueblo de España.
            const muni = municipioDelCentro();
            // El municipio escrito prevalece sobre el mapa, también sin coma.
            const partes = q.trim().match(/^(.+?\s|.+?,\s*)(\d{1,4})\s*,?\s+(?:de\s+)?([\p{L}][\p{L}'’ .-]*)$/iu);
            const explicito = partes && !/^(bis|ter|[a-z])$/i.test(partes[3]);
            const base = explicito ? partes[1].replace(/[,\s]+$/, '') + ' ' + partes[2] + ', ' + partes[3] : q;
            const qCarto = muni && !explicito && !/,\s*\p{L}/u.test(q) && !normBusca(q).includes(normBusca(muni))
                ? `${base}, ${muni}` : base;
            // El número que has escrito manda sobre la cercanía: ordenando solo
            // por distancia, «Mallorca 401» devolvía el 404, el 406 y el 408,
            // que están a diez metros del 401 pero no son tu portal.
            const pedido = explicito ? partes[2] : (q.match(/\b(\d{1,4})\b/) || [])[1];
            const nPedido = pedido ? parseInt(pedido, 10) : null;
            const consultaIGN = texto => conTope(`${CARTO}?q=${encodeURIComponent(texto)}&limit=20`, 9000);
            const carto = consultaIGN(qCarto).then(async filas => {
                if (!nPedido || filas?.some(x => Number(x.portalNumber) === nPedido)) return filas;
                const alternativa = qCarto !== q ? q : 'Carrer ' + q;
                const extra = await consultaIGN(alternativa);
                return [...(extra || []), ...(filas || [])];
            })
                .then(d => limpia(deCarto(d).sort((a, b) => {
                    const exacto = x => (nPedido != null && x.portal === nPedido ? 0 : 1);
                    const municipio = x => explicito && !normBusca(x.detail).includes(normBusca(partes[3])) ? 1 : 0;
                    if (municipio(a) !== municipio(b)) return municipio(a) - municipio(b);
                    if (exacto(a) !== exacto(b)) return exacto(a) - exacto(b);
                    return getDistance(centro.lat, centro.lng, a.lat, a.lon)
                         - getDistance(centro.lat, centro.lng, b.lat, b.lon);
                })));
            // A los 2,5 s se lanza el recambio en paralelo; si Photon contesta
            // antes, gana Photon, que conoce las puertas de los edificios.
            const recambio = new Promise(ok => setTimeout(ok, 2500))
                .then(() => conTope(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&countrycodes=es&q=${encodeURIComponent(q)}`, 9000))
                .then(d => limpia(deNominatim(d)));
            const conAlgo = p => p.then(l => (l && l.length) ? l : new Promise(() => {}));
            // Plazo corto a las dos fuentes buenas. Lo que no llegue a tiempo
            // no sale: una lista incompleta al instante es mejor que una
            // completa dentro de cinco segundos, que para entonces ya has
            // escrito otra cosa.
            const plazo = (pr, ms) => Promise.race([
                pr.catch(() => []),
                new Promise(ok => setTimeout(() => ok(null), ms))
            ]);
            const [sitios, calles] = await Promise.all([plazo(photon, 1400), plazo(carto, 1400)]);
            const juntas = mezclaSitios(sitios || [], calles || [], q);
            if (sitios === null || calles === null) {
                if (juntas.length && avance) avance(juntas);
                const [lugares, portales] = await Promise.all([photon, carto]);
                const finales = mezclaSitios(lugares || [], portales || [], q);
                if (finales.length) return finales;
            }
            if (juntas.length) return juntas;
            // Ninguna a tiempo: ahora sí se espera a la primera que traiga algo.
            const primero = await Promise.race([conAlgo(photon), conAlgo(carto), conAlgo(recambio),
                Promise.all([photon, carto, recambio]).then(l => l.find(x => x.length) || [])]);
            return primero || [];
        }
        /* Qué va antes. Si lo escrito lleva un número es una dirección y
         * mandan las calles; si no, es un sitio con nombre y manda Photon.
         * Es lo que hace cualquiera al leer «Mallorca 401» o «camp nou». */
        function mezclaSitios(sitios, calles, q) {
            const esDireccion = /\d/.test(q);
            const portal = Number(q.match(/\b(\d{1,4})\b/)?.[1]);
            const orden = esDireccion ? [[...calles, ...sitios].sort((a,b) =>
                Number(b.portal === portal) - Number(a.portal === portal))] : [sitios, calles];
            const visto = new Set();
            const out = [];
            // «Calle Mallorca 401» del IGN y «Carrer de Mallorca 401» de OSM
            // son el mismo portal escrito de dos maneras, y salían las dos.
            // Se comparan por dónde caen y por el número, no por el texto:
            // el tipo de vía y el idioma cambian, el portal no.
            const clave = x => {
                const n = normBusca(x.name + ' ' + (x.detail || ''))
                    .replace(/\b(carrer|calle|c|avinguda|avenida|av|passeig|paseo|placa|plaza|pl|ronda|via|rambla|de|del|la|el|los|las|i|y)\b/g, '')
                    .replace(/\s+/g, ' ').trim();
                return n;
            };
            const mismoSitio = (a, b) => {
                if (!(a.lat != null && b.lat != null)) return false;
                if (a.portal !== b.portal) return false;
                if (getDistance(a.lat, a.lon, b.lat, b.lon) > 35) return false;
                const ka = clave(a), kb = clave(b);
                if (!ka || !kb) return false;
                return ka.includes(kb) || kb.includes(ka);
            };
            orden.forEach(lista => lista.forEach(s => {
                const k = [s.name, s.detail, s.lat, s.lon].join('|').toLowerCase();
                if (visto.has(k)) return;
                if (out.some(x => mismoSitio(x, s))) return;
                visto.add(k);
                out.push(s);
            }));
            return out;
        }

        // Con un número, la sugerencia es esa parada, con su nombre si la conocemos
        async function sugerenciaParada(code, seq) {
            const opcion = { parada: code, name: t('Parada {n}', { n: code }), detail: t('Ver sus llegadas') };
            window._destSugs = [opcion];
            renderSuggestions();
            let nombre = '';
            try {
                const hit = (await getTmbBusStops()).find(([c]) => String(c) === code);
                if (hit) nombre = hit[1];
                else {
                    const a = (await ensureAmbStops()).find(x => parseInt(x[0], 10) === parseInt(code, 10));
                    if (a) nombre = a[1];
                }
            } catch { /* sin listado: la sugerencia va sin nombre */ }
            if (seq !== buscaSeq || !nombre) return;
            opcion.detail = nombre;
            renderSuggestions();
        }
        // Paradas y estaciones que se llaman así (para que "Sant Cugat Centre"
        // abra la estación y no solo direcciones parecidas)
        const normBusca = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
        /* v236: buscar como busca la gente, no como guarda la base de datos.
         *
         * Hasta ahora una parada aparecía solo si lo escrito era un trozo
         * EXACTO de su nombre. Así, «sagrada famila» con una letra de menos
         * no daba NADA (y el geocodificador tampoco: sus únicas «Sagrada
         * Famila» están en Portugal y Brasil, y el filtro de España las
         * descarta con razón). Tampoco encontraba «catalunya plaça», que es
         * el mismo sitio con las palabras al revés.
         *
         * Tres niveles, de más barato a más caro:
         *   1. trozo exacto, como siempre;
         *   2. todas las palabras, en cualquier orden;
         *   3. con erratas, y SOLO si los dos primeros no han dado nada:
         *      una letra de diferencia a partir de cuatro, dos a partir de
         *      siete. Más manga ancha convierte «Sants» en «Santa», y una
         *      lista de sitios que no has pedido es peor que una vacía.
         */
        function distanciaCorta(a, b, tope) {
            const la = a.length, lb = b.length;
            if (Math.abs(la - lb) > tope) return tope + 1;
            let prev = Array.from({ length: lb + 1 }, (_, i) => i);
            for (let i = 1; i <= la; i++) {
                const fila = [i];
                let mejorFila = i;
                for (let j = 1; j <= lb; j++) {
                    const coste = a[i - 1] === b[j - 1] ? 0 : 1;
                    fila[j] = Math.min(prev[j] + 1, fila[j - 1] + 1, prev[j - 1] + coste);
                    if (fila[j] < mejorFila) mejorFila = fila[j];
                }
                // Si toda la fila ya pasa del tope, no hay vuelta atrás.
                if (mejorFila > tope) return tope + 1;
                prev = fila;
            }
            return prev[lb];
        }
        function pareceA(palabra, buscada) {
            if (buscada.length < 4) return false;
            const tope = buscada.length >= 7 ? 2 : 1;
            return distanciaCorta(palabra, buscada, tope) <= tope;
        }
        function coincideBusca(nombreNorm, consultaNorm, tolerante) {
            if (!nombreNorm || !consultaNorm) return false;
            if (nombreNorm.includes(consultaNorm)) return true;
            const qs = consultaNorm.split(' ').filter(Boolean);
            if (qs.length < 2 && !tolerante) return false;
            const ns = nombreNorm.split(' ').filter(Boolean);
            return qs.every(q => ns.some(w => w.includes(q) || (tolerante && pareceA(w, q))));
        }

        // Compartir las lecturas en vuelo entre pulsaciones. Un fallo de
        // catálogo no debe bloquear a los otros ni la siguiente consulta.
        const catalogosEnCurso = new Map();
        function catalogoBusca(cargar) {
            if (!catalogosEnCurso.has(cargar)) {
                const carga = Promise.resolve().then(cargar).catch(() => [])
                    .finally(() => catalogosEnCurso.delete(cargar));
                catalogosEnCurso.set(cargar, carga);
            }
            return catalogosEnCurso.get(cargar);
        }

        async function paradasPorNombre(q, adelanta) {
            const n = normBusca(q);
            if (n.length < 2) return [];
            const out = [];
            const vistas = new Set();
            // Nivel de manga ancha: empieza cerrado y solo se abre si no
            // aparece nada. Así escribir bien no trae ruido.
            let tolerante = false;
            const avExplicita = /\b(ave|avlo|avant|alta velocitat|alta velocidad|high speed)\b/.test(n);
            const lugarAV = n.replace(/\b(ave|avlo|avant|alta velocitat|alta velocidad|high speed|estacion|estacio|tren|renfe|de|del|la)\b/g, ' ').replace(/\s+/g, ' ').trim();
            const casa = nombre => coincideBusca(normBusca(nombre), n, tolerante);
            const mete = (stop, etiqueta, esAV = false) => {

                const llave = `${stop.type}:${stop.amb ? 'amb:' : ''}${normBusca(stop.name)}:${stop.code || ''}`;
                if (vistas.has(llave)) return;
                vistas.add(llave);
                out.push({ stop, esAV, name: stop.name, detail: etiqueta, icono: MODE_ICON[stop.type] || '🚏' });
            };
            const peso = x => x.esAV && avExplicita ? -3 : x.esAV && normBusca(x.name) === n ? -2 :
                x.esAV ? -.5 : (normBusca(x.name) === n ? -1 : normBusca(x.name).startsWith(n) ? 0 : 1) + (x.stop.type === 'bus' ? .6 : 0) + (x.stop.type === 'nap' ? .3 : 0);
            const ordenadas = () => out.slice().sort((a, b) => peso(a) - peso(b));
            const metro = catalogoBusca(getMetroStations);
            const buses = n.length >= 3 && catalogoBusca(getTmbBusStops);
            const amb = n.length >= 3 && catalogoBusca(ensureAmbStops);
            const cat = n.length >= 4 && !avExplicita && catalogoBusca(ensureCatStops);
            const barre = async () => {
                FGC_STATIONS.forEach(([code, name, lat, lon]) => {
                    if (casa(name)) mete({ type: 'fgc', code, name, lat, lon }, 'FGC');
                });
                RENFE_STATIONS.forEach(([code, name, lat, lon, dirs]) => {
                    const stop = { type: 'train', code, name, lat, lon, dirs };
                    const av = !!codigoAV(stop);
                    if (av && (casa(name) || (lugarAV ? coincideBusca(normBusca(name), lugarAV, tolerante) : avExplicita))) {
                        mete(stop, 'Renfe · ' + t('Alta velocidad'), true);
                    } else if (casa(name)) mete(stop, 'Renfe');
                });
                TRAM_STOPS.forEach(([name, lat, lon, out2, ret]) => {
                    if (casa(name)) mete({ type: 'tram', name, lat, lon, out: out2, ret }, 'TRAM');
                });
                if (!tolerante && adelanta && out.length) adelanta(ordenadas());
                try {
                    const metroVistas = new Set();
                    (await metro).forEach(st => {
                        if (metroVistas.has(st.name)) return;
                        if (casa(st.name)) {
                            metroVistas.add(st.name);
                            mete({ type: 'metro', id: st.id, name: st.name, lines: st.lines, lat: st.lat, lon: st.lon }, st.lines || 'Metro');
                        }
                    });
                } catch { /* sin lista de metro seguimos con el resto */ }
                if (n.length >= 3) {
                    try {
                        (await buses).forEach(([code, name, lat, lon]) => {
                            if (casa(name)) mete({ type: 'bus', code: String(code), name, lat, lon }, t('Parada {n}', { n: code }));
                        });
                    } catch { /* idem */ }
                    try {
                        (await amb).forEach(([code, name, lat, lon, shard, lines]) => {
                            if (casa(name)) mete({ type: 'bus', amb: true, code: String(code), name, lat, lon, lines }, 'AMB · ' + (lines || []).slice(0, 4).join(' '));
                        });
                    } catch { /* idem */ }
                }
            };
            await barre();
            if (cat) {
                if (adelanta && out.length) adelanta(ordenadas());
                for (const [code,name,lat,lon,shard,lines] of await cat) {
                    if (casa(name)) mete({ type:'cbus', code, name, lat, lon, shard, lines:(lines || []).join(' ') },
                        ['Bus', ...(lines || []).slice(0,4)].join(' · '));
                }
            }
            // Nada con lo escrito tal cual: se repite admitiendo erratas.
            // Segunda pasada solo en ese caso, que recorrer todas las paradas
            // midiendo distancias de edición no es gratis.
            if (!out.length) { tolerante = true; await barre(); }
            // España (NAP): solo celdas cargadas o región precargada, y la
            // etiqueta lo dice. Sin prometer toda España sin bajarla.
            if (window.Nap) {
                for (const r of window.Nap.busca(q)) {
                    const llave = 'nap:' + r.stop.code;
                    if (vistas.has(llave) || out.some(x => normBusca(x.name) === normBusca(r.name) && getDistance(x.stop.lat,x.stop.lon,r.stop.lat,r.stop.lon) < 35)) continue;
                    vistas.add(llave);
                    out.push(r);
                }
            }
            return ordenadas();
        }

        let sugSel = -1;   // v190: sugerencia elegida con flechas
        function onBuscaTecla(e) {
            if (e.isComposing) return;
            const sugs = window._destSugs || [];
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && sugs.length) {
                e.preventDefault();
                sugSel = e.key === 'ArrowDown'
                    ? Math.min(sugs.length - 1, sugSel + 1)
                    : Math.max(0, sugSel - 1);
                actualizaSeleccion();
                return;
            }
            if (e.key !== 'Enter') return;
            const q = e.target.value.trim();
            if (esNumParada(q) && !homePickMode && !sugs.length) {
                e.preventDefault();
                searchManual(q);
                return;
            }
            if (sugs.length) { e.preventDefault(); pickSuggestion(sugSel >= 0 ? sugSel : 0); }
        }
        function actualizaSeleccion() {
            const entrada = document.getElementById('destInput');
            const box = document.getElementById('destSuggestions');
            const filas = box.querySelectorAll('.dest-suggestion');
            filas.forEach((fila, i) => {
                fila.classList.toggle('sel', i === sugSel);
                fila.setAttribute('aria-selected', String(i === sugSel));
            });
            if (filas[sugSel]) {
                entrada.setAttribute('aria-activedescendant', filas[sugSel].id);
                filas[sugSel].scrollIntoView({ block: 'nearest' });
            } else entrada.removeAttribute('aria-activedescendant');
        }

        function rutaSugerida(i) {
            const s = window._destSugs[i];
            if (homePickMode || !s?.stop || s.stop.lat == null || s.stop.lon == null) return;
            document.getElementById('destInput').value = s.name;
            document.getElementById('destClear').style.display = 'block';
            cierraBuscador();
            planTo(s.stop.lat, s.stop.lon, s.name);
        }

        function renderSuggestions(estado = '') {
            const box = document.getElementById('destSuggestions');
            const sugs = window._destSugs || [];
            const panel = document.getElementById('destPanel');
            const status = document.getElementById('destStatus');
            panel.hidden = !sugs.length && !estado;
            document.getElementById('destInput').setAttribute('aria-expanded', String(!panel.hidden));
            status.textContent = estado || (sugs.length ? t('Resultados: {n}', { n: sugs.length }) : '');
            box.innerHTML = sugs.map((s, i) => {
                const ruta = s.stop && !origenManual && s.stop.lat != null && s.stop.lon != null;
                const mapa = !s.stop && !s.parada && s.lat != null && s.lon != null;
                const icono = s.favorita ? '★' : s.stop ? s.icono : s.parada ? '🚏' : '📍';
                const accion = !homePickMode && !rutaEligiendoOrigen && (ruta || mapa) ? `
                    <button type="button" class="dest-accion" data-indice="${i}"
                        aria-label="${esc(ruta ? t('Ruta a {nombre}', { nombre: s.name }) : t('Ver en el mapa') + ' · ' + s.name)}"
                        onclick="${ruta ? 'rutaSugerida' : 'irAlLugar'}(${i})">${esc(t(ruta ? 'Ruta' : 'Mapa'))}</button>` : '';
                return `<div class="dest-fila">
                    <div class="dest-suggestion" id="destSug${i}" role="option" onclick="pickSuggestion(${i})">
                        <span class="dest-icono${s.favorita ? ' dest-sug-fav' : ''}" aria-hidden="true">${esc(icono || '🚏')}</span>
                        <div class="dest-texto">
                            <div class="dest-sug-name">${esc(s.name)}</div>
                            ${s.detail ? `<div class="dest-sug-detail">${esc(s.detail)}</div>` : ''}
                        </div>
                    </div>${accion}
                </div>`;
            }).join('');
            if (sugSel < 0 && !sugs.length) box.scrollTop = 0;
            actualizaSeleccion();
        }

        // El destino no es el centro del edificio, es su puerta: en el Hospital de
        // Sant Pau eso son 500 m de diferencia. OpenStreetMap las tiene marcadas y
        // Photon dice de qué elemento se trata.
        const puertasMemo = new Map();
        async function puertasDe(tipo, id) {
            const clave = tipo + id;
            if (puertasMemo.has(clave)) return puertasMemo.get(clave);
            const elemento = tipo === 'R' ? `rel(${id});node(r)[entrance];` : `way(${id});node(w)[entrance];`;
            const q = `[out:json][timeout:10];${elemento}out;`;
            let puertas = [];
            try {
                const data = await Promise.race([
                    fetchOverpass(q),
                    new Promise(r => setTimeout(() => r(null), 2500))
                ]);
                puertas = ((data || {}).elements || [])
                    .filter(e => e.lat != null)
                    .map(e => ({ lat: e.lat, lon: e.lon, principal: (e.tags || {}).entrance === 'main',
                                 nombre: (e.tags || {}).name || '' }));
            } catch { puertas = []; }
            puertasMemo.set(clave, puertas);
            return puertas;
        }

        // Ir al lugar sin pedir GPS: centrar el mapa allí y que las celdas
        // NAP de esa zona se carguen solas. Es lo que se espera al buscar
        // «Cuenca» desde Barcelona; el destino guiado sigue en el toque
        // principal para direcciones cercanas.
        const esCiudad = s => /^(city|town|village|municipality|hamlet|suburb|county|state)$/.test(s.lugar || '');
        function irAlLugar(i) {
            const s = (window._destSugs || [])[i];
            if (!s || s.lat == null || s.lon == null) return;
            document.getElementById('destInput').blur();
            clearDest();
            map.setView([s.lat, s.lon], esCiudad(s) ? 14 : 16);
            marcaDestino(s.lat, s.lon, s.name);
        }

        async function pickSuggestion(i) {
            const s = (window._destSugs || [])[i];
            if (!s) return;
            if (rutaEligiendoOrigen) {
                const origen = s.stop || s;
                if (!Number.isFinite(origen.lat) || !Number.isFinite(origen.lon)) {
                    renderSuggestions(t('Elige una parada o lugar con ubicación.'));
                    return;
                }
                const destino = rutaEligiendoOrigen;
                origenManual = { lat: origen.lat, lon: origen.lon, name: origen.name || s.name || t('Parada') };
                cierraBuscador();
                document.getElementById('destInput').value = destino.name;
                planTo(destino.lat, destino.lon, destino.name);
                return;
            }
            if (!homePickMode && esCiudad(s)) { irAlLugar(i); return; }
            reiniciaSugerencias();
            const seq = buscaSeq;
            // Definiendo casa o trabajo manda eso, y va primero: una parada o
            // una estación sirven igual de dirección, que nombre y coordenadas
            // tienen. Antes se colaban por la rama de «enséñame sus llegadas»
            // y la casa se quedaba sin guardar sin decir nada.
            const sitio = homePickMode ? (s.stop || s) : null;
            if (sitio && sitio.lat != null && sitio.lon != null) {
                // No se guarda a ciegas: se propone y se enseña un botón. Una
                // dirección que se escribe a medias y se elige de una lista hay
                // que poder verla entera antes de dejarla fijada.
                casaPendiente = { name: s.name || sitio.name, detail: s.detail || '',
                                  lat: sitio.lat, lon: sitio.lon };
                document.getElementById('destInput').value = casaPendiente.name;
                document.getElementById('destInput').blur();
                renderHomeRow();
                return;
            }
            if (s.parada) { searchManual(s.parada); return; }
            if (s.stop) {                          // una parada: sus llegadas
                // Con origen manual puesto, la parada elegida es el DESTINO
                // de la ruta, no otra ficha que se coma el origen.
                if (origenManual && s.stop.lat != null && s.stop.lon != null) {
                    document.getElementById('destInput').value = s.name || s.stop.name || '';
                    planTo(s.stop.lat, s.stop.lon, s.name || s.stop.name);
                    return;
                }
                document.getElementById('destInput').blur();
                clearDest();
                if (s.stop.lat != null) map.setView([s.stop.lat, s.stop.lon], s.stop.type === 'metro'
                    ? Math.max(map.getZoom(), zoomBocasMetro()) : 16);
                fetchArrivals(s.stop);
                return;
            }
            document.getElementById('destInput').value = s.name;
            // si es un edificio o un recinto, se va a su puerta
            if (s.osm && (s.osm.tipo === 'W' || s.osm.tipo === 'R')) {
                const puertas = await puertasDe(s.osm.tipo, s.osm.id);
                if (seq !== buscaSeq) return;
                const desde = userPos || { lat: s.lat, lon: s.lon };
                const mejor = puertas.find(x => x.principal) ||
                    puertas.sort((a, b) => getDistance(desde.lat, desde.lon, a.lat, a.lon) - getDistance(desde.lat, desde.lon, b.lat, b.lon))[0];
                if (mejor) {
                    planTo(mejor.lat, mejor.lon, s.name + ' · ' + (mejor.nombre || t('entrada')));
                    return;
                }
            }
            planTo(s.lat, s.lon, s.name);
        }

        // Definir la casa: buscando una dirección o con la ubicación de ahora
        let pickSitio = 'casa';                 // qué se está definiendo: casa o trabajo
        // La dirección elegida que aún no se ha confirmado
        let casaPendiente = null;
        function guardaCasa() {
            if (!casaPendiente) return;
            const { name, lat, lon } = casaPendiente;
            (pickSitio === 'trabajo' ? setWork : setHome)({ name, lat, lon });
            casaPendiente = null;
            homePickMode = false;
            clearDest();
            avisa('bueno', [18, 40, 18]);
            cierraDialogoCasa();
        }
        function cancelaCasa() {
            casaPendiente = null;
            const inp = document.getElementById('destInput');
            inp.value = '';
            renderHomeRow();
            inp.focus();
        }
        function pedirCasa(sitio = 'casa') {
            reiniciaSugerencias();
            pickSitio = sitio;
            casaPendiente = null;
            homePickMode = true;
            renderHomeRow();
            const inp = document.getElementById('destInput');
            inp.value = '';
            document.getElementById('destClear').style.display = 'none';
            inp.placeholder = sitio === 'trabajo' ? t('Escribe la dirección del trabajo…') : t('Escribe la dirección de tu casa…');
            inp.focus();
        }

        async function casaAquí() {
            try {
                const o = await ensureOrigin();
                if (pickSitio === 'trabajo') setWork({ name: t('Mi trabajo'), lat: o.lat, lon: o.lon });
                else setHome({ name: t('Mi casa'), lat: o.lat, lon: o.lon });
                homePickMode = false;
                renderHomeRow();
            } catch (e) { showError(esc(e.message)); }
        }

        // Casa ya no ocupa una fila: es el botón 🏠 junto a las pestañas. La
        // fila de la pestaña "Ir a…" solo sale mientras la estás buscando.
        function renderHomeRow() {
            const home = getHome();
            const btn = document.getElementById('homeBtn');
            if (btn) {
                const txt = home ? t('Ruta a casa (mantén pulsado para cambiarla)') : t('Definir casa');
                btn.title = txt;
                btn.setAttribute('aria-label', txt);
                btn.classList.toggle('sin-casa', !home);
            }
            const fila = document.getElementById('homeRow');
            if (!fila) return;
            if (casaPendiente) {
                const donde = casaPendiente.detail
                    ? `${casaPendiente.name} · ${casaPendiente.detail}` : casaPendiente.name;
                fila.innerHTML = `<span>${pickSitio === 'trabajo' ? '💼' : '🏠'} ${esc(donde)}</span>
                    <button class="guardar-casa" onclick="guardaCasa()">${esc(pickSitio === 'trabajo' ? t('Guardar como mi trabajo') : t('Guardar como mi casa'))}</button>
                    <button onclick="cancelaCasa()">${esc(t('Cancelar'))}</button>`;
                fila.className = 'home-row-set confirmando';
                fila.style.display = 'flex';
            } else if (homePickMode) {
                fila.className = 'home-row-set';
                fila.innerHTML = `<span>${pickSitio === 'trabajo' ? '💼' : '🏠'} ${esc(pickSitio === 'trabajo' ? t('Busca tu trabajo arriba') : t('Busca tu casa arriba'))}</span>
                    <button onclick="casaAquí()">${esc(t('Usar mi ubicación'))}</button>`;
                fila.style.display = 'flex';
            } else if (menuSitios) {
                fila.innerHTML = `<span>🏠 ${esc(home ? home.name : t('sin casa'))}</span>
                    <button onclick="menuSitios = false; pedirCasa('casa')">${esc(t('Cambiar casa'))}</button>
                    <button onclick="menuSitios = false; pedirCasa('trabajo')">${esc(getWork() ? t('Cambiar trabajo') : t('Guardar trabajo'))}</button>`;
                fila.style.display = 'flex';
            } else {
                fila.style.display = 'none';
            }
        }

        // Toque: la ruta a casa (o al trabajo, si ya estás en casa). Mantener
        // pulsado: elegir qué sitio guardas.
        let menuSitios = false;
        function irACasa() {
            const home = getHome(), work = getWork();
            if (!home) { pedirCasa('casa'); return; }
            const cerca = userPos && getDistance(userPos.lat, userPos.lon, home.lat, home.lon) < 400;
            const destino = (cerca && work) ? work : home;
            planTo(destino.lat, destino.lon, destino.name || (destino === work ? t('Mi trabajo') : t('Mi casa')));
            // y con la ruta, lo que la ruta no dice: hasta qué hora hay metro,
            // cuándo empieza el NitBus y a qué hora vuelve el primero
            if (destino === home) renderHomeCard(true);
        }
        function menuDeSitios() {
            menuSitios = !menuSitios;
            renderHomeRow();
        }
        // --- EL RAÍL DEL MAPA ------------------------------------------------
        // v223: había DOS botones de centrar en mi posición, el del raíl y una
        // brújula que solo salía durante el trayecto. Hacían lo mismo. Queda
        // uno; cuando arrastras el mapa y dejas de seguir tu posición, es ese
        // el que se enciende para avisarte de que puedes volver.
        function mostrarVolverAMi(si) {
            const b = document.querySelector('.map-fab.gps');
            if (b) b.classList.toggle('suelto', !!si);
        }

        function zoomMapa(n) {
            // window.map puede ser el <div id="map"> antes de existir el mapa
            const bruto = window.map || null;
            const m = (bruto && typeof bruto.getZoom === 'function') ? bruto : null;
            if (!m) return;
            if (n > 0) m.zoomIn(); else m.zoomOut();
        }
        // Plegarlo es para cuando el mapa importa más que los botones. Se
        // recuerda: quien lo pliega lo quiere plegado mañana también.
        const FABS_KEY = 'somhi_fabs_plegados';
        function pintaFabs() {
            const c = document.getElementById('mapFabs');
            if (!c) return;
            let pleg = false;
            try { pleg = localStorage.getItem(FABS_KEY) === '1'; } catch { /* privado */ }
            c.classList.toggle('plegado', pleg);
            const b = document.getElementById('fabsToggle');
            if (b) {
                const txt = t(pleg ? 'Desplegar los botones' : 'Plegar los botones');
                b.title = txt;
                b.setAttribute('aria-label', txt);
                b.setAttribute('aria-expanded', String(!pleg));
            }
        }
        function pliegaFabs() {
            const c = document.getElementById('mapFabs');
            if (!c) return;
            const pleg = !c.classList.contains('plegado');
            try { localStorage.setItem(FABS_KEY, pleg ? '1' : '0'); } catch { /* privado */ }
            pintaFabs();
        }

        function prepararBotonCasa() {
            const btn = document.getElementById('homeBtn');
            if (!btn) return;
            let timer = null, largo = false;
            btn.addEventListener('pointerdown', () => {
                largo = false;
                timer = setTimeout(() => { largo = true; if (navigator.vibrate) navigator.vibrate(30); menuDeSitios(); }, 550);
            });
            const corta = () => clearTimeout(timer);
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, corta));
            btn.addEventListener('click', () => { if (!largo) irACasa(); largo = false; });
            btn.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(timer); if (!largo) menuDeSitios(); largo = true; });
        }
        // Mantener pulsado el botón de casa del mapa va directo a cambiar la
        // dirección. Sin menú por medio: desde el mapa, lo único que se puede
        // querer de una pulsación larga es corregir dónde vives. Hay que abrir
        // antes el buscador, porque el campo donde se escribe la dirección vive
        // plegado dentro de la lupa.
        function editaCasa() {
            abreDialogoCasa(true);
            // Sin marcar body.buscando: esa clase aparta la columna de botones
            // del mapa para dejar sitio al panel, y aquí el buscador está en su
            // propia ventana. El CSS que escondía la barra solo mira a los
            // hijos del panel, así que mudada se ve igual.
            pedirCasa('casa');
        }

        // --- EL BUSCADOR, PLEGADO EN SU LUPA ---------------------------------
        // De normal es solo el botón de la lupa, debajo del de la cámara: una
        // barra de buscar permanente se come el ancho de la pantalla para algo
        // que se usa un momento.
        let rutaSinUbicacion = null, rutaEligiendoOrigen = null;
        function eligeOrigenSinGPS() {
            if (!rutaSinUbicacion) return;
            const inp = document.getElementById('destInput');
            reiniciaSugerencias();
            rutaEligiendoOrigen = rutaSinUbicacion;
            inp.value = '';
            inp.placeholder = t('Busca tu punto de salida…');
            document.getElementById('destClear').style.display = 'none';
            const aviso = document.getElementById('origenBuscaAviso');
            aviso.hidden = false;
            aviso.textContent = t('Destino: {x}', { x: rutaEligiendoOrigen.name });
            hideError();
            abreBuscador();
        }

        function abreBuscador() {
            document.body.classList.add('buscando');
            document.getElementById('topGo')?.setAttribute('aria-expanded', 'true');
            const inp = document.getElementById('destInput');
            if (inp) { inp.focus(); inp.select(); }
        }
        function cierraBuscador(devuelveFoco = false) {
            reiniciaSugerencias();
            if (rutaEligiendoOrigen) {
                rutaEligiendoOrigen = null;
                document.getElementById('origenBuscaAviso').hidden = true;
                document.getElementById('destInput').placeholder = t('Parada o destino…');
            }
            if (!document.body.classList.contains('buscando')) return;
            document.body.classList.remove('buscando');
            const boton = document.getElementById('topGo');
            boton?.setAttribute('aria-expanded', 'false');
            document.getElementById('destInput')?.blur();
            if (devuelveFoco) boton?.focus({ preventScroll: true });
        }
        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented ||
                !document.body.classList.contains('buscando')) return;
            e.preventDefault();
            cierraBuscador(true);
        });

        function clearDest() {
            const inp = document.getElementById('destInput');
            // Con el campo ya vacío, la ✕ pliega el buscador: es lo que se
            // espera de ella cuando no queda nada que borrar.
            if (!inp.value) cierraBuscador();
            else reiniciaSugerencias();
            inp.value = '';
            inp.placeholder = t(rutaEligiendoOrigen ? 'Busca tu punto de salida…' : 'Parada o destino…');
            document.getElementById('destClear').style.display = 'none';
            if (homePickMode) { homePickMode = false; renderHomeRow(); }
        }

        // Origen manual: la parada que estás mirando, estés donde estés.
        // Solo manda en las rutas (planTo); «usa mi ubicación» para casa
        // sigue siendo el GPS de verdad.
        function usaParadaComoOrigen() {
            const s = currentStop;
            if (!s || s.lat == null || s.lon == null) return;
            origenManual = { lat: s.lat, lon: s.lon, name: s.name || t('Parada') };
            abreBuscador();
            showToast(t('Elige ahora el destino: la ruta saldrá de {x}, sin GPS.',
                { x: origenManual.name }));
        }
        function quitaOrigenManual() {
            origenManual = null;
            if (journeyDest) closeJourney();
        }
        function origenDeRuta() {
            return origenManual ? Promise.resolve(origenManual) : ensureOrigin();
        }
        function textoOrigenRuta() {
            const hora = new Date().toLocaleTimeString(lang === 'en' ? 'en-GB' : lang === 'ca' ? 'ca-ES' : 'es-ES', { hour: '2-digit', minute: '2-digit' });
            return origenManual
                ? t('Desde {x} · {t}', { x: origenManual.name, t: hora })
                : t('Desde tu ubicación · {t}', { t: hora });
        }

        // Origen: tu GPS (lo pide si aún no lo tenemos)
        function ensureOrigin() {
            return new Promise((resolve, reject) => {
                if (userPos) return resolve(userPos);
                const falloGPS = texto => Object.assign(new Error(t(texto)), { code: 'ORIGEN_NO_DISPONIBLE' });
                if (!navigator.geolocation) return reject(falloGPS('Este dispositivo no tiene GPS.'));
                navigator.geolocation.getCurrentPosition(pos => {
                    userPos = { lat: pos.coords.latitude, lon: pos.coords.longitude };
                    pintaMiPosicion(userPos.lat, userPos.lon);
                    resolve(userPos);
                }, () => reject(falloGPS('Necesito tu ubicación para calcular la ruta. Activa el GPS y vuelve a intentarlo.')),
                { timeout: 10000, maximumAge: 60000 });
            });
        }

        // En un pueblo con cuatro buses al día, a las siete de la tarde ya no
        // queda ninguno. "No se ha encontrado ninguna ruta" no sirve de nada: lo
        // que quieres saber es a qué hora vuelve a haber.
        let journeyManana = false;
        async function primeraDeManana(origin, dest) {
            const base = new Date();
            base.setDate(base.getDate() + 1);
            for (const h of [5, 8, 12]) {
                const cuando = new Date(base); cuando.setHours(h, 0, 0, 0);
                // solo los horarios que llevamos dentro (bus de Catalunya y trenes
                // de Renfe): son locales y responden al instante
                const [bus, tren, red] = await Promise.all([
                    hbusFallbackJourneys(origin, dest, cuando.getTime(), { sinEnlaces: true }).catch(() => []),
                    renfeSchedJourneys(origin, dest, cuando.getTime(), { sinEnlaces: true }).catch(() => []),
                    // y la red entera, que es la que sabe encadenar bus y tren
                    redJourneys(origin, dest, cuando.getTime()).catch(() => [])
                ]);
                const con = unaPorVehiculo([...bus, ...tren, ...red].filter(it => it.legs.some(l => l.transitLeg)));
                if (con.length) return con.sort((a, b) => a.startTime - b.startTime).slice(0, 4);
            }
            // Sin servicio directo mañana tampoco: puede que sí lo haya con
            // transbordo (el pueblo tiene bus a la estación, y de allí un tren).
            // Una sola planificación completa, a la hora en que ya circula todo.
            const manana8 = new Date(base); manana8.setHours(8, 0, 0, 0);
            const its = await gatherJourneys(origin, dest, manana8.getTime()).catch(() => []);
            return its.filter(it => it.legs.some(l => l.transitLeg))
                      .sort((a, b) => a.startTime - b.startTime).slice(0, 4);
        }

        // Pinta la lista de rutas. La primera vez abre la mejor; cuando llega la
        // definitiva, deja abierta la que tuvieras abierta si sigue en la lista.
        const firmaRuta = it => it.legs.filter(l => l.transitLeg).map(l => (l.routeShortName || l.mode) + '@' + Math.round(l.startTime / 60000)).join('>');
        function pintaRutas(its, parcial, primera) {
            its.sort(ordenaRutas); // la mejor primera: llegar antes, sin palizas a pie ni transbordos de más
            const aPie = descartaCaminatasEvitables(its);
            const iAbierta = [...document.querySelectorAll('#journeyResults .jcard-detail')].findIndex(el => el.style.display === 'block');
            const firmaAbierta = !primera && iAbierta >= 0 && journeyItins[iAbierta] ? firmaRuta(journeyItins[iAbierta]) : null;
            if (aPie.length) {
                pendingWalkItins = [];
                journeyItins = parcial ? aPie.slice(0, 6) : conOpcionAndando(aPie.slice(0, 6), its);
                renderJourneys(parcial);
                let k = firmaAbierta ? journeyItins.findIndex(x => firmaRuta(x) === firmaAbierta) : -1;
                if (k < 0 && (primera || firmaAbierta)) k = 0;
                if (k >= 0) toggleJourneyDetail(k, document.querySelectorAll('#journeyResults .jcard')[k], true);
            } else if (!parcial) {
                // no hay ninguna sin caminata larga: preguntamos antes de enseñarlas
                const minima = [...its].sort((a, b) => journeyWalkDist(a) - journeyWalkDist(b)
                    || longestWalkMin(a) - longestWalkMin(b) || ordenaRutas(a, b))[0];
                pendingWalkItins = conOpcionAndando([minima], its);
                journeyItins = [];
                renderWalkWarning();
            }
        }

        // El trayecto de cada día, en una línea: cuándo salir, por dónde y cómo va
        // hoy cada tramo. Sale solo cuando estás en casa (o en el trabajo) y el
        // otro sitio está guardado.
        let commuteReq = 0;
        // Tus paradas: las de favoritos y las que más usas. Si hoy hay alguna sin
        // servicio, se dice al abrir la app y no cuando ya estás plantado allí.
        // Solo mira lo que ya está descargado: nunca retrasa la pantalla.
        // Todas las líneas que hoy no paran ahí, de las dos redes y sin repetir
        function lineasAnuladas(code) {
            const l = new Set();
            (avisosYa().paradas.get(String(code)) || []).filter(a => !a.traslado)
                .forEach(a => { if (a.linea) l.add(String(a.linea)); });
            avisosAmbDe(code).filter(a => a.anulada).forEach(a => a.lineas.forEach(x => l.add(String(x))));
            return [...l].join(', ');
        }

        async function avisaParadasTuyas() {
            const caja = document.getElementById('misAvisos');
            if (!caja) return;
            caja.style.display = 'none';
            const uso = getUso();
            const usadas = Object.values(uso).filter(e => e.n >= 2 && e.stop).map(e => e.stop);
            const mias = [...getFavs(), ...usadas].filter(s => s && s.type === 'bus' && s.code);
            if (!mias.length) return;
            await Promise.all([tmbAvisos().catch(() => null), ambAlerts().catch(() => null)]);
            const vistos = new Set(), tocadas = [];
            mias.forEach(s => {
                const k = String(s.code);
                if (vistos.has(k)) return;
                vistos.add(k);
                const a = paradaAnulada(k);
                if (a) tocadas.push({ stop: s, aviso: a });
            });
            if (!tocadas.length || activeTrip) return;
            const p = tocadas[0];
            const lineas = lineasAnuladas(p.stop.code);
            caja.innerHTML = `<span>⚠️ ${esc(t('Hoy no hay servicio en {p}', { p: p.stop.name || p.stop.code }))}${lineas ? ' (' + esc(lineas) + ')' : ''}${
                tocadas.length > 1 ? ' · ' + esc(t('y {n} más', { n: tocadas.length - 1 })) : ''}</span>
                <button onclick="searchManual('${esc(p.stop.code)}')">${esc(t('Ver'))}</button>`;
            caja.style.display = 'flex';
        }

        async function renderCommute() {
            const caja = document.getElementById('commuteCard');
            if (!caja) return;
            const home = getHome(), work = getWork();
            if (!home || !work || !userPos || activeTrip) { caja.style.display = 'none'; return; }
            const enCasa = getDistance(userPos.lat, userPos.lon, home.lat, home.lon) < 400;
            const enTrabajo = getDistance(userPos.lat, userPos.lon, work.lat, work.lon) < 400;
            if (!enCasa && !enTrabajo) { caja.style.display = 'none'; return; }
            const destino = enCasa ? work : home;
            const mio = ++commuteReq;
            try {
                const its = await gatherJourneys(userPos, { lat: destino.lat, lon: destino.lon });
                if (mio !== commuteReq || activeTrip) return;
                const mejor = descartaCaminatasEvitables(its.sort(ordenaRutas))[0] || its[0];
                if (!mejor) { caja.style.display = 'none'; return; }
                const tramos = mejor.legs.filter(l => l.transitLeg);
                const salida = fmtTime(mejor.startTime);
                caja.innerHTML = `
                    <div class="commute-cuerpo">
                        <div><b>${esc(t('Sal a las {t}', { t: salida }))}</b> <span class="commute-sub">→ ${esc(destino.name || '')}</span></div>
                        <div class="commute-linea">${tramos.map(l => `<span class="commute-badge" style="background:${l.routeColor ? '#' + l.routeColor : '#0a84ff'}">${esc(lineaVisibleTramo(l))}</span>`).join('')}
                            <span class="commute-sub">${esc(t('llegas a las {t}', { t: fmtTime(mejor.endTime) }))}</span></div>
                    </div>
                    <div class="commute-hora">${Math.round(mejor.duration / 60)}'</div>`;
                caja.onclick = () => planTo(destino.lat, destino.lon, destino.name || '');
                caja.style.display = 'flex';
                // el estado real de cada tramo, cuando llega
                tramos.forEach(async (l, i) => {
                    const vivo = await legLive(l).catch(() => null);
                    if (!vivo || mio !== commuteReq) return;
                    const min = Math.round((vivo.at - l.startTime) / 60000);
                    const badge = caja.querySelectorAll('.commute-badge')[i];
                    if (badge && min) badge.insertAdjacentHTML('afterend',
                        `<span class="commute-sub ${min > 0 ? 'commute-tarde' : ''}">${min > 0 ? '+' : ''}${min}</span>`);
                });
            } catch { caja.style.display = 'none'; }
        }

        let planSeq = 0;
        async function planTo(lat, lon, name) {
            const miPlan = ++planSeq;
            rutaSinUbicacion = null;
            // «Mostra la ruta a casa» enseña la ruta, no la deja calculándose
            // detrás del panel de casa: fuera ventana y tarjeta al instante,
            // para que se vean el mapa, el faro y después la ruta (v189).
            cierraDialogoCasa();
            fetchSeq++;   // llegadas de la parada anterior no tapan la ruta
            hideError();
            stopCountdown();
            muestraParada(false);
            document.getElementById('results').innerHTML = '';
            setLoading(t('🧭 Calculando las mejores rutas…'));
            // El faro se enciende ANTES de pedir el GPS: acabas de tocar una
            // estación y quieres verla marcada ya, no cuando el planificador
            // termine, y menos aún nunca porque el GPS esté tardando.
            marcaDestino(lat, lon, name);
            // Las ciudades del buscador centran el mapa (aseguraViewport).
            // Una dirección o ruta puede no moverlo hasta mucho más tarde.
            if (window.Nap?.aseguraZona && (!window.Capas || window.Capas.on('nap')))
                window.Nap.aseguraZona(lat, lon, true).catch(() => {});
            try {
                const origin = await origenDeRuta();
                journeyDest = { name: name || 'Destino', lat, lon };
                // pedir ruta a donde ya estás acababa proponiendo metro y bus para
                // dar la vuelta a la manzana
                const cerca = getDistance(origin.lat, origin.lon, lat, lon);
                if (cerca < 150) throw new Error(t('Ya estás ahí: {d}.', { d: fmtDist(cerca) }));
                // en cuanto hay algo, se enseña; la lista se completa sola después
                let primera = true;
                let its = await gatherJourneys(origin, { lat, lon }, undefined, lista => {
                    if (miPlan !== planSeq || activeTrip) return;
                    setLoading(null);
                    journeyManana = false;
                    pintaRutas(lista, true, primera);
                    primera = false;
                });
                if (miPlan !== planSeq || activeTrip) return;   // otra ruta pedida, o ya en marcha
                journeyManana = false;
                if (its.length === 0) {
                    setLoading(t('🌙 Hoy ya no queda servicio: busco el de mañana…'));
                    its = await primeraDeManana(origin, { lat, lon });
                    journeyManana = its.length > 0;
                }
                if (its.length === 0) throw new Error(t('No se ha encontrado ninguna ruta en transporte público hasta ahí.'));
                setLoading(null);
                pintaRutas(its, false, primera);
            } catch (err) {
                if (miPlan !== planSeq) return;
                setLoading(null);
                document.getElementById('journeySection').style.display = 'none';
                if (err?.code === 'ORIGEN_NO_DISPONIBLE') {
                    rutaSinUbicacion = { lat, lon, name: name || t('Destino') };
                    showError(esc(t('No pudimos usar tu ubicación. Puedes elegir desde dónde salir.')),
                        'eligeOrigenSinGPS', 'Elegir origen');
                } else showError(esc(err.message));
            }
        }

        // Una ruta que empieza con veinte minutos a pie no es una ruta útil: el
        // planner de TMB las propone igual (ignora maxWalkDistance, comprobado) y
        // encima las pone primero porque "llega antes". Se apartan y solo se
        // enseñan si no hay nada mejor y tú dices que sí.
        const MAX_WALK_MIN = 6;  // ~500 m: más que eso se aparta y se pregunta
        let pendingWalkItins = [];   // rutas con caminata larga, en espera

        const longestWalkMin = it => it.legs
            .filter(l => !l.transitLeg)
            .reduce((max, l) => Math.max(max, Math.round((l.duration || 0) / 60)), 0);

        // Una llegada más temprana no justifica andar un kilómetro si
        // hay otra combinación viable. El aviso conserva la última opción.
        const caminataLarga = it => it.legs.some(l => !l.transitLeg &&
            (l.distance > 500 || l.duration > MAX_WALK_MIN * 60));
        function descartaCaminatasEvitables(its) {
            const cortas = its.filter(it => !caminataLarga(it));
            if (!cortas.length) return [];
            const minimo = Math.min(...cortas.map(journeyWalkDist));
            return cortas.filter(it => journeyWalkDist(it) <= Math.max(500, minimo + 250));
        }

        // El ahorro se mide de puerta a puerta. Un atajo que obliga a
        // correr al siguiente andén no cuenta aunque llegue antes en papel.
        function opcionAndando(base, candidatas) {
            const minutos = it => it.legs.reduce((s, l) => s + (l.transitLeg ? 0 : (l.duration || 0) / 60), 0);
            const pieBase = minutos(base);
            const metrosBase = journeyWalkDist(base);
            const viajeMin = (base.endTime - base.startTime) / 60000;
            let mejor = null;
            for (const it of candidatas) {
                if (it === base || it._corte || it.caducado || penaSinEscaleras(it) > penaSinEscaleras(base)) continue;
                const extra = minutos(it) - pieBase;
                const ahorro = Math.floor((base.endTime - it.endTime) / 60000);
                // Mínimo 6 min, un 10 % del viaje (hasta 15 min) y al
                // menos 1,25 min ganados por minuto adicional caminando.
                const umbral = Math.max(6, Math.min(15, viajeMin * .1), extra * 1.25);
                if (extra <= 0 || journeyWalkDist(it) <= metrosBase || ahorro < umbral) continue;
                let llegada = null, aPie = 0, tramo = null, justo = false;
                for (const l of it.legs) {
                    if (l.transitLeg) {
                        if (llegada != null && l.startTime - llegada - aPie < 120000) justo = true;
                        llegada = l.endTime;
                        aPie = 0;
                    } else {
                        if (!(l.distance >= 0 && l.duration >= 0)) justo = true;
                        aPie += l.duration * 1000;
                        if (!tramo || l.distance > tramo.distance) tramo = l;
                    }
                }
                if (justo || !tramo || !tramo.distance || !tramo.duration) continue;
                const valor = ahorro - extra;
                if (!mejor || valor > mejor.valor) mejor = { it, tramo, ahorro, valor };
            }
            return mejor;
        }

        function conOpcionAndando(principales, todas) {
            const oferta = opcionAndando(principales[0], todas.filter(it => !principales.includes(it)));
            if (!oferta) return principales;
            return [...principales, { ...oferta.it, _ahorroPie: { tramo: oferta.tramo, ahorro: oferta.ahorro } }];
        }

        function verOpcionAndando(i) {
            const card = document.getElementById('walkOption');
            if (!card || !journeyItins[i] || !journeyItins[i]._ahorroPie) return;
            if (journeyItins[i].startTime < Date.now() - 60000) { replanJourney(); return; }
            const volver = card.classList.contains('abierta');
            const destino = volver ? document.querySelector('#journeyResults .jcard') : card;
            toggleJourneyDetail(volver ? 0 : i, destino, true);
            destino.querySelector('.jcard-main').focus({ preventScroll: true });
        }


        // Peso de un itinerario para ordenar: llegar antes manda, pero andar
        // cuesta. Cada metro a pie por encima de 400 m pesa un segundo extra
        // (andarlo ya lleva 0,8): no todo el mundo camina 700 m a gusto, y un bus
        // de una parada que te deja andando casi lo mismo no es la mejor opción
        // por llegar dos minutos antes. El planner de TMB, además, ignora
        // maxWalkDistance y propone 3 km andando desde Sant Feliu.
        function journeyWalkDist(it) {
            return it.legs.filter(l => !l.transitLeg).reduce((s, l) => s + (l.distance || 0), 0);
        }
        const codigoEstacion = p => {
            if (!p) return null;
            if (p.stopCode) return String(p.stopCode);
            const id = String(p.stopId || '');
            return id.startsWith('metro:') ? id.slice(6) : null;
        };
        // Con "sin escaleras", una estación sin ascensor no es que tarde más: es
        // que no se puede. Cuesta diez minutos en la ordenación, así que solo sale
        // si no hay ninguna otra manera.
        function penaSinEscaleras(it) {
            if (!sinEscaleras()) return 0;
            let pena = 0;
            it.legs.forEach(l => {
                if (!l.transitLeg || l.mode !== 'SUBWAY') return;
                [l.from, l.to].forEach(p => {
                    const code = codigoEstacion(p);
                    if (code && estacionAccesible(code) === false) pena += 10 * 60000;
                });
            });
            return pena;
        }

        
/* --- ROUTING AVANZADO (Fase 2) --- */
window._routingProfile = 'normal'; // 'normal', 'atleta', 'relajado'
window._weatherRouting = false;

window.toggleRoutingProfile = function() {
    const profiles = ['normal', 'atleta', 'relajado'];
    const idx = profiles.indexOf(window._routingProfile);
    window._routingProfile = profiles[(idx + 1) % profiles.length];
    
    const btn = document.getElementById('btnProfile');
    if (window._routingProfile === 'normal') btn.innerText = '🏃 Perfil: Normal';
    if (window._routingProfile === 'atleta') btn.innerText = '⚡ Perfil: Atleta (Transbordos Rápidos)';
    if (window._routingProfile === 'relajado') btn.innerText = '🐢 Perfil: Relajado (Transbordos Lentos)';
    
    replanJourney(); // Recalcular con el nuevo perfil
};

window.toggleWeatherRouting = function() {
    window._weatherRouting = !window._weatherRouting;
    const btn = document.getElementById('btnWeather');
    btn.innerText = window._weatherRouting ? '🌧️ Ruta A Cubierto: On' : '☀️ Ruta A Cubierto: Off';
    if (window._weatherRouting) {
        btn.style.background = '#0078BF';
        btn.style.color = 'white';
    } else {
        btn.style.background = 'var(--bg)';
        btn.style.color = 'inherit';
    }
    replanJourney();
};

function getTransferPenalty() {
    if (window._routingProfile === 'atleta') return 1 * 60000;
    if (window._routingProfile === 'relajado') return 8 * 60000;
    return 4 * 60000;
}

function getWalkSpeed() {
    if (window._routingProfile === 'atleta') return 90; // 90 m/min
    if (window._routingProfile === 'relajado') return 45; // 45 m/min
    return 65; // normal
}

// Hook en A_PIE_MIN y penaSinEscaleras
window.A_PIE_MIN = function(dist) { return Math.ceil(dist / getWalkSpeed()) * 60000; };
window.PENA_CLIMA = function(it) {
    if (!window._weatherRouting) return 0;
    // Si está lloviendo, penalizar caminar fuera de estaciones (y primar el metro)
    let outdoorWalk = 0;
    it.legs.forEach(l => {
        if (!l.transitLeg) outdoorWalk += (l.distance || 0);
    });
    return outdoorWalk * 2000; // Penalización inmensa por caminar bajo la lluvia
};

        function journeyScore(it) {
            // cada transbordo cuesta cuatro minutos: seis buses seguidos no son una
            // ruta aunque lleguen a la vez (de Horta a Castelldefels salía una así)
            const tramos = it.legs.filter(l => l.transitLeg).length;
            return it.endTime + Math.max(0, journeyWalkDist(it) - 400) * 1000
                 + Math.max(0, tramos - 1) * getTransferPenalty() + penaSinEscaleras(it) + window.PENA_CLIMA(it);
        }
        // A igualdad, la que te deja salir más tarde: esperar en el andén no es viajar
        const ordenaRutas = (a, b) => journeyScore(a) - journeyScore(b) || b.startTime - a.startTime;

        // El mismo tren salía tres veces. Renfe lo publica en el horario de
        // Rodalies (R16) y en el de Media Distancia (REG.EXP.), y en este a veces
        // dos veces más (el de las 08:35 de Altafulla es un viaje que viene de
        // Vinaròs y otro que sale de Tortosa); la búsqueda por toda la red lo
        // vuelve a encontrar por su cuenta. Si dos rutas se suben al mismo
        // vehículo a la misma hora en el mismo sitio, queda una tarjeta: la que
        // menos te hace andar, y la otra solo si llega bastante antes. Y el tren
        // se llama como en las pantallas de la estación (R16), no por su categoría.
        const esLineaR = n => /^R\d/.test(n || '');
        const esLegFgc = l => /fgc|ferrocarrils/i.test(l.agencyName || '') || String((l.from || {}).stopId || '').startsWith('fgc:');
        function puntoSubida(l) {
            if (l.from && l.from.lat != null) return [l.from.lat, l.from.lon];
            if (l._stops && l._stops[0] && l._stops[0].lat != null) return [l._stops[0].lat, l._stops[0].lon];
            return (l._pts && l._pts[0]) || null;
        }
        function mismoVehiculo(a, b) {
            if (Math.abs(a.startTime - b.startTime) >= 60000) return false;
            // un tren es el mismo aunque cada horario le ponga un nombre; un bus, no
            const tren = l => l.mode === 'RAIL';
            if (tren(a) !== tren(b)) return false;
            if (a.numeroTren && b.numeroTren && a.numeroTren !== b.numeroTren) return false;
            if (tren(a) ? esLegFgc(a) !== esLegFgc(b) : (a.routeShortName || '') !== (b.routeShortName || '')) return false;
            const pa = puntoSubida(a), pb = puntoSubida(b);
            if (pa && pb) return getDistance(pa[0], pa[1], pb[0], pb[1]) < 300;
            const n = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
            return n(a.from && a.from.name) === n(b.from && b.from.name);
        }
        function unaPorVehiculo(its) {
            const primero = it => it.legs.find(l => l.transitLeg);
            const sinR = it => esLineaR((primero(it) || {}).routeShortName) ? 0 : 1;
            // entre variantes del mismo vehículo manda la comodidad: llegar antes,
            // pero cada metro a pie cuesta un segundo
            const coste = it => it.endTime + journeyWalkDist(it) * 1000;
            const orden = [...its].sort((a, b) => Number(caminataLarga(a)) - Number(caminataLarga(b))
                || (caminataLarga(a) && journeyWalkDist(a) - journeyWalkDist(b)) || coste(a) - coste(b) || sinR(a) - sinR(b));
            const quedan = [];
            for (const it of orden) {
                const l = primero(it);
                // la otra variante del mismo vehículo solo se enseña si llega al
                // menos cinco minutos antes
                const gana = l && quedan.find(q => {
                    const m = primero(q);
                    const ultimo = ix => [...ix.legs].reverse().find(x => x.transitLeg);
                    const u = ultimo(it), mu = ultimo(q);
                    const misUltimo = (u && mu && u.routeShortName === mu.routeShortName);
                    return m && mismoVehiculo(m, l) && misUltimo && it.endTime > q.endTime - 5 * 60000;
                });
                if (!gana) { quedan.push(it); continue; }
                // la que se queda hereda el nombre de las pantallas si lo trae la otra
                const legs = gana.legs.map(m => {
                    if (!m.transitLeg || m.mode !== 'RAIL' || esLineaR(m.routeShortName)) return m;
                    const x = it.legs.find(y => y.transitLeg && y.mode === 'RAIL' && esLineaR(y.routeShortName) && mismoVehiculo(m, y));
                    return x ? { ...m, routeShortName: x.routeShortName, routeColor: x.routeColor || m.routeColor } : m;
                });
                if (legs.some((m, i) => m !== gana.legs[i])) gana.legs = legs;
            }
            return quedan;
        }

        // Un itinerario que te hace empezar a andar hace diez minutos no es una
        // ruta, y uno donde el segundo tren sale antes de que llegue el primero,
        // tampoco: la API de Renfe devuelve enlaces así de vez en cuando y hasta
        // ahora se pintaban tal cual.
        function itinCoherente(it, desdeMs) {
            if (!it || !it.legs || !it.legs.length) return false;
            if (!(it.endTime > it.startTime)) return false;
            if (!isFinite(it.duration) || it.duration <= 0) return false;
            if (it.startTime < desdeMs - 120000) return false;
            let fin = null;
            for (const l of it.legs) {
                if (l.startTime && l.endTime && l.endTime < l.startTime) return false;
                if (l.startTime && fin != null && l.startTime < fin) return false;
                if (l.endTime) fin = l.endTime;
            }
            return true;
        }

        // Reúne itinerarios de todas las fuentes: planner de TMB (dos peticiones),
        // trenes de FGC compuestos por nosotros y, si no sale nada con transporte,
        // Renfe media distancia + Hispano Igualadina. Con whenMs pide rutas que
        // salgan a partir de esa hora (para las alternativas en pleno trayecto).
        async function gatherJourneys(origin, dest, whenMs, alAvanzar) {
            const planReq = async (mode) => {
                let url = `${RELAY}/tmb/v1/planner/plan` +
                    `?fromPlace=${origin.lat},${origin.lon}&toPlace=${dest.lat},${dest.lon}` +
                    `&mode=${mode}&numItineraries=4&locale=es&showIntermediateStops=true`;
                if (whenMs) {
                    const d = new Date(whenMs), p2 = n => String(n).padStart(2, '0');
                    url += `&date=${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${d.getFullYear()}&time=${p2(d.getHours())}:${p2(d.getMinutes())}`;
                }
                return planPedido(url);
            };
            // El planificador prima el metro al optimizar la llegada y descarta los
            // buses: pedimos también rutas solo-bus. Y el FGC directo casi nunca lo
            // propone (prefiere combinaciones enrevesadas), así que componemos sus
            // trenes aparte con el open data y lo fusionamos todo
            // En trayectos cortos por Barcelona el planner se va por las ramas: de
            // Passeig de Gràcia a Diagonal 335 proponía L6 + L5 con dos
            // transbordos, y ni el H10 ni el 47 ni el L4, que van directos. Los
            // saltos de una sola línea se componen aquí con el horario de TMB.
            const corto = getDistance(origin.lat, origin.lon, dest.lat, dest.lon) <= 3500;
            const saltos = async () => {
                const desde = whenMs || Date.now();
                const directos = await saltosTmb(origin, dest, desde).catch(() => []);
                return directos.map(x => {
                    // desde donde estás se sale justo a tiempo, como en las rutas
                    // del planner (si no, la tarjeta sumaba la espera en la parada)
                    const l0 = x.legs[0], t1 = x.legs.find(l => l.transitLeg);
                    if (l0 && !l0.transitLeg && t1) {
                        const anda = l0.endTime - l0.startTime;
                        const legs = [{ ...l0, startTime: t1.startTime - anda, endTime: t1.startTime }, ...x.legs.slice(1)];
                        x = { ...x, legs, startTime: legs[0].startTime, duration: (x.endTime - legs[0].startTime) / 1000 };
                    }
                    return { ...x, _salto: true, _egreso: true };
                });
            };
            const fuentes = [
                planReq('TRANSIT,WALK'), planReq('BUS,WALK'), fgcJourneys(origin, dest, whenMs),
                corto ? saltos() : Promise.resolve([])
            ].map(p => Promise.resolve(p).catch(() => []));
            // un salto propio sobra si el planner ya propone ese mismo viaje directo
            // (misma línea desde la misma parada, sin más transbordos: el suyo trae
            // el tiempo real). Si el suyo sigue con otro bus, el directo se queda:
            // a Park Güell, el 24 solo llegaba antes que el 24 + V19 del planner.
            const primerTramo = it => it.legs.find(l => l.transitLeg);
            const tramos = it => it.legs.filter(l => l.transitLeg).length;
            const sinSaltosRepetidos = lista => lista.filter(it => {
                if (!it._salto) return true;
                const l = primerTramo(it), p = l && puntoSubida(l);
                return !lista.some(o => {
                    if (o._salto || tramos(o) !== 1 || o.endTime > it.endTime || journeyWalkDist(o) > journeyWalkDist(it)) return false;
                    const m = primerTramo(o), q = m && puntoSubida(m);
                    return m && m.routeShortName === l.routeShortName && p && q && getDistance(p[0], p[1], q[0], q[1]) < 150;
                });
            });
            // sin duplicados (misma secuencia de líneas y paradas de subida)
            const sinDuplicados = lista => {
                const seen = new Set();
                return [...lista].sort((a, b) => journeyWalkDist(a) - journeyWalkDist(b)).filter(it => {
                    const sig = it.endTime + '|' + it.legs.filter(l => l.transitLeg).map(l => (l.routeShortName || '') + '@' + (l.from ? (l.from.stopId || l.from.name || '') : '')).join('>');
                    if (seen.has(sig)) return false;
                    seen.add(sig);
                    return true;
                });
            };
            const remata = async (lista, parcial = false) => {
                // lo que TMB tiene anulado hoy no sirve de ruta (y si no queda otra,
                // al menos sale avisado en la tarjeta)
                await Promise.race([tmbAvisos(), new Promise(r => setTimeout(r, 1200))]);
                const cortes = lista.map(it => ({ it, corte: rutaCortada(it) }));
                const enteras = cortes.filter(x => !x.corte).map(x => x.it);
                lista = enteras.length ? enteras : cortes.map(x => Object.assign(x.it, { _corte: x.corte }));
                // pidiendo una salida futura, fuera lo que salga antes de esa hora
                // (las fuentes propias distintas de FGC solo saben planificar "ahora")
                if (whenMs) lista = lista.filter(it => {
                    const t = it.legs.find(l => l.transitLeg);
                    return !t || t.startTime >= whenMs;
                });
                lista = lista.filter(it => itinCoherente(it, whenMs || Date.now()));
                // las rutas del planner también acaban a veces con 750 m a pie
                lista = await acercaFinales(dest, lista);
                // lo que se anda, medido por la calle; con las horas rehechas, lo
                // que ya no da tiempo cae
                const desde = whenMs || Date.now();
                lista = await caminatasReales(lista);
                if (!parcial && !lista.some(it => !caminataLarga(it) && itinCoherente(it, desde)))
                    lista = await acortaCaminatas(lista, desde);
                lista = lista.filter(it => itinCoherente(it, desde));
                const cortas = descartaCaminatasEvitables(lista);
                if (!cortas.length) return lista;
                const principales = unaPorVehiculo(cortas).sort(ordenaRutas);
                // No perder la alternativa antes de comparar ambas llegadas.
                const ahorro = opcionAndando(principales[0], lista.filter(it => !cortas.includes(it)));
                return ahorro ? [...principales, ahorro.it] : principales;
            };

            // El planner de TMB tarda de 3 a 5 s y lo demás va antes. Quien pida
            // avances (planTo) recibe una primera lista en cuanto hay algo con
            // transporte —al contestar el planner, o al segundo y medio con lo que
            // ya haya— y la definitiva cuando ha contestado todo.
            let terminado = false;
            if (alAvanzar) {
                const hechos = [];
                let dado = false;
                const avanza = async () => {
                    if (dado || terminado) return;
                    const ya = hechos.flat().filter(it => it && it.legs && it.legs.some(l => l.transitLeg));
                    if (!ya.length || ya.every(caminataLarga)) return;
                    dado = true;
                    const lista = await remata(sinDuplicados(sinSaltosRepetidos(ya)), true).catch(() => []);
                    if (!terminado && lista.some(it => !caminataLarga(it))) alAvanzar(lista);
                };
                fuentes.forEach((p, i) => p.then(v => { hechos[i] = v || []; if (i === 0) avanza(); }));
                setTimeout(avanza, 1500);
            }
            try {
            const [vAll, vBus, vFgc, vSalto] = await Promise.all(fuentes);
            let its = sinSaltosRepetidos([...vAll, ...vBus, ...vFgc, ...vSalto]);
            // fuera caminatas puras si hay alternativas con transporte
            const withTransit = its.filter(it => it.legs.some(l => l.transitLeg));
            if (withTransit.length) its = withTransit;
            else if (its.length) {
                // el planner solo propone andar (poda el bus en trayectos cortos):
                // componemos los buses directos nosotros y los añadimos a la caminata
                const direct = await shortHopBusJourneys(origin, dest);
                its = [...its.slice(0, 1), ...direct];
            }
            its = sinDuplicados(its);
            // El planner de TMB solo cubre el área metropolitana: fuera de ella
            // montamos rutas con los horarios de Renfe (media distancia) y de la
            // Hispano Igualadina (bus interurbano), y fusionamos lo que salga
            // Siempre ejecutamos la búsqueda por la red entera (RAPTOR) para encontrar
            // combinaciones de tren+bus que el planner de TMB ignora (ej: BCN -> Esparreguera)
            // Viaje largo (Altafulla → Diagonal 335): las fuentes Renfe se
            // preguntan SIEMPRE, no solo si TMB no dio nada. Antes, un
            // itinerario cualquiera con transporte (o uno que luego caía en
            // remata por incoherente) cerraba la puerta al tren que sí existe
            // y la app decía que no había transporte habiendo trenes.
            const largo = getDistance(origin.lat, origin.lon, dest.lat, dest.lon) > 12000;
            const sinTransporte = !its.some(it => it.legs.some(l => l.transitLeg));
            const [rF, hF, mF, redF] = await Promise.allSettled([
                (sinTransporte || largo) ? renfeFallbackJourneys(origin, dest, whenMs) : Promise.resolve([]),
                sinTransporte ? hbusFallbackJourneys(origin, dest, whenMs) : Promise.resolve([]),
                (sinTransporte || largo) ? renfeSchedJourneys(origin, dest, whenMs) : Promise.resolve([]),
                redJourneys(origin, dest, whenMs)
            ]);
            its = [
                ...its,
                ...(rF.status === 'fulfilled' ? rF.value : []),
                ...(hF.status === 'fulfilled' ? hF.value : []),
                ...(mF.status === 'fulfilled' ? mF.value : []),
                ...(redF.status === 'fulfilled' ? redF.value : [])
            ];
            // Sigue sin haber nada: será un viaje que ninguna red cubre entera
            // (Altafulla → Esparreguera). Se compone por relevos.
            if (!its.some(it => it.legs.some(l => l.transitLeg))) {
                const relevos = await relayJourneys(origin, dest).catch(() => []);
                its = [...its, ...relevos];
            }
            return await remata(its);
            } finally { terminado = true; }
        }

        // Lo que se anda, por la calle de verdad: el servidor de rutas a pie de
        // El enlace a pie puede no ser el mejor sitio para subir. Buscamos
        // también en las siguientes paradas del MISMO viaje, con sus horas
        // de paso. No extrapolar una frecuencia ni cambiar la salida elegida.
        async function acortaEnlace(pie, anterior, siguiente, desde) {
            const punto = (lugar, par) => lugar && Number.isFinite(lugar.lat) && Number.isFinite(lugar.lon)
                ? lugar : par && { name: lugar && lugar.name, lat: par[0], lon: par[1] };
            const inicio = punto(pie.from, pie._pts && pie._pts[0]);
            const fin = punto(pie.to, pie._pts && pie._pts[pie._pts.length - 1]);
            if (!inicio || !fin || !siguiente || !siguiente.transitLeg) return null;
            const salida = anterior ? anterior.endTime : desde;
            const destinos = [{ fin, tramo: siguiente }];
            const paradas = siguiente._stops || [];
            for (let i = 1; i < Math.min(4, paradas.length - 1); i++) {
                const p = paradas[i];
                if (!Number.isFinite(p.arrival) || p.arrival <= siguiente.startTime || p.arrival >= siguiente.endTime) continue;
                if (getDistance(inicio.lat, inicio.lon, p.lat, p.lon) > 3500) continue;
                const resto = paradas.slice(i);
                destinos.push({ fin: p, tramo: { ...siguiente, from: { ...p }, startTime: p.arrival,
                    duration: (siguiente.endTime - p.arrival) / 1000, _stops: resto,
                    _pts: resto.map(s => [s.lat, s.lon]), intermediateStops: null, legGeometry: null } });
            }
            // Dejar margen para salir del andén y subir al siguiente transporte.
            const margen = 60000;
            const inicioBusqueda = salida + (anterior ? margen : 0);
            const elige = async grupos => {
                const opciones = grupos.flatMap((grupo, i) => grupo.filter(it =>
                    it.legs.some(l => l.transitLeg) && it.endTime + margen <= destinos[i].tramo.startTime
                    && journeyWalkDist(it) < pie.distance && !rutaCortada(it))
                    .map(it => ({ ...it, siguiente: destinos[i].tramo })));
                const medidas = await caminatasReales(opciones);
                return medidas.filter(it => it.startTime >= salida && itinCoherente(it, salida)
                    && it.endTime + margen <= it.siguiente.startTime && journeyWalkDist(it) < pie.distance
                    && (!sinEscaleras() || !penaSinEscaleras(it)))
                    .sort((a, b) => Number(caminataLarga(a)) - Number(caminataLarga(b))
                        || journeyWalkDist(a) - journeyWalkDist(b) || a.endTime - b.endTime)[0];
            };
            const directos = await Promise.all(destinos.map(d => saltosTmb(inicio, d.fin, inicioBusqueda).catch(() => [])));
            const corto = await elige(directos);
            if (corto && !caminataLarga(corto)) return corto;
            const plan = await planAt(inicio, fin, inicioBusqueda).catch(() => []);
            return (await elige([directos[0].concat(plan), ...directos.slice(1)])) || corto;
        }

        async function acortaCaminatas(its, desde) {
            const pedidos = new Map();
            return Promise.all(its.map(async it => {
                if (!caminataLarga(it)) return it;
                const legs = it.legs.slice();
                let cambio = false;
                for (let i = legs.length - 2; i >= 0; i--) {
                    const pie = legs[i], sig = legs[i + 1], ant = legs[i - 1];
                    if (pie.transitLeg || !sig.transitLeg || !caminataLarga({ legs: [pie] })) continue;
                    const key = JSON.stringify([pie.from, pie.to, pie._pts, ant && ant.endTime, sig.routeShortName, sig.startTime, sig.to, sig.endTime]);
                    if (!pedidos.has(key)) pedidos.set(key, acortaEnlace(pie, ant, sig, desde).catch(() => null));
                    const enlace = await pedidos.get(key);
                    if (!enlace) continue;
                    legs.splice(i, 2, ...enlace.legs, enlace.siguiente);
                    cambio = true;
                }
                if (!cambio) return it;
                const startTime = legs[0].startTime;
                return { ...it, legs: fusionaCaminatas(legs), startTime, duration: (it.endTime - startTime) / 1000 };
            }));
        }


        // OpenStreetMap (Valhalla de FOSSGIS, con CORS) mide todas las caminatas
        // de las rutas compuestas en una sola petición (matriz de orígenes y
        // destinos). El OSRM de FOSSGIS se descartó: a la segunda petición
        // seguida hace esperar diez segundos. El modelo de cuadrícula (metrosAPie)
        // solo sirve para elegir candidatas, y de reserva si no contesta: entonces
        // la caminata sale marcada como aproximada (≈).
        const VALHALLA = 'https://valhalla1.openstreetmap.de/sources_to_targets?json=';
        const pieMemo = new Map();   // "lat,lon|lat,lon" → { d: metros, s: segundos }
        const clavePunto = q => q[0].toFixed(5) + ',' + q[1].toFixed(5);
        // Una matriz de Valhalla para unas cuantas parejas cercanas entre sí
        async function pideMatriz(faltan, clave) {
            const unicos = lista => [...new Map(lista.map(q => [clavePunto(q), q])).values()];
            const fuentes = unicos(faltan.map(([a]) => a)), destinos = unicos(faltan.map(([, b]) => b));
            if (fuentes.length > 50 || destinos.length > 50) return;
            const q = { costing: 'pedestrian',
                        sources: fuentes.map(x => ({ lat: +x[0].toFixed(6), lon: +x[1].toFixed(6) })),
                        targets: destinos.map(x => ({ lat: +x[0].toFixed(6), lon: +x[1].toFixed(6) })) };
            // con "sin escaleras", el camino rodea los escalones aunque sea más largo
            q.costing_options = { pedestrian: { walking_speed: pasoKmh() } };   // a tu paso
            // con "sin escaleras", el camino rodea los escalones aunque sea más largo
            if (sinEscaleras()) Object.assign(q.costing_options.pedestrian, { step_penalty: 600, max_hiking_difficulty: 0 });
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 2500);
            try {
                const r = await fetch(VALHALLA + encodeURIComponent(JSON.stringify(q)), { signal: ctrl.signal });
                const d = r.ok ? await r.json() : null;
                const matriz = d && d.sources_to_targets;
                if (!matriz) return;
                const iF = new Map(fuentes.map((x, i) => [clavePunto(x), i]));
                const iD = new Map(destinos.map((x, j) => [clavePunto(x), j]));
                faltan.forEach(par => {
                    const c = (matriz[iF.get(clavePunto(par[0]))] || [])[iD.get(clavePunto(par[1]))];
                    if (c && c.distance != null && c.time != null) pieMemo.set(clave(par), { d: c.distance * 1000, s: c.time });
                });
            } catch { /* sin servidor: se queda la estimación */ } finally { clearTimeout(timer); }
        }

        async function midePies(pares) {
            const clave = ([a, b]) => clavePunto(a) + '|' + clavePunto(b);
            const faltan = pares.filter(par => !pieMemo.has(clave(par)));
            // Valhalla no hace matrices a pie entre puntos muy lejanos (una ruta
            // de Altafulla a Barcelona mezclaba los dos sitios y devolvía 400):
            // una petición por zona, todas a la vez
            const zonas = [];
            faltan.forEach(par => {
                const z = zonas.find(z => getDistance(z.ref[0], z.ref[1], par[0][0], par[0][1]) < 15000);
                if (z) z.pares.push(par); else zonas.push({ ref: par[0], pares: [par] });
            });
            await Promise.all(zonas.map(z => pideMatriz(z.pares, clave)));
            return pares.map(par => pieMemo.get(clave(par)) || null);
        }

        async function caminatasReales(its) {
            const aMedir = [];
            its.forEach(it => it.legs.forEach(l => {
                if (!l.transitLeg && !l._real && !l.legGeometry && l._pts && l._pts.length >= 2 && !aMedir.includes(l)) aMedir.push(l);
            }));
            if (!aMedir.length) return its;
            const medidas = await midePies(aMedir.map(l => [l._pts[0], l._pts[l._pts.length - 1]]));
            const nuevas = new Map();
            aMedir.forEach((l, k) => nuevas.set(l, medidas[k]
                ? { ...l, distance: medidas[k].d, duration: medidas[k].s, _real: true }
                : { ...l, _aprox: true }));
            return its.map(it => {
                if (!it.legs.some(l => nuevas.has(l))) return it;
                const legs = it.legs.map(l => nuevas.get(l) || l);
                const t1 = legs.findIndex(l => l.transitLeg);
                if (t1 < 0) return { ...it, legs };
                // la caminata del principio acaba cuando sale el primer vehículo;
                // las de después empiezan cuando llegas (si ya no da tiempo al
                // siguiente, la ruta cae luego por incoherente)
                for (let i = t1 - 1; i >= 0; i--) {
                    const fin = legs[i + 1].startTime;
                    legs[i] = { ...legs[i], endTime: fin, startTime: fin - (legs[i].duration || 0) * 1000 };
                }
                for (let i = t1 + 1; i < legs.length; i++) {
                    if (legs[i].transitLeg) continue;
                    const ini = legs[i - 1].endTime;
                    legs[i] = { ...legs[i], startTime: ini, endTime: ini + (legs[i].duration || 0) * 1000 };
                }
                const a = legs[0].startTime, b = legs[legs.length - 1].endTime;
                return { ...it, legs, startTime: a, endTime: b, duration: (b - a) / 1000 };
            });
        }

        // El planner de TMB acaba rutas con 750 m a pie habiendo un bus que te
        // deja en la puerta, y a quien le cuesta andar eso no le sirve. Las que
        // terminan andando más de 450 m pasan por el mismo filtro que las rutas
        // compuestas (chainEgress): si un bus o un metro te acerca, la caminata se
        // cambia por eso. Sin volver a preguntar al planner, y con tope de tiempo:
        // si tarda, se queda lo que había.
        async function acercaFinales(dest, its) {
            const marcadas = its.map(it => {
                if (it._egreso) return it;
                const li = it.legs.map(l => l.transitLeg).lastIndexOf(true);
                if (li < 0) return it;
                const metros = it.legs.slice(li + 1).reduce((m, l) => m + (l.distance || 0), 0);
                if (metros <= 450) return it;
                const l = it.legs[li], ult = l._stops && l._stops[l._stops.length - 1];
                const fin = (l.to && l.to.lat != null) ? [l.to.lat, l.to.lon]
                    : (ult && ult.lat != null) ? [ult.lat, ult.lon]
                    : (l._pts && l._pts.length) ? l._pts[l._pts.length - 1] : null;
                if (!fin) return it;
                return { ...it, _dStop: { name: (l.to && l.to.name) || '', lat: fin[0], lon: fin[1], dist: metros } };
            });
            if (!marcadas.some(it => it._dStop)) return its;
            const tope = new Promise(r => setTimeout(() => r(null), 2500));
            const hechas = await Promise.race([chainEgress(dest, marcadas, { rapido: true }).catch(() => null), tope]);
            return hechas || its;
        }

        // Rutas solo-tren para destinos fuera del área del planner (media distancia):
        // estación más cercana al origen y al destino + horarios reales de Renfe
        function nearestRenfe(point, n, maxDist) {
            return RENFE_STATIONS
                .map(([code, sname, slat, slon]) => ({ code, name: sname, lat: slat, lon: slon, dist: getDistance(point.lat, point.lon, slat, slon) }))
                .filter(s => s.dist <= maxDist)
                .sort((a, b) => a.dist - b.dist)
                .slice(0, n)
                .map(s => ({ ...s, pie: metrosAPie(point.lat, point.lon, s.lat, s.lon) }));
        }

        function renfeRailLeg(line, fromSt, toSt, dep, arr, numeroTren) {
            // cadena de estaciones de la línea: paradas para el mapa y trazado real
            let stops = null;
            if (fromSt.code && toSt.code && fromSt.lat && toSt.lat) {
                try { stops = renfeChain(fromSt, toSt, line); } catch {}
            }
            return {
                transitLeg: true, mode: 'RAIL',
                numeroTren, routeShortName: line, routeColor: (RENFE_COLORS[line] || 'EC0000'),
                headsign: toSt.name, agencyName: 'Renfe',
                from: { name: fromSt.name }, to: { name: toSt.name },
                startTime: dep, endTime: arr, duration: (arr - dep) / 1000,
                intermediateStops: null, _stops: stops,
                _pts: stops ? stops.map(s => [s.lat, s.lon])
                    : (fromSt.lat && toSt.lat) ? [[fromSt.lat, fromSt.lon], [toSt.lat, toSt.lon]] : null
            };
        }

        async function renfeFallbackJourneys(origin, dest, whenMs) {
            // Diagonal 335 está a 621 m en línea recta de Passeig de Gràcia y más
            // a pie: con el filtro de 600 m no había estación destino y la app
            // decía que no había transporte desde Altafulla habiendo trenes.
            // La estación destino puede quedar a 2 km: chainEgress encadena el
            // tramo final en bus/metro o la caminata honesta.
            const destStations = nearestRenfe(dest, 4, 6000).filter(s => s.pie <= 2000);
            const origStations = nearestRenfe(origin, 3, 8000);
            if (!destStations.length || !origStations.length) return [];

            const all = [];
            const seen = new Set();
            for (const oSt of origStations) {
                for (const dSt of destStations) {
                    if (oSt.code === dSt.code) continue;
                    let data;
                    try { data = await fetchRenfeOD(oSt.code, dSt.code, whenMs); } catch { continue; }
                    const walkO = { dist: oSt.pie, secs: oSt.pie / pasoMs() };
                    const walkD = { dist: dSt.pie, secs: dSt.pie / pasoMs() };

                    (((data && data.horario) || []).slice(0, 5)).forEach(t => {
                        const dep = renfeTimeToEpoch(t.horaSalidaReal || t.horaSalida);
                        const arr = renfeTimeToEpoch(t.horaLlegadaReal || t.horaLlegada);
                        if (!dep || !arr || arr <= dep || dep < (whenMs || Date.now()) - 60000) return;

                        const legs = [];
                        if (walkO.dist > 80) legs.push({
                            transitLeg: false, mode: 'WALK', duration: walkO.secs, distance: walkO.dist,
                            from: { name: 'Origen' }, to: { name: oSt.name },
                            startTime: dep - walkO.secs * 1000, endTime: dep,
                            _pts: [[origin.lat, origin.lon], [oSt.lat, oSt.lon]]
                        });
                        // tramos de tren, partiendo en cada transbordo que marque la API
                        let prevSt = oSt, prevLine = t.linea, prevDep = dep, valid = true;
                        let numeroTren = t.cdgoTren && String(t.cdgoTren);
                        (t.trans || []).forEach(tr => {
                            const trArr = renfeTimeToEpoch(tr.horaLlegada);
                            const trDep = renfeTimeToEpoch(tr.horaSalida);
                            const trSt = renfeStation(tr.cdgoEstacion) || { name: (tr.descEstacion || 'Transbordo').split(' ').map(w => w[0] + w.slice(1).toLowerCase()).join(' ') };
                            if (!trArr || !trDep) { valid = false; return; }
                            legs.push(renfeRailLeg(prevLine, prevSt, trSt, prevDep, trArr, numeroTren));
                            numeroTren = tr.cdgoTren && String(tr.cdgoTren);
                            prevSt = trSt; prevLine = tr.linea; prevDep = trDep;
                        });
                        if (!valid) return;
                        legs.push(renfeRailLeg(prevLine, prevSt, dSt, prevDep, arr, numeroTren));
                        if (walkD.dist > 80) legs.push({
                            transitLeg: false, mode: 'WALK', duration: walkD.secs, distance: walkD.dist,
                            from: { name: dSt.name }, to: { name: 'Destination' },
                            startTime: arr, endTime: arr + walkD.secs * 1000,
                            _pts: [[dSt.lat, dSt.lon], [dest.lat, dest.lon]]
                        });

                        const sig = legs.filter(l => l.transitLeg).map(l => l.routeShortName + '@' + l.startTime).join('>');
                        if (seen.has(sig)) return;
                        seen.add(sig);
                        all.push({
                            startTime: legs[0].startTime, endTime: legs[legs.length - 1].endTime,
                            duration: (legs[legs.length - 1].endTime - legs[0].startTime) / 1000,
                            legs, _oStop: oSt, _dStop: dSt
                        });
                    });
                }
            }
            const coste = x => x.endTime / 60000 + longestWalkMin(x) * 4;
            all.sort((a, b) => coste(a) - coste(b));
            // estación de subida lejana: ofrece también llegar en metro/bus
            const salida = await chainEgress(dest, await chainAccess(origin, all.slice(0, 6)));
            return unaPorVehiculo(salida).sort((a, b) => coste(a) - coste(b)).slice(0, 6);
        }

        // Buses directos para trayectos cortos: el planner de TMB poda el transporte
        // cuando andar "gana", pero el usuario quiere ver los buses igualmente.
        // Se componen con iBus (tiempo real + línea/sentido) y la topología de línea.
        async function shortHopBusJourneys(origin, dest) {
            if (getDistance(origin.lat, origin.lon, dest.lat, dest.lon) > 3500) return [];
            try {
                // en zona densa (Eixample) hay paradas cada 100 m: mirar solo las 5
                // más cercanas se dejaba fuera líneas que paran a 250 m (p. ej. el 47)
                const [oStops, dNear] = await Promise.all([
                    tmbBusStopsNear(origin.lat, origin.lon, 350, 12),
                    tmbBusStopsNear(dest.lat, dest.lon, 350, 15)
                ]);
                const dCodes = new Map(dNear.map(s => [String(s.code), s]));
                if (!oStops.length || !dCodes.size) return [];

                const arrivals = await Promise.allSettled(oStops.map(async o => ({ o, buses: await fetchBusArrivals(o) })));
                const its = [], seenLine = new Set();
                for (const r of arrivals) {
                    if (r.status !== 'fulfilled') continue;
                    const { o, buses } = r.value;
                    for (const b of buses) {
                        // routeId = línea·10 + índice; el sentido en la topología son
                        // letras (A/T), no números, así que se deriva de la propia parada
                        // (los pases del horario no traen routeId: se va por el nombre)
                        const lineCode = b.itin && b.itin.routeId != null
                            ? Math.floor(parseInt(b.itin.routeId, 10) / 10) : await getBusLineCode(b.line);
                        if (!lineCode || Number.isNaN(lineCode)) continue;
                        const oWalkMs = (o.pie / pasoMs()) * 1000;
                        if (b.arriveAt - Date.now() < oWalkMs - 60000) continue; // no llegas a este: prueba el siguiente pase
                        let data;
                        try { data = await busLineStops(lineCode); } catch { continue; }
                        // la parada de origen puede figurar en varios sentidos: prueba todos
                        const oFs = data.features.filter(f => f.properties.CODI_PARADA == o.code);
                        let oF = null, dF = null;
                        for (const cand of oFs) {
                            const sentit = cand.properties.SENTIT;
                            // de las paradas de bajada posibles, la que deje más cerca a pie
                            const down = data.features
                                .filter(f => f.properties.SENTIT === sentit && f.properties.ORDRE > cand.properties.ORDRE && dCodes.has(String(f.properties.CODI_PARADA)))
                                .sort((a, b2) => dCodes.get(String(a.properties.CODI_PARADA)).dist - dCodes.get(String(b2.properties.CODI_PARADA)).dist)[0];
                            if (down) { oF = cand; dF = down; break; }
                        }
                        if (!oF || !dF) continue;
                        const sentit = oF.properties.SENTIT;
                        const key = lineCode + '@' + sentit;
                        if (seenLine.has(key)) continue;
                        seenLine.add(key);
                        const dStop = dCodes.get(String(dF.properties.CODI_PARADA));
                        const seqStops = data.features
                            .filter(f => f.properties.SENTIT === sentit && f.properties.ORDRE >= oF.properties.ORDRE && f.properties.ORDRE <= dF.properties.ORDRE)
                            .sort((a, b2) => a.properties.ORDRE - b2.properties.ORDRE)
                            .map(f => ({ name: f.properties.NOM_PARADA, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }));
                        const seq = seqStops.map(s => [s.lat, s.lon]);
                        let rideM = 0;
                        for (let i = 1; i < seq.length; i++) rideM += getDistance(seq[i-1][0], seq[i-1][1], seq[i][0], seq[i][1]);
                        const rideMs = Math.max(60000, (rideM / 3.6) * 1000 + seq.length * 12000); // ~13 km/h + 12 s por parada
                        const dep = b.arriveAt, arr2 = dep + rideMs;
                        const legs = [];
                        if (o.dist > 80) legs.push({
                            transitLeg: false, mode: 'WALK', duration: o.pie / pasoMs(), distance: o.pie,
                            from: { name: 'Origen' }, to: { name: o.name },
                            startTime: dep - oWalkMs, endTime: dep,
                            _pts: [[origin.lat, origin.lon], [o.lat, o.lon]]
                        });
                        legs.push({
                            transitLeg: true, mode: 'BUS', _est: true,
                            routeShortName: b.line, routeColor: b.color.replace('#', ''),
                            headsign: b.dest, agencyName: 'TMB',
                            from: { name: o.name }, to: { name: dStop.name },
                            startTime: dep, endTime: arr2, duration: rideMs / 1000,
                            intermediateStops: null, _stops: seqStops,
                            _pts: seq
                        });
                        if (dStop.dist > 80) legs.push({
                            transitLeg: false, mode: 'WALK', duration: dStop.pie / pasoMs(), distance: dStop.pie,
                            from: { name: dStop.name }, to: { name: 'Destination' },
                            startTime: arr2, endTime: arr2 + (dStop.pie / pasoMs()) * 1000,
                            _pts: [[dStop.lat, dStop.lon], [dest.lat, dest.lon]]
                        });
                        its.push({
                            startTime: legs[0].startTime, endTime: legs[legs.length - 1].endTime,
                            duration: (legs[legs.length - 1].endTime - legs[0].startTime) / 1000, legs
                        });
                    }
                }
                its.sort((a, b) => a.endTime - b.endTime);
                return its.slice(0, 4);
            } catch { return []; }
        }

        // --- ACCESO EN TRANSPORTE A LAS ESTACIONES DE LOS ITINERARIOS COMPUESTOS ---
        // El planner de TMB poda el transporte cuando andar "gana", así que para
        // llegar a la estación de subida se prueban, además del planner, los buses
        // directos (iBus) y un tramo de metro compuesto por nosotros.

        let metroLinesMem = null; // NOM_LINIA → CODI_LINIA
        async function getMetroLineCodes() {
            if (metroLinesMem) return metroLinesMem;
            const CACHE_KEY = 'busbcn_metrolines_v1';
            let cached = null;
            try { cached = await window.DB.getJSON(CACHE_KEY); } catch {}
            if (cached && Date.now() - cached.t < 7 * 864e5) { metroLinesMem = cached.m; return cached.m; }
            const res = await fetch(`${RELAY}/tmb/v1/transit/linies/metro`);
            if (!res.ok) return {};
            const data = await res.json();
            const m = {};
            (data.features || []).forEach(f => { m[f.properties.NOM_LINIA] = f.properties.CODI_LINIA; });
            try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), m })); } catch {}
            metroLinesMem = m;
            return m;
        }

        const metroTopoCache = new Map(); // codi_linia → [{ id, name, lat, lon }] en orden
        async function metroLineStations(lineCode) {
            if (metroTopoCache.has(lineCode)) return metroTopoCache.get(lineCode);
            const res = await fetch(`${RELAY}/tmb/v1/transit/linies/metro/${lineCode}/estacions`);
            if (!res.ok) throw new Error(t('Línea de metro no disponible.'));
            const data = await res.json();
            const sts = (data.features || [])
                .sort((a, b) => a.properties.ORDRE_ESTACIO - b.properties.ORDRE_ESTACIO)
                .map(f => ({ id: f.properties.CODI_ESTACIO, name: f.properties.NOM_ESTACIO, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }));
            metroTopoCache.set(lineCode, sts);
            return sts;
        }

        // Salto corto en metro entre dos puntos con estaciones de la misma línea:
        // tiempo real de iMetro si lo hay, estimación (~90 s/parada) si no
        async function metroShortHop(origin, dest) {
            let stations;
            try { stations = await getMetroStations(); } catch { return null; }
            const near = pt => stations
                .map(s => ({ ...s, dist: getDistance(pt.lat, pt.lon, s.lat, s.lon), pie: metrosAPie(pt.lat, pt.lon, s.lat, s.lon) }))
                .filter(s => s.dist <= 700)
                .sort((a, b) => a.dist - b.dist).slice(0, 3);
            const lineNames = s => String(s.lines || '').split(' · ').filter(x => /^L\d+$/.test(x));
            const oN = near(origin), dN = near(dest);
            for (const oSt of oN) {
                for (const dSt of dN) {
                    if (oSt.id === dSt.id) continue;
                    for (const ln of lineNames(oSt).filter(l => lineNames(dSt).includes(l))) {
                        try {
                            const code = (await getMetroLineCodes())[ln];
                            if (!code) continue;
                            const topo = await metroLineStations(code);
                            const iO = topo.findIndex(s => s.id == oSt.id || s.name === oSt.name);
                            const iD = topo.findIndex(s => s.id == dSt.id || s.name === dSt.name);
                            if (iO < 0 || iD < 0 || iO === iD) continue;
                            const term = topo[iD > iO ? topo.length - 1 : 0].name;
                            const walkO = oSt.pie / pasoMs(), walkD = dSt.pie / pasoMs();
                            const atPlatform = Date.now() + walkO * 1000;
                            // próximo tren hacia ese lado; si no hay tiempo real, espera media
                            let dep = null, est = true;
                            try {
                                const res = await fetch(`${RELAY}/tmb/v1/imetro/estacions/${oSt.id}`);
                                const vias = res.ok ? await res.json() : null;
                                (Array.isArray(vias) ? vias : []).forEach(v => {
                                    (v.propers_trens || []).slice(0, 3).forEach(t => {
                                        if (t.nom_linia !== ln || t.desti_trajecte !== term) return;
                                        const cand = Date.now() + t.temps_restant * 1000;
                                        if (cand >= atPlatform && (dep === null || cand < dep)) { dep = cand; est = false; }
                                    });
                                });
                            } catch {}
                            if (dep === null) dep = atPlatform + 210000; // frecuencia típica: ~3,5 min de espera
                            const arr = dep + (Math.abs(iD - iO) * 90 + 45) * 1000;
                            const legs = [];
                            if (oSt.dist > 80) legs.push({
                                transitLeg: false, mode: 'WALK', duration: walkO, distance: oSt.pie,
                                from: { name: 'Origen' }, to: { name: oSt.name },
                                startTime: dep - walkO * 1000, endTime: dep,
                                _pts: [[origin.lat, origin.lon], [oSt.lat, oSt.lon]]
                            });
                            const span = iD > iO ? topo.slice(iO, iD + 1) : topo.slice(iD, iO + 1).reverse();
                            legs.push({
                                transitLeg: true, mode: 'SUBWAY',
                                routeShortName: ln, routeColor: metroColor(ln).replace('#', ''),
                                headsign: term, agencyName: 'TMB', _est: est,
                                from: { name: oSt.name, stopId: 'metro:' + oSt.id }, to: { name: dSt.name },
                                startTime: dep, endTime: arr, duration: (arr - dep) / 1000,
                                intermediateStops: null,
                                _stops: span.map(s => ({ name: s.name, lat: s.lat, lon: s.lon })),
                                _pts: span.map(s => [s.lat, s.lon])
                            });
                            if (dSt.dist > 80) legs.push({
                                transitLeg: false, mode: 'WALK', duration: walkD, distance: dSt.pie,
                                from: { name: dSt.name }, to: { name: 'Destination' },
                                startTime: arr, endTime: arr + walkD * 1000,
                                _pts: [[dSt.lat, dSt.lon], [dest.lat, dest.lon]]
                            });
                            return {
                                startTime: legs[0].startTime, endTime: legs[legs.length - 1].endTime,
                                duration: (legs[legs.length - 1].endTime - legs[0].startTime) / 1000, legs
                            };
                        } catch { /* prueba la siguiente combinación */ }
                    }
                }
            }
            return null;
        }

        // Mejores accesos con transporte hasta una estación: planner + bus directo +
        // metro. Devuelve hasta dos, de modos distintos (p. ej. metro Y bus), para
        // que el usuario vea la opción de bus aunque el metro gane por un minuto
        const accessMemo = new Map();
        function bestAccessTo(origin, st, key) {
            const k = `${origin.lat.toFixed(3)},${origin.lon.toFixed(3)}|${key}|${Math.floor(Date.now() / 60000)}`;
            if (!accessMemo.has(k)) {
                accessMemo.set(k, (async () => {
                    const jobs = await Promise.allSettled([
                        // el planner, con tope: si tarda, bastan el bus y el metro directos
                        Promise.race([(async () => {
                            const url = `${RELAY}/tmb/v1/planner/plan` +
                                `?fromPlace=${origin.lat},${origin.lon}&toPlace=${st.lat},${st.lon}` +
                                `&mode=TRANSIT,WALK&numItineraries=2&locale=es&showIntermediateStops=true`;
                            return (await planPedido(url)).filter(x => x.legs.some(l => l.transitLeg));
                        })(), new Promise(r => setTimeout(() => r([]), 2500))]),
                        shortHopBusJourneys(origin, { lat: st.lat, lon: st.lon }),
                        metroShortHop(origin, { lat: st.lat, lon: st.lon })
                    ]);
                    const cands = jobs.flatMap(j => j.status === 'fulfilled' && j.value ? [].concat(j.value) : []);
                    cands.sort((a, b) => a.endTime - b.endTime);
                    const out = [], modes = new Set();
                    for (const c of cands) {
                        const m = (c.legs.find(l => l.transitLeg) || {}).mode || '?';
                        if (modes.has(m)) continue;
                        modes.add(m);
                        out.push(c);
                        if (out.length >= 2) break;
                    }
                    return out;
                })());
            }
            return accessMemo.get(k);
        }

        // Encadena el acceso en los itinerarios compuestos (marcados con _oStop):
        // lejos (>1,2 km) sustituye la caminata; a media distancia (600 m–1,2 km)
        // añade la variante con transporte y deja también la de a pie
        async function chainAccess(origin, its) {
            // en paralelo: cada itinerario pide su acceso al planner y encadenarlos
            // de uno en uno se iba a quince segundos desde Barcelona
            const grupos = await Promise.all(its.map(async it => {
                const o = it._oStop;
                delete it._oStop;
                if (!o || o.dist <= 600) return [it];
                const tIdx = it.legs.findIndex(l => l.transitLeg);
                let accs = [];
                try { accs = (await bestAccessTo(origin, o, o.code != null ? o.code : (o.i != null ? o.i : o.name))) || []; } catch {}
                const ups = accs
                    .filter(acc => acc.endTime + 60000 <= it.legs[tIdx].startTime)
                    .map(acc => {
                        const accLegs = acc.legs.map(l => (!l.transitLeg && l.to.name === 'Destination') ? { ...l, to: { name: o.name } } : l);
                        return {
                            startTime: acc.startTime, endTime: it.endTime,
                            duration: (it.endTime - acc.startTime) / 1000,
                            legs: [...accLegs, ...it.legs.slice(tIdx)],
                            _dStop: it._dStop   // la salida al destino se encadena después
                        };
                    });
                // sin transporte hasta la parada y a más de 2,5 km, no hay ruta:
                // nadie se va andando media hora a coger el bus
                if (!ups.length) return o.dist > 2500 ? [] : [it];
                if (o.dist > 2500) return ups;
                return [it, ...ups];
            }));
            const out = grupos.flat();
            out.sort((a, b) => a.endTime - b.endTime);
            return out;
        }

        // El último kilómetro también es transporte: si al bajar del tren quedan
        // más de 600 m hasta el destino, se mira qué bus o metro te acerca desde
        // la propia estación, a la hora a la que llegas (no a la de ahora).
        const egressMemo = new Map();
        function bestEgressFrom(st, dest, whenMs) {
            const k = `${st.lat.toFixed(3)},${st.lon.toFixed(3)}|${dest.lat.toFixed(3)},${dest.lon.toFixed(3)}|${Math.floor(whenMs / 300000)}`;
            if (!egressMemo.has(k)) {
                egressMemo.set(k, (async () => {
                    const d = new Date(whenMs), p2 = n => String(n).padStart(2, '0');
                    const url = `${RELAY}/tmb/v1/planner/plan` +
                        `?fromPlace=${st.lat},${st.lon}&toPlace=${dest.lat},${dest.lon}` +
                        `&mode=TRANSIT,WALK&numItineraries=3&locale=es&showIntermediateStops=true` +
                        `&date=${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${d.getFullYear()}&time=${p2(d.getHours())}:${p2(d.getMinutes())}`;
                    const res = await fetch(url, { cache: 'no-store' });
                    const data = res.ok ? await res.json() : null;
                    return (((data || {}).plan || {}).itineraries || [])
                        .filter(x => x.legs.some(l => l.transitLeg) && x.startTime >= whenMs - 60000);
                })().catch(() => []));
            }
            return egressMemo.get(k);
        }

        // El planner es flojo en trayectos cortos: de Passeig de Gràcia a Diagonal
        // 335 propone 750 m a pie e ignora los buses y el metro. Aquí se componen
        // esos saltos de una sola línea de TMB, sin preguntar a nadie: los
        // recorridos de cada línea y sentido, con los minutos entre paradas, salen
        // del GTFS de TMB (tmb-sched/lines.json), y la hora de paso, del horario de
        // cada parada. La parada buena no siempre es la de la puerta: al salir de
        // Passeig de Gràcia, el 47 y el 39 paran en Roger de Llúria, a 300 m.
        // Antes el tiempo de viaje se sacaba emparejando salidas y llegadas, y en
        // viajes largos casaba con el bus anterior: el 24 a Park Güell "tardaba"
        // 19 min cuando son 40.
        // Si el paso es inminente manda el tiempo real (iBus / iMetro): el horario
        // dice cuándo debería pasar; ellos, cuándo pasa. Solo ven la próxima media
        // hora, así que para más adelante queda el horario oficial.
        async function pasoEnVivo(parada, linea, head, desdeMs) {
            if (desdeMs - Date.now() > 25 * 60000) return null;
            const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
            const ahora = Date.now();
            let pasos = [];
            if (parada.code.startsWith('m')) {
                const r = await fetch(`${RELAY}/tmb/v1/imetro/estacions/${parada.code.slice(1)}`);
                const vias = r.ok ? await r.json() : [];
                // en el metro los dos sentidos comparten estación: se elige por destino
                (Array.isArray(vias) ? vias : []).forEach(v => (v.propers_trens || []).forEach(tr => {
                    if (tr.nom_linia === linea && (!head || norm(tr.desti_trajecte) === norm(head)))
                        pasos.push(ahora + tr.temps_restant * 1000);
                }));
            } else {
                pasos = (await liveBusArrivals({ code: parada.code }))
                    .filter(b => String(b.line) === linea).map(b => b.arriveAt);
            }
            const validos = pasos.filter(x => x >= desdeMs - 30000);
            return validos.length ? Math.min(...validos) : null;
        }

        // El primer paso de una línea por una parada desde una hora, según el
        // horario de TMB. Distingue "no tengo su horario" de "ya no pasa".
        async function tmbPasoDesde(parada, linea, desdeMs, cabecera) {
            let data = await tmbShard(parada.shard);
            if (data && !(data.stops || {})[parada.code] && data.v && data.v !== tmbStopsVer) {
                // la lista de paradas era de otra compilación: la parada está en otro fichero
                const row = (await ensureTmbStops(true)).find(x => String(x[0]) === parada.code);
                if (row) data = await tmbShard(row[4]);
            }
            const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
            // en el metro, los dos sentidos comparten estación: se elige por destino
            const grupos = ((data && data.stops && data.stops[parada.code]) || [])
                .filter(g => (data.lines[g[0]] || [])[0] === linea && (!cabecera || norm(data.heads[g[1]]) === norm(cabecera)));
            if (!grupos.length) return { sinHorario: true };
            const key = dt => dt.getFullYear() + String(dt.getMonth() + 1).padStart(2, '0') + String(dt.getDate()).padStart(2, '0');
            const hoy = new Date(desdeMs); hoy.setHours(0, 0, 0, 0);
            const ayer = new Date(hoy.getTime() - 864e5);   // su madrugada es 24:xx
            let mejor = null;
            for (const dia of [hoy, ayer]) {
                const activos = new Set(data.dates[key(dia)] || []);
                for (const [li, hi, svc, mins] of grupos) {
                    if (!activos.has(svc)) continue;
                    const m = mins.find(x => dia.getTime() + x * 60000 >= desdeMs);   // van en orden
                    if (m == null) continue;
                    const t = dia.getTime() + m * 60000;
                    if (!mejor || t < mejor.t) mejor = { t, color: data.lines[li][2], texto: data.lines[li][3], head: data.heads[hi] };
                }
            }
            return mejor || { t: null };
        }

        async function saltosTmb(from, to, whenMs) {
            const recta = getDistance(from.lat, from.lon, to.lat, to.lon);
            if (recta > 3500 || recta < 350) return [];
            try {
                const [todas, lineas] = await Promise.all([ensureTmbStops(), ensureTmbLines()]);
                if (!lineas || !lineas.r) return [];
                const cerca = (pt, max) => todas
                    .filter(x => Math.abs(x[2] - pt.lat) < .006 && Math.abs(x[3] - pt.lon) < .008)
                    .map(x => ({ code: String(x[0]), name: x[1], lat: x[2], lon: x[3], shard: x[4],
                                 dist: getDistance(pt.lat, pt.lon, x[2], x[3]), pie: metrosAPie(pt.lat, pt.lon, x[2], x[3]) }))
                    .filter(s => s.dist <= max);
                const oMap = new Map(cerca(from, 450).map(s => [s.code, s]));
                const dMap = new Map(cerca(to, 400).map(s => [s.code, s]));
                if (!oMap.size || !dMap.size) return [];
                // de cada línea, la pareja subida → bajada (en el sentido de la
                // marcha) que menos cuesta: un minuto a pie pesa como dos sentado
                const porLinea = new Map();
                for (const [linea, head, pat, tiempos] of lineas.r) {
                    let mejor = null;
                    for (let i = 0; i < pat.length - 1; i++) {
                        const o = oMap.get(pat[i]);
                        if (!o || paradaAnulada(o.code, linea)) continue;   // hoy no para ahí
                        let min = 0;
                        for (let j = i + 1; j < pat.length; j++) {
                            min += tiempos[j - 1] || 1;
                            const dS = dMap.get(pat[j]);
                            if (!dS || paradaAnulada(dS.code, linea)) continue;
                            const coste = (o.pie + dS.pie) / 75 * 2 + min;
                            if (!mejor || coste < mejor.coste) mejor = { o, dS, i, j, min, coste, head, pat };
                        }
                    }
                    if (!mejor) continue;
                    const ya = porLinea.get(linea);
                    if (!ya || mejor.coste < ya.coste) porLinea.set(linea, mejor);
                }
                const porCodigo = new Map(todas.map(x => [String(x[0]), x]));
                const colores = lineas.c || {};
                const opciones = await Promise.all([...porLinea].map(async ([linea, m]) => {
                    const esMetro = m.o.code.startsWith('m');
                    const andarO = (m.o.pie / pasoMs()) * 1000, andarD = (m.dS.pie / pasoMs()) * 1000;
                    const enParada = whenMs + andarO;
                    const [paso, vivo] = await Promise.all([
                        tmbPasoDesde(m.o, linea, enParada, m.head).catch(() => ({ sinHorario: true })),
                        pasoEnVivo(m.o, linea, m.head, enParada).catch(() => null)
                    ]);
                    const tope = (esMetro ? 30 : 40) * 60000;
                    const subir = vivo != null ? vivo : (paso.t != null && paso.t - enParada <= tope ? paso.t : null);
                    // ni tiempo real ni horario que diga cuándo pasa: no se inventa una espera
                    if (subir == null) return null;
                    const bajar = subir + Math.max(1, m.min) * 60000;   // minutos del recorrido según el GTFS
                    const paradas = m.pat.slice(m.i, m.j + 1).map(c => porCodigo.get(c)).filter(Boolean)
                        .map(x => ({ name: x[1], lat: x[2], lon: x[3] }));
                    const [color, texto] = colores[linea] || [paso.color || (esMetro ? metroColor(linea).replace('#', '') : 'DA291C'), 'FFFFFF'];
                    const legs = [];
                    if (m.o.pie > 80) legs.push({
                        transitLeg: false, mode: 'WALK', duration: andarO / 1000, distance: m.o.pie,
                        from: { name: from.name || 'Origen' }, to: { name: m.o.name },
                        startTime: whenMs, endTime: enParada,
                        _pts: [[from.lat, from.lon], [m.o.lat, m.o.lon]]
                    });
                    legs.push({
                        transitLeg: true, mode: esMetro ? 'SUBWAY' : 'BUS', routeShortName: linea,
                        routeColor: color, routeTextColor: texto, headsign: m.head, agencyName: 'TMB',
                        from: { name: m.o.name, lat: m.o.lat, lon: m.o.lon, ...(esMetro ? { stopId: 'metro:' + m.o.code.slice(1) } : { stopCode: m.o.code }) },
                        to: { name: m.dS.name, lat: m.dS.lat, lon: m.dS.lon,
                              ...(esMetro ? { stopId: 'metro:' + m.dS.code.slice(1), stopCode: m.dS.code.slice(1) } : { stopCode: m.dS.code }) },
                        startTime: subir, endTime: bajar, duration: (bajar - subir) / 1000,
                        intermediateStops: null, _stops: paradas, _vivo: vivo != null,
                        _pts: paradas.map(x => [x.lat, x.lon])
                    });
                    if (m.dS.pie > 80) legs.push({
                        transitLeg: false, mode: 'WALK', duration: andarD / 1000, distance: m.dS.pie,
                        from: { name: m.dS.name }, to: { name: 'Destination' },
                        startTime: bajar, endTime: bajar + andarD,
                        _pts: [[m.dS.lat, m.dS.lon], [to.lat, to.lon]]
                    });
                    return {
                        startTime: legs[0].startTime, endTime: legs[legs.length - 1].endTime,
                        duration: (legs[legs.length - 1].endTime - legs[0].startTime) / 1000, legs
                    };
                }));
                return opciones.filter(Boolean).sort((a, b) => a.endTime - b.endTime).slice(0, 5);
            } catch { return []; }
        }

        // Si el tramo que te acerca es la misma línea en la que ya ibas (el
        // planner te baja del L5 en Diagonal y el salto propone el L5 hasta
        // Verdaguer), no te bajas: es seguir en el mismo tren hasta la otra parada
        function sigueEnLinea(prev, cola) {
            const iT = cola.findIndex(l => l.transitLeg);
            if (iT < 0) return null;
            const sig = cola[iT];
            const andaEntre = cola.slice(0, iT).reduce((m, l) => m + (l.distance || 0), 0);
            if (sig.routeShortName !== prev.routeShortName || sig.mode !== prev.mode || andaEntre > 150) return null;
            const paradas = l => l._stops && l._stops.length > 1 ? l._stops
                : [l.from, ...(l.intermediateStops || []), l.to].filter(x => x && x.lat != null).map(x => ({ name: x.name, lat: x.lat, lon: x.lon }));
            const a = paradas(prev), b = paradas(sig);
            const todas = a.length && b.length ? [...a, ...b.slice(1)] : null;
            const trazo = prev._pts || (prev.legGeometry && prev.legGeometry.points ? decodePolyline(prev.legGeometry.points) : null);
            return [{
                ...prev, to: sig.to, endTime: sig.endTime, duration: (sig.endTime - prev.startTime) / 1000,
                intermediateStops: null, legGeometry: undefined, _stops: todas, _est: prev._est || sig._est,
                _pts: trazo && sig._pts ? [...trazo, ...sig._pts] : (todas ? todas.map(x => [x.lat, x.lon]) : prev._pts)
            }, ...cola.slice(iT + 1)];
        }

        const tiradaMaxMetros = it => it.legs.filter(l => !l.transitLeg).reduce((m, l) => Math.max(m, l.distance || 0), 0);

        async function chainEgress(dest, its, { rapido = false } = {}) {
            const grupos = await Promise.all(its.map(async it => {
                const d = it._dStop;
                delete it._dStop;
                it._egreso = true;
                const lastTransit = it.legs.map(l => l.transitLeg).lastIndexOf(true);
                // 450 m ya son 6 minutos andando con maletas: a partir de ahí se mira
                // si hay algo que te acerque
                if (!d || d.dist <= 450 || lastTransit < 0) return [it];
                const llegada = it.legs[lastTransit].endTime;
                const directos = await saltosTmb({ ...d, name: d.name }, dest, llegada).catch(() => []);
                const aPieMetros = it.legs.slice(lastTransit + 1).reduce((m, l) => m + (l.distance || 0), 0);
                // En Barcelona hay bus o metro para casi todo: acabar con 750 m a
                // pie teniendo un bus que te deja a 200 m no es una ruta que
                // ofrecer, y a quien le cuesta andar no le sirve. Vale lo que corta
                // de verdad la caminata (250 m menos en total, o la tirada más
                // larga en poco más de la mitad y un 15 % menos en total: un bus de
                // una parada con 680 m a pie no arregla nada) aunque se llegue más tarde.
                const pesoPie = x => x.endTime + journeyWalkDist(x) * 1000;
                const vale = sal => (journeyWalkDist(sal) <= aPieMetros - 250 ||
                        (tiradaMaxMetros(sal) <= aPieMetros * 0.6 && journeyWalkDist(sal) <= aPieMetros * 0.85)) &&
                    !caminataLarga(sal);
                let candidatos = [...directos];
                // El planner tarda de 3 a 7 s por pregunta (desde las estaciones de
                // FGC de Park Güell, siete): solo se le pregunta si los saltos
                // directos no resuelven una caminata larga, y con tope
                if (!rapido && d.dist > 1200 && !candidatos.some(vale)) {
                    const tope = new Promise(r => setTimeout(() => r([]), 2500));
                    candidatos = [...candidatos, ...await Promise.race([bestEgressFrom(d, dest, llegada).catch(() => []), tope])];
                }
                const mejores = candidatos
                    .filter(vale)
                    .sort((a, b) => pesoPie(a) - pesoPie(b))
                    .slice(0, 2)
                    .map(sal => {
                        const salLegs = sal.legs.map(l => (!l.transitLeg && l.from.name === 'Origin')
                            ? { ...l, from: { name: d.name } } : l);
                        const sigue = sigueEnLinea(it.legs[lastTransit], salLegs);
                        return {
                            startTime: it.startTime, endTime: sal.endTime,
                            duration: (sal.endTime - it.startTime) / 1000,
                            legs: sigue ? [...it.legs.slice(0, lastTransit), ...sigue]
                                        : [...it.legs.slice(0, lastTransit + 1), ...salLegs],
                            _egreso: true
                        };
                    });
                // La alternativa original puede evitar una espera larga.
                return [...mejores, it];
            }));
            const out = grupos.flat();
            out.sort((a, b) => a.endTime - b.endTime);
            return out;
        }

        // --- BÚSQUEDA POR LA RED ENTERA (bus + tren, con transbordos) ---
        // Los compositores de antes solo saben de un vehículo: te llevan del
        // origen al destino si hay una línea que pase por los dos. Fuera del área
        // metropolitana casi nunca la hay: del pueblo se sale en bus hasta la
        // estación, luego tren, y al llegar otro bus. Eso es lo que busca esto,
        // encima de los horarios que ya llevamos dentro (todo el bus de Catalunya
        // y todo el tren, Rodalies incluida). Es un RAPTOR pequeño: por rondas,
        // cada ronda es un vehículo más.
        let redCache = null, redReq = null;
        function ensureRed() {
            if (redCache) return Promise.resolve(redCache);
            redReq = redReq || (async () => {
                const ds = [];
                for (const carga of [ensureCatBus, ensureRenfeMD, ensureFgcSched]) {
                    // si una red no carga, la búsqueda sigue con las otras, pero que
                    // se vea: perder el bus interurbano entero sin un solo mensaje
                    // costó un «tren y 6,5 km a pie» hasta que alguien lo contó
                    const d = await carga().catch(e => { console.warn('[rutas] sin', carga.name, '→', e && e.message); return null; });
                    if (d) ds.push(d);
                }
                if (!ds.length) throw new Error('sin horarios');
                // una sola numeración de paradas para las dos redes
                const lat = [], lon = [], dsOf = [], locOf = [], base = [];
                ds.forEach((d, di) => {
                    base[di] = lat.length;
                    d.stops.forEach((s, i) => { lat.push(s[2]); lon.push(s[3]); dsOf.push(di); locOf.push(i); });
                });
                // rejilla de ~1 km para encontrar transbordos a pie sin comparar
                // diez mil paradas con diez mil paradas
                const grid = new Map();
                for (let g = 0; g < lat.length; g++) {
                    const k = Math.round(lat[g] / 0.01) + ':' + Math.round(lon[g] / 0.01);
                    let v = grid.get(k); if (!v) grid.set(k, v = []);
                    v.push(g);
                }
                redCache = { ds, base, lat, lon, dsOf, locOf, grid, n: lat.length };
                return redCache;
            })().catch(e => { redReq = null; throw e; });
            return redReq;
        }

        const A_PIE_MIN = m => m / (pasoMs() * 60);   // a tu paso, medido con el GPS
        const ENLACE_MIN = 2;                   // margen para subir al siguiente

        async function redJourneys(origin, dest, whenMs, opts = {}) {
            let red;
            try { red = await ensureRed(); } catch { return []; }
            // Cuatro vehículos: del pueblo al apeadero, tren, enlace y bus final.
            // Con tres se quedaba a las puertas de Argentona.
            const rondas = opts.rondas || 4;
            const radio = opts.radio || 1500;   // metros hasta la primera parada (max 20 min a pie)
            const desde = whenMs || Date.now();

            // día de servicio: de madrugada circula todavía el día anterior, con
            // horas 24-31, así que se cuenta en minutos desde su medianoche
            const ahora = new Date(desde);
            let minAhora = ahora.getHours() * 60 + ahora.getMinutes();
            let diaSvc = new Date(ahora);
            if (ahora.getHours() < 4) { diaSvc = new Date(ahora.getTime() - 864e5); minAhora += 1440; }
            const clave = diaSvc.getFullYear() + String(diaSvc.getMonth() + 1).padStart(2, '0') + String(diaSvc.getDate()).padStart(2, '0');
            const activos = red.ds.map(d => new Set(d.dates[clave] || []));
            const dia0 = new Date(diaSvc); dia0.setHours(0, 0, 0, 0);
            const T0 = dia0.getTime();

            // Solo se miran las paradas que están de camino: sin esto, un viaje de
            // veinte kilómetros acabaría explorando toda Catalunya.
            const dOD = getDistance(origin.lat, origin.lon, dest.lat, dest.lon);
            const margen = Math.max(100000, dOD * 2.5);
            const deCamino = g => getDistance(origin.lat, origin.lon, red.lat[g], red.lon[g]) +
                                  getDistance(red.lat[g], red.lon[g], dest.lat, dest.lon) <= dOD + margen;

            const INF = 1e9;
            const label = new Float64Array(red.n).fill(INF);
            const padre = new Array(red.n).fill(null);

            const cercanas = (pt, max) => {
                const out = [];
                for (let g = 0; g < red.n; g++) {
                    const dd = getDistance(pt.lat, pt.lon, red.lat[g], red.lon[g]);
                    if (dd <= max) {
                        const mPie = metrosAPie(pt.lat, pt.lon, red.lat[g], red.lon[g]);
                        if (mPie <= max * 1.3) out.push({ g, dd: mPie });
                    }
                }
                return out.sort((a, b) => a.dd - b.dd).slice(0, 60);
            };

            const salida = cercanas(origin, radio);
            const llegada = cercanas(dest, 500).filter(x => x.dd <= 600); // max 500m real a pie hasta destino
            if (!salida.length || !llegada.length) return [];
            const destinos = new Map(llegada.map(x => [x.g, x.dd]));

            let marcadas = new Set();
            salida.forEach(({ g, dd }) => {
                label[g] = minAhora + A_PIE_MIN(dd);
                padre[g] = { tipo: 'pie', desde: null, metros: dd };
                marcadas.add(g);
            });

            const vecinas = g => {
                const cy = Math.round(red.lat[g] / 0.01), cx = Math.round(red.lon[g] / 0.01);
                const out = [];
                for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
                    const v = red.grid.get((cy + a) + ':' + (cx + b));
                    if (v) for (const h of v) if (h !== g) {
                        const dd = getDistance(red.lat[g], red.lon[g], red.lat[h], red.lon[h]);
                        if (dd <= 1500) {
                            const mPie = metrosAPie(red.lat[g], red.lon[g], red.lat[h], red.lon[h]);
                            if (mPie <= 1800) out.push({ h, dd: mPie });
                        }
                    }
                }
                return out;
            };

            for (let r = 0; r < rondas && marcadas.size; r++) {
                // De cada patrón interesa una sola subida: aquella en la que se
                // pueda coger antes. Primero se eligen, después se recorren.
                const porPatron = new Map();
                for (const g of marcadas) {
                    const di = red.dsOf[g], d = red.ds[di], loc = red.locOf[g];
                    const at = d._at.get(loc);
                    if (!at) continue;
                    const listo = label[g] + (padre[g] && padre[g].tipo === 'viaje' ? ENLACE_MIN : 0);
                    for (let n = 0; n < at.length; n += 2) {
                        const pi = at[n], k = at[n + 1], p = d.pats[pi], cum = d._cum[pi], sal = p[4];
                        let mejor = INF, svcMejor = -1, t0Mejor = 0, indiceSalida = -1;
                        for (let e = 0; e < sal.length; e += 2) {
                            if (!activos[di].has(sal[e])) continue;
                            const dep = sal[e + 1] + cum[k];
                            if (dep >= listo && dep < mejor) { mejor = dep; svcMejor = sal[e]; indiceSalida = e; t0Mejor = sal[e + 1]; }
                        }
                        if (svcMejor < 0) continue;
                        const clave2 = di + ':' + pi;
                        const ya = porPatron.get(clave2);
                        if (!ya || mejor < ya.dep) porPatron.set(clave2, { di, pi, k, dep: mejor, t0: t0Mejor, indiceSalida, desde: g });
                    }
                }

                const mejoradas = new Set();
                for (const { di, pi, k, dep, t0, indiceSalida, desde: g0 } of porPatron.values()) {
                    const d = red.ds[di], p = d.pats[pi], cum = d._cum[pi], paradas = p[2];
                    for (let j = k + 1; j < paradas.length; j++) {
                        const gj = red.base[di] + paradas[j];
                        const llega = t0 + cum[j];
                        if (llega >= label[gj]) continue;
                        if (!destinos.has(gj) && !deCamino(gj)) continue;
                        label[gj] = llega;
                        padre[gj] = { tipo: 'viaje', di, pi, k, j, dep, llega, indiceSalida, desde: g0 };
                        mejoradas.add(gj);
                    }
                }

                // transbordo a pie entre paradas próximas (andén de enfrente,
                // estación de tren al lado de la parada de bus…)
                const conPie = new Set(mejoradas);
                for (const g of mejoradas) {
                    for (const { h, dd } of vecinas(g)) {
                        const t = label[g] + A_PIE_MIN(dd) + 1;
                        if (t < label[h] && (destinos.has(h) || deCamino(h))) {
                            label[h] = t;
                            padre[h] = { tipo: 'pie', desde: g, metros: dd };
                            conPie.add(h);
                        }
                    }
                }
                // el frente crece rápido; se sigue por las mil doscientas paradas
                // a las que se llega antes, que es por donde va a salir la ruta
                marcadas = new Set([...conPie]
                    .filter(g => label[g] <= minAhora + 420)
                    .sort((a, b) => label[a] - label[b])
                    .slice(0, 1200));
            }

            // extraer múltiples destinos (alternativas reales)
            const candidatos = [];
            for (const [g, dd] of destinos) {
                if (label[g] >= INF) continue;
                candidatos.push({ g, fin: label[g] + A_PIE_MIN(dd), dd });
            }
            if (!candidatos.length) return [];
            
            candidatos.sort((a, b) => a.fin - b.fin);
            const mejorFinTotal = candidatos[0].fin;
            
            const viajesSalida = [];
            const lineasVistas = new Set();
            
            for (const { g: mejorG, fin: mejorFin, dd: restan } of candidatos) {
                if (mejorFin > mejorFinTotal + 120) continue; // max 2h extra
                if (viajesSalida.length >= 4) break;
                
                const pasos = [];
                let g = mejorG, guarda = 0;
                while (g != null && padre[g] && guarda++ < 40) {
                    pasos.unshift({ g, p: padre[g] });
                    g = padre[g].desde;
                }
                if (!pasos.some(x => x.p.tipo === 'viaje')) continue;
                
                const ultimoViaje = pasos.slice().reverse().find(x => x.p.tipo === 'viaje');
                const sigla = ultimoViaje ? (ultimoViaje.p.di + '-' + ultimoViaje.p.pi) : 'x';
                if (lineasVistas.has(sigla)) continue; // diversificar alternativas
                lineasVistas.add(sigla);
                
                const legs = [];
                const enMs = min => T0 + Math.round(min) * 60000;
                const nombre = gi => red.ds[red.dsOf[gi]].stops[red.locOf[gi]][1];
                
                pasos.forEach((paso) => {
                    const { g: gi, p } = paso;
                    if (p.tipo === 'pie') {
                        if (!p.metros || p.metros < 80) return;
                        const fin = label[gi];
                        legs.push({
                            transitLeg: false, mode: 'WALK', duration: A_PIE_MIN(p.metros) * 60, distance: p.metros,
                            from: { name: p.desde == null ? 'Origen' : nombre(p.desde) }, to: { name: nombre(gi) },
                            startTime: enMs(fin - A_PIE_MIN(p.metros)), endTime: enMs(fin),
                            _pts: [p.desde == null ? [origin.lat, origin.lon] : [red.lat[p.desde], red.lon[p.desde]],
                                   [red.lat[gi], red.lon[gi]]]
                        });
                        return;
                    }
                    const d = red.ds[p.di], pat = d.pats[p.pi], linea = d.lines[pat[0]];
                    const esTren = linea[3] === 'T';
                    const cum = d._cum[p.pi];
                    const tramo = pat[2].slice(p.k, p.j + 1).map((si, n) => {
                        const s = d.stops[si];
                        return { name: s[1], lat: s[2], lon: s[3], arrival: enMs(p.dep + cum[p.k + n] - cum[p.k]) };
                    });
                    legs.push({
                        transitLeg: true, mode: esTren ? 'RAIL' : 'BUS',
                        ...datosExpedicion(d, p.pi, p.k, p.indiceSalida, activos[p.di]),
                        routeColor: esTren ? 'EC0000' : '7b3fa0',
                        headsign: d.heads[pat[1]], agencyName: linea[2] || '',
                        from: { name: tramo[0].name }, to: { name: tramo[tramo.length - 1].name },
                        startTime: enMs(p.dep), endTime: enMs(p.llega), duration: (p.llega - p.dep) * 60,
                        intermediateStops: null, _stops: tramo,
                        _pts: tramo.map(x => [x.lat, x.lon])
                    });
                });
                
                if (restan > 80) legs.push({
                    transitLeg: false, mode: 'WALK', duration: A_PIE_MIN(restan) * 60, distance: restan,
                    from: { name: nombre(mejorG) }, to: { name: 'Destination' },
                    startTime: enMs(label[mejorG]), endTime: enMs(mejorFin),
                    _pts: [[red.lat[mejorG], red.lon[mejorG]], [dest.lat, dest.lon]]
                });
                
                if (legs.length) {
                    const juntos = fusionaCaminatas(legs);
                    viajesSalida.push({
                        startTime: juntos[0].startTime, endTime: juntos[juntos.length - 1].endTime,
                        duration: (juntos[juntos.length - 1].endTime - juntos[0].startTime) / 1000,
                        legs: juntos, _red: true
                    });
                }
            }
            return viajesSalida;
            // la siguiente opción: la misma búsqueda un minuto después de subirse
            // a lo primero, que es como se pregunta "¿y si pierdo este?"
            const primer = juntos.find(l => l.transitLeg);
            const otra = primer
                ? await redJourneys(origin, dest, primer.startTime + 60000, { ...opts, unaSola: true }).catch(() => [])
                : [];
            const firma = x => x.legs.filter(l => l.transitLeg).map(l => l.routeShortName + '@' + l.startTime).join('>');
            return otra.length && firma(otra[0]) !== firma(viaje) ? [viaje, otra[0]] : [viaje];
        }

        // --- RELEVOS: viajes que ninguna red cubre de punta a punta ---
        // De Altafulla a Esparreguera no hay nada directo: Renfe no llega al
        // destino, FGC no llega al origen y la Hispano no pasa por Altafulla.
        // Pero Renfe te deja en Martorell y desde ahí FGC o la Hispano te llevan.
        // Aquí se compone ese relevo: origen → intercambiador → destino.
        // La zona agrupa los nudos de una misma ciudad: por Barcelona se prueba
        // uno solo (el que caiga mejor), no cuatro búsquedas para lo mismo.
        const RELAY_HUBS = [
            { name: 'Barcelona Sants', zona: 'bcn', lat: 41.3793, lon: 2.1400 },
            { name: 'Barcelona Plaça Espanya', zona: 'bcn', lat: 41.3751, lon: 2.1490 },
            { name: 'Barcelona Plaça Catalunya', zona: 'bcn', lat: 41.3866, lon: 2.1700 },
            // Diagonal-Maria Cristina: de aquí salen los interurbanos de la Hispano
            // hacia Esparreguera, Olesa, Igualada y Manresa
            { name: 'Barcelona Maria Cristina', zona: 'bcn', lat: 41.3877, lon: 2.1258 },
            { name: 'Martorell', zona: 'martorell', lat: 41.4744, lon: 1.9290 },
            { name: 'Sant Vicenç de Calders', zona: 'svc', lat: 41.2103, lon: 1.5548 },
            { name: 'Manresa', zona: 'manresa', lat: 41.7266, lon: 1.8265 },
            { name: 'Granollers', zona: 'granollers', lat: 41.6083, lon: 2.2872 },
            // fuera del área de Barcelona: las capitales donde enlaza el
            // interurbano de la Generalitat con Rodalies
            { name: 'Tarragona', zona: 'tarragona', lat: 41.1189, lon: 1.2489 },
            { name: 'Reus', zona: 'reus', lat: 41.1550, lon: 1.1090 },
            { name: 'Lleida', zona: 'lleida', lat: 41.6200, lon: 0.6330 },
            { name: 'Girona', zona: 'girona', lat: 41.9793, lon: 2.8163 },
            { name: 'Vic', zona: 'vic', lat: 41.9310, lon: 2.2560 },
            { name: 'Tortosa', zona: 'tortosa', lat: 40.8130, lon: 0.5210 },
            { name: 'Figueres', zona: 'figueres', lat: 42.2660, lon: 2.9640 }
        ];

        // Todas las fuentes a la vez entre dos puntos, opcionalmente a partir de
        // una hora (para el segundo tramo de un relevo)
        async function allSources(a, b, whenMs) {
            const jobs = await Promise.allSettled([
                whenMs ? planAt(a, b, whenMs) : planAt(a, b, Date.now()),
                renfeFallbackJourneys(a, b, whenMs),
                fgcJourneys(a, b, whenMs),
                hbusFallbackJourneys(a, b, whenMs),
                renfeSchedJourneys(a, b, whenMs)
            ]);
            const its = jobs.flatMap(j => j.status === 'fulfilled' && j.value ? j.value : [])
                .filter(it => it.legs && it.legs.some(l => l.transitLeg))
                .filter(it => itinCoherente(it, whenMs || Date.now()));
            return its.sort((x, y) => x.endTime - y.endTime);
        }

        // Al empalmar dos rutas quedan dos caminatas seguidas en el
        // intercambiador (llegar a él y salir de él): es una sola.
        function fusionaCaminatas(legs) {
            const out = [];
            for (const l of legs) {
                const prev = out[out.length - 1];
                if (prev && !prev.transitLeg && !l.transitLeg) {
                    out[out.length - 1] = {
                        ...prev, to: l.to,
                        distance: (prev.distance || 0) + (l.distance || 0),
                        duration: (prev.duration || 0) + (l.duration || 0),
                        endTime: l.endTime,
                        _pts: [...(prev._pts || []), ...(l._pts || [])]
                    };
                } else {
                    out.push(l);
                }
            }
            // el final de un tramo era "Destination" y el principio del siguiente
            // "Origen": en medio del viaje eso es mentira, ahí hay una parada
            const generico = n => !n || n === 'Destination' || n === 'Destino' || n === 'Origin' || n === 'Origen';
            return out.map((l, i) => {
                if (l.transitLeg) return l;
                const sig = out[i + 1], ant = out[i - 1];
                let to = l.to, from = l.from;
                if (sig && generico(to && to.name) && sig.from && !generico(sig.from.name)) to = { ...to, name: sig.from.name };
                if (ant && generico(from && from.name) && ant.to && !generico(ant.to.name)) from = { ...from, name: ant.to.name };
                return to === l.to && from === l.from ? l : { ...l, to, from };
            });
        }

        async function relayJourneys(origin, dest) {
            const directo = getDistance(origin.lat, origin.lon, dest.lat, dest.lon);
            if (directo < 8000) return [];      // cerca: si no hay ruta, no es por falta de relevo
            // solo intercambiadores que estén "de camino": nada de rodeos absurdos
            const porZona = new Map();
            RELAY_HUBS
                .map(h => ({
                    h,
                    ida: getDistance(origin.lat, origin.lon, h.lat, h.lon),
                    resto: getDistance(h.lat, h.lon, dest.lat, dest.lon)
                }))
                .map(x => ({ ...x, coste: x.ida + x.resto }))
                // un nudo al lado del origen no es un enlace, es quedarse donde estás:
                // tiene que alejarte de allí y acercarte de verdad al destino
                .filter(x => x.ida >= 3000 && x.resto <= directo * 0.9)
                .filter(x => x.coste <= directo * 1.7 + 15000)
                .sort((a, b) => a.coste - b.coste)
                .forEach(x => { if (!porZona.has(x.h.zona)) porZona.set(x.h.zona, x); });
            // Los dos más baratos, más Barcelona si entra: por geometría siempre es
            // un rodeo y nunca ganaría, pero es donde enlaza absolutamente todo.
            const orden = [...porZona.values()];
            const hubs = orden.slice(0, 2);
            const bcn = orden.find(x => x.h.zona === 'bcn');
            if (bcn && !hubs.includes(bcn)) hubs.push(bcn);
            if (!hubs.length) return [];

            // los intercambiadores, a la vez: encadenar dos búsquedas completas
            // por cada uno se iba a trece segundos
            if (typeof setLoading === 'function') setLoading(t('🔗 Buscando enlaces entre redes…'));
            // el coste no es solo llegar antes: media hora a pie al final pesa
            // (journeyScore va en milisegundos de época, ahí la caminata no se nota)
            const coste = x => x.endTime / 60000 + longestWalkMin(x) * 4;
            // Diez segundos de tope: encadenar tres intercambiadores por una ruta
            // que probablemente no existe puede irse a medio minuto, y el usuario
            // se queda mirando el reloj. Con lo que haya a los diez, basta.
            const limite = new Promise(r => setTimeout(() => r([]), 7000));
            const intentos = await Promise.race([limite, Promise.all(hubs.map(async ({ h }) => {
                const primeros = await allSources(origin, h).catch(() => []);
                // las dos primeras salidas se miran enteras y gana la mejor
                // combinación: quedarse con la primera que enlaza te hace perder
                // el bus bueno por tres minutos
                const combis = await Promise.all(primeros.slice(0, 2).map(async p1 => {
                    // se busca desde +3 min y luego se exige un enlace de 4: pedir
                    // ya desde +6 nos dejaba ciegos al bus que sale justo entonces
                    const segundos = await allSources(h, dest, p1.endTime + 3 * 60000).catch(() => []);
                    const p2 = segundos
                        .filter(x => x.startTime >= p1.endTime + 4 * 60000)
                        .sort((a, b) => coste(a) - coste(b))[0];
                    return p2 ? {
                        startTime: p1.startTime, endTime: p2.endTime,
                        duration: (p2.endTime - p1.startTime) / 1000,
                        legs: fusionaCaminatas([...p1.legs, ...p2.legs]),
                        _relay: h.name
                    } : null;
                }));
                return combis.filter(Boolean).sort((a, b) => coste(a) - coste(b))[0] || null;
            }))]);
            return (intentos || []).filter(Boolean);
        }

        // Rutas en bus interurbano para destinos fuera del área del planner:
        // recorre los patrones del día buscando uno que pase por una parada
        // cercana al origen y después por una cercana al destino. Con el GTFS de
        // toda Catalunya esto cubre Tarragona, Lleida y Girona, no solo la
        // Hispano: Sagalés, Teisa, Plana, Sarfa, Alsina Graells…
        // El mismo motor sirve para el bus interurbano y para los trenes de
        // Renfe que la API de cercanías no cubre: cambian el dataset, los radios
        // (una estación está más lejos que una parada) y cómo se pinta el tramo.
        async function schedJourneys(d, origin, dest, whenMs, opts) {
            const { rOrigen = 4500, nOrigen = 150, rDestino = 2500, nDestino = 40, sinEnlaces = false, pieDestino = 600 } = opts;
            const near = (pt, max, n) => d.stops
                .map((s, i) => ({ i, name: s[1], lat: s[2], lon: s[3], dist: getDistance(pt.lat, pt.lon, s[2], s[3]) }))
                .filter(s => s.dist <= max)
                .sort((a, b) => a.dist - b.dist)
                .slice(0, n)
                .map(s => ({ ...s, pie: metrosAPie(pt.lat, pt.lon, s.lat, s.lon) }));
            // Origen con radio amplio: los interurbanos salen de pocos puntos (Sants,
            // pl. Espanya, Diagonal…) y el acceso lejano se encadena luego con el
            // planner. Y con la lista, generosa: en el centro de Barcelona hay
            // tantas paradas que las 25 primeras no llegaban ni a 1,5 km, así que
            // el bus de Igualada, que sale de la Diagonal, no se veía nunca.
            const oNear = new Map(near(origin, rOrigen, nOrigen).map(s => [s.i, s]));
            const dNear = new Map(near(dest, rDestino, nDestino).filter(s => s.pie <= pieDestino).map(s => [s.i, s]));
            if (!oNear.size || !dNear.size) return [];

            const now = new Date(whenMs || Date.now());
            const nowMin = now.getHours() * 60 + now.getMinutes();
            const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
            const claveDia = dt => dt.getFullYear() + String(dt.getMonth() + 1).padStart(2, '0')
                + String(dt.getDate()).padStart(2, '0');
            // TRES días de servicio, y los tres hacen falta:
            //   · ayer, porque el GTFS escribe la madrugada como horas 24-31 del
            //     día anterior, así que a las 02:00 el bus que pasa es de ayer;
            //   · hoy, lo evidente;
            //   · MAÑANA, que es donde están los nocturnos cuando ya es de noche.
            //     Un N51 que sale a la 01:16 es el día de servicio de mañana con
            //     salida en el minuto 76, y mirando solo el día de hoy nunca
            //     aparecía: a las 23:30 la app decía que no había nada hasta las
            //     06:35, justo la franja en la que el bus nocturno es lo único.
            // `base` son los minutos que hay que sumarle a la salida para ponerla
            // en la misma regla que `nowMin`, que cuenta desde las 00:00 de hoy.
            const DIAS = [-1, 0, 1].map(n => ({
                base: n * 1440,
                activos: new Set(d.dates[claveDia(new Date(dayStart.getTime() + n * 864e5))] || [])
            })).filter(x => x.activos.size);

            const its = [], seen = new Set();
            d.pats.forEach((p, pi) => {
                const paradas = p[2], cum = d._cum[pi], sal = p[4];
                // La pareja subir/bajar no es la primera que encaja, es la que
                // menos te hace andar: en ciudad una línea pasa por veinte
                // paradas dentro del radio y la primera puede estar a media hora.
                let kO = -1, kD = -1, mejor = Infinity, cercaO = -1, distO = Infinity;
                for (let k = 0; k < paradas.length; k++) {
                    const o = oNear.get(paradas[k]);
                    if (o && o.dist < distO) { distO = o.dist; cercaO = k; }
                    const dd = cercaO >= 0 ? dNear.get(paradas[k]) : null;
                    if (dd && distO + dd.dist < mejor) { mejor = distO + dd.dist; kO = cercaO; kD = k; }
                }
                {
                    if (kO < 0 || kD < 0) return;
                    const k = kD;
                    const oStop = oNear.get(paradas[kO]), dStop = dNear.get(paradas[k]);
                    const hStops = paradas.slice(kO, k + 1).map(sj => {
                        const x = d.stops[sj];
                        return { name: x[1], lat: x[2], lon: x[3] };
                    });
                    let puestas = 0;
                    const salidas = [];
                    for (let e = 0; e < sal.length; e += 2) {
                        const svc = sal[e], t0 = sal[e + 1];
                        for (const dia of DIAS) {
                            if (!dia.activos.has(svc)) continue;
                            const oDep = t0 + cum[kO] + dia.base;
                            if (oDep < nowMin || oDep > nowMin + 480) continue;
                            salidas.push([oDep, t0 + dia.base, e, dia.activos]);
                        }
                    }
                    // antes las salidas venían ya ordenadas dentro del día; con
                    // tres días hay que ordenarlas para que las tres primeras
                    // sean de verdad las tres próximas
                    salidas.sort((a, b) => a[0] - b[0]);
                    for (const [oDep, t0, e, activos] of salidas) {
                        if (puestas >= 3) break;
                        const sig = pi + '@' + oDep;
                        if (seen.has(sig)) continue;
                        seen.add(sig);
                        puestas++;
                        const dep = dayStart.getTime() + oDep * 60000;
                        const espera = d.estancias?.[pi]?.[e / 2];
                        const arr = dayStart.getTime() + (t0 + cum[k] - (espera?.[k] || 0)) * 60000;
                        const legs = [];
                        if (oStop.dist > 80) legs.push({
                            transitLeg: false, mode: 'WALK', duration: oStop.pie / pasoMs(), distance: oStop.pie,
                            from: { name: 'Origen' }, to: { name: oStop.name },
                            startTime: dep - (oStop.pie / pasoMs()) * 1000, endTime: dep,
                            _pts: [[origin.lat, origin.lon], [oStop.lat, oStop.lon]]
                        });
                        const linea = d.lines[p[0]], esTren = linea[3] === 'T';
                        legs.push({
                            transitLeg: true, mode: esTren ? 'RAIL' : 'BUS',
                            ...datosExpedicion(d, pi, kO, e, activos),
                            routeColor: esTren ? 'EC0000' : '7b3fa0',
                            headsign: d.heads[p[1]], agencyName: linea[2] || 'Bus interurbà',
                            from: { name: oStop.name, codigo: String(d.stops[paradas[kO]][0]) },
                            to: { name: dStop.name, codigo: String(d.stops[paradas[k]][0]) },
                            startTime: dep, endTime: arr, duration: (arr - dep) / 1000,
                            // hora de paso por cada parada de esta expedición (para la
                            // «Alternativa»: a qué hora estarás en Sants, sin adivinar)
                            intermediateStops: null,
                            _stops: hStops.map((x, n) => ({ ...x, arrival: dayStart.getTime() + (t0 + cum[kO + n] - (n && espera?.[kO + n] || 0)) * 60000 })),
                            _pts: hStops.length > 1 ? hStops.map(x => [x.lat, x.lon]) : [[oStop.lat, oStop.lon], [dStop.lat, dStop.lon]]
                        });
                        if (dStop.dist > 80) legs.push({
                            transitLeg: false, mode: 'WALK', duration: dStop.pie / pasoMs(), distance: dStop.pie,
                            from: { name: dStop.name }, to: { name: 'Destination' },
                            startTime: arr, endTime: arr + (dStop.pie / pasoMs()) * 1000,
                            _pts: [[dStop.lat, dStop.lon], [dest.lat, dest.lon]]
                        });
                        its.push({
                            startTime: legs[0].startTime, endTime: legs[legs.length - 1].endTime,
                            duration: (legs[legs.length - 1].endTime - legs[0].startTime) / 1000, legs,
                            _oStop: oStop, _dStop: dStop
                        });
                    }
                }
            });
            // por hora de llegada a secas, "andar media hora" siempre gana a
            // "andar dos minutos y esperar el bus": cada minuto a pie pesa cuatro
            const coste = x => x.endTime / 60000 + longestWalkMin(x) * 4;
            its.sort((a, b) => coste(a) - coste(b));
            // parada de subida lejana: ofrece también llegar en metro/bus
            // sondeando a qué hora vuelve a haber servicio no hace falta pedirle
            // al planner cómo llegar a la parada: eso son cuatro peticiones de red
            // por cada hora que se prueba
            // el mismo tren viene en varios horarios: uno solo antes de elegir
            const unicas = unaPorVehiculo(its).sort((a, b) => coste(a) - coste(b));
            if (sinEnlaces) return unicas.slice(0, 4);
            const salida = await chainEgress(dest, await chainAccess(origin, unicas.slice(0, 6)));
            return unaPorVehiculo(salida).sort((a, b) => coste(a) - coste(b)).slice(0, 4);
        }

        async function hbusFallbackJourneys(origin, dest, whenMs, opts) {
            let d;
            try { d = await ensureCatBus(); } catch { return []; }
            return schedJourneys(d, origin, dest, whenMs, opts || {});
        }

        // Regionales, Media Distancia, Avant y AVE dentro de Catalunya: cuarenta
        // trenes al día entre Lleida y Barcelona que la API de cercanías no
        // devuelve, y por los que la app decía que no había transporte.
        async function renfeSchedJourneys(origin, dest, whenMs, opts) {
            let d;
            try { d = await ensureRenfeMD(); } catch { return []; }
            // las estaciones están mucho más separadas que las paradas de bus
            return schedJourneys(d, origin, dest, whenMs,
                { rOrigen: 9000, nOrigen: 40, rDestino: 6000, nDestino: 15, pieDestino: 2000, ...(opts || {}) });
        }

        // --- Rutas con FGC: con su horario oficial compilado (fgc-sched.json) ---
        // Antes se emparejaban salidas y llegadas por orden, porque el open data
        // "viajes-de-hoy" no dice a qué viaje pertenece cada hora: salían trenes
        // fantasma (Sant Cugat → Pl. Catalunya en 10 min, cuando son 29) y enlaces
        // imposibles. Ahora cada viaje viene entero del GTFS de FGC.
        function nearestFgc(point, n, maxDist) {
            return FGC_STATIONS
                .map(([code, sname, slat, slon]) => ({ code, name: sname, lat: slat, lon: slon, dist: getDistance(point.lat, point.lon, slat, slon) }))
                .filter(s => s.dist <= maxDist)
                .sort((a, b) => a.dist - b.dist)
                .slice(0, n)
                .map(s => ({ ...s, pie: metrosAPie(point.lat, point.lon, s.lat, s.lon) }));
        }

        async function fgcJourneys(origin, dest, whenMs) {
            let d;
            try { d = await ensureFgcSched(); } catch { return []; }
            // las estaciones están lejos unas de otras: desde el centro se llega a
            // Pl. Espanya en metro para coger la línea de Llobregat-Anoia
            return schedJourneys(d, origin, dest, whenMs, { rOrigen: 9000, nOrigen: 30, rDestino: 3500, nDestino: 12 });
        }

        function legStrip(it) {
            return it.legs.map(l => {
                if (!l.transitLeg) return `<span class="jleg-walk">🚶${Math.max(1, Math.round(l.duration / 60))}'</span>`;
                const color = l.routeColor ? '#' + l.routeColor : (l.mode === 'BUS' ? '#da291c' : '#008e78');
                return `<span class="jleg-badge" style="background:${color}">${esc(lineaVisibleTramo(l))}</span>`;
            }).join('<span class="jleg-sep">›</span>');
        }

        // La forma del viaje, a escala: cada tramo ocupa lo que dura. Así se ve de
        // un vistazo si son 5 minutos de bus y 40 andando, y —lo que la tira de
        // iconos escondía— cuánto rato te pasas esperando en la parada.
        function journeyRibbon(it) {
            const ini = it.startTime, fin = it.endTime;
            const total = Math.max(1, fin - ini);
            const trozos = [];
            let cursor = ini;
            // `ms` es lo que ocupa en la barra (con un mínimo para que se vea) y
            // `real` lo que se cuenta en el resumen
            it.legs.forEach(l => {
                if (l.startTime > cursor + 30000) {      // hueco = espera
                    const hueco = l.startTime - cursor;
                    trozos.push({ tipo: 'wait', ms: hueco, real: hueco });
                }
                const span = Math.max(0, (l.endTime || 0) - (l.startTime || 0));
                if (l.transitLeg) {
                    trozos.push({ tipo: 'transit', ms: Math.max(30000, span), real: span, leg: l });
                } else {
                    // Un tramo a pie suele acabar justo cuando sale el transporte,
                    // así que su hueco de reloj incluye la espera. Andar son los
                    // minutos de `duration`; lo que sobra es esperar, no caminar.
                    const anda = Math.min(span, Math.round((l.duration || 0) * 1000)) || span;
                    trozos.push({ tipo: 'walk', ms: Math.max(30000, anda), real: anda, leg: l });
                    if (span - anda > 60000) trozos.push({ tipo: 'wait', ms: span - anda, real: span - anda });
                }
                cursor = Math.max(cursor, l.endTime);
            });

            const html = trozos.map(tr => {
                const pct = (tr.ms / total) * 100;
                const mins = Math.round(tr.ms / 60000);
                if (tr.tipo === 'wait') {
                    return `<div class="rb-seg rb-wait" style="width:${pct}%" title="${esc(t('{m} min esperando', { m: mins }))}">${pct > 9 ? mins + "'" : ''}</div>`;
                }
                if (tr.tipo === 'walk') {
                    return `<div class="rb-seg rb-walk" style="width:${pct}%" title="${esc(t('{m} min a pie', { m: mins }))}">${pct > 11 ? '🚶' + mins + "'" : (pct > 5 ? '🚶' : '')}</div>`;
                }
                const l = tr.leg;
                const color = l.routeColor ? '#' + l.routeColor : (l.mode === 'BUS' ? '#da291c' : '#008e78');
                const nombre = esc(lineaVisibleTramo(l));
                return `<div class="rb-seg" style="width:${pct}%; background:${color}"
                    title="${nombre} · ${esc((l.from && l.from.name) || '')} → ${esc((l.to && l.to.name) || '')}">
                    ${pct > 13 ? `<span class="rb-lbl">${nombre}</span>` : ''}</div>`;
            }).join('');

            const espera = trozos.filter(x => x.tipo === 'wait').reduce((m, x) => m + x.real, 0);
            const aPie = trozos.filter(x => x.tipo === 'walk').reduce((m, x) => m + x.real, 0);
            return `<div class="ribbon">${html}</div>
                <div class="rb-times">
                    <span><b>${fmtTime(ini)}</b></span>
                    <span>${aPie > 60000 ? '🚶 ' + Math.round(aPie / 60000) + "'" : ''}${espera > 90000 ? ' · ⏳ ' + Math.round(espera / 60000) + "'" : ''}</span>
                    <span><b>${fmtTime(fin)}</b></span>
                </div>`;
        }

        function duracionRuta(segundos) {
            const min = Math.round(segundos / 60);
            return min < 60 ? min + ' min' : Math.floor(min / 60) + ' h' + (min % 60 ? ' ' + min % 60 + ' min' : '');
        }

        function renderJourneys(parcial = false) {
            if (document.body.classList.contains('buscando') && !homePickMode &&
                document.getElementById('destPanel').hidden) cierraBuscador();
            ensureAndenes();   // lo vamos a necesitar en cuanto se abra un detalle
            document.getElementById('journeySection').style.display = 'block';
            if (window.Sheet) window.Sheet.reveal();

            document.getElementById('journeyTitle').innerText = journeyDest.name;
            const sub = journeyManana
                ? t('Hoy ya no hay servicio · esto es lo primero de mañana')
                : textoOrigenRuta();
            const casa = getHome();
            const aCasa = casa && Math.abs(casa.lat - journeyDest.lat) < 1e-6 && Math.abs(casa.lon - journeyDest.lon) < 1e-6;
            document.getElementById('journeySub').innerHTML = esc(sub) +
                (origenManual ? ` · <button class="link-btn" onclick="quitaOrigenManual()">${esc(t('Quitar origen'))}</button>` : '') +
                (aCasa ? ` · <button class="link-btn" onclick="pedirCasa()">${esc(t('Cambiar casa'))}</button>` : '');
            // la primera es la mejor, pero no siempre la que llega antes: andar
            // pesa, y la etiqueta tiene que decir la verdad
            const primeraLlegada = Math.min(...journeyItins.map(x => x.endTime));
            const etiquetaMejor = it => it.endTime <= primeraLlegada + 30000 ? t('⚡ Llega antes') : t('Recomendada');
            document.getElementById('journeyResults').innerHTML = comparaRutasHTML() + avisoAndandoHTML() + journeyItins.map((it, i) => `
                <div ${it._ahorroPie ? 'id="walkOption"' : ''} class="jcard ${i === 0 ? 'best' : ''}" style="--i:${i}">
                    <div class="jcard-main" role="button" tabindex="0" aria-expanded="false" aria-controls="journey-detail-${i}"
                         onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}" onclick="toggleJourneyDetail(${i}, this.parentElement)">
                        <div class="jcard-top">
                            <div class="jcard-mins">${duracionRuta(it.duration)}</div>
                            <div class="jcard-times">
                                <span>${t('Inicio')}<strong>${fmtTime(it.startTime)}</strong></span>
                                <span aria-hidden="true">→</span>
                                <span>${t('Llegada')}<strong>${fmtTime(it.endTime)}</strong></span>
                            </div>
                            ${i === 0 ? `<div class="jcard-best-tag">${etiquetaMejor(it)}</div>` : ''}
                            ${it._relay ? `<div class="jcard-via">🔗 ${esc(t('vía {x}', { x: it._relay }))}</div>` : ''}
                            ${it._corte ? `<div class="jcard-corte" title="${esc(it._corte.texto || '')}">⚠️ ${esc(t('hoy hay una parada anulada en esta ruta'))}</div>` : ''}
                        </div>
                        ${(() => {
                            const first = it.legs.find(l => l.transitLeg);
                            if (!first || first.numeroTren) return '';
                            return `<div class="jboard"><strong>${esc(first.routeShortName ? lineaVisibleTramo(first) : first.from.name)} · ${fmtTime(first.startTime)}</strong>
                                <span class="leg-eta" data-leave="${first.startTime}">${leaveText(first.startTime)}</span></div>`;
                        })()}
                        ${it.legs.filter(l => l.numeroTren).map(l => `
                            <div class="jtrain">
                                <span class="jleg-badge" style="background:#be251d">${esc(lineaVisibleTramo(l))}</span>
                                <strong>${esc(t('Tren {n}', { n: l.numeroTren }))}</strong>
                                <time>${fmtTime(l.startTime)}</time>
                                <span class="jtrain-from">${esc(l.from.name)}</span>
                                <span class="leg-eta" data-leave="${l.startTime}">${leaveText(l.startTime)}</span>
                            </div>`).join('')}
                        ${salidaAPieHTML(it)}
                        <div class="jlegs">${legStrip(it)}</div>
                        ${journeyRibbon(it)}
                        <div class="jcard-toggle">
                            <span>${t('Ver pasos')}</span><span>${t('Ocultar pasos')}</span>
                        </div>
                    </div>
                    <div class="jcard-detail" id="journey-detail-${i}"></div>
                </div>`).join('') +
                (parcial ? `<div class="jmas">🔄 ${esc(t('Buscando más opciones…'))}</div>` : '');
        }

        // Los mismos itinerarios que se pueden abrir. No comparar con
        // rutas descartadas, anuladas ni con la caminata opcional.
        function medidasRuta(it, i) {
            const veh = it.legs.filter(l => l.transitLeg);
            const pie = it.legs.filter(l => !l.transitLeg);
            const metros = pie.every(l => Number.isFinite(l.distance) && l.distance >= 0)
                ? Math.round(pie.reduce((s, l) => s + l.distance, 0)) : null;
            const primero = veh[0];
            const acceso = primero ? it.legs.slice(0, it.legs.indexOf(primero)) : [];
            const caminar = acceso.every(l => Number.isFinite(l.duration) && l.duration >= 0)
                ? acceso.reduce((s, l) => s + l.duration * 1000, 0) : null;
            return { i, it, metros, primero, caminar, cambios: Math.max(0, veh.length - 1) };
        }

        function comparaRutasHTML() {
            const opciones = journeyItins.map(medidasRuta)
                .filter(o => o.primero && !o.it._ahorroPie && !o.it._corte && !o.it.caducado && Number.isFinite(o.it.endTime));
            if (opciones.length < 2) return '';
            const filas = [];
            const agrega = (titulo, orden) => {
                const o = [...opciones].sort((a, b) => orden(a, b) || a.it.endTime - b.it.endTime || a.i - b.i)[0];
                if (!filas.some(f => f.o === o)) filas.push({ titulo, o });
            };
            agrega('Llegar antes', (a, b) => a.it.endTime - b.it.endTime);
            if (opciones.every(o => o.metros != null))
                agrega('Andar menos', (a, b) => a.metros - b.metros);
            agrega('Menos cambios', (a, b) => a.cambios - b.cambios);
            if (filas.length < 2) return '';
            if (!filas.some(f => f.o.i === 0) && opciones[0].i === 0)
                filas.unshift({ titulo: 'Recomendada', o: opciones[0] });
            return `<div class="journey-compare" role="group" aria-label="${esc(t('Comparar rutas'))}">
                ${filas.map(({ titulo, o }) => {
                    const tr = o.cambios === 0 ? t('Directo') : o.cambios === 1 ? t('1 transbordo') : t('{n} transbordos', { n: o.cambios });
                    const dist = o.metros == null ? '' : t('{d} m a pie', { d: o.metros }) + ' · ';
                    return `<button type="button" data-choice="${o.i}" aria-controls="journey-detail-${o.i}" aria-pressed="false" onclick="eligeComparada(${o.i})">
                        <span><b>${esc(t(titulo))}</b><small>${esc(dist + tr)}</small></span>
                        <strong>${fmtTime(o.it.endTime)}</strong><span aria-hidden="true">›</span></button>`;
                }).join('')}
            </div>`;
        }

        function eligeComparada(i) {
            const card = document.querySelectorAll('#journeyResults .jcard')[i];
            if (!card || !journeyItins[i]) return;
            const o = medidasRuta(journeyItins[i], i);
            if (o.primero && o.primero.startTime - Date.now() < (o.caminar || 0)) { replanJourney(); return; }
            toggleJourneyDetail(i, card, true);
            card.querySelector('.jcard-main').focus({ preventScroll: true });
            card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
        }

        // Tiempo de marcha hasta el primer embarque, sin confundir los
        // huecos del horario con el tiempo que hay que dedicar a caminar.
        function salidaAPieHTML(it) {
            const { primero, caminar } = medidasRuta(it);
            if (!primero || !Number.isFinite(primero.startTime) || !caminar || it.caducado || it._corte) return '';
            const salida = primero.startTime - caminar - 120000;
            const salir = Math.floor(salida / 60000) * 60000;
            const texto = t('Sal a las {h} para tener 2 min de margen', { h: fmtTime(salir) });
            return `<div class="journey-leave" data-salir="${salir}" data-limite="${primero.startTime - caminar}">${esc(avisoSalida(salir, primero.startTime - caminar, Date.now(), texto))}</div>`;
        }

        function avisoSalida(salir, limite, ahora, texto) {
            if (ahora > limite) return t('Falta tiempo para llegar a pie');
            return ahora >= salir ? t('Sal ya · margen justo') : texto;
        }

        function avisoAndandoHTML() {
            const i = journeyItins.findIndex(it => it._ahorroPie);
            if (i < 1) return '';
            const it = journeyItins[i], base = journeyItins[0];
            const { tramo, ahorro } = it._ahorroPie;
            const nombre = tramo.to && tramo.to.name;
            const hasta = nombre && !/^(destination|destino|destí)$/i.test(nombre) ? nombre : journeyDest.name;
            const m = Math.round(tramo.distance);
            const minutos = Math.max(1, Math.ceil(tramo.duration / 60));
            const total = Math.round(journeyWalkDist(it));
            const texto = t('Camina {d} m ({m} min) hasta {s}.', { d: m, m: minutos, s: hasta });
            const suma = total > m ? t('{d} m a pie en total', { d: total }) : '';
            return `<aside class="walk-choice">
                <div class="walk-saving"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>
                    ${esc(t('Puedes llegar {n} min antes', { n: ahorro }))}</div>
                <p>${esc(tramo._aprox ? '≈ ' + texto : texto)}</p>
                <div class="walk-times">${esc(t('Llegada prevista'))} <s>${fmtTime(base.endTime)}</s> → <b>${fmtTime(it.endTime)}</b></div>
                ${suma ? `<small>${esc(suma)}</small>` : ''}
                <button type="button" aria-expanded="false" aria-controls="walkOption" onclick="verOpcionAndando(${i})">${esc(t('Ver alternativa a pie'))}</button>
            </aside>`;
        }


        // Minutos de colchón al enlazar: lo que sobra entre bajarse del anterior
        // (andando hasta aquí) y la salida de este. Si va justo, más vale saberlo.
        function slackHTML(it, i) {
            let j = i - 1, walk = 0;
            while (j >= 0 && !it.legs[j].transitLeg) { walk += it.legs[j].duration || 0; j--; }
            const prev = it.legs[j];
            if (!prev || !prev.transitLeg || !prev.endTime || !it.legs[i].startTime) return '';
            const mins = Math.round((it.legs[i].startTime - prev.endTime) / 60000 - walk / 60);
            if (!isFinite(mins) || mins < 0 || mins > 45) return '';
            return mins <= 1 ? ` · <b class="slack tight">${t('enlace justo')}</b>`
                : ` · <b class="slack">${t('{m} min de margen', { m: mins })}</b>`;
        }

        function journeyStepsHTML(it) {
            return it.legs.map((l, i) => {
                if (!l.transitLeg) {
                    // "Destination" en un paso intermedio es el nombre que trae el
                    // planner, no tu destino: ahí lo que hay es la siguiente parada
                    const hasta = l.to.name !== 'Destination' ? l.to.name
                        : (i === it.legs.length - 1 ? journeyDest.name
                            : ((it.legs[i + 1] || {}).from || {}).name || journeyDest.name);
                    return `<div class="jstep">
                        <div class="jstep-icon">🚶</div>
                        <div class="jstep-body">${t('Camina {d} hasta {x}', { d: `<b>${l._aprox ? '≈' : ''}${fmtDist(l.distance)}</b>`, x: `<b>${esc(hasta)}</b>` })}
                            <div class="jstep-sub">${Math.max(1, Math.round(l.duration / 60))} min</div></div>
                    </div>`;
                }
                const color = l.routeColor ? '#' + l.routeColor : '#da291c';
                const nStops = l.intermediateStops ? l.intermediateStops.length + 1
                    : (l._stops && l._stops.length > 1 ? l._stops.length - 1 : null);
                return `<div class="jstep jstep-transit">
                    <div class="jstep-body">
                        <div class="jstep-service">
                            <span class="jleg-badge" style="background:${color}">${esc(lineaVisibleTramo(l))}</span>
                            ${l.numeroTren ? `<strong>${esc(t('Tren {n}', { n: l.numeroTren }))}</strong>` : ''}
                        </div>
                        ${l.headsign ? `<div class="jstep-direction">${t('dirección {x}', { x: esc(l.headsign) })}</div>` : ''}
                        <div class="jstep-point">
                            <time>${fmtTime(l.startTime)}</time>
                            <div><small>${t('Sube en')}</small><b>${esc(l.from.name)}</b></div>
                        </div>
                        <div class="jstep-point">
                            <time>${l._est ? '≈' : ''}${fmtTime(l.endTime)}</time>
                            <div><small>${t('Baja en')}</small><b>${esc(l.to.name)}</b></div>
                        </div>
                        ${(() => {
                            if (!sinEscaleras() || l.mode !== 'SUBWAY') return '';
                            const malas = [l.from, l.to].filter(p => { const c = codigoEstacion(p); return c && estacionAccesible(c) === false; });
                            return malas.length ? `<div class="jstep-aviso">⚠️ ${esc(t('sin ascensor en {x}', { x: malas.map(p => p.name).join(', ') }))}</div>` : '';
                        })()}
                        <div class="jstep-sub">${nStops ? t('{n} paradas', { n: nStops }) + ' · ' : ''}${duracionRuta(l.duration)}${slackHTML(it, i)}
                            <span class="jstep-live" data-leg="${i}">${legEtaHTML(l, null)}</span></div>
                        <div class="jstep-wagon" data-leg="${i}"></div>
                        <div class="jstep-acceso" data-leg="${i}"></div>
                        <div class="jstep-stops" data-leg="${i}"></div></div>
                </div>`;
            }).join('');
        }

        // Rellena, en cuanto se resuelven, las paradas de cada tramo del detalle
        function fillStepStops(it, container) {
            it.legs.forEach(async (l, i) => {
                if (!l.transitLeg) return;
                const [stops, , stations] = await Promise.all([
                    legStops(l).catch(() => null),
                    ensureCorresp(),
                    l.mode === 'SUBWAY' ? getMetroStations().catch(() => []) : Promise.resolve([])
                ]);
                const el = container.querySelector(`.jstep-stops[data-leg="${i}"]`);
                if (!el || !stops || stops.length < 2) return;
                const color = l.routeColor ? '#' + l.routeColor : '#da291c';
                // El dataset de correspondencias va por parada de bus: en el metro
                // se cruza con el listado de estaciones, que trae sus líneas
                const links = j => l.mode === 'BUS' ? correspHTML(correspAt(stops[j], l.routeShortName), 3)
                    : (l.mode === 'SUBWAY' ? correspHTML(metroLinksAt(stops[j], l.routeShortName, stations), 3) : '');
                el.innerHTML = `<details class="jstep-det"><summary>${t('Ver las {n} paradas', { n: stops.length })}</summary><div>` +
                    stops.map((s, j) => `
                        <div class="itinerary-node">
                            <div class="node-dot" style="background:${j === 0 ? '#da291c' : (j === stops.length - 1 ? '#0a8f4e' : color)}"></div>
                            <div class="node-name ${j === 0 || j === stops.length - 1 ? 'hl' : ''}">${esc(s.name)}</div>
                            ${links(j)}
                        </div>`).join('') + '</div></details>';
            });
        }

        function toggleJourneyDetail(i, cardEl, forceOpen = false) {
            const it = journeyItins[i];
            if (!it || !cardEl) return;
            const detail = cardEl.querySelector('.jcard-detail');
            const isOpen = detail.style.display === 'block';
            // solo una desplegada: al abrir una se pliegan todas las demás
            document.querySelectorAll('.jcard-detail').forEach(el => el.style.display = 'none');
            document.querySelectorAll('.jcard.abierta').forEach(el => {
                el.classList.remove('abierta');
                el.querySelector('.jcard-main')?.setAttribute('aria-expanded', 'false');
            });
            document.querySelectorAll('.journey-compare button').forEach(b =>
                b.setAttribute('aria-pressed', String(Number(b.dataset.choice) === i && (!isOpen || forceOpen))));
            const btnPie = document.querySelector('.walk-choice button');
            if (btnPie) {
                const ver = !!it._ahorroPie && (!isOpen || forceOpen);
                btnPie.setAttribute('aria-expanded', String(ver));
                btnPie.textContent = t(ver ? 'Volver a la ruta con menos caminata' : 'Ver alternativa a pie');
            }
            if (isOpen && !forceOpen) { routeLayer.clearLayers(); return; }
            cardEl.classList.add('abierta');
            cardEl.querySelector('.jcard-main')?.setAttribute('aria-expanded', 'true');
            // al plegarse la de arriba la página salta: se lleva la vista a la abierta
            if (!forceOpen) requestAnimationFrame(() => {
                const panel = cardEl.closest('.sheet-content');
                if (panel && panel.scrollHeight > panel.clientHeight) {
                    const cabecera = panel.querySelector('.journey-head');
                    const borde = cabecera ? cabecera.getBoundingClientRect().bottom : panel.getBoundingClientRect().top;
                    panel.scrollBy({ top: cardEl.getBoundingClientRect().top - borde - 10,
                        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
                    return;
                }
                const cab = (document.querySelector('.topbar') || {}).offsetHeight || 0;
                const jh = (document.querySelector('.journey-head') || {}).offsetHeight || 0;
                const y = cardEl.getBoundingClientRect().top + window.scrollY - cab - jh - 12;
                if (Math.abs(y - window.scrollY) > 40) window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
            });
            detail.innerHTML = `<button class="trip-start-btn" onclick="event.stopPropagation(); startTrip(${i})">${t('▶ Iniciar trayecto')}</button>` + journeyStepsHTML(it);
            detail.style.display = 'block';
            fillStepStops(it, detail);
            fillWagonTips(it, detail);
            fillFgcAccesible(it, detail);
            fillLegLive(it, detail);
            drawJourney(it);
            // si algún tramo era una recta, repinta cuando llegue su trazado real
            ensureLegGeometry(it).then(changed => {
                if (changed && window._lastDrawnIt === it) drawJourney(it);
            });
        }

        // EL DESTINO SE VE DESDE LEJOS. Era un 🎯 quieto, del tamaño de
        // cualquier otro icono, perdido entre cincuenta señales de parada. Es
        // el único punto del mapa que importa de verdad: late, tira dos
        // anillos que se abren y lleva su etiqueta encima, y va cambiando del
        // verde al azul para que el ojo lo encuentre solo. Un ancla de 0×0 con
        // todo colocado por CSS: así el punto cae EXACTAMENTE en la estación,
        // sin el medio icono de desfase que dan los tamaños fijos.
        const destIcon = () => L.divIcon({
            className: '',
            html: `<div class="dest-beacon">
                       <i class="db-ping"></i><i class="db-ping d2"></i>
                       <span class="db-dot"></span>
                       <b class="db-tag"><i>${esc(t('Destino'))}</i></b>
                   </div>`,
            iconSize: [0, 0], iconAnchor: [0, 0]
        });

        // El faro del destino, en cuanto se elige y sin esperar a que estén
        // calculadas las rutas: el usuario acaba de tocar una estación y lo
        // primero que quiere es verla encenderse donde la tocó.
        function marcaDestino(lat, lon, nombre) {
            const p = lat != null ? { lat, lon, name: nombre } : journeyDest;
            if (!p || p.lat == null) return;
            if (!destMarkerLayer) destMarkerLayer = L.layerGroup().addTo(map);
            destMarkerLayer.clearLayers();
            L.marker([p.lat, p.lon], { icon: destIcon(), zIndexOffset: 1200, keyboard: false })
                .addTo(destMarkerLayer).bindPopup(`<b>${esc(p.name || '')}</b>`);
            const anterior = destinoMarcado;
            destinoMarcado = p;
            document.body.classList.add('mapa-con-destino');
            if (!anterior || anterior.name !== p.name || anterior.lat !== p.lat || anterior.lon !== p.lon)
                window.Paradas?.refresca();
        }

        function quitaDestinoMapa() {
            if (destMarkerLayer) destMarkerLayer.clearLayers();
            document.body.classList.remove('mapa-con-destino');
            if (destinoMarcado) {
                destinoMarcado = null;
                window.Paradas?.refresca();
            }
        }

        // Paradas de un tramo de transporte, para marcarlas en el mapa
        const legStopsCache = new Map();
        async function legStops(l) {
            if (!l.transitLeg) return null;
            if (l._stops && l._stops.length > 1) return l._stops;
            // tramos del planner: vienen con las paradas intermedias
            if (l.intermediateStops && l.intermediateStops.length) {
                const out = [];
                if (l.from && l.from.lat != null) out.push({ name: l.from.name, lat: l.from.lat, lon: l.from.lon, arrival: l.startTime || null });
                l.intermediateStops.forEach(s => { if (s.lat != null) out.push({ name: s.name, lat: s.lat, lon: s.lon, arrival: s.arrival != null ? s.arrival : (s.departure != null ? s.departure : null) }); });
                if (l.to && l.to.lat != null) out.push({ name: l.to.name, lat: l.to.lat, lon: l.to.lon, arrival: l.endTime || null });
                return out.length > 1 ? out : null;
            }
            // FGC compuesto: patrón real del open data, cortado en la bajada
            if (l.agencyName === 'FGC' && l.from.stopId) {
                const key = `${l.routeShortName}|${l.headsign}|${l.from.stopId}|${l.to.name}`;
                if (legStopsCache.has(key)) return legStopsCache.get(key);
                let out = null;
                try {
                    const nodes = await fgcItinerary({ line: l.routeShortName, headsign: l.headsign, code: l.from.stopId.split(':')[1] });
                    const cut = nodes.findIndex(n => n.name === l.to.name);
                    // ojo: slice() pierde las propiedades extra del array (_shapeId)
                    out = cut > 0 ? Object.assign(nodes.slice(0, cut + 1), { _shapeId: nodes._shapeId }) : nodes;
                } catch {}
                legStopsCache.set(key, out);
                return out;
            }
            return null;
        }

        // Trazado real de la vía de un patrón FGC (GTFS shapes, cacheado)
        const fgcShapeCache = new Map();
        async function fgcShapePts(shapeId) {
            if (fgcShapeCache.has(shapeId)) return fgcShapeCache.get(shapeId);
            const url = `${FGC_API}/gtfs_shapes/exports/json?where=${encodeURIComponent('shape_id=' + shapeId)}`;
            const res = await fetch(url);
            if (!res.ok) throw new Error('shape no disponible');
            const rows = await res.json();
            const pts = rows.sort((a, b) => a.shape_pt_sequence - b.shape_pt_sequence)
                .map(r => [r.shape_pt_lat, r.shape_pt_lon]);
            fgcShapeCache.set(shapeId, pts);
            return pts;
        }

        // Nada de rectas origen→fin: si un tramo solo tiene dos puntos, su trazado
        // pasa a seguir las paradas del recorrido (y en FGC, la vía real del GTFS).
        // Devuelve true si cambió alguna geometría (para repintar).
        async function ensureLegGeometry(it) {
            let changed = false;
            await Promise.all(it.legs.map(async l => {
                // Traza real ya conseguida (v234 incluida) no se reemplaza
                // por otra fuente ni por paradas unidas.
                if (!l.transitLeg || (l._pts && l._pts.length > 1 && l._real) || (l.legGeometry && l.legGeometry.points)) return;
                // Primero la geometría real de la línea tal como se pinta en
                // la red: sub-polilínea entre subida y bajada. Nada de rectas
                // entre paradas disfrazadas de línea.
                if (window.Red && window.Red.trazadoEntre && l.from && l.to) {
                    const real = window.Red.trazadoEntre(l.routeShortName, l.from, l.to);
                    if (real && real.pts.length > 1) {
                        l._pts = real.pts; l._real = true; l._sinTrazado = false;
                        changed = true;
                        return;
                    }
                }
                const stopsCrudos = await legStops(l).catch(() => null);
                const stops = stopsCrudos && stopsCrudos.filter(x => x.lat != null && x.lon != null);
                if (stops && stopsCrudos._shapeId != null) stops._shapeId = stopsCrudos._shapeId;
                if (!stops || stops.length < 2) {
                    // Pata sin paradas con coordenadas: si subida y bajada
                    // las tienen, discontinuo honesto entre ellas en vez de
                    // desaparecer; si ni eso hay, no se inventa un sitio.
                    if (l.from && l.to && l.from.lat != null && l.to.lat != null) {
                        l._pts = [[l.from.lat, l.from.lon], [l.to.lat, l.to.lon]];
                        l._sinTrazado = true; changed = true;
                    } else l._sinCoordenadas = true;
                    return;
                }
                if (!l._stops) l._stops = stops;
                let pts = stops.map(s => [s.lat, s.lon]);
                if (stops._shapeId != null) {
                    try {
                        const shape = await fgcShapePts(stops._shapeId);
                        const nearest = p => { let bi = 0, bd = Infinity; shape.forEach((q, i) => { const d = getDistance(p.lat, p.lon, q[0], q[1]); if (d < bd) { bd = d; bi = i; } }); return bi; };
                        const i0 = nearest(stops[0]), i1 = nearest(stops[stops.length - 1]);
                        const slice = shape.slice(Math.min(i0, i1), Math.max(i0, i1) + 1);
                        if (slice.length > 2) pts = i0 <= i1 ? slice : slice.slice().reverse();
                    } catch { /* sin trazado: se marca honesto abajo */ }
                }
                // Si pts son solo las paradas unidas, no es la línea real:
                // se pinta discontinuo/atenuado, nunca como trazado verdadero.
                l._sinTrazado = !(stops._shapeId != null && pts.length > stops.length);
                l._pts = pts;
                changed = true;
            }));
            return changed;
        }

        let drawSeq = 0;
        function drawJourney(it) {
            const seq = ++drawSeq;
            window._lastDrawnIt = it;
            routeLayer.clearLayers();
            marcaDestino();
            it.legs.forEach(l => {
                const pts = l._pts || ((l.legGeometry && l.legGeometry.points) ? decodePolyline(l.legGeometry.points) : null);
                if (!pts) return;
                if (!l.transitLeg) {
                    
                    const walkLayer = L.polyline(pts, { color: '#5f6670', weight: 4, opacity: .7, dashArray: '2,8' }).addTo(routeLayer);
                    // Callejeo real asíncrono
                    if (pts.length === 2 && getDistance(pts[0][0], pts[0][1], pts[1][0], pts[1][1]) > 40) {
                        const q = { locations: [{lat: pts[0][0], lon: pts[0][1]}, {lat: pts[1][0], lon: pts[1][1]}], costing: "pedestrian" };
                        fetch('https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(q)))
                            .then(r => r.json())
                            .then(d => {
                                if (d && d.trip && d.trip.legs && d.trip.legs[0] && d.trip.legs[0].shape && seq === drawSeq) {
                                    const realShape = decodePolyline6(d.trip.legs[0].shape);
                                    l._pts = realShape;
                                    walkLayer.setLatLngs(realShape);
                                    if (window.tripItin === it) drawTripRemaining(); // update trip lines if active
                                }
                            }).catch(() => {});
                    }

                } else {
                    const color = l.routeColor ? '#' + l.routeColor : '#da291c';
                    // Sin geometría en datos: discontinuo y atenuado, con
                    // aviso al tocarlo. Nunca una recta que parezca la línea.
                    // Sin marca de real ni legGeometry del planner, esos
                    // puntos son paradas unidas: discontinuo por defecto.
                    const sinTrazado = l._sinTrazado || (!l._real && !(l.legGeometry && l.legGeometry.points));
                    const estilo = sinTrazado
                        ? { color, weight: 4, opacity: .45, dashArray: '3,9' }
                        : { color, weight: 5, opacity: .85 };
                    const linea = L.polyline(pts, estilo).addTo(routeLayer);
                    if (sinTrazado) linea.bindPopup(`<b>${esc(l.routeShortName || '')}</b><br><small>${esc(t('Sin trazado en los datos: recorrido aproximado entre paradas'))}</small>`);
                    L.circleMarker(pts[0], { keyboard: false, radius: 6, color, fillColor: '#fff', fillOpacity: 1, weight: 3 })
                        .bindPopup(`<b>${esc(l.from.name)}</b>`).addTo(routeLayer);
                }
            });
            // todas las paradas de cada tramo (Renfe, FGC, Hispano, metro, planner…),
            // en cuanto se resuelven; si el usuario ya cambió de ruta, no se pintan
            it.legs.filter(l => l.transitLeg).forEach(async l => {
                const stops = await legStops(l).catch(() => null);
                if (seq !== drawSeq || !stops) return;
                const color = l.routeColor ? '#' + l.routeColor : '#da291c';
                stops.forEach(s => L.circleMarker([s.lat, s.lon], { keyboard: false, radius: 4.5, color, fillColor: '#fff', fillOpacity: 1, weight: 2.5 })
                    .bindPopup(`<b>${esc(s.name)}</b>`).addTo(routeLayer));
            });
            try { map.fitBounds(routeLayer.getBounds(), { padding: [30, 30] }); } catch {}
        }

        function renderWalkWarning() {
            const minimo = longestWalkMin(pendingWalkItins[0]);
            const metros = Math.round(tiradaMaxMetros(pendingWalkItins[0]));
            document.getElementById('journeySection').style.display = 'block';
            if (window.Sheet) window.Sheet.reveal();
            document.getElementById('journeyTitle').innerText = journeyDest.name;
            document.getElementById('journeySub').innerText = textoOrigenRuta();
            document.getElementById('journeyResults').innerHTML = `
                <div class="walk-warn">
                    <div class="walk-warn-top"><span class="walk-warn-ico">🚶</span>
                        <div><b>${t('No hay rutas sin caminatas largas')}</b>
                            <div class="walk-warn-sub">${t('La mejor opción incluye caminar {m} min (~{d} m) de una tirada. Puede que no haya transporte público entre dos puntos del trayecto a esta hora.', { m: minimo, d: metros })}</div></div>
                    </div>
                    <button class="btn btn-search walk-warn-btn" onclick="showLongWalkRoutes()">${t('Mostrar rutas con caminata')}</button>
                </div>`;
            routeLayer.clearLayers();
        }

        function showLongWalkRoutes() {
            if (!pendingWalkItins.length) return;
            journeyItins = pendingWalkItins;
            pendingWalkItins = [];
            renderJourneys();
            toggleJourneyDetail(0, document.querySelector('#journeyResults .jcard'), true);
        }

        function closeJourney() {
            planSeq++;   // una ruta aún calculándose no reabre lo que cerraste
            setLoading(null);
            document.getElementById('journeySection').style.display = 'none';
            journeyDest = null;
            journeyItins = [];
            pendingWalkItins = [];
            origenManual = null;
            routeLayer.clearLayers();
            quitaDestinoMapa();
            clearDest();
            if (currentStop) fetchArrivals(currentStop);
        }

        function replanJourney() {
            if (journeyDest) planTo(journeyDest.lat, journeyDest.lon, journeyDest.name);
        }

        // --- 12. BÚSQUEDA MANUAL (paradas de bus por su número) ---
        // Llega desde el buscador único: un número es el código del poste
        async function searchManual(code) {
            code = String(code || '').trim();
            if (!code) return;
            const inp = document.getElementById('destInput');
            inp.blur();
            clearDest();
            const stop = { type: 'bus', code, name: t('Parada') + ' ' + code };
            // el listado de paradas de TMB (cacheado) da nombre y coordenadas:
            // con ellas sale el nombre real, el mapa centrado y el cruce con el NitBus
            try {
                let hit = (await getTmbBusStops()).find(([c]) => String(c) === String(code));
                if (!hit) {
                    // los códigos de seis cifras son de la red de AMB
                    const a = (await ensureAmbStops()).find(x => parseInt(x[0], 10) === parseInt(code, 10));
                    if (a) { hit = [a[0], a[1], a[2], a[3]]; stop.amb = true; }
                }
                if (hit) {
                    stop.name = hit[1]; stop.lat = hit[2]; stop.lon = hit[3];
                    map.setView([stop.lat, stop.lon], 17);
                    markersLayer.clearLayers();
                    stopMarkers = {};
                    const marker = L.marker([stop.lat, stop.lon], { icon: stopPinIcon(stop, true), keyboard: false }).addTo(markersLayer);
                    marker.bindPopup(`<b>${esc(stop.name)}</b>`);
                    marker._stop = stop;
                    stopMarkers[stopKey(stop)] = marker;
                    window.stopMarkers = stopMarkers;
                    if (window.Capas) window.Capas.aplicaParadas();
                }
            } catch { /* sin lista de paradas seguimos con el número a secas */ }
            fetchArrivals(stop);
        }

        // --- 13. ESTACIONES DE METRO (TMB, con caché de 7 días) ---
        let metroEstacionesReq = null;
        function agrupaMetro(estaciones) {
            const grupos = new Map();
            for (const e of estaciones) {
                if (!e.id || !e.name || !Number.isFinite(e.lat) || !Number.isFinite(e.lon)) continue;
                const clave = e.grupoMetro != null ? 'g:' + e.grupoMetro : 'n:' + e.name;
                if (!grupos.has(clave)) grupos.set(clave, { ids: new Set(), lineas: new Set(), andenes: [] });
                const g = grupos.get(clave);
                g.ids.add(String(e.id));
                for (const l of e.lineas) if (l) g.lineas.add(l);
                g.andenes.push(e);
            }
            return [...grupos.values()].flatMap(g => g.andenes.map(e => ({
                id: [...g.ids].join(','), name: e.name, lines: [...g.lineas].join(' · '),
                lat: e.lat, lon: e.lon, _realId: e.id, grupoMetro: e.grupoMetro
            })));
        }

        function getMetroStations() {
            if (metroEstacionesReq) return metroEstacionesReq;
            const CACHE_KEY = 'busbcn_metro_v5';
            metroEstacionesReq = (async () => {
                let cached = null;
                try { cached = await window.DB.getJSON(CACHE_KEY); } catch {}
                if (cached?.s?.length && Date.now() - cached.t < 7 * 864e5) return cached.s;
                try {
                    // Cada andén lleva su CODI_ESTACIO para las llegadas y
                    // el grupo físico para asociar las bocas de calle.
                    const res = await fetch(`${RELAY}/tmb/v1/transit/linies/metro/estacions`,
                        (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? { signal: AbortSignal.timeout(6000) } : {});
                    if (!res.ok) throw new Error();
                    const data = await res.json();
                    const s = agrupaMetro((data.features || []).map(f => {
                        const p = f.properties || {}, c = f.geometry?.coordinates || [];
                        return { id: p.CODI_ESTACIO, name: p.NOM_ESTACIO, lineas: [p.PICTO || p.NOM_LINIA],
                                 lat: c[1], lon: c[0], grupoMetro: p.CODI_GRUP_ESTACIO };
                    }));
                    if (!s.length) throw new Error();
                    try { await window.DB.setJSON(CACHE_KEY, { t: Date.now(), s }); } catch {}
                    return s;
                } catch {
                    if (cached?.s?.length) return cached.s;
                    try {
                        const anterior = await window.DB.getJSON('busbcn_metro_v4');
                        if (anterior?.s?.length) return anterior.s;
                    } catch {}
                    // Sin relé ni caché: las estaciones y códigos siguen en
                    // los horarios oficiales compilados, no en un invento.
                    try {
                        const r = await fetch('./tmb-sched/stops.json');
                        if (r.ok) {
                            const datos = await r.json();
                            return agrupaMetro((datos.s || []).filter(r => /^m\d+$/.test(r[0]))
                                .map(([id, name, lat, lon, _, lineas]) =>
                                    ({ id: id.slice(1), name, lat, lon, lineas: lineas || [] })));
                        }
                    } catch {}
                    return [];
                }
            })().finally(() => { metroEstacionesReq = null; });
            return metroEstacionesReq;
        }

        // Todas las paradas de bus de TMB (código oficial + coords), cacheadas 7 días.
        // Fuente fiable y con CORS para el planificador de trayectos cortos, evitando
        // depender de Overpass (lento y con límite de peticiones).
        let tmbBusStopsMem = null;
        async function getTmbBusStops() {
            if (tmbBusStopsMem) return tmbBusStopsMem;
            const CACHE_KEY = 'busbcn_tmbstops_v1';
            let cached = null;
            try { cached = await window.DB.getJSON(CACHE_KEY); } catch {}
            if (cached?.s?.length && Date.now() - cached.t < 7 * 864e5) { tmbBusStopsMem = cached.s; return cached.s; }
            try {
                const res = await fetch(`${RELAY}/tmb/v1/transit/parades`,
                    typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(6000) } : {});
                if (!res.ok) throw new Error();
                const data = await res.json();
                const s = data.features.map(f => [
                    f.properties.CODI_PARADA, f.properties.NOM_PARADA,
                    +f.geometry.coordinates[1].toFixed(5), +f.geometry.coordinates[0].toFixed(5)
                ]);
                if (!s.length) throw new Error("TMB sin paradas");
                try { window.DB.setJSON(CACHE_KEY, { t: Date.now(), s }); } catch {}
                tmbBusStopsMem = s;
                return s;
            } catch {
                if (cached?.s?.length) return cached.s;
                // El GTFS de TMB usa el prefijo m para los andenes de metro.
                const rows = await ensureTmbStops().catch(() => []);
                return rows.filter(x => /^\d+$/.test(x[0])).map(x => x.slice(0, 4));
            }
        }
        // Paradas de bus TMB cerca de un punto, ordenadas por distancia
        async function tmbBusStopsNear(lat, lon, maxDist, n) {
            const all = await getTmbBusStops();
            return all
                .map(([code, name, slat, slon]) => ({ code, name, lat: slat, lon: slon, dist: getDistance(lat, lon, slat, slon) }))
                .filter(s => s.dist <= maxDist)
                .sort((a, b) => a.dist - b.dist)
                .slice(0, n)
                .map(s => ({ ...s, pie: metrosAPie(lat, lon, s.lat, s.lon) }));
        }

        // --- 14. BÚSQUEDA POR GPS ---
        const overpassCache = new Map(); // query -> { t, data } (2 min)
        async function fetchOverpass(query) {
            const hit = overpassCache.get(query);
            if (hit && Date.now() - hit.t < 120000) return hit.data;
            for (const url of OVERPASS_ENDPOINTS) {
                try {
                    const ctrl = new AbortController();
                    const timer = setTimeout(() => ctrl.abort(), 8000);
                    const res = await fetch(url, {
                        method: "POST",
                        headers: { "Content-Type": "application/x-www-form-urlencoded" },
                        body: `data=${encodeURIComponent(query)}`,
                        signal: ctrl.signal
                    });
                    clearTimeout(timer);
                    if (res.ok) {
                        const data = await res.json();
                        overpassCache.set(query, { t: Date.now(), data });
                        return data;
                    }
                    console.warn("Servidor ocupado:", url);
                } catch (e) {
                    console.warn("Fallo o timeout del servidor:", url);
                }
            }
            throw new Error("overpass");
        }

        async function findBusStops(lat, lon) {
            // Empieza con 400 m y amplía si no hay nada
            for (const radius of [400, 900]) {
                const query = `[out:json][timeout:10];node["highway"="bus_stop"](around:${radius},${lat},${lon});out body;`;
                const osmData = await fetchOverpass(query);
                if (osmData.elements && osmData.elements.length > 0) {
                    return osmData.elements.map(e => {
                        const codeStr = e.tags.ref || e.tags['tmb:ref'] || e.tags['local_ref'] || "";
                        const cleanCode = codeStr.replace(/\D/g, '');
                        return {
                            type: 'bus',
                            code: (cleanCode.length > 0 && cleanCode.length <= 4) ? cleanCode : null,
                            name: e.tags.name || `Parada ${cleanCode}`,
                            lat: e.lat, lon: e.lon,
                            dist: getDistance(lat, lon, e.lat, e.lon)
                        };
                    }).filter(e => e.code !== null);
                }
            }
            return [];
        }

        // Primera vez sin ubicación: en vez de un error, una bienvenida con las
        // dos formas de empezar
        function showWelcome() {
            hideError();
            document.getElementById('results').innerHTML = `
                <div class="welcome">
                    <img src="./icon-192.png" alt="" class="welcome-logo">
                    <div class="welcome-title">${esc(t('¡Vamos! En transporte público'))}</div>
                    <div class="welcome-sub">${esc(t('Bus, metro, tram, Rodalies y FGC. Barcelona en tiempo real y toda Catalunya con horarios.'))}</div>
                    <button class="btn btn-search welcome-btn" onclick="searchGPS()">📍 ${esc(t('Usar mi ubicación'))}</button>
                    <button class="btn btn-gps welcome-btn" onclick="abreBuscador()">${esc(t('Buscar parada o destino'))}</button>
                    <div class="welcome-tip">💡 ${esc(t('También puedes mantener pulsado el mapa para explorar una zona'))}</div>
                </div>`;
        }

        // Lo de alrededor se carga solo: al abrir la app y al volver a ella si te
        // has movido (más de 250 m), mientras no estés en un trayecto o mirando rutas
        let cercaniaEn = null;
        document.addEventListener('visibilitychange', () => {
            if (document.hidden || activeTrip || !cercaniaEn || !navigator.geolocation) return;
            if (document.getElementById('journeySection').style.display === 'block') return;
            if (Date.now() - cercaniaEn.t < 60000) return;
            navigator.geolocation.getCurrentPosition(pos => {
                const { latitude: lat, longitude: lon } = pos.coords;
                if (getDistance(lat, lon, cercaniaEn.lat, cercaniaEn.lon) > 250) searchGPS();
                else cercaniaEn.t = Date.now();
            }, () => {}, { timeout: 8000, maximumAge: 30000 });
        });

        // v223: EL BOTÓN DE MI POSICIÓN SOLO CENTRA.
        // Antes llamaba a searchGPS(), que además vaciaba resultados, cerraba
        // la parada abierta y rebuscaba todo el transporte de la zona: eso ya
        // lo hace la app sola al arrancar y al moverte, así que lo único que
        // conseguía era tirar a la basura lo que estabas mirando. Ahora pide
        // posición, la pinta y lleva el mapa allí, sin tocar nada más.
        function centraEnMi() {
            if (!navigator.geolocation) { showError(t("Este dispositivo no tiene GPS.")); return; }
            // Si ya sabemos dónde estás, el mapa se mueve YA: esperar al GPS
            // con el botón mudo parece que no ha funcionado.
            const ya = (miMarcador && miMarcador.getLatLng) ? miMarcador.getLatLng() : userPos;
            if (ya) centraEnVisible([ya.lat, ya.lng != null ? ya.lng : ya.lon], true);
            const btn = document.querySelector('.map-fab.gps');
            if (btn) btn.classList.add('buscando');
            navigator.geolocation.getCurrentPosition(pos => {
                if (btn) btn.classList.remove('buscando');
                const lat = pos.coords.latitude, lon = pos.coords.longitude;
                userPos = { lat, lon };
                pintaMiPosicion(lat, lon);
                centraEnVisible([lat, lon], true);
                // Que el mapa te siga de nuevo si lo habías arrastrado.
                if (activeTrip) activeTrip.follow = true;
                mostrarVolverAMi(false);
            }, () => {
                if (btn) btn.classList.remove('buscando');
                if (!ya) showError(t("No has dado permiso de ubicación o el GPS está desactivado. También puedes buscar por nº de parada o mantener pulsado el mapa para explorar una zona."));
            }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 });
        }

        function searchGPS(conLista = true) {
            hideError();
            stopCountdown();
            document.getElementById('results').innerHTML = '';
            muestraParada(false);
            currentStop = null;
            window.paradaSeleccionada = null;
            if (window.Paradas) window.Paradas.refresca();
            setLoading(t("📍 Buscando señal GPS..."));
            routeLayer.clearLayers();

            if (!navigator.geolocation) {
                showError(t("Este dispositivo no soporta GPS."));
                return;
            }

            navigator.geolocation.getCurrentPosition((pos) => {
                const lat = pos.coords.latitude;
                const lon = pos.coords.longitude;
                userPos = { lat, lon };
                cercaniaEn = { lat, lon, t: Date.now() };
                renderCommute();
            avisaParadasTuyas().catch(() => {});
                pintaMiPosicion(lat, lon);
                exploreAt(lat, lon, true, conLista);
            }, () => {
                // Sin ubicación no es un error: es el estado normal la primera vez.
                // Un cuadro rojo como primera impresión no ayuda a nadie.
                setLoading(null);
                if (getFavs().length || Object.keys(getUso()).length) {
                    showError(t("No has dado permiso de ubicación o el GPS está desactivado. También puedes buscar por nº de parada o mantener pulsado el mapa para explorar una zona."));
                } else {
                    showWelcome();
                }
            }, { timeout: 10000, maximumAge: 30000 });
        }

        // Busca transporte alrededor de un punto (tu posición o cualquier zona del mapa).
        // walkable = las distancias son desde tu posición real (activa avisos de ir andando)
        async function exploreAt(lat, lon, walkable = false, conLista = true) {
            const consulta = fetchSeq;
            hideError();
            stopCountdown();
            // v232: fuera el cuadro flotante de «buscando bus, metro y tram en
            // la zona». Decía lo mismo que la lista de abajo, que ya se pinta
            // en gris mientras carga, pero encima del mapa y tapándolo. Dos
            // avisos de lo mismo es uno de más: manda el que está donde va a
            // aparecer el resultado. Si el panel está ocupado por una ficha de
            // parada, no hay dónde pintarlo y entonces sí vuelve el cuadro:
            // peor que el esqueleto, mucho mejor que diez segundos en silencio.
            if (!conLista || !esqueletoCercaMeu(walkable)) {
                // Sin lista no hay dónde pintar el «cargando», así que vuelve
                // el cuadro… salvo al arrancar, donde la pantalla ya está
                // ocupada con la bienvenida y el mapa cargando.
                if (conLista) setLoading(t("🗺️ Buscando bus, metro y tram en la zona..."));
            }
            map.setView([lat, lon], 16);

            // Un número de poste fuera del área metropolitana no es
            // un código TMB. Tampoco hay que esperar a Overpass allí.
            const areaBcn = lat > 41.1 && lat < 41.75 && lon > 1.65 && lon < 2.65;
            const [busRes, metroRes] = await Promise.allSettled([
                areaBcn ? findBusStops(lat, lon) : [],
                areaBcn ? getMetroStations() : []
            ]);

            // Overpass se satura y cae a menudo; el listado de paradas de TMB lo
            // tenemos cacheado y no depende de nadie, así que hace de red de seguridad
            let busStops = busRes.status === 'fulfilled' ? busRes.value : [];
            if (areaBcn && busStops.length === 0) {
                try {
                    busStops = (await tmbBusStopsNear(lat, lon, 700, 12))
                        .map(b => ({ type: 'bus', code: String(b.code), name: b.name, lat: b.lat, lon: b.lon, dist: b.dist }));
                } catch { /* sin listado tampoco: seguimos con metro, tram y tren */ }
            }
            const metroStops = (metroRes.status === 'fulfilled' ? metroRes.value : [])
                .map(s => ({ type: 'metro', id: s.id, name: s.name, lines: s.lines, lat: s.lat, lon: s.lon, dist: getDistance(lat, lon, s.lat, s.lon) }))
                .filter(s => s.dist <= 800);
            const tramStops = TRAM_STOPS
                .map(([name, slat, slon, out, ret]) => ({ type: 'tram', name, out, ret, lat: slat, lon: slon, dist: getDistance(lat, lon, slat, slon) }))
                .filter(s => s.dist <= 800);
            const trainStops = RENFE_STATIONS
                .map(([code, sname, slat, slon, dirs]) => ({ type: 'train', code, name: sname, dirs, lat: slat, lon: slon, dist: getDistance(lat, lon, slat, slon) }))
                .filter(s => s.dist <= 1500); // las estaciones de MD quedan lejos del centro de los pueblos
            const fgcStops = FGC_STATIONS
                .map(([code, sname, slat, slon]) => ({ type: 'fgc', code, name: sname, lat: slat, lon: slon, dist: getDistance(lat, lon, slat, slon) }))
                .filter(s => s.dist <= 900);
            // Paradas de la red de AMB (metropolitanas y NitBus): ni TMB ni, en
            // muchos municipios, Overpass las tienen. Se descartan las que ya
            // están en la lista como parada de TMB (son el mismo poste).
            let ambStops = [];
            try {
                const todasAmb = (areaBcn ? await ensureAmbStops() : [])
                    .map(a => ({ type: 'bus', code: String(a[0]), name: a[1], lat: a[2], lon: a[3], amb: true, lines: a[5], dist: getDistance(lat, lon, a[2], a[3]) }))
                    .filter(a => a.dist <= 700);
                ambStops = todasAmb.filter(a => {
                    const gemela = busStops.find(b =>
                        (parseInt(a.code, 10) === parseInt(b.code, 10) && getDistance(a.lat, a.lon, b.lat, b.lon) <= 60)
                        || getDistance(a.lat, a.lon, b.lat, b.lon) <= 16
                    );
                    if (gemela) { gemela.mixta = true; return false; }
                    return !busStops.some(b => getDistance(a.lat, a.lon, b.lat, b.lon) <= 35);
                });
            } catch (e) { /* sin listado de AMB seguimos con el resto */ }

            // El bus interurbano y del resto de Catalunya (2,3 MB / 2,6 MB) solo
            // se descarga al localizar si ya estaba en memoria, si la capa 'altres'
            // está encendida o si estamos fuera del área de TMB/AMB (pocas paradas).
            let hbusStops = [], cbusStops = [];
            // v221: apagado es apagado. Explorar no resucita CAT/ES ni
            // enciende el operador más cercano: solo Renfe encendida =
            // solo Renfe, aunque cerca solo haya bus.
            const quiereAltres = lon > -0.5 && (!window.Capas || window.Capas.on('altres'));
            if (quiereAltres) {
                try {
                    const cs = await ensureCatStops();
                    cbusStops = (cs || [])
                        .filter(x => Math.abs(x[2] - lat) <= 0.01 && Math.abs(x[3] - lon) <= 0.014)
                        .map(x => ({ type: 'cbus', code: x[0], name: x[1], lat: x[2], lon: x[3], shard: x[4], lines: (x[5] || []).join(' '), dist: getDistance(lat, lon, x[2], x[3]) }))
                        .filter(x => x.dist <= 850)
                        .filter(x => !busStops.some(b => getDistance(x.lat, x.lon, b.lat, b.lon) <= 40)
                                  && !ambStops.some(a => getDistance(x.lat, x.lon, a.lat, a.lon) <= 40));
                } catch (e) { /* seguimos */ }
                if (!cbusStops.length && typeof catBusData !== 'undefined' && catBusData) {
                    hbusStops = catBusData.stops
                        .map((s, i) => ({ type: 'hbus', code: s[0], name: s[1], lat: s[2], lon: s[3], idx: i, dist: getDistance(lat, lon, s[2], s[3]) }))
                        .filter(s => s.dist <= 850);
                }
            }

            // España (NAP): las celdas de este punto, si la capa está
            // encendida o no hay red propia cerca (Cuenca, Albacete…).
            let napStops = [];
            if (window.Nap && (!window.Capas || window.Capas.on('nap'))) {
                try {
                    await window.Nap.aseguraZona(lat, lon);
                    const propiasRail = [
                        ['metro', metroStops], ['tram', tramStops], ['renfe', trainStops], ['fgc', fgcStops]
                    ].flatMap(([capa, lista]) => !window.Capas || window.Capas.on(capa) ? lista : []);
                    const propiasBus = [
                        ['bus', busStops], ['amb', ambStops], ['altres', [...cbusStops, ...hbusStops]]
                    ].flatMap(([capa, lista]) => !window.Capas || window.Capas.on(capa) ? lista : []);
                    const repetidaRail = window.Paradas?.filtroNapRail?.(propiasRail);
                    napStops = window.Nap.paradasCargadas()
                        .map(s => ({ ...s, dist: getDistance(lat, lon, s.lat, s.lon) }))
                        .filter(s => s.dist <= 850 && (!window.Nap.modoVisible || window.Nap.modoVisible(s)))
                        .filter(s => {
                            if (repetidaRail?.(s)) return false;
                            return s.modoIcono !== 'nap' ||
                                !propiasBus.some(b => getDistance(s.lat, s.lon, b.lat, b.lon) <= 40);
                        });
                } catch { /* sin NAP seguimos con la red propia */ }
            }

            // Una búsqueda de cercanas lenta no debe cerrar la ficha
            // que se acaba de elegir mientras llegaban las paradas.
            if (consulta !== fetchSeq) return;
            const modoCapaDe = s => s.amb ? 'amb'
                : s.type === 'train' ? 'renfe'
                : (s.type === 'hbus' || s.type === 'cbus') ? 'altres'
                : s.type;

            nearbyStops = [...busStops, ...ambStops, ...metroStops, ...tramStops, ...trainStops, ...fgcStops, ...cbusStops, ...hbusStops, ...napStops]
                .filter(s => !window.Capas || window.Capas.on(modoCapaDe(s))
                    || (s.mixta && (window.Capas.on('bus') || window.Capas.on('amb'))))
                .map(s => ({ ...s, walkable, pie: metrosAPie(lat, lon, s.lat, s.lon) }))
                .sort((a, b) => a.dist - b.dist)
                .slice(0, 40);   // en el mapa, todas las de alrededor; en la fila, las 15 primeras

            if (nearbyStops.length === 0) {
                document.querySelector('#results .ahora-cargando')?.remove();
                setLoading(null);
                markersLayer.clearLayers();
                window._ahoraFilas = [];
                showError(t("No hay paradas de bus, metro ni tram a menos de 900 m de este punto."), "searchGPS");
                return;
            }

            markersLayer.clearLayers();
            stopMarkers = {};
            nearbyStops.forEach(stop => {
                // metro y tram por encima: hay más paradas de bus y taparían sus señales
                const z = stop.type === 'metro' ? 200 : (stop.type === 'tram' ? 150 : 0);
                const marker = L.marker([stop.lat, stop.lon], { icon: stopPinIcon(stop, false), zIndexOffset: z, keyboard: false }).addTo(markersLayer);
                marker.bindPopup(`<b>${esc(stop.name)}</b><br><small>${MODE_NAME[stop.type] || 'Bus'} · a ${fmtDist(stop.dist)}</small>`);
                marker.on('click', () => {
                    map.setView([stop.lat, stop.lon], 17);
                    fetchArrivals(stop);
                });
                marker._stop = stop;
                marker._modoCapa = modoCapaDe(stop);
                stopMarkers[stopKey(stop)] = marker;
            });
            // Si paradas.js ya había pintado sus señales antes que estos pines,
            // no habrá otro aviso: se repasa aquí para que el pin duplicado se
            // esconda ya, sin esperar al siguiente repintado.
            try { highlightMarkers(); } catch {}
            // Los botones de tren/bus/metro/tram mandan sobre lo que se ve
            window.stopMarkers = stopMarkers;
            if (window.Capas) window.Capas.aplicaParadas();
            // las paradas anuladas hoy, apagadas en el mapa: las de TMB y las del
            // bus metropolitano, que también publica cuáles se quedan sin servicio
            Promise.all([tmbAvisos().catch(() => null), ambAlerts().catch(() => null)])
                .then(([av]) => nearbyStops.forEach(s => {
                    if (s.type !== 'bus') return;
                    const hay = (av && av.paradas.get(String(s.code))) || avisosAmbDe(s.code).some(a => a.anulada);
                    const m = hay && stopMarkers[stopKey(s)];
                    if (m) {
                        // Antes se apagaba el pin a opacidad .45, pero ahora el pin
                        // suele ser invisible (manda la señal de paradas.js): una
                        // parada anulada se marca con su aviso, que se ve igual.
                        m._anulada = true;
                        m.setIcon(stopPinIcon(s, !!(currentStop && stopKey(currentStop) === stopKey(s)), true));
                        m.bindPopup(`<b>${esc(s.name)}</b><br><small>⚠️ ${esc(t('parada anulada'))}</small>`);
                    }
                })).catch(() => {});

            // NO SE ABRE NINGUNA PARADA SOLA. Antes, al localizarte, la app
            // elegía por ti la parada que antes tenía algo y te plantaba su
            // ficha encima: una suposición que casi nunca era la que buscabas,
            // y que además tapaba el mapa justo cuando querías mirarlo. Ahora
            // el mapa se queda libre con todas las paradas de alrededor a la
            // vista y eliges tú.
            setLoading(null);
            cierraFicha();
            if (conLista) renderCercaMeu(walkable).catch(() => {
                if (!currentStop && !activeTrip) document.querySelector('#results .ahora-cargando')?.remove();
            });
        }

        // ---- QUÉ PUEDO COGER AHORA -------------------------------------
        // El mapa se te quedaba lleno de pines y tenías que ir abriendo
        // paradas una a una para ver si algo salía pronto. Pero de pie en la
        // calle la pregunta no es «qué paradas hay»: es «qué puedo coger
        // AHORA». Así que se preguntan las paradas de alrededor a la vez y
        // se funden sus salidas en UNA lista por hora, no una ficha por
        // parada. La parada pasa a ser un dato de la fila -a cuánto está-,
        // que es el papel que le toca.
        let cercaMeuSeq = 0;
        window._ahoraFilas = [];

        // La cabecera y tres filas en gris: es el aviso de «cargando», puesto
        // donde va a salir el resultado y no encima del mapa.
        function esqueletoCercaMeu(walkable) {
            const cont = document.getElementById('results');
            if (!cont || activeTrip || currentStop) return false;
            cont.innerHTML = `<div class="ahora-cab">${esc(t(walkable ? 'Qué puedes coger ahora' : 'Qué sale de esta zona'))}</div>`
                + '<div class="ahora-cargando">' + '<div class="skel-row"></div>'.repeat(3) + '</div>';
            muestraPanelSuelto();
            return true;
        }

        // El panel se abre SIN ficha de parada: hay algo que leer (la lista),
        // pero ninguna parada elegida, así que la cabecera con su nombre no
        // pinta nada. Sin esto la hoja se queda plegada (.vacia) y la lista
        // existe pero no se ve.
        function muestraPanelSuelto() {
            const sec = document.getElementById('stopSection');
            if (sec) { sec.classList.add('on'); sec.classList.add('suelto'); }
            const card = document.getElementById('stopCard');
            if (card) card.style.display = 'none';
            if (window.Sheet) window.Sheet.reveal();
        }
        async function renderCercaMeu(walkable) {
            const cont = document.getElementById('results');
            if (!cont || activeTrip || currentStop) return;
            const paradas = (nearbyStops || []).slice(0, 6);
            if (!paradas.length) return;
            const mio = ++cercaMeuSeq;

            esqueletoCercaMeu(walkable);

            const res = await Promise.allSettled(paradas.map(p => salidasDe(p)));
            // Mientras cargaba puede haber abierto una parada o empezado un
            // viaje: entonces esto ya no manda y no pisa lo suyo.
            if (mio !== cercaMeuSeq || activeTrip || currentStop) return;

            const ahora = Date.now();
            const paso = pasoMs();
            const brutas = [];
            res.forEach((r, i) => {
                if (r.status !== 'fulfilled' || !r.value) return;
                const st = paradas[i];
                const metros = st.pie || st.dist || 0;
                const aPie = paso ? metros / paso : 0;
                [...r.value]
                    .filter(d => d && d.arriveAt > ahora - 30000 && !d.caducado && !d.enMarcha)
                    // Lo que no te da tiempo a coger no es una opción: fuera. Si
                    // no, la lista se llenaba de metros a 226 m que llegaban en
                    // 40 segundos, y lo que sí podías coger -el bus de tu acera-
                    // se quedaba sin sitio. 20 s de margen: la gente aprieta.
                    .filter(d => !walkable || (d.arriveAt - ahora) / 1000 >= aPie - 20)
                    .sort((a, b) => a.arriveAt - b.arriveAt)
                    .forEach(d => brutas.push({ d, stop: st, aPie, metros }));
            });
            brutas.sort((a, b) => a.d.arriveAt - b.d.arriveAt);
            if (mio !== cercaMeuSeq) return;

            // Una boca de metro con dos accesos son dos «paradas» con las
            // MISMAS salidas: salía todo repetido (L4 La Pau dos veces, a
            // 226 m y a 266 m). Misma línea, mismo destino y menos de un
            // minuto de diferencia = el mismo tren; se queda el acceso más
            // cercano, que es el que vas a usar.
            const filas = [];
            const porLinea = new Map(), porParada = new Map();
            for (const f of brutas) {
                const gemela = filas.find(g => g.d.line === f.d.line && g.d.dest === f.d.dest
                    && Math.abs(g.d.arriveAt - f.d.arriveAt) < 60000);
                if (gemela) { if (f.metros < gemela.metros) { gemela.stop = f.stop; gemela.metros = f.metros; gemela.aPie = f.aPie; } continue; }
                // Y ninguna parada ni ninguna línea se queda la lista entera:
                // dos por cabeza. Lo útil es ver OPCIONES, no el horario de
                // una sola boca de metro.
                const kl = f.d.line + '·' + f.d.dest, kp = stopKey(f.stop);
                if ((porLinea.get(kl) || 0) >= 2 || (porParada.get(kp) || 0) >= 2) continue;
                porLinea.set(kl, (porLinea.get(kl) || 0) + 1);
                porParada.set(kp, (porParada.get(kp) || 0) + 1);
                filas.push(f);
            }

            if (!filas.length) {
                const locales = paradas.filter(p => window.Nap?.rutasCuenca?.(p));
                if (locales.length) return paradasCuenca(cont, locales);
                cont.innerHTML = `<div class="empty-state"><div class="big">🌙</div>${esc(t('Ahora mismo no sale nada de las paradas de alrededor.'))}</div>`;
                return;
            }

            const corte = filas.slice(0, 8);
            window._ahoraFilas = corte;
            let html = '';
            corte.forEach((f, i) => {
                const d = f.d, st = f.stop, metros = f.metros;
                // 🏃 solo donde significa algo: lo que llegas por poco. Lo que
                // no llegas ya no está en la lista, y marcar de apurado un bus
                // que tienes a tres minutos de sobra es ruido.
                const sobra = (d.arriveAt - ahora) / 1000 - f.aPie;
                const justo = walkable && f.aPie > 20 && sobra < 45;
                html += `
                    <button class="ahora-fila${justo ? ' justo' : ''}" style="--line:${d.color}; --i:${i}"
                            onclick="abreDesdeAhora(${i})"
                            aria-label="${esc(d.line)} ${esc(t('hacia'))} ${esc(d.dest)} · ${esc(st.name)}">
                        <span class="ahora-linea" style="background:${d.color}${d.textColor ? ';color:' + d.textColor : ''}">${esc(d.line)}</span>
                        <span class="ahora-info">
                            <span class="ahora-dest">${esc(d.dest)}</span>
                            <span class="ahora-parada">${justo ? '🏃 ' : ''}${esc(st.name)}${metros ? ' · ' + esc(fmtDist(metros)) : ''}</span>
                        </span>
                        <span class="ahora-eta">${etaHTML(d.arriveAt, d.sched, d.caducado, d.enMarcha, d.obsoleto)}</span>
                    </button>`;
            });
            const cuantas = new Set(corte.map(f => stopKey(f.stop))).size;
            cont.innerHTML =
                `<div class="ahora-cab">${esc(t(walkable ? 'Qué puedes coger ahora' : 'Qué sale de esta zona'))}` +
                `<span class="ahora-sub">${esc(t('{n} paradas de alrededor', { n: cuantas }))}</span></div>` +
                html +
                `<div class="ahora-pie">${esc(t('Toca el mapa para ver cualquier otra parada'))}</div>`;
            muestraPanelSuelto();
        }

        // Una fila lleva a su parada: ahí está su ficha entera, con el
        // itinerario y la elección de bajada que ya conoces.
        function abreDesdeAhora(i) {
            const f = (window._ahoraFilas || [])[i];
            if (!f) return;
            map.setView([f.stop.lat, f.stop.lon], 17);
            fetchArrivals(f.stop);
        }
        window.abreDesdeAhora = abreDesdeAhora;

        // Cerrar lo que estuviera abierto: sin parada elegida, del panel solo
        // queda el buscador y el mapa se ve entero.
        function cierraFicha() {
            fetchSeq++;   // llegadas aún en vuelo no resucitan la ficha cerrada
            const seccion = document.getElementById('stopSection');
            if (!currentStop && document.getElementById('stopCard').style.display === 'none'
                && !(seccion && seccion.classList.contains('on'))) return;
            stopCountdown();
            currentStop = null;
            window.paradaSeleccionada = null;
            if (window.Paradas) window.Paradas.refresca();
            window._departures = [];
            muestraParada(false);
            // Las llegadas/recorrido de esa parada no quedan flotando en el
            // panel derecho tapando la guía o el mapa (foto v180 de Josep).
            const resultados = document.getElementById('results');
            if (resultados) resultados.innerHTML = '';
            setLoading(null);
            if (typeof routeLayer !== 'undefined' && routeLayer) routeLayer.clearLayers();
            if (window.Red && window.Red.destaca) window.Red.destaca([]);
            if (window.Vehiculos && window.Vehiculos.destaca) window.Vehiculos.destaca();
            if (window.Estimados && window.Estimados.destaca) window.Estimados.destaca();
            try { highlightMarkers(); } catch {}
        }

        // Las llegadas de una parada cualquiera, sin tocar la pantalla
        function fetchArrivalsPara(stop) {
            if (stop.type === 'bus') return fetchBusArrivals(stop);
            if (stop.type === 'metro') return fetchMetroArrivals(stop);
            if (stop.type === 'train') return fetchTrainArrivals(stop);
            if (stop.type === 'fgc') return fetchFgcArrivals(stop);
            if (stop.type === 'hbus') return fetchHbusArrivals(stop);
            if (stop.type === 'tram') return fetchTramArrivals(stop);
            return Promise.resolve([]);
        }

        let stopContextCache = {};
        
        async function drawStopContext(stop, departures) {
            routeLayer.clearLayers();
            if (stop.type === 'nap') return; // solo se conoce el patrón de la expedición elegida
            
            const lines = [...new Set(departures.map(d => d.line))].filter(Boolean).slice(0, 10);
            if (lines.length === 0) return;
            
            let kind = 'B';
            if (stop.type === 'metro') kind = 'M';
            else if (stop.type === 'tram') kind = 'T';
            else if (stop.type === 'train') kind = 'R';
            else if (stop.type === 'fgc') kind = 'F';
            else if (stop.type === 'hbus') kind = 'B';
            
            const stopKeyStr = stopKey(stop);
            if (!stopContextCache[stopKeyStr]) {
                const results = await Promise.allSettled(lines.map(line => lineStops(line, kind)));
                stopContextCache[stopKeyStr] = results.map((r, i) => r.status === 'fulfilled' && r.value ? { line: lines[i], stops: r.value } : null).filter(Boolean);
            }
            
            const contextLines = stopContextCache[stopKeyStr];
            if (activeRoute || !currentStop || stopKey(currentStop) !== stopKeyStr) return; // cambió de parada
            
            contextLines.forEach(({ line, stops }) => {
                if (!stops || stops.length < 2) return;
                
                const dep = departures.find(d => d.line === line);
                const col = dep && dep.color ? (dep.color.startsWith('#') ? dep.color : '#' + dep.color) : '#1a73e8';
                const pts = stops.map(s => [s.lat, s.lon]);

                // Unir las paradas con una recta solo vale si vienen en el orden
                // del recorrido. En bus sí (TMB las da por ORDRE), pero en tren,
                // metro, FGC y tram no: las de FGC salen agregadas de los viajes
                // de hoy y el orden es aproximado, así que al unirlas salía un
                // abanico de rectas larguísimas cruzando media comarca. Esas
                // redes ya las dibuja network.js con su trazado de verdad, así
                // que aquí solo se marcan las paradas y se engorda su línea.
                const tieneTrazado = ['fgc', 'train', 'metro', 'tram'].includes(stop.type);
                if (!tieneTrazado) {
                    // Geometría real de la línea si la red la tiene; si no,
                    // discontinuo honesto, nunca recta disfrazada de línea.
                    const real = window.Red && window.Red.trazadoEntre
                        ? window.Red.trazadoEntre(line, stops[0], stops[stops.length - 1]) : null;
                    if (real) {
                        L.polyline(real.pts, { color: '#ffffff', weight: 6, opacity: 0.8, interactive: false }).addTo(routeLayer);
                        L.polyline(real.pts, { color: col, weight: 3, opacity: 1, interactive: false }).addTo(routeLayer);
                    } else {
                        L.polyline(pts, { color: col, weight: 3, opacity: .45, dashArray: '3,9', interactive: false }).addTo(routeLayer);
                    }
                } else if (window.Red && window.Red.destaca) {
                    window.Red.destaca(lines);
                }
                
                stops.forEach(s => {
                    L.circleMarker([s.lat, s.lon], {
                        keyboard: false,
                        radius: 4,
                        fillColor: '#ffffff',
                        fillOpacity: 1,
                        color: col,
                        weight: 2,
                        interactive: true
                    }).bindPopup(`<b>${esc(s.name)}</b><br><small>${esc(t('Línea'))} ${esc(line)}</small>`).addTo(routeLayer);
                });
            });
        }

        /* ===================== 15. NAVEGACIÓN EN VIVO ("Iniciar trayecto") ===================== */
        // Proyección plana local (metros) válida para el área metropolitana de Barcelona
        const REF_LAT = 41.4;
        const M_PER_DEG_LAT = 110540;
        const M_PER_DEG_LON = 111320 * Math.cos(REF_LAT * Math.PI / 180);
        const toXY = (lat, lon) => [lon * M_PER_DEG_LON, lat * M_PER_DEG_LAT];
        const lerpPt = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

        let tripLayer = null, tripDoneLayer = null, tripRestLayer = null, tripFlowLayer = null, tripSinLayer = null;
        let activeTrip = null; // { it, rt, follow, offCount, arrived, watchId }

        // Une la geometría de todos los tramos en una sola polilínea con distancias acumuladas
        function buildRoutePoints(it) {
            const pts = [], legIdx = [];
            it.legs.forEach((l, li) => {
                const p = l._pts || ((l.legGeometry && l.legGeometry.points) ? decodePolyline(l.legGeometry.points) : null);
                if (!p) return;
                p.forEach((pt, k) => {
                    const last = pts[pts.length - 1];
                    if (last && k === 0 && last[0] === pt[0] && last[1] === pt[1]) return; // no dupliques la unión
                    pts.push(pt); legIdx.push(li);
                });
            });
            const cum = [0];
            for (let i = 1; i < pts.length; i++)
                cum[i] = cum[i - 1] + getDistance(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
            // a qué tramo pertenece cada trozo del trazado: el del punto en el que
            // acaba, porque la unión entre tramos se guarda una sola vez (si no, el
            // trecho entre la parada de subida y la siguiente contaba como caminata
            // y el panel seguía diciendo "camina hasta…" con el bus ya en marcha)
            const segLeg = pts.slice(1).map((_, i) => legIdx[i + 1]);
            // Qué trechos no tienen trazado real: la guía los pinta
            // discontinuos, no los funde en la línea sólida viva.
            const segSin = segLeg.map(li => { const l = it.legs[li];
                return !!(l && l.transitLeg && (l._sinTrazado || (!l._real && !(l.legGeometry && l.legGeometry.points)))); });
            return { pts, legIdx, segLeg, segSin, cum, total: cum[cum.length - 1] || 0 };
        }

        function trozosRestantes(rt, seg, pt, sin) {
            const grupos = []; let actual = null;
            for (let i = seg; i < rt.pts.length - 1; i++) {
                if (!!(rt.segSin && rt.segSin[i]) === sin) {
                    if (!actual) actual = [i === seg ? pt : rt.pts[i]];
                    actual.push(rt.pts[i + 1]);
                } else if (actual) { grupos.push(actual); actual = null; }
            }
            if (actual) grupos.push(actual);
            return grupos;
        }
        function pintaLineasGuia(rt, seg, pt) {
            if (tripDoneLayer) tripDoneLayer.setLatLngs(rt.pts.slice(0, seg + 1).concat([pt]));
            const reales = trozosRestantes(rt, seg, pt, false);
            if (tripRestLayer) tripRestLayer.setLatLngs(reales);
            if (tripFlowLayer) tripFlowLayer.setLatLngs(reales);
            if (tripSinLayer) tripSinLayer.setLatLngs(trozosRestantes(rt, seg, pt, true));
        }

        // Proyecta tu posición sobre la ruta: devuelve desvío (m), segmento y metros recorridos
        function projectOnRoute(rt, lat, lon) {
            const [px, py] = toXY(lat, lon);
            let best = { dist: Infinity, seg: 0, t: 0, along: 0 };
            for (let i = 0; i < rt.pts.length - 1; i++) {
                const [ax, ay] = toXY(rt.pts[i][0], rt.pts[i][1]);
                const [bx, by] = toXY(rt.pts[i + 1][0], rt.pts[i + 1][1]);
                const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
                let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
                t = Math.max(0, Math.min(1, t));
                const cx = ax + t * dx, cy = ay + t * dy;
                const d = Math.hypot(px - cx, py - cy);
                if (d < best.dist) best = { dist: d, seg: i, t, along: rt.cum[i] + t * Math.sqrt(len2) };
            }
            return best;
        }

        // Al arrancar el guiado, el panel de la derecha se cierra entero:
        // ficha de parada, recorrido de línea, buscador y rutas. La guía
        // (con su OK al subir y su Finalizar) queda completa a la vista y
        // el mapa libre; nada de menús tapándola como en la foto v180.
        function cierraPanelDerecho() {
            if (window.Fichas && window.Fichas.cierraVehiculo) window.Fichas.cierraVehiculo();
            cierraFicha();
            closeLineSheet();
            if (typeof cierraBuscador === 'function') cierraBuscador();
            document.getElementById('journeySection').style.display = 'none';
            if (window.Sheet) window.Sheet.repasa();
        }

        async function startTrip(i) {
            const it = journeyItins[i];
            if (!it || !journeyDest) return;
            if (!navigator.geolocation) { showError(t('Este dispositivo no tiene GPS para navegar.')); return; }
            stopTrip(true);
            // la ruta de navegación debe seguir el recorrido real, no rectas
            try { await ensureLegGeometry(it); } catch {}
            const rt = buildRoutePoints(it);
            if (rt.total === 0) { showError(t('Esta ruta no tiene trazado para navegar.')); return; }

            ensureAndenes();   // el consejo de vagón hace falta ya, no al abrir un detalle
            despiertaAudio();  // gesto del usuario: es el único momento en que el navegador deja crear el audio
            pintaBotonSonido();
            if (!tripLayer) tripLayer = L.layerGroup().addTo(map);
            tripLayer.clearLayers();
            routeLayer.clearLayers(); // fuera la vista previa; ahora manda la navegación
            // LO QUE QUEDA, VIVO; LO ANDADO, APAGADO. El trazado pendiente va
            // con los colores del arcoíris y latiendo, como el faro del
            // destino, y por encima corre una línea de puntos hacia delante
            // que dice de un vistazo en qué sentido vas. Lo ya recorrido se
            // queda en gris y a media tinta: así el mapa, sin leer nada,
            // cuenta cuánto llevas y cuánto falta.
            tripDoneLayer = L.polyline([], { color: '#7a828c', weight: 6, opacity: .62, lineJoin: 'round', lineCap: 'round', className: 'ruta-hecha' }).addTo(tripLayer);
            tripRestLayer = L.polyline(rt.pts, { color: '#0a84ff', weight: 6, opacity: .95, lineJoin: 'round', lineCap: 'round', className: 'ruta-viva' }).addTo(tripLayer);
            tripFlowLayer = L.polyline(rt.pts, { color: '#fff', weight: 2.6, opacity: .85, lineCap: 'round', interactive: false, className: 'ruta-flujo' }).addTo(tripLayer);
            tripSinLayer = L.polyline([], { color: '#0a84ff', weight: 5, opacity: .45, dashArray: '3,9', lineJoin: 'round', lineCap: 'round', className: 'ruta-sin-trazado' }).addTo(tripLayer);
            tripSinLayer.bindPopup(`<small>${esc(t('Sin trazado en los datos: recorrido aproximado entre paradas'))}</small>`);
            pintaLineasGuia(rt, 0, rt.pts[0]);
            if (userPos) pintaMiPosicion(userPos.lat, userPos.lon); // tu única marca; nada en el origen inventado

            activeTrip = { it, rt, follow: true, offCount: 0, arrived: false, watchId: null,
                           etaPlan: it.endTime };   // contra esto se mide el retraso
            // Máquina de estados del guiado (viaje.js): progreso monótono y
            // embarque detectado; sin ella, al montar, la proyección caía en
            // el tramo a pie solapado y mandaba volver a la parada.
            activeTrip.paradasViaje = [];
            activeTrip.maquina = window.Viaje ? Viaje.crea({
                pts: rt.pts, cum: rt.cum, segLeg: rt.segLeg,
                legs: it.legs.map(l => ({ transit: !!l.transitLeg })),
                paradas: activeTrip.paradasViaje
            }) : null;
            activeTrip.estado = null;
            if (activeTrip.maquina && it._directoFijado) {
                /* v238: el viaje empieza donde estás de verdad.
                 * _esperaOk true  -> en tu parada, esperando, OK al subir.
                 * _esperaOk false -> has dicho «ya voy dentro»: A BORDO.
                 * Antes el segundo caso no tocaba la máquina y arrancaba en
                 * 'pie', así que la pantalla te mandaba caminar a la parada
                 * mientras ibas sentado en el bus. Solo se corregía cuando el
                 * GPS te pillaba avanzando por la línea; bajo tierra, nunca. */
                activeTrip.maquina.fase = it._esperaOk ? 'espera' : 'bordo';
                activeTrip.estado = Viaje.tick(activeTrip.maquina, Date.now());
            }
            const btnAlt = document.querySelector('.trip-alt');
            if (btnAlt) btnAlt.style.display = it._directoFijado ? 'none' : '';
            ocultaMejora();
            map.on('dragstart', tripOnDrag);
            map.on('dragend', tripOnDragEnd);

            // marca todas las paradas de los tramos (Renfe, FGC, Hispano, metro…);
            // al tocar una se ven sus salidas y las alternativas a destino desde ella
            const tripRef = activeTrip;
            it.legs.forEach((l, li) => {
                if (!l.transitLeg) return;
                (async () => {
                    const stops = await legStops(l).catch(() => null);
                    if (!stops || activeTrip !== tripRef) return;
                    const color = l.routeColor ? '#' + l.routeColor : '#0a84ff';
                    stops.forEach(s => {
                        const m = L.circleMarker([s.lat, s.lon], { keyboard: false, radius: 6, color, fillColor: '#fff', fillOpacity: 1, weight: 3 })
                            .bindPopup(`<div class="dep-pop"><div class="dep-pop-h">${esc(s.name)}</div><div class="dep-note">🔎 ${t('Buscando salidas…')}</div></div>`, { autoPan: false, maxWidth: 260 })
                            .addTo(tripLayer);
                        m.on('popupopen', () => onTripStopTap(li, s, m));
                    });
                })();
            });

            preparaParadasTrayecto(it, rt);
            ensureCorresp().then(() => pintaInterior()).catch(() => {});
            pantallaDespierta(true);
            cierraPanelDerecho();
            document.body.classList.add('en-viaje');
            document.getElementById('tripPanel').style.display = 'block';
            midoCabecera();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            document.getElementById('tripAltPanel').style.display = 'none';
            hideTripAlert();
            const corte = rutaCortada(it);
            if (corte) showTripAlert(corte.texto || t('hoy hay una parada anulada en esta ruta'));
            updateTripPanel(0, rt.total, it.duration, projectOnRoute(rt, rt.pts[0][0], rt.pts[0][1]));
            map.setView(rt.pts[0], 17);

            pintaInterior();   // si ya abre en horizontal, panel interior ya
            activeTrip.watchId = navigator.geolocation.watchPosition(onTripPosition,
                () => { if (activeTrip) activeTrip.sinGps = true; showToast(t('⚠️ Señal GPS débil')); },
                { enableHighAccuracy: true, maximumAge: 1500, timeout: 20000 });
        }

        function onTripPosition(pos) {
            if (!activeTrip) return;
            const veniaSinGps = !!activeTrip.sinGps;
            activeTrip.ultimoFix = Date.now();
            activeTrip.sinGps = false;
            // GPS recuperado: fuera la pastilla y recálculo automático con
            // este fix (updateTripPanel/pintaEta de abajo), sin botón.
            if (veniaSinGps) hideTripAlert();
            const lat = pos.coords.latitude, lon = pos.coords.longitude;
            userPos = { lat, lon };
            const rt = activeTrip.rt;
            // Solo en «voy a cogerlo»: un GPS próximo a la bajada no
            // confirma el embarque ni da el viaje por terminado.
            if (activeTrip.it._directoFijado && activeTrip.it._esperaOk &&
                activeTrip.estado && activeTrip.estado.fase === 'espera') {
                pintaMiPosicion(lat, lon, 'persona');
                if (!activeTrip.lastProj) activeTrip.lastProj = projectOnRoute(rt, rt.pts[0][0], rt.pts[0][1]);
                if (arState.open) updateArGuide();
                return;
            }
            let proj;
            if (activeTrip.maquina) {
                const estado = Viaje.actualiza(activeTrip.maquina, {
                    lat, lon, accuracy: pos.coords.accuracy,
                    speed: pos.coords.speed, t: pos.timestamp || Date.now()
                });
                activeTrip.estado = estado;
                proj = estado.proj || projectOnRoute(rt, lat, lon);
            } else proj = projectOnRoute(rt, lat, lon);
            const segP = segmentoEn(rt, proj.along);
            const tP = rt.cum[segP + 1] > rt.cum[segP]
                ? Math.max(0, Math.min(1, (proj.along - rt.cum[segP]) / (rt.cum[segP + 1] - rt.cum[segP]))) : 0;
            proj = { ...proj, seg: segP, t: tP };
            const aBordoPre = activeTrip.estado &&
                (activeTrip.estado.fase === 'bordo' || activeTrip.estado.fase === 'bajada');
            if (aBordoPre) activeTrip.anclaGps = { t: Date.now(), along: proj.along,
                li: activeTrip.estado.legIdx };
            // Al recuperar GPS tras estimar, no saltar atrás por un temblor:
            // la marca espera en el suelo estimado hasta que el GPS lo alcanza.
            //
            // v226: pero el suelo es un desempate contra el ruido, no un
            // permiso para ignorar una medida. En el centro el GPS se cae cada
            // dos por tres, el horario va optimista y el suelo se adelantaba
            // solo: en el 47 por Via Laietana marcaba Urquinaona cuando aún
            // faltaba una calle, y seguía mintiendo hasta que la realidad lo
            // alcanzaba. Si el GPS vuelve con buena precisión y dice que vas
            // CLARAMENTE más atrás, manda el GPS: está medido, el suelo está
            // supuesto. El margen sale de la precisión del propio fix.
            const margenSuelo = Math.max(60, (Number.isFinite(pos && pos.coords && pos.coords.accuracy)
                ? pos.coords.accuracy : 40) * 1.5);
            if (aBordoPre && veniaSinGps && activeTrip.sueloAlong != null &&
                activeTrip.sueloAlong - proj.along > margenSuelo) {
                activeTrip.sueloAlong = null;   // el suelo estaba adelantado: fuera
            } else if (aBordoPre && veniaSinGps && activeTrip.sueloAlong != null &&
                proj.along < activeTrip.sueloAlong) {
                const along = Math.min(rt.total, activeTrip.sueloAlong);
                const seg = segmentoEn(rt, along);
                const tt = rt.cum[seg + 1] > rt.cum[seg]
                    ? Math.max(0, Math.min(1, (along - rt.cum[seg]) / (rt.cum[seg + 1] - rt.cum[seg]))) : 0;
                proj = { ...proj, along, seg, t: tt, dist: 0 };
            } else if (aBordoPre && activeTrip.sueloAlong != null && proj.along >= activeTrip.sueloAlong)
                activeTrip.sueloAlong = null;
            const projPt = lerpPt(rt.pts[proj.seg], rt.pts[proj.seg + 1], proj.t);

            // Una sola marca: a bordo, el vehículo sobre su línea si el
            // GPS cae cerca del trazado; si no, tu GPS real, sin inventar.
            const aBordo = activeTrip.estado &&
                (activeTrip.estado.fase === 'bordo' || activeTrip.estado.fase === 'bajada');
            // v227: un solo icono del vehículo que vas montando. El tuyo -el que
            // late- lo pinta el viaje; el del operador llega con retraso y se
            // veía «el 47» unos metros por detrás yendo tú dentro de ese 47.
            if (window.Vehiculos && window.Vehiculos.marcaMio)
                window.Vehiculos.marcaMio(aBordo ? (activeTrip.it && activeTrip.it._vehClave) || null : null);
            // Subido: ya no esperas a nadie, así que la ficha deja de contar
            // hacia tu parada. Lo que cuenta a partir de aquí es tu bajada.
            if (aBordo && window.Espera) limpiaEspera();
            const marcaPt = aBordo && proj.dist <= 120 ? projPt : [lat, lon];
            pintaMiPosicion(marcaPt[0], marcaPt[1]);
            pintaLineasGuia(rt, proj.seg, projPt);

            const remDist = Math.max(0, rt.total - proj.along);
            activeTrip.lastProj = proj;
            // v217: progreso, minutos y ETA de verdadViaje, no de
            // repartir la duración por distancia.
            const verdad = verdadViaje(proj, Date.now());
            updateTripPanel(verdad.frac, verdad.remDist, verdad.remSecs, proj, verdad);

            // a qué paso andas de verdad: se mide en los tramos a pie del trayecto
            const legAhora = activeTrip.it.legs[activeTrip.estado ? activeTrip.estado.legIdx : rt.segLeg[proj.seg]];
            if (legAhora && !legAhora.transitLeg && (pos.coords.accuracy || 99) <= 25) {
                const m0 = activeTrip.midePaso;
                if (!m0) activeTrip.midePaso = { t: Date.now(), lat, lon };
                else {
                    const dt = (Date.now() - m0.t) / 1000;
                    if (dt >= 25) {
                        const d = getDistance(m0.lat, m0.lon, lat, lon);
                        if (d > 20) apuntaPaso(d / dt);
                        activeTrip.midePaso = { t: Date.now(), lat, lon };
                    }
                }
            } else activeTrip.midePaso = null;

            if (aBordo) { activeTrip.follow = true; centraEnVisible(marcaPt); }
            else if (activeTrip.follow && !window.salidaMapa) map.panTo(marcaPt, { animate: true, duration: .5 });

            const distToDest = getDistance(lat, lon, journeyDest.lat, journeyDest.lon);
            if (!activeTrip.arrived && (remDist < 25 || distToDest < 30)) { tripArrived(); return; }

            const fase = activeTrip.estado && activeTrip.estado.fase;
            if (activeTrip.estado && activeTrip.estado.alerta === 'sentido-contrario') {
                showTripAlert(t('Parece que vas en sentido contrario: baja en la próxima parada y coge el de vuelta'));
            } else if (proj.dist > 70 && fase !== 'bordo' && fase !== 'bajada') {
                if (++activeTrip.offCount >= 2) showTripAlert(`Te has desviado ~${Math.round(proj.dist)} m de la ruta.`);
            } else { activeTrip.offCount = 0; hideTripAlert(); }

            if (arState.open) updateArGuide();
        }

        function enEspera() {
            const e = activeTrip && activeTrip.estado;
            return !!(e && e.fase === 'espera')
                || !!(activeTrip && activeTrip.it._esperaOk && e
                    && e.fase !== 'bordo' && e.fase !== 'bajada');
        }
        function preparaEspera(directo, sel, salto, horaSubida) {
            directo.legs[0]._horaSubida = horaSubida;
            const salida = sel.salida;
            if (salida) {
                const leg = directo.legs[0];
                leg.numeroTren = salida.numeroTren || null;
                leg._prevision = !salida.sched;
                leg._obsoleto = !!salida.obsoleto;
                leg._via = salida.via || null;
                const red = { rsched: renfeMDData, fgcsched: fgcSchedData, hbus: catBusData }[salida.itin.mode];
                let lista = sel.salidas || [];
                const { mode, idx } = salida.itin;
                if (red && (mode === 'hbus' || mode === 'fgcsched')) {
                    // Las tarjetas de estas redes agrupan varias salidas.
                    const todas = scheduleDepartures(red, idx, { mode, individuales: true,
                        lineFmt: mode === 'hbus' ? hbusLine : x => x, horizon: mode === 'hbus' ? 480 : 120 });
                    lista = quitaAnuladas(sel.parada, todas);
                }
                leg._otras = serviciosCompatibles(red, salida, salto, lista);
            }
        }

        // Una alternativa requiere los dos códigos en el mismo orden,
        // aunque Renfe y Rodalies usen prefijos distintos para la estación.
        function serviciosCompatibles(red, d, salto, salidas) {
            if (!red || !d?.itin || !Number.isFinite(d.arriveAt) || !salto) return [];
            const { mode, pi, k } = d.itin;
            const codigo = idx => String(red.stops[idx][0]).replace(/^(RNF|RCE):/, '');
            const ruta = red.pats[pi][2];
            if (ruta[k + salto] == null) return [];
            const origen = codigo(ruta[k]), destino = codigo(ruta[k + salto]);
            const opciones = [];
            for (const s of salidas) {
                if (!s.sched || s.caducado || s.obsoleto || s.enMarcha || s.itin?.mode !== mode ||
                    !Number.isFinite(s.arriveAt) || s.arriveAt <= d.arriveAt || !s.line) continue;
                if (d.itinKey && s.itinKey === d.itinKey) continue;
                const p = red.pats[s.itin.pi], desde = s.itin.k;
                if (!p || p[2][desde] == null || codigo(p[2][desde]) !== origen) continue;
                const hasta = p[2].findIndex((idx, j) => j > desde && codigo(idx) === destino);
                if (hasta < 0) continue;
                const cum = red._cum[s.itin.pi];
                const min = cum[hasta] - cum[desde];
                if (!(min > 0)) continue;
                opciones.push({ linea: s.line, salida: s.arriveAt, llegada: s.arriveAt + min * 60000 });
            }
            return opciones.sort((a, b) => a.salida - b.salida || a.llegada - b.llegada);
        }

        function otrasSalidas(lista, ahora) {
            const disponibles = (lista || []).filter(x => x.salida > ahora);
            const proxima = disponibles[0];
            const mejor = disponibles.reduce((a, b) => b.llegada < a.llegada ? b : a, proxima);
            return { proxima, mejor: mejor !== proxima ? mejor : null };
        }

        function relojEspera(leg, pos, eta, ahora, paso) {
            // El inicio sintético de un viaje directo sin horario no es
            // una salida anunciada. El nodo sí conserva la hora de la fuente.
            const plan = leg._obsoleto || leg._desdeMapa ? null : leg._directo
                ? (leg._horaSubida ?? leg._stops?.[0]?.arrival) : leg.startTime;
            const actual = pos && Number.isFinite(eta) && eta >= ahora - 5000;
            const parada = paso && paso.leg === leg && Number.isFinite(paso.at) && ahora - paso.desde < 50000;
            const hora = actual ? eta : parada ? paso.at : Number.isFinite(plan) ? plan : null;
            const tipo = actual ? (pos.estimado ? 'estimado' : 'directo')
                : parada || leg._vivo || leg._prevision ? 'parada' : 'horario';
            return { hora, tipo, pasada: hora != null && hora < ahora - 30000 };
        }

        function datosEspera(it, leg, ahora, paso) {
            const pos = vehiculoDelViaje(it);
            // Un último GPS de más de 50 s no es posición en vivo. Se
            // conserva su edad y, si aún es válida, la previsión del tren.
            const ultimo = !pos && /^v:/.test(it._vehClave || '') && window.Vehiculos?.etaDe(it._vehClave);
            const reciente = ultimo && !ultimo.obsoleto && !ultimo.estimado &&
                Number.isFinite(ultimo.desde) && ahora - ultimo.desde <= 150000;
            const eta = (pos || reciente) && cuentaHastaTuParada(it, leg);
            const { hora, tipo, pasada } = relojEspera(leg, pos || (reciente && { estimado: true }), eta, ahora, paso);
            const fuente = tipo === 'directo' ? t('En vivo') : tipo === 'estimado' ? t('Previsión') :
                tipo === 'parada' ? t('Previsión de parada') : t('Según horario');
            const segundos = Math.max(0, Math.ceil((hora - ahora) / 1000));
            const cuenta = hora == null ? t('Sin hora') : pasada ? t('Comprueba la salida') :
                segundos === 0 ? t('Ahora') : tipo === 'horario' ? Math.ceil(segundos / 60) + ' min' :
                window.Fichas.cuentaLargaTexto(hora, ahora);
            const texto = hora == null ? t(leg._obsoleto ? 'Dato obsoleto' : 'Sin previsión de paso') : fuente + ' · ' + fmtTime(hora);
            const indicios = [];
            let fuentePos = '';
            if (pos) {
                if (pos.paradoEn) indicios.push(t('En {s}', { s: pos.paradoEn }));
                else if (pos.siguiente) indicios.push(t('Próxima: {s}', { s: pos.siguiente }));
                if (Number.isFinite(leg.from?.lat) && Number.isFinite(leg.from?.lon)) {
                    const dist = getDistance(pos.lat, pos.lon, leg.from.lat, leg.from.lon);
                    if (Number.isFinite(dist)) indicios.push(t('{d} en línea recta', { d: fmtDist(dist) }));
                }
                if (pos.estimado) fuentePos = t('Posición calculada');
                else if (Number.isFinite(pos.desde)) fuentePos = t('GPS hace {n} s', { n: Math.max(0, Math.floor((ahora - pos.desde) / 1000)) });
            } else if (reciente) {
                fuentePos = t('Último GPS hace {n} s', { n: Math.floor((ahora - ultimo.desde) / 1000) });
                if (ultimo.paradoEn) indicios.push(t('Última posición en {s}', { s: ultimo.paradoEn }));
            }
            if (fuentePos) indicios.unshift(fuentePos);
            const destino = leg._directo ? leg._stops?.at(-1)?.arrival : leg.endTime;
            const { proxima: otra, mejor } = otrasSalidas(leg._otras, ahora);
            const ventaja = mejor ? t('{l} {h} → {f} · {m} min antes', { l: mejor.linea, h: fmtTime(mejor.salida),
                f: fmtTime(mejor.llegada), m: Math.floor((otra.llegada - mejor.llegada) / 60000) }) : '';
            const alternativa = otra ? t('Otra opción · {l} {h} → {f}', { l: otra.linea, h: fmtTime(otra.salida), f: fmtTime(otra.llegada) }) : '';
            const estado = reciente && ultimo.paradoEn ? ultimo.paradoEn : pos?.paradoEn ? t('Parado en') + ' ' + pos.paradoEn :
                pos?.siguiente && !mismoSitio(leg.from.name, pos.siguiente)
                    ? t('Próxima: {s}', { s: pos.siguiente }) : '';
            return { cuenta, texto, tipo, pasada, estado, fuentePos, sinHora: hora == null, ahora: segundos === 0,
                posicion: indicios.join(' · ') || t('Sin posición en directo'),
                destino: !leg._obsoleto && Number.isFinite(destino) && destino > Math.max(ahora, hora || 0)
                    ? fmtTime(destino) : '', alternativa, ventaja };
        }

        // Una tarjeta para la espera manual. El reloj se actualiza sin
        // reconstruir el botón de embarque ni quitarle el foco.
        function tarjetaEspera(leg, info) {
            const tren = leg.numeroTren ? t('Tren {n}', { n: leg.numeroTren }) : '';
            const via = leg._via ? t('Vía {n}', { n: leg._via }) : '';
            const sentido = leg.headsign || leg.to.name;
            const rotulo = info.pasada || info.sinHora || info.ahora
                ? t('Subida') : t('Llega a tu parada en');
            const detalle = [info.estado, info.fuentePos].filter(Boolean).join(' · ');
            const fuente = info.tipo === 'directo' && info.fuentePos ? '' : info.texto;
            return `<div class="wait-head">
                <b class="wait-line">${esc(lineaVisibleTramo(leg))}</b>
                <div><small>${esc(t('hacia'))}</small><strong>${esc(sentido)}</strong></div>
                ${tren ? `<span class="wait-number">${esc(tren)}</span>` : ''}
            </div>
            ${detalle ? `<div class="wait-status"><span class="wait-dot"></span>${esc(detalle)}</div>` : ''}
            <div class="vp-espera">
                <div class="vp-espera-rotulo">${esc(rotulo)}</div>
                <b class="vp-espera-cuenta">${esc(info.cuenta)}</b>
                <strong class="vp-espera-parada">${esc(leg.from.name)}${via ? ' · ' + esc(via) : ''}</strong>
                ${fuente ? `<small>${esc(fuente)}</small>` : ''}
            </div>
            <div class="wait-off">${esc(t('Baja en'))} <b>${esc(leg.to.name)}</b>${info.destino ? ' · ' + esc(info.destino) : ''}</div>
            ${info.alternativa ? `<div class="wait-backup">${esc(info.alternativa)} · ${esc(t('Según horario'))}${info.ventaja ? '<b>' + esc(info.ventaja) + '</b>' : ''}</div>` : ''}`;
        }

        function esperaHTML(leg, info) {
            const tren = leg.numeroTren ? t('Tren {n}', { n: leg.numeroTren }) + ' · ' :
                leg._via ? t('Vía {n}', { n: leg._via }) + ' · ' : '';
            return `<div class="wait-row">
                <div class="wait-clock"><b>${esc(info.cuenta)}</b><small>${esc(info.texto)}</small></div>
                <div class="wait-goal"><b>${esc(leg.to.name)}</b><small>${esc(tren)}${esc(info.destino ? t('Llegada prevista') + ' ' + info.destino : t('Sin hora de llegada'))}</small></div>
            </div>
            <div class="wait-position"><span class="wait-dot"></span>${esc(info.posicion)}</div>
            ${info.alternativa ? `<div class="wait-backup">${esc(info.alternativa)} · ${esc(t('Según horario'))}${info.ventaja ? '<b>' + esc(info.ventaja) + '</b>' : ''}</div>` : ''}`;
        }

        function pintaEspera() {
            const panel = document.getElementById('tripPanel');
            const caja = document.getElementById('tripEspera');
            if (!panel || !caja) return;
            const it = activeTrip?.it;
            const espera = !!(it && !activeTrip.arrived && enEspera());
            const li = activeTrip?.estado?.legIdx ?? 0;
            const leg = espera && it.legs.find((l, i) => i >= li && l.transitLeg);
            panel.classList.toggle('esperando', !!leg);
            const directa = !!(leg && it._esperaOk);
            panel.classList.toggle('espera-directa', directa);
            if (!leg) { caja.replaceChildren(); return; }
            if (directa) {
                const hex = /^[a-f0-9]{6}$/i.test(leg.routeColor) ? leg.routeColor : 'B51E3A';
                const [r, g, b] = hex.match(/../g).map(x => parseInt(x, 16));
                panel.style.setProperty('--espera-linea', '#' + hex);
                panel.style.setProperty('--espera-tinta', r * .299 + g * .587 + b * .114 > 148 ? '#111827' : '#fff');
            }
            const info = datosEspera(it, leg, Date.now(), activeTrip.vivoProximo);
            for (const el of [caja, document.getElementById('piEspera')]) {
                if (!el) continue;
                const html = directa && el === caja ? tarjetaEspera(leg, info) : esperaHTML(leg, info);
                if (el._htmlEspera === html && el.firstChild) continue;
                el._htmlEspera = html;
                el.innerHTML = html;
                el.dataset.fuente = info.tipo;
                el.classList.toggle('pasada', info.pasada);
            }
        }

        function updateTripPanel(frac, remDist, remSecs, proj, verdad) {
            // v217: si quien llama no trae la verdad calculada, se
            // calcula aquí una sola vez y manda sobre los parámetros
            // viejos (frac/remDist/remSecs quedan como compatibilidad).
            verdad = verdad || verdadViaje(proj, Date.now());
            if (verdad) { frac = verdad.frac; remDist = verdad.remDist; remSecs = verdad.remSecs; }
            // v216: esperando tu vehículo no hay progreso ni cuenta atrás
            // honestos: el % y los minutos serían inventados (la ETA es la
            // hora prevista del plan, ver pintaEta).
            const espera = enEspera();
            document.getElementById('tripFill').style.width = (espera ? 0 : frac * 100).toFixed(0) + '%';
            document.getElementById('tripPct').innerText = espera ? '—' : Math.round(frac * 100) + '%';
            document.getElementById('tripRemDist').innerText = fmtDist(remDist);
            document.getElementById('tripRemTime').innerText = espera ? '—'
                : remSecs >= 60 ? Math.round(remSecs / 60) + ' min' : Math.max(0, Math.round(remSecs)) + ' s';
            document.getElementById('tripNext').innerHTML = nextStepHTML(proj);
            pintaEta(verdad);
            avisoParadas(proj, verdad);
            pintaInterior();
            pintaEspera();
        }

        // Cada parada de cada tramo, situada sobre el trazado: así se sabe
        // cuántas quedan sin depender de que el GPS acierte el poste
        function preparaParadasTrayecto(it, rt) {
            const ref = activeTrip;
            const paradas = [];
            it.legs.forEach(async (l, li) => {
                if (!l.transitLeg) return;
                const stops = await legStops(l).catch(() => null);
                if (!stops || activeTrip !== ref) return;
                stops.forEach((st, i) => {
                    if (st.lat == null) return;
                    paradas.push({ li, nombre: st.name, lat: st.lat, lon: st.lon, code: st.code || st.stopCode || null, arrival: st.arrival != null ? st.arrival : (st.departure != null ? st.departure : null), along: projectOnRoute(rt, st.lat, st.lon).along, ultima: i === stops.length - 1 });
                });
                paradas.sort((a, b) => a.along - b.along);
                ref.paradas = paradas;
                if (ref.paradasViaje) { ref.paradasViaje.length = 0; ref.paradasViaje.push(...paradas); }
                if (activeTrip === ref) { ref.verdad = null; pintaInterior(); }
            });
        }

        // "Quedan 4 paradas" y, en la penúltima, el aviso del timbre (con
        // vibración y voz: en el bus no se mira la pantalla)
        function avisoParadas(proj, verdad) {
            const caja = document.getElementById('tripStops');
            if (!caja || !activeTrip) return;
            const rt = activeTrip.rt, it = activeTrip.it;
            const li = activeTrip.estado ? activeTrip.estado.legIdx : rt.segLeg[proj.seg];
            const leg = it.legs[li];
            const faseAviso = activeTrip.estado && activeTrip.estado.fase;
            verdad = verdad || activeTrip.verdad || verdadViaje(proj, Date.now());
            // v216 P0: el timbre solo a bordo/bajada. Esperando en la parada
            // (o andando hacia ella) no se pulsa ningún timbre.
            if (!leg || !leg.transitLeg || !verdad || !verdad.paradas.length
                || (faseAviso !== 'bordo' && faseAviso !== 'bajada')) {
                caja.textContent = ''; caja.classList.remove('timbre'); return;
            }
            const esBus = leg.mode === 'BUS';
            // v251: si el GPS cae lejos del recorrido de este tramo, no se
            // sabe cuántas paradas faltan. Decirlo es la única respuesta
            // honesta: un «pulsa el timbre» equivocado te deja en la calle
            // que no es, y ese es peor servicio que no decir nada.
            if (verdad.fueraDeRuta) {
                caja.innerHTML = '🚏 ' + esc(t('No sé por dónde vas en este {l}: el GPS cae lejos de su recorrido',
                    { l: leg.routeShortName || t('transporte') }));
                caja.classList.remove('timbre');
                return;
            }
            // paradas que quedan por delante, contando aquella en la que bajas
            const n = verdad.futuras.length;
            const min = verdad.minutosBajar;
            let txt, timbre = false;
            if (n === 0) {
                txt = t('Bájate aquí: {x}', { x: leg.to.name });
                timbre = true;
            } else if (n === 1) {
                txt = esBus ? t('La próxima es la tuya: pulsa el timbre') : t('La próxima es la tuya: prepárate');
                timbre = true;
            } else {
                txt = t('Quedan {n} paradas · bajas en {x}', { n, x: leg.to.name })
                    + (min != null ? ' · ' + t('~{m} min', { m: min }) : '');
            }
            caja.innerHTML = (timbre ? '🔔 ' : '🚏 ') + esc(txt)
                + (n <= 1 ? ` <button type="button" class="trip-ok trip-bajado" onclick="confirmaBajada()">${esc(t('He bajado'))}</button>` : '');
            caja.classList.toggle('timbre', timbre);
            // cada aviso, una sola vez por tramo
            const clave = li + ':' + n;
            activeTrip.avisado = activeTrip.avisado || {};
            if (timbre && !activeTrip.avisado[clave]) {
                activeTrip.avisado[clave] = true;
                avisa('timbre', n === 1 ? [180, 80, 180] : [300]);
                dilo(txt);
            }

            // AVISO POR TIEMPO, no solo por paradas. Contar paradas sirve en el
            // bus, donde van a dos minutos una de otra; en el tren de Maçanet
            // una parada son quince minutos y «la próxima es la tuya» llega o
            // demasiado pronto para hacer caso o demasiado tarde para recoger
            // las cosas. Así que con tres minutos por delante se avisa igual,
            // aunque queden varias paradas.
            if (!timbre && min != null && min <= 3 && !activeTrip.avisado['t' + li]) {
                activeTrip.avisado['t' + li] = true;
                const aviso = t('En {m} min te bajas en {x}: prepárate', { m: min, x: leg.to.name });
                caja.innerHTML = '🔔 ' + esc(aviso);
                caja.classList.add('timbre');
                avisa('timbre', [180, 80, 180]);
                dilo(aviso);
            }
        }

        // Cuánto falta para la parada de bajada de ESTE tramo: el de
        // verdadViaje (llegada a tu parada - ahora), el mismo minuto
        // que HUD, interior y ficha. Sin cuenta paralela.
        function minutosHastaBajar(proj, li) {
            if (!activeTrip) return null;
            const v = (activeTrip.verdad && activeTrip.verdad.li === li)
                ? activeTrip.verdad : verdadViaje(proj, Date.now());
            return v ? v.minutosBajar : null;
        }

        /* ---------------- SONIDOS Y VIBRACIÓN ----------------------------
           En marcha el móvil está en el bolsillo o en la mano, mirando la
           calle y no la pantalla. Un aviso que solo se pinta no existe.

           Son tonos generados al vuelo, no ficheros: pesan cero, suenan sin
           cobertura y no hay nada que cachear. Cada aviso tiene el suyo, para
           que se distingan sin mirar:
             timbre → tres pulsos secos: prepárate, que te bajas
             bueno  → dos notas subiendo: hay forma de llegar antes
             ojo    → dos notas bajando: algo va mal en tu ruta
             fin    → tres notas subiendo: has llegado
           El contexto de audio se crea al pulsar «Iniciar trayecto», que es un
           gesto del usuario: creado antes, el navegador lo deja mudo. */
        const SONIDOS = {
            timbre: { notas: [[988, .07], [0, .05], [988, .07], [0, .05], [988, .09]], vol: .22 },
            bueno:  { notas: [[880, .11], [1319, .19]], vol: .18 },
            ojo:    { notas: [[523, .14], [392, .22]], vol: .20 },
            fin:    { notas: [[659, .11], [880, .11], [1175, .26]], vol: .18 }
        };
        const SONIDO_KEY = 'somhi_sonido';
        let audioCtx = null;
        function sonidoOn() {
            try { return localStorage.getItem(SONIDO_KEY) !== '0'; } catch { return true; }
        }
        function cambiaSonido() {
            const nuevo = !sonidoOn();
            try { localStorage.setItem(SONIDO_KEY, nuevo ? '1' : '0'); } catch {}
            pintaBotonSonido();
            if (nuevo) sonido('bueno');            // para oír lo que se acaba de encender
            else { try { speechSynthesis.cancel(); } catch {} }
        }
        function pintaBotonSonido() {
            const b = document.getElementById('tripSound');
            if (!b) return;
            const on = sonidoOn();
            b.textContent = on ? '🔔' : '🔕';
            b.classList.toggle('off', !on);
            b.setAttribute('aria-pressed', String(on));
            b.title = on ? t('Avisos con sonido y voz') : t('Avisos en silencio');
        }
        function despiertaAudio() {
            try {
                audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
                if (audioCtx.state === 'suspended') audioCtx.resume();
            } catch { audioCtx = null; }
        }
        function sonido(cual) {
            if (!sonidoOn()) return;
            const def = SONIDOS[cual];
            if (!def) return;
            despiertaAudio();
            if (!audioCtx) return;
            let t0 = audioCtx.currentTime + .02;
            def.notas.forEach(([hz, dur]) => {
                if (hz) {
                    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
                    osc.type = 'sine';
                    osc.frequency.value = hz;
                    // entrada y salida suaves: un tono que arranca en seco chasca
                    g.gain.setValueAtTime(0, t0);
                    g.gain.linearRampToValueAtTime(def.vol, t0 + .012);
                    g.gain.setValueAtTime(def.vol, t0 + dur - .04);
                    g.gain.linearRampToValueAtTime(0, t0 + dur);
                    osc.connect(g).connect(audioCtx.destination);
                    osc.start(t0); osc.stop(t0 + dur + .01);
                }
                t0 += dur;
            });
        }
        // Sonido y vibración van juntos: el que lleva el móvil en silencio
        // tiene la vibración, y el que lo lleva en el bolsillo tiene el tono.
        function avisa(cual, patron) {
            sonido(cual);
            if (sonidoOn() && navigator.vibrate && patron) navigator.vibrate(patron);
        }

        // La voz del propio móvil: en el bus, con el móvil en el bolsillo, es lo
        // único que llega. Solo para los avisos de bajada.
        function dilo(texto) {
            try {
                if (!window.speechSynthesis || !sonidoOn()) return;
                const v = new SpeechSynthesisUtterance(String(texto).replace(/<[^>]+>/g, ''));
                v.lang = lang === 'ca' ? 'ca-ES' : lang === 'en' ? 'en-GB' : 'es-ES';
                v.rate = 1;
                speechSynthesis.cancel();
                speechSynthesis.speak(v);
            } catch { /* sin voz, queda la vibración */ }
        }

        function nextStepHTML(proj) {
            const rt = activeTrip.rt, it = activeTrip.it;
            const estado = activeTrip.estado;
            const leg = it.legs[estado ? estado.legIdx : rt.segLeg[proj.seg]];
            if (!leg) return '';
            if (!leg.transitLeg) {
                const nextTransit = it.legs.slice((estado?.legIdx ?? rt.segLeg[proj.seg]) + 1).find(l => l.transitLeg);
                if (nextTransit) {
                    const c = nextTransit.routeColor ? '#' + nextTransit.routeColor : '#0a84ff';
                    const vp = activeTrip.vivoProximo;
                    const cuando = (vp && vp.leg === nextTransit) ? vp.at : nextTransit.startTime;
                    const mins = Math.round((cuando - Date.now()) / 60000);
                    const reloj = estado?.fase !== 'espera' && mins >= 0 && mins <= 90
                        ? ` · <b>${esc(mins <= 0 ? t('ya') : t('en {m} min', { m: mins }))}</b>${(vp && vp.leg === nextTransit) ? ' 📡' : ''}` : '';
                    // DÓNDE PONERSE EN EL ANDÉN, antes de subir y no después.
                    // El consejo de vagón se calcula para salir bien en la
                    // bajada, pero de nada sirve enseñarlo cuando ya estás
                    // dentro: el momento de elegir cabeza o cola es mientras
                    // caminas por el andén.
                    const tipS = wagonTip(it, it.legs.indexOf(nextTransit));
                    const sube = tipS
                        ? ` <span class="trip-wagon">🚉 ${esc(t('sube {z}', { z: t(tipS.zone.txt) }))}</span>` : '';
                    const verbo = (estado && estado.fase === 'espera') ? 'Espera en {x} y sube al' : '🚶 Camina hasta {x} y sube al';
                    return t(verbo, { x: `<b>${esc(nextTransit.from.name)}</b>` }) +
                        ` <span class="trip-next-badge" style="background:${c}">${esc(lineaVisibleTramo(nextTransit))}</span>${reloj}${sube}`;
                }
                return t('🚶 Sigue caminando hasta {x}', { x: `<b>${esc(journeyDest.name)}</b>` });
            }
            const c = leg.routeColor ? '#' + leg.routeColor : '#0a84ff';
            if (estado?.fase === 'espera' && !it._esperaOk) {
                return t('Espera en {x} y sube al', { x: '<b>' + esc(leg.from.name) + '</b>' }) +
                    ' <span class="trip-next-badge" style="background:' + c + '">' + esc(lineaVisibleTramo(leg)) + '</span>';
            }
            if (it._esperaOk && (!estado || (estado.fase !== 'bordo' && estado.fase !== 'bajada'))) {
                return `<button type="button" class="trip-ok" onclick="confirmaEmbarqueOk()">${esc(t('OK · Ya he subido'))}</button>`;
            }
            const tip = wagonTip(it, rt.segLeg[proj.seg]);
            const wagon = tip ? ` <span class="trip-wagon">🚇 ${esc(t(tip.zone.label))}</span>` : '';
            return `<span class="trip-next-badge" style="background:${c}">${esc(lineaVisibleTramo(leg))}</span> ${t('Baja en')} <b>${esc(leg.to.name)}</b>${wagon}`;
        }

        // OK «Ja he pujat»: tu palabra manda sobre el GPS y arranca a bordo
        // en la línea fijada, sin recalcular nada.
        function confirmaEmbarqueOk() {
            if (!activeTrip || !activeTrip.maquina) return;
            const li = activeTrip.it.legs.findIndex(l => l.transitLeg);
            activeTrip.estado = Viaje.confirmaEmbarque(activeTrip.maquina, li >= 0 ? li : undefined);
            if (window.Espera) limpiaEspera();
            pintaEspera();
            if (userPos) { pintaMiPosicion(userPos.lat, userPos.lon); centraEnVisible([userPos.lat, userPos.lon]); } // ya eres el tren, centrado
            if (activeTrip.lastProj) updateTripPanel(
                Math.max(0, Math.min(1, activeTrip.lastProj.along / activeTrip.rt.total)),
                Math.max(0, activeTrip.rt.total - activeTrip.lastProj.along),
                activeTrip.lastRemSecs != null ? activeTrip.lastRemSecs : activeTrip.it.duration,
                activeTrip.lastProj);
            else document.getElementById('tripNext').innerHTML =
                nextStepHTML(projectOnRoute(activeTrip.rt, activeTrip.rt.pts[0][0], activeTrip.rt.pts[0][1]));
            pintaInterior();
        }

        // «He baixat» (confirmaBajada, sin argumentos): tu palabra cierra el tramo. Si el destino era la
        // parada, el viaje se cierra directo; si queda andar, pie-final;
        // si hay transbordo, a pie hacia el siguiente transporte.
        function confirmaBajada() {
            if (!activeTrip || !activeTrip.maquina || !window.Viaje || !Viaje.confirmaBajada) return;
            activeTrip.estado = Viaje.confirmaBajada(activeTrip.maquina);
            const fase = activeTrip.estado.fase;
            if (fase === 'llegado') {
                tripArrived();
                stopTrip();   // llegado también limpia panel y faro
                showToast(t('🎉 ¡Has llegado!'));
                return;
            }
            if (activeTrip.lastProj) updateTripPanel(
                Math.max(0, Math.min(1, activeTrip.lastProj.along / activeTrip.rt.total)),
                Math.max(0, activeTrip.rt.total - activeTrip.lastProj.along),
                activeTrip.lastRemSecs != null ? activeTrip.lastRemSecs : activeTrip.it.duration,
                activeTrip.lastProj);
            pintaInterior();
        }
        window.confirmaBajada = confirmaBajada;

        // Mientras andas hacia la parada, tu vehículo en directo (cada 20 s), y el
        // aviso de si estás esperando en la del sentido contrario: en el Eixample
        // las dos están a veinte metros, una a cada lado de la calle
        setInterval(async () => {
            if (document.hidden) return;
            if (!activeTrip || !activeTrip.lastProj) return;
            const { it, rt, lastProj } = activeTrip;
            const li = activeTrip.estado ? activeTrip.estado.legIdx : rt.segLeg[lastProj.seg];
            if ((it.legs[li] || {}).transitLeg) return;      // ya vas dentro
            if (activeTrip.estado && (activeTrip.estado.fase === 'bordo' || activeTrip.estado.fase === 'bajada')) return;
            const prox = it.legs.slice(li + 1).find(l => l.transitLeg);
            if (!prox) return;
            const vivo = await legLive(prox).catch(() => null);
            if (!activeTrip || activeTrip.it !== it || !activeTrip.lastProj) return;
            activeTrip.vivoProximo = vivo ? { leg: prox, at: vivo.at, desde: Date.now() } : null;
            if (enEspera()) pintaEspera();
            document.getElementById('tripNext').innerHTML = nextStepHTML(activeTrip.lastProj);
            await avisaSentidoContrario(prox);
        }, 20000);

        async function avisaSentidoContrario(leg) {
            if (!activeTrip || activeTrip.avisoSentido || !userPos) return;
            const code = (leg.from || {}).stopCode;
            if (!code || leg.mode !== 'BUS' || leg.from.lat == null) return;
            const aLaTuya = getDistance(userPos.lat, userPos.lon, leg.from.lat, leg.from.lon);
            if (aLaTuya < 35) return;                        // ya estás en la buena
            const todas = await ensureTmbStops().catch(() => []);
            const linea = String(leg.routeShortName || '').toUpperCase();
            const gemela = todas.find(x => String(x[0]) !== String(code) && !String(x[0]).startsWith('m') &&
                (x[5] || []).some(l => String(l).toUpperCase() === linea) &&
                getDistance(leg.from.lat, leg.from.lon, x[2], x[3]) < 90 &&
                getDistance(userPos.lat, userPos.lon, x[2], x[3]) < 35);
            if (!gemela) return;
            activeTrip.avisoSentido = true;
            const txt = t('Esa parada es la del otro sentido: la tuya es {x}, al otro lado', { x: leg.from.name });
            showTripAlert(txt);
            dilo(txt);
        }

        // --- MODO TÚNEL: SEGUIR TU VEHÍCULO CUANDO NO HAY GPS ---
        // Bajo tierra el GPS no da nada y el panel se quedaba congelado. Al subir
        // se apunta en qué vehículo vas (el tren por su codi_servei, el bus por su
        // id_bus, el de FGC por su viaje) y se le pregunta a la parada de bajada a
        // qué hora llega ese mismo vehículo.
        async function fichaVehiculo(leg) {
            try {
                if (leg.agencyName === 'FGC') {
                    const cod = String((leg.from || {}).codigo || '').split(':').pop();
                    const rt = await fgcRt();
                    const v = rt.map(x => ({ x, p: x.paradas.find(q => q.estacion === cod) }))
                        .filter(y => y.p && (y.p.sale || y.p.llega))
                        .sort((a, b) => Math.abs((a.p.sale || a.p.llega) - leg.startTime) - Math.abs((b.p.sale || b.p.llega) - leg.startTime))[0];
                    return v && Math.abs((v.p.sale || v.p.llega) - leg.startTime) < 10 * 60000 ? { tipo: 'fgc', id: v.x.id } : null;
                }
                if (leg.mode === 'SUBWAY' && (leg.from || {}).stopCode) {
                    const res = await fetch(`${RELAY}/tmb/v1/imetro/estacions/${leg.from.stopCode}`, { cache: 'no-store' });
                    const vias = res.ok ? await res.json() : [];
                    const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
                    let mejor = null;
                    (Array.isArray(vias) ? vias : []).forEach(v => (v.propers_trens || []).forEach(tr => {
                        if (tr.nom_linia !== leg.routeShortName) return;
                        if (leg.headsign && norm(tr.desti_trajecte) !== norm(leg.headsign)) return;
                        const at = Date.now() + tr.temps_restant * 1000;
                        if (!mejor || Math.abs(at - leg.startTime) < Math.abs(mejor.at - leg.startTime)) mejor = { at, id: tr.codi_servei };
                    }));
                    return mejor && Math.abs(mejor.at - leg.startTime) < 6 * 60000 ? { tipo: 'metro', id: mejor.id, linea: leg.routeShortName } : null;
                }
                if (leg.mode === 'BUS' && (leg.from || {}).stopCode) {
                    const deps = await liveBusArrivals({ code: leg.from.stopCode });
                    const d = deps.filter(x => String(x.line) === String(leg.routeShortName) && x.idBus)
                        .sort((a, b) => Math.abs(a.arriveAt - leg.startTime) - Math.abs(b.arriveAt - leg.startTime))[0];
                    return d && Math.abs(d.arriveAt - leg.startTime) < 6 * 60000 ? { tipo: 'bus', id: d.idBus, linea: d.line } : null;
                }
            } catch { /* sin ficha, se sigue con el GPS */ }
            return null;
        }

        // A qué hora llega tu vehículo a la parada en la que bajas
        async function llegadaDeTuVehiculo(leg, ficha) {
            try {
                if (ficha.tipo === 'fgc') {
                    const cod = String((leg.to || {}).codigo || '').split(':').pop();
                    const v = (await fgcRt()).find(x => x.id === ficha.id);
                    const p = v && v.paradas.find(q => q.estacion === cod);
                    return p ? (p.llega || p.sale) : null;
                }
                if (ficha.tipo === 'metro' && (leg.to || {}).stopCode) {
                    const res = await fetch(`${RELAY}/tmb/v1/imetro/estacions/${leg.to.stopCode}`, { cache: 'no-store' });
                    const vias = res.ok ? await res.json() : [];
                    let at = null;
                    (Array.isArray(vias) ? vias : []).forEach(v => (v.propers_trens || []).forEach(tr => {
                        if (String(tr.codi_servei) === String(ficha.id)) at = Date.now() + tr.temps_restant * 1000;
                    }));
                    return at;
                }
                if (ficha.tipo === 'bus' && (leg.to || {}).stopCode) {
                    const res = await fetch(`${RELAY}/tmb/v1/itransit/bus/parades/${leg.to.stopCode}`, { cache: 'no-store' });
                    const data = res.ok ? await res.json() : null;
                    const parada = (((data || {}).parades || [])[0]) || {};
                    let at = null;
                    (parada.linies_trajectes || []).forEach(l => (l.propers_busos || []).forEach(b => {
                        if (String(b.id_bus) === String(ficha.id)) at = b.temps_arribada;
                    }));
                    return at;
                }
            } catch { /* nada: se sigue con lo que haya */ }
            return null;
        }

        // el trozo de trazado donde caen esos metros recorridos
        function segmentoEn(rt, along) {
            for (let i = 1; i < rt.cum.length; i++) if (rt.cum[i] >= along) return i - 1;
            return Math.max(0, rt.cum.length - 2);
        }

        // v202: sin GPS a bordo, la posición sigue estimándose sobre la
        // línea según el horario del tramo, anclada al último fix real
        // (conserva el retraso observado) y sin pasar de tu parada de
        // bajada. Al volver el GPS, sueloAlong impide saltar atrás.
        function alongSegunHorario(leg, paradas, t) {
            const pts = (paradas || []).filter(q => q && q.along != null)
                .map(q => ({ along: q.along, t: q.departure || q.arrival || q.time || null }))
                .filter(q => q.t).sort((a, b) => a.t - b.t);
            if (pts.length >= 2) {
                if (t <= pts[0].t) return pts[0].along;
                for (let i = 1; i < pts.length; i++) {
                    if (t <= pts[i].t) {
                        const f = (t - pts[i - 1].t) / Math.max(1, pts[i].t - pts[i - 1].t);
                        return pts[i - 1].along + (pts[i].along - pts[i - 1].along) * f;
                    }
                }
                return pts[pts.length - 1].along;
            }
            return null;
        }
        function estimaAlongSinGps(leg, paradas, ancla, ahora, suelo, techo) {
            if (!leg || !ancla) return suelo;
            const ini = paradas && paradas.length ? paradas[0].along : suelo;
            const fin = techo != null ? techo : (paradas && paradas.length ? paradas[paradas.length - 1].along : suelo);
            const schedAhora = alongSegunHorario(leg, paradas, ahora);
            const schedAncla = alongSegunHorario(leg, paradas, ancla.t);
            let est;
            if (schedAhora != null && schedAncla != null)
                est = ancla.along + Math.max(0, schedAhora - schedAncla);
            else {
                const t0 = leg.startTime || ancla.t, t1 = leg.endTime || (t0 + (leg.duration || 0) * 1000);
                const frac = t1 > t0 ? Math.max(0, Math.min(1, (ahora - t0) / (t1 - t0))) : 0;
                const fracAncla = t1 > t0 ? Math.max(0, Math.min(1, (ancla.t - t0) / (t1 - t0))) : 0;
                est = ancla.along + Math.max(0, (fin - ini) * (frac - fracAncla));
            }
            return Math.max(suelo, Math.min(fin, est));
        }
        function avanzaEstimadoSinGps() {
            if (!activeTrip || activeTrip.arrived || !activeTrip.lastProj || !aBordoAhora()) return false;
            if (Date.now() - (activeTrip.ultimoFix || 0) < 8000) return false;
            const { it, rt, lastProj } = activeTrip;
            const li = activeTrip.estado.legIdx;
            const leg = it.legs[li];
            if (!leg || !leg.transitLeg) return false;
            const paradas = (activeTrip.paradas || []).filter(q => q.li === li)
                .sort((a, b) => a.along - b.along);
            const ancla = activeTrip.anclaGps && activeTrip.anclaGps.li === li
                ? activeTrip.anclaGps : { t: activeTrip.ultimoFix || Date.now(), along: lastProj.along };
            const techo = paradas.length ? paradas[paradas.length - 1].along : rt.total;
            const along = estimaAlongSinGps(leg, paradas, ancla, Date.now(), lastProj.along, techo);
            const seg = segmentoEn(rt, along);
            const tt = rt.cum[seg + 1] > rt.cum[seg]
                ? Math.max(0, Math.min(1, (along - rt.cum[seg]) / (rt.cum[seg + 1] - rt.cum[seg]))) : 0;
            const proj = { seg, t: tt, along, dist: 0 };
            const pt = lerpPt(rt.pts[seg], rt.pts[seg + 1], tt);
            activeTrip.lastProj = proj;
            activeTrip.sueloAlong = along;
            activeTrip.sinGps = true;
            // Sin GPS seguimos estimando, y el icono del operador sigue
            // apagado: si no, al perder señal reaparecía el segundo autobús.
            if (window.Vehiculos && window.Vehiculos.marcaMio)
                window.Vehiculos.marcaMio((activeTrip.it && activeTrip.it._vehClave) || null);
            pintaMiPosicion(pt[0], pt[1], null, true);
            pintaLineasGuia(rt, seg, pt);
            const restante = Math.max(0, rt.total - along);
            const verdad = verdadViaje(proj, Date.now());
            updateTripPanel(verdad.frac, restante, verdad.remSecs, proj, verdad);
            centraEnVisible(pt);
            showTripAlert(t('Sin señal GPS: posición estimada según el horario'), true);
            return true;
        }
        setInterval(avanzaEstimadoSinGps, 2000);
        // En el andén el móvil puede estar inmóvil. El tren sigue avanzando.
        setInterval(() => {
            if (document.hidden || !activeTrip || !enEspera()) return;
            pintaInterior();
            pintaEspera();
        }, 1000);

        // Sin GPS desde hace medio minuto: el panel avanza con el vehículo
        setInterval(async () => {
            if (!activeTrip || !activeTrip.lastProj || activeTrip.arrived || enEspera()) return;
            const { it, rt, lastProj } = activeTrip;
            const li = rt.segLeg[lastProj.seg];
            const leg = it.legs[li];
            if (!leg || !leg.transitLeg) return;
            if (Date.now() - (activeTrip.ultimoFix || 0) < 30000) return;   // el GPS va bien
            if (!activeTrip.vehiculo || activeTrip.vehiculo.li !== li) {
                const ficha = await fichaVehiculo(leg);
                if (!activeTrip) return;
                activeTrip.vehiculo = ficha ? { ...ficha, li } : { li, tipo: null };
            }
            if (!activeTrip.vehiculo.tipo) {
                if (activeTrip.maquina) {
                    const estado = Viaje.tick(activeTrip.maquina, Date.now());
                    activeTrip.estado = estado;
                    if (estado.sinSenal) showTripAlert(t('Sin señal GPS: sigo con tu última posición'), true);
                }
                return;
            }
            const llega = await llegadaDeTuVehiculo(leg, activeTrip.vehiculo);
            if (!activeTrip || !llega) return;
            // dónde vas, según el tiempo que falta para llegar a la parada de bajada
            const paradas = activeTrip.paradas || [];
            const deTramo = paradas.filter(p => p.li === li);
            const ini = deTramo.length ? deTramo[0].along : rt.cum[lastProj.seg];
            const fin = deTramo.length ? deTramo[deTramo.length - 1].along : rt.total;
            const total = Math.max(1, llega - leg.startTime);
            const frac = Math.max(0, Math.min(1, (Date.now() - leg.startTime) / total));
            const along = ini + (fin - ini) * frac;
            const proj = { seg: segmentoEn(rt, along), along, dist: 0, t: 0 };
            activeTrip.lastProj = proj;
            activeTrip.sinGps = true;
            // v217: la llegada en directo de tu vehículo entra en
            // verdadViaje y desplaza HUD, interior y ficha a la vez.
            activeTrip.etaVehiculoVivo = { li, at: llega, t: Date.now() };
            const restante = Math.max(0, rt.total - along);
            const verdad = verdadViaje(proj, Date.now());
            updateTripPanel(verdad.frac, restante, verdad.remSecs, proj, verdad);
        }, 20000);

        // TMB publica qué buses espera en cada parada. Si en tu parada de bajada
        // hay paso previsto de OTRAS líneas pero de la tuya ninguno, es que el
        // tuyo no va a llegar: calle cortada, desvío, manifestación. No es una
        // suposición, es lo que la propia TMB prevé; por eso solo se dice cuando
        // la parada sí habla de otras líneas, cuando faltan menos de 25 minutos
        // (más allá iTransit no prevé nada de nadie) y cuando se repite en dos
        // vueltas seguidas.
        let corteVisto = null;
        async function vigilaCorte() {
            if (!activeTrip || activeTrip.arrived || !activeTrip.lastProj) return;
            const { it, rt, lastProj } = activeTrip;
            const leg = it.legs[rt.segLeg[lastProj.seg]];
            if (!leg || !leg.transitLeg || leg.mode !== 'BUS') return;
            const code = String((leg.to || {}).stopCode || '');
            if (!code || code.length > 4) return;                    // solo la red de TMB
            const faltan = (leg.endTime - Date.now()) / 60000;
            if (!(faltan > 1 && faltan < 25)) return;
            try {
                const res = await fetch(`${RELAY}/tmb/v1/itransit/bus/parades/${code}`, { cache: 'no-store' });
                if (!res.ok) return;
                const parada = ((((await res.json()) || {}).parades || [])[0]) || {};
                const conBus = (parada.linies_trajectes || [])
                    .filter(l => (l.propers_busos || []).some(b => b.temps_arribada));
                if (!conBus.length) return;            // la parada no prevé nada de nadie: no se concluye
                const tuya = String(leg.routeShortName || '').toUpperCase();
                const clave = code + ':' + tuya;
                if (conBus.some(l => String(l.nom_linia).toUpperCase() === tuya)) { corteVisto = null; return; }
                if (corteVisto !== clave) { corteVisto = clave; return; }
                showTripAlert(t('TMB no prevé ningún {l} en {p}', { l: leg.routeShortName, p: leg.to.name }));
                activeTrip.corteVisto = true;      // el vigilante buscará salida ya mismo
            } catch { /* sin datos no se dice nada */ }
        }
        setInterval(vigilaCorte, 40000);

        // Un enlace que sigue a TU vehículo: quien lo abre ve a qué hora llegas,
        // actualizado solo. No hace falta servidor: el enlace lleva el
        // identificador del vehículo y la parada de bajada.
        async function compartirLlegada() {
            if (!activeTrip) return;
            const { it, rt, lastProj } = activeTrip;
            const li = lastProj ? rt.segLeg[lastProj.seg] : it.legs.findIndex(l => l.transitLeg);
            const leg = it.legs[li] && it.legs[li].transitLeg ? it.legs[li] : it.legs.find(l => l.transitLeg);
            if (!leg) return;
            let ficha = activeTrip.vehiculo && activeTrip.vehiculo.tipo ? activeTrip.vehiculo : await fichaVehiculo(leg);
            if (!ficha || !ficha.tipo) { showToast(t('Ahora mismo no puedo seguir tu vehículo')); return; }
            const parada = (leg.to || {}).stopCode || String((leg.to || {}).codigo || '').split(':').pop() || '';
            const hash = `#sigue=${ficha.tipo}:${ficha.id}:${parada}:${encodeURIComponent(leg.to.name || '')}:${encodeURIComponent(leg.routeShortName || '')}`;
            const url = location.origin + location.pathname + hash;
            const verdad = activeTrip.verdad || verdadViaje(lastProj, Date.now());
            const texto = t('Voy en {l}, llego a {x} sobre las {t}', { l: leg.routeShortName || '', x: leg.to.name || '', t: fmtTime(verdad && verdad.llegadaLeg ? verdad.llegadaLeg : leg.endTime) });
            try {
                if (navigator.share) await navigator.share({ title: t('¡Vamos! En transporte público'), text: texto, url });
                else { await navigator.clipboard.writeText(`${texto} ${url}`); showToast(t('🔗 Enlace copiado')); }
            } catch { /* si cancela, nada */ }
        }

        // Del otro lado: seguir ese vehículo y decir a qué hora llega
        let sigueTimer = null;
        async function sigueVehiculo(tipo, id, parada, nombre, linea) {
            const caja = document.getElementById('commuteCard');
            if (!caja) return;
            const leg = { to: { stopCode: parada, codigo: parada, name: nombre }, routeShortName: linea };
            const pinta = async () => {
                const at = await llegadaDeTuVehiculo(leg, { tipo, id });
                const mins = at ? Math.max(0, Math.round((at - Date.now()) / 60000)) : null;
                caja.innerHTML = `<div class="commute-cuerpo">
                        <div><b>${esc(linea || '')}</b> → ${esc(nombre || '')}</div>
                        <div class="commute-sub">${esc(at ? t('llega a las {t}', { t: fmtTime(at) }) : t('todavía no lo veo llegar'))}</div>
                    </div><div class="commute-hora">${at ? mins + "'" : '…'}</div>`;
                caja.style.display = 'flex';
            };
            await pinta();
            clearInterval(sigueTimer);
            sigueTimer = setInterval(pinta, 20000);
        }

        /* Suena solo cuando el aviso CAMBIA: esto se llama en cada fix del GPS
         * y, si no, al desviarte el móvil pitaría cada segundo.
         *
         * v238: y además no más de una vez cada dos minutos por el MISMO
         * aviso. En un túnel el GPS entra y sale sin parar, y cada vez que
         * volvía la señal hideTripAlert() borraba la memoria, así que el
         * siguiente corte pitaba otra vez: el móvil dando botes en el
         * bolsillo todo el trayecto por algo que ya sabes. Visualmente el
         * aviso se sigue enseñando siempre; lo que se espacia es el ruido. */
        const CALLA = 120000;
        let ultimoAviso = '';
        let sonoA = 0;
        function showTripAlert(msg, sinGps) {
            const caja = document.getElementById('tripAlert');
            document.getElementById('tripAlertText').innerText = msg;
            // v216: sin GPS no hay botón Recalcular: al recuperar la señal
            // la posición/ETA se recalculan solas con el fix real.
            caja.classList.toggle('sin-gps', !!sinGps);
            caja.style.display = 'flex';
            const ahora = Date.now();
            if (msg !== ultimoAviso || ahora - sonoA > CALLA) {
                sonoA = ahora;
                avisa('ojo', [90, 60, 90]);
            }
            ultimoAviso = msg;
        }
        function hideTripAlert() {
            const caja = document.getElementById('tripAlert');
            caja.style.display = 'none'; caja.classList.remove('sin-gps');
            // OJO: ultimoAviso NO se borra aquí. Borrarlo era justo lo que
            // hacía pitar otra vez al siguiente corte de cobertura.
        }

        function tripArrived() {
            if (!activeTrip) return;
            activeTrip.arrived = true;
            document.getElementById('tripFill').style.width = '100%';
            document.getElementById('tripPct').innerText = '100%';
            document.getElementById('tripRemDist').innerText = '0 m';
            document.getElementById('tripRemTime').innerText = '—';
            document.getElementById('tripNext').innerHTML = `🎉 <b>${t('🎉 ¡Has llegado a {x}!', { x: esc(journeyDest.name) }).replace('🎉 ', '')}</b>`;
            hideTripAlert();
            showToast(t('🎉 ¡Has llegado!'));
            avisa('fin', [120, 60, 120]);
            dilo(t('🎉 ¡Has llegado a {x}!', { x: journeyDest.name }).replace('🎉 ', ''));
            if (tripDoneLayer) tripDoneLayer.setLatLngs(activeTrip.rt.pts);
            if (tripRestLayer) tripRestLayer.setLatLngs([]);
            if (tripFlowLayer) tripFlowLayer.setLatLngs([]);
            if (tripSinLayer) tripSinLayer.setLatLngs([]);
            if (activeTrip.watchId != null) { navigator.geolocation.clearWatch(activeTrip.watchId); activeTrip.watchId = null; }
            if (userPos) pintaMiPosicion(userPos.lat, userPos.lon, 'persona');
        }

        // La pantalla no se apaga mientras vas: mirar el móvil cada dos minutos
        // para ver si ya toca bajar es justo lo que no se puede hacer con bolsas
        let wakeLock = null;
        async function pantallaDespierta(si) {
            try {
                if (si && navigator.wakeLock && !wakeLock) {
                    wakeLock = await navigator.wakeLock.request('screen');
                    wakeLock.addEventListener('release', () => { wakeLock = null; });
                } else if (!si && wakeLock) {
                    await wakeLock.release();
                    wakeLock = null;
                }
            } catch { /* el navegador puede no dejar: no pasa nada */ }
        }
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && activeTrip) pantallaDespierta(true);
        });

        function tripOnDrag() {
            if (!activeTrip) return;
            if (aBordoAhora()) {   // a bordo manda el centrado, hasta destino
                activeTrip.follow = true;
                mostrarVolverAMi(false);
                return;
            }
            activeTrip.follow = false;
            mostrarVolverAMi(true);
        }
        function tripOnDragEnd() {
            if (!activeTrip || !aBordoAhora() || !miMarcador) return;
            const p = miMarcador.getLatLng();
            centraEnVisible([p.lat, p.lng]);
        }
        // Queda por si algo viejo la llama: centrar es ahora centraEnMi().
        function recenterTrip() {
            if (!activeTrip) return;
            activeTrip.follow = true;
            mostrarVolverAMi(false);
            const p = miMarcador && miMarcador.getLatLng ? miMarcador.getLatLng() : userPos;
            if (p) centraEnVisible([p.lat, p.lng != null ? p.lng : p.lon]);   // respeta tu zoom
        }
        function replanFromTrip() {
            if (activeTrip && activeTrip.it._directoFijado) return; // fijado: no se recalcula
            const dest = journeyDest;
            stopTrip();
            if (dest) planTo(dest.lat, dest.lon, dest.name);
        }
        function stopTrip(quiet) {
            // el vehículo del operador vuelve a verse: ya no vas dentro
            if (window.Vehiculos && window.Vehiculos.marcaMio) window.Vehiculos.marcaMio(null);
            limpiaEspera();   // y su ficha deja de contar hacia tu parada
            if (activeTrip) {
                if (activeTrip.watchId != null) navigator.geolocation.clearWatch(activeTrip.watchId);
                map.off('dragstart', tripOnDrag);
                map.off('dragend', tripOnDragEnd);
            }
            activeTrip = null;
            if (userPos) pintaMiPosicion(userPos.lat, userPos.lon, 'persona');
            else repintaMiPosicion();
            document.body.classList.remove('en-viaje');
            interiorOculta = false; interiorManual = false;
            pintaInterior();
            pantallaDespierta(false);
            try { speechSynthesis.cancel(); } catch {}
            if (tripLayer) tripLayer.clearLayers();
            tripDoneLayer = tripRestLayer = tripFlowLayer = null;
            document.getElementById('tripPanel').style.display = 'none';
            document.getElementById('tripAltPanel').style.display = 'none';
            mostrarVolverAMi(false);
            ocultaMejora();
            hideTripAlert();
            if (!quiet) {
                // «Finalitza» es final, no una pausa. Antes reabría la
                // sección de rutas aunque el viaje directo no hubiera
                // pintado ninguna (panel fantasma vacío, tres veces en
                // vivo) y dejaba el faro DESTÍ y el estado del viaje
                // puestos. La parada interna (quiet, al arrancar otro
                // viaje) no toca destino ni itinerarios: son los nuevos.
                planSeq++; drawSeq++;
                journeyDest = null;
                journeyItins = [];
                pendingWalkItins = [];
                journeyManana = false;
                origenManual = null;
                tripAlts = null;
                activeRoute = null;
                activeRouteHTML = '';
                window._itin = null;
                window._lastDrawnIt = null;
                cierraCoger();
                if (window.Fichas && window.Fichas.cierraVehiculo) window.Fichas.cierraVehiculo();
                if (routeLayer) routeLayer.clearLayers();
                quitaDestinoMapa();
                if (map && map.closePopup) map.closePopup();
                document.getElementById('journeySection').style.display = 'none';
                ['journeyResults', 'journeyTitle', 'journeySub',
                 'tripNext', 'tripStops', 'tripAltPanel'].forEach(id => {
                    const el = document.getElementById(id);
                    if (el) el.innerHTML = '';
                });
                clearDest();
            }
            if (window.Sheet) window.Sheet.repasa();
        }

        /* ---- Botón "Alternativa": rutas más rápidas desde la próxima parada ---- */
        let tripAlts = null; // { from, list }

        // ¿Desde dónde y a qué hora puede el usuario cambiar de ruta? La próxima
        // parada del tramo en curso, o aquí mismo si va andando
        function tripNextStop() {
            const rt = activeTrip.rt, it = activeTrip.it;
            const proj = activeTrip.lastProj || projectOnRoute(rt, rt.pts[0][0], rt.pts[0][1]);
            const li = rt.segLeg[proj.seg];
            const leg = it.legs[li];
            const now = Date.now();
            if (!leg || !leg.transitLeg) {
                const here = userPos || { lat: rt.pts[proj.seg][0], lon: rt.pts[proj.seg][1] };
                return { lat: here.lat, lon: here.lon, name: t('tu posición'), when: now, legIdx: li, walking: true };
            }
            // v217: la próxima parada y su hora salen de verdadViaje.
            const verdad = verdadViaje(proj, now);
            if (verdad && verdad.proxima) {
                const p = verdad.proxima;
                let when = verdad.horas.has(p) ? verdad.horas.get(p) : null;
                if (!when) {
                    const remFrac = Math.max(0, Math.min(1, (p.along - proj.along) / Math.max(1, rt.total - proj.along)));
                    when = now + verdad.remSecs * 1000 * remFrac;
                }
                return { lat: p.lat, lon: p.lon, name: p.nombre, when: Math.max(now + 45000, when), legIdx: li };
            }
            // sin intermedias (tramos compuestos): el próximo transbordo o bajada
            const end = (leg._pts && leg._pts[leg._pts.length - 1]) ||
                (leg.to.lat != null ? [leg.to.lat, leg.to.lon] : null);
            if (!end) return null;
            return { lat: end[0], lon: end[1], name: leg.to.name,
                when: Math.max(now + 60000, verdad && verdad.llegadaLeg ? verdad.llegadaLeg : leg.endTime), legIdx: li };
        }

        // Dónde bajarse del tramo en curso para cambiar de ruta: la próxima parada,
        // los intercambiadores que quedan por el camino y el final previsto. Mirar
        // solo la próxima no basta: en un regional de Altafulla a Pg. de Gràcia la
        // próxima es Torredembarra, y lo que de verdad cambia el viaje es bajarse
        // en Sants y coger el metro que sale en dos minutos.
        async function tripAlightCandidates() {
            const next = tripNextStop();
            if (!next) return [];
            if (next.walking) return [next];
            const rt = activeTrip.rt, it = activeTrip.it;
            const proj = activeTrip.lastProj || projectOnRoute(rt, rt.pts[0][0], rt.pts[0][1]);
            const leg = it.legs[next.legIdx];
            const now = Date.now();
            const here = userPos || { lat: rt.pts[proj.seg][0], lon: rt.pts[proj.seg][1] };
            const end = (leg._pts && leg._pts[leg._pts.length - 1]) ||
                (leg.to && leg.to.lat != null ? [leg.to.lat, leg.to.lon] : [next.lat, next.lon]);
            const dCurEnd = getDistance(here.lat, here.lon, end[0], end[1]);
            // si el viaje va tarde, el tren llega tarde a todas las paradas que
            // quedan: sin esto, bajarse en el final previsto «ahorraba» justo el
            // retraso y se colaba como alternativa lo mismo que ya estás haciendo
            const verdad = verdadViaje(proj, now);
            const eta = verdad ? verdad.eta : now + it.duration * 1000;
            const retraso = verdad ? Math.max(0, verdad.retrasoMs) : Math.max(0, eta - it.endTime);
            const legEndT = Math.max(now + 60000,
                verdad && verdad.llegadaLeg ? verdad.llegadaLeg : (leg.endTime || next.when) + retraso);
            // a falta de horario por parada, cuándo pasa el tren por un punto del camino
            const cuando = (lat, lon) => {
                const a = getDistance(here.lat, here.lon, lat, lon), b = getDistance(lat, lon, end[0], end[1]);
                return Math.max(now + 45000, now + (legEndT - now) * (a / Math.max(1, a + b)));
            };

            let paradas = [];
            const inter = (leg.intermediateStops || leg._stops || []).filter(s => s.lat != null);
            if (inter.length) {
                // con paradas conocidas, la hora se reparte según lo recorrido sobre
                // el trazado real, no en línea recta (la costa del Garraf no es recta)
                const alongEnd = projectOnRoute(rt, end[0], end[1]).along;
                const porTrazado = along => Math.max(now + 45000, now + (legEndT - now) *
                    Math.max(0, Math.min(1, (along - proj.along) / Math.max(1, alongEnd - proj.along))));
                paradas = inter
                    .map(s => ({ s, along: projectOnRoute(rt, s.lat, s.lon).along }))
                    .filter(x => x.along > proj.along + 40)
                    .sort((a, b) => a.along - b.along)
                    .map(x => ({ lat: x.s.lat, lon: x.s.lon, name: x.s.name,
                                 when: x.s.arrival ? Math.max(now + 45000, x.s.arrival + retraso) : porTrazado(x.along) }));
            } else if (leg.transitLeg && (leg.mode === 'RAIL' || /renfe|fgc/i.test(leg.agencyName || ''))) {
                // tramos de tren compuestos por la app, sin paradas intermedias: las
                // estaciones de la misma línea que quedan entre tú y la bajada
                const linea = leg.routeShortName;
                const esFgc = /fgc/i.test(leg.agencyName || '');
                const estaciones = esFgc
                    ? FGC_STATIONS.filter(([c]) => (FGC_LINES_BY_ST[c] || []).includes(linea))
                        .map(([, n, la, lo]) => ({ name: n, lat: la, lon: lo }))
                    : RENFE_STATIONS.filter(s => (s[4] || []).some(d => d[0] === linea))
                        .map(([, n, la, lo]) => ({ name: n, lat: la, lon: lo }));
                paradas = estaciones
                    .filter(e => {
                        const a = getDistance(here.lat, here.lon, e.lat, e.lon), b = getDistance(e.lat, e.lon, end[0], end[1]);
                        return a > 300 && b > 150 && b < dCurEnd && a + b < dCurEnd * 1.35; // por delante y de camino
                    })
                    .map(e => ({ ...e, when: cuando(e.lat, e.lon) }));
            }

            // cuánto de intercambiador tiene cada parada: líneas de tren que paran
            // y, sobre todo, metro al lado (es lo que suele ganar al tren)
            const metro = await getMetroStations().catch(() => []);
            const hub = p => {
                const r = RENFE_STATIONS.find(s => getDistance(p.lat, p.lon, s[2], s[3]) < 250);
                const f = FGC_STATIONS.find(s => getDistance(p.lat, p.lon, s[2], s[3]) < 250);
                const lineas = new Set([...(r ? r[4].map(d => d[0]) : []), ...(f ? (FGC_LINES_BY_ST[f[0]] || []) : [])]);
                const m = metro.filter(s => getDistance(p.lat, p.lon, s.lat, s.lon) < 350)
                    .reduce((n, s) => n + Math.max(1, String(s.lines || '').split('·').length), 0);
                return lineas.size + m * 4;
            };

            // la próxima parada, con la hora del horario más el retraso que llevas
            // (tripNextStop no sabe del retraso: lo usa también el popup de paradas)
            const out = [paradas.length && inter.length ? { ...paradas[0] } : next];
            const visto = p => out.some(o => getDistance(o.lat, o.lon, p.lat, p.lon) < 200);
            paradas.map(p => ({ ...p, _hub: hub(p) }))
                .filter(p => p._hub >= 5)
                .sort((a, b) => b._hub - a._hub)
                .forEach(p => { if (out.length < 3 && !visto(p)) out.push(p); });
            const fin = { lat: end[0], lon: end[1], name: leg.to && leg.to.name, when: legEndT, esFin: true };
            if (fin.name && !visto(fin)) out.push(fin);
            else if (fin.name) out.forEach(o => { if (getDistance(o.lat, o.lon, fin.lat, fin.lon) < 200) o.esFin = true; });
            return out.map(p => ({ lat: p.lat, lon: p.lon, name: p.name, when: p.when, legIdx: next.legIdx, esFin: !!p.esFin }));
        }

        // LA BÚSQUEDA, SEPARADA DEL PINTADO. La usa el botón, que enseña lo que
        // encuentre, y la usa el vigilante, que mira solo y solo habla si hay
        // algo que decir. Devuelve las rutas que llegan antes que la que
        // llevas, con el ahorro ya calculado y dónde hay que bajarse.
        async function buscaAlternativas() {
            if (!activeTrip || !journeyDest) return [];
            const cands = await tripAlightCandidates();
            if (!cands.length) return [];
            const curEta = etaViva() || Date.now() + activeTrip.it.duration * 1000;
            // la secuencia de líneas que queda del trayecto actual, para no re-proponerla
            const lineSig = it => it.legs.filter(l => l.transitLeg).map(l => l.routeShortName || l.mode).join('>');
            const curSig = lineSig({ legs: activeTrip.it.legs.slice(cands[0].legIdx) });
            // desde la bajada prevista, «lo mismo» es lo que el plan hace después
            const restoSig = lineSig({ legs: activeTrip.it.legs.slice(cands[0].legIdx + 1) });
            // todas las bajadas posibles a la vez: cada una es una búsqueda completa
            const res = await Promise.allSettled(cands.map(c =>
                gatherJourneys({ lat: c.lat, lon: c.lon }, journeyDest, c.when)
                    .then(list => list.map(x => ({ ...x, _from: c })))));
            let alts = res.flatMap(r => r.status === 'fulfilled' ? r.value : []);
            const vistas = new Set();
            alts = descartaCaminatasEvitables(alts // ni aquí se cuelan las caminatas evitables
                .filter(it => it.endTime <= curEta - 120000) // solo si ahorra ≥ 2 min
                .filter(it => lineSig(it) !== (it._from.esFin ? restoSig : curSig))) // no re-proponer el plan
                .sort(ordenaRutas)
                .filter(it => {
                    const k = it._from.name + '|' + lineSig(it);
                    if (vistas.has(k)) return false;
                    vistas.add(k); return true;
                })
                .slice(0, 3);
            if (!activeTrip) return []; // el usuario finalizó mientras buscábamos
            alts.forEach(x => { x._ahorro = Math.round((curEta - x.endTime) / 60000); });
            return alts;
        }

        async function tripAlternatives() {
            if (!activeTrip || !journeyDest || activeTrip.it._directoFijado) return;
            const panel = document.getElementById('tripAltPanel');
            if (panel.style.display === 'block') { panel.style.display = 'none'; return; } // segundo toque: cerrar
            panel.style.display = 'block';
            panel.innerHTML = `<div class="trip-alt-note">🔎 ${t('Buscando rutas más rápidas en las próximas paradas…')}</div>`;
            try {
                const alts = await buscaAlternativas();
                if (!activeTrip) return;
                tripAlts = { list: alts };
                ocultaMejora();
                if (!alts.length) {
                    panel.innerHTML = `<div class="trip-alt-note">${t('✅ Ya vas por la ruta más rápida hasta {x}.', { x: `<b>${esc(journeyDest.name)}</b>` })}</div>`;
                    return;
                }
                panel.innerHTML = alts.map((it, i) => {
                    const save = it._ahorro;
                    const t1 = it.legs.find(l => l.transitLeg);
                    const from = it._from;
                    return `
                    <div class="trip-alt-card">
                        <div class="trip-alt-head">${t('Llegas a las {t}', { t: fmtTime(it.endTime) })} <span class="trip-alt-save">−${save} min</span></div>
                        <div class="trip-alt-strip">${legStrip(it)}</div>
                        <div class="trip-alt-from">${from.walking ? t('Desde donde estás') : t('Bájate en {x}', { x: `<b>${esc(from.name)}</b>` })}${t1 ? ` · ${esc(lineaVisibleTramo(t1))} ${t('⏱ sale en {m} min', { m: Math.max(0, Math.round((t1.startTime - Date.now()) / 60000)) }).replace('⏱ ', '')}` : ''}</div>
                        <button class="trip-alt-go" onclick="switchTripTo(${i})">${t('Cambiar a esta ruta')}</button>
                    </div>`;
                }).join('');
            } catch {
                panel.innerHTML = `<div class="trip-alt-note">⚠️ ${t('No se han podido calcular alternativas ahora mismo.')}</div>`;
            }
        }

        /* ---------------- EL VIGILANTE DEL TRAYECTO ----------------------
           En marcha la app solo contestaba cuando se le preguntaba: las
           alternativas había que pedirlas con un botón y los avisos de la red
           se miraban al arrancar. Pero el viaje se tuerce mientras vas dentro,
           no antes de salir, y justo entonces es cuando no estás mirando la
           pantalla.

           Esto mira solo, cada minuto, y SOLO HABLA SI TIENE ALGO QUE DECIR:
             · cuánto se te está yendo la hora de llegada respecto al plan
             · si ha aparecido un aviso en lo que te queda de ruta
             · y, cuando pasa algo de eso (o cada seis minutos de rutina), si
               hay una forma de llegar antes

           Las búsquedas de alternativa son caras (una consulta completa por
           cada posible bajada), así que no se lanzan porque sí: hace falta un
           motivo o que hayan pasado seis minutos, que quede viaje por delante
           para que cambiar sirva de algo, y que el panel no esté ya abierto. */
        const VIGILA = {
            CADA: 60000,          // cada cuánto se da la vuelta
            RUTINA: 360000,       // cada cuánto se busca sin motivo
            DERIVA_AVISO: 4,      // min de retraso a partir de los cuales se dice
            AHORRO_MIN: 4,        // min que tiene que ahorrar para merecer un aviso
            AHORRO_VOZ: 5,        // y para hablar en voz alta
            REPITE: 240000,       // no se repite el mismo cartel antes de esto
            RESTO_MIN: 480000     // con menos de 8 min por delante ya no hay nada que hacer
        };

        // Lo que queda de ruta, con el retraso que llevas encima:
        // la ETA de verdadViaje, un instante fijo hasta el próximo fix.
        function etaViva() {
            if (!activeTrip) return null;
            if (activeTrip.verdad) return activeTrip.verdad.eta;
            const v = verdadViaje(activeTrip.lastProj, Date.now());
            return v ? v.eta : null;
        }

        // La hora a la que vas a llegar, que es el número que de verdad importa,
        // y cuánto se ha ido respecto a lo que decía el plan al salir.
        function pintaEta(verdad) {
            const caja = document.getElementById('tripEta');
            if (!caja || !activeTrip) return;
            verdad = verdad || activeTrip.verdad || verdadViaje(activeTrip.lastProj, Date.now());
            // v216: en espera la ETA es la hora prevista del plan,
            // no ahora+duración, que fingía que ya ibas dentro.
            if (enEspera()) {
                const fin = verdad ? verdad.planEta : activeTrip.it.endTime;
                caja.innerText = fin ? fmtTime(fin) : '—';
                return 0;
            }
            const eta = verdad ? verdad.eta : etaViva();
            if (!eta) { caja.innerText = '—'; return; }
            const deriva = verdad ? verdad.derivaMin
                : Math.round((eta - (activeTrip.etaPlan || activeTrip.it.endTime)) / 60000);
            caja.innerHTML = esc(fmtTime(eta)) +
                (deriva >= 2 ? ` <i class="trip-drift">+${deriva}</i>`
                 : deriva <= -2 ? ` <i class="trip-drift ok">${deriva}</i>` : '');
            return deriva;
        }

        function ocultaMejora() {
            const c = document.getElementById('tripMejora');
            if (c) { c.innerHTML = ''; c.classList.remove('on'); }
        }

        // El cartel: una línea, lo que ahorras, dónde bajarte y un botón que
        // abre las opciones. Con ✕ se calla hasta que cambie la situación.
        function muestraMejora(alt) {
            const c = document.getElementById('tripMejora');
            if (!c || !activeTrip) return;
            const de = alt._from || {};
            const donde = de.walking ? t('desde donde estás') : t('bajándote en {x}', { x: de.name });
            c.innerHTML = `<span class="tm-txt">⚡ ${esc(t('Llegarías {m} min antes {d}', { m: alt._ahorro, d: donde }))}</span>
                <button class="tm-ver" onclick="tripAlternatives()">${esc(t('Ver'))}</button>
                <button class="tm-no" onclick="descartaMejora()" aria-label="${esc(t('Descartar'))}">✕</button>`;
            c.classList.add('on');
            avisa('bueno', [60, 50, 60]);
        }

        function descartaMejora() {
            ocultaMejora();
            if (activeTrip) activeTrip.mejoraMuda = true;   // hasta que mejore de verdad
        }

        async function vigilaTrayecto() {
            if (!activeTrip || activeTrip.arrived || !activeTrip.lastProj || activeTrip.it._directoFijado) return;
            if (document.hidden && !activeTrip.sinGps) return;  // en segundo plano no se gasta red
            const v = activeTrip.vigila || (activeTrip.vigila = { buscado: 0, dicho: 0, ahorroDicho: 0 });

            const deriva = pintaEta() || 0;

            // 1. el retraso, dicho una vez, cuando cruza el umbral
            if (deriva >= VIGILA.DERIVA_AVISO && !v.derivaDicha) {
                v.derivaDicha = true;
                const txt = t('Vas {m} min por detrás del plan: llegarías a las {t}',
                    { m: deriva, t: fmtTime(etaViva()) });
                showTripAlert(txt);
            }
            if (deriva < 2) v.derivaDicha = false;           // se recupera: se puede volver a avisar

            // 2. ¿hay motivo para buscar algo mejor?
            const resto = Math.max(0, (etaViva() || 0) - Date.now());
            if (resto < VIGILA.RESTO_MIN) return;            // ya no da tiempo a cambiar nada
            if (!navigator.onLine) return;
            if (document.getElementById('tripAltPanel').style.display === 'block') return; // ya lo está mirando
            const motivo = deriva >= VIGILA.DERIVA_AVISO || !!activeTrip.corteVisto;
            const rutina = Date.now() - v.buscado > VIGILA.RUTINA;
            if (v.buscando || (!motivo && !rutina)) return;

            v.buscando = true;
            try {
                const alts = await buscaAlternativas();
                if (!activeTrip) return;
                v.buscado = Date.now();
                tripAlts = { list: alts };
                const mejor = alts[0];
                if (!mejor || mejor._ahorro < VIGILA.AHORRO_MIN) { ocultaMejora(); return; }
                // ni se repite lo mismo cada minuto ni se calla si ha mejorado
                const nuevo = mejor._ahorro >= v.ahorroDicho + 2;
                if (activeTrip.mejoraMuda && !nuevo) return;
                if (!nuevo && Date.now() - v.dicho < VIGILA.REPITE) return;
                activeTrip.mejoraMuda = false;
                v.dicho = Date.now();
                v.ahorroDicho = mejor._ahorro;
                muestraMejora(mejor);
                if (mejor._ahorro >= VIGILA.AHORRO_VOZ) {
                    if (navigator.vibrate && sonidoOn()) navigator.vibrate([140, 70, 140]);
                    dilo(t('Llegarías {m} min antes {d}', {
                        m: mejor._ahorro,
                        d: (mejor._from || {}).walking ? t('desde donde estás')
                            : t('bajándote en {x}', { x: (mejor._from || {}).name })
                    }));
                }
            } catch { /* sin datos, el vigilante calla */ }
            finally { v.buscando = false; }
        }
        setInterval(vigilaTrayecto, VIGILA.CADA);

        function switchTripTo(i) {
            if (!tripAlts || !tripAlts.list[i]) return;
            const alt = tripAlts.list[i];
            tripAlts = null;
            applyTripSwitch(alt._from, alt); // cada alternativa sabe en qué parada bajarse
        }

        function applyTripSwitch(from, alt) {
            if (!activeTrip) return;
            const rt = activeTrip.rt;
            const proj = activeTrip.lastProj || projectOnRoute(rt, rt.pts[0][0], rt.pts[0][1]);
            const legs = [...alt.legs];
            // antepone lo que queda del tramo en curso hasta la parada de bajada,
            // para que la línea y el progreso sigan continuos desde donde estás
            if (!from.walking) {
                const cur = activeTrip.it.legs[from.legIdx];
                const projPt = lerpPt(rt.pts[proj.seg], rt.pts[proj.seg + 1], proj.t);
                let bestJ = proj.seg + 1, bestD = Infinity;
                for (let j = proj.seg + 1; j < rt.pts.length; j++) {
                    const d = getDistance(rt.pts[j][0], rt.pts[j][1], from.lat, from.lon);
                    if (d < bestD) { bestD = d; bestJ = j; }
                }
                legs.unshift({
                    transitLeg: cur.transitLeg, mode: cur.mode,
                    routeShortName: cur.routeShortName, routeColor: cur.routeColor, agencyName: cur.agencyName,
                    from: { name: t('Tu posición') }, to: { name: from.name },
                    startTime: Date.now(), endTime: from.when,
                    duration: Math.max(30, (from.when - Date.now()) / 1000),
                    intermediateStops: null,
                    _pts: [projPt, ...rt.pts.slice(proj.seg + 1, bestJ + 1), [from.lat, from.lon]]
                });
            }
            journeyItins = [{
                startTime: Date.now(), endTime: alt.endTime,
                duration: (alt.endTime - Date.now()) / 1000, legs
            }];
            tripAlts = null;
            startTrip(0);
            showToast(from.walking ? t('🔀 Ruta cambiada') : t('🔀 Nueva ruta: bájate en ') + from.name);
        }

        /* ---- Popup de parada durante el trayecto: salidas + cambio de ruta ---- */

        // Salidas inminentes de TODAS las redes alrededor de un punto
        async function departuresNear(pt) {
            const jobs = [];
            try {
                (await tmbBusStopsNear(pt.lat, pt.lon, 130, 3))
                    .forEach(b => jobs.push(fetchBusArrivals({ code: b.code }).then(ds => ds.map(d => ({ ...d, icon: MODE_ICON.bus })))));
            } catch {}
            try {
                (await getMetroStations()).filter(m => getDistance(pt.lat, pt.lon, m.lat, m.lon) <= 180).slice(0, 2)
                    .forEach(m => jobs.push(fetchMetroArrivals({ id: m.id }).then(ds => ds.map(d => ({ ...d, icon: MODE_ICON.metro })))));
            } catch {}
            RENFE_STATIONS.filter(s => getDistance(pt.lat, pt.lon, s[2], s[3]) <= 300).slice(0, 1)
                .forEach(s => jobs.push(fetchTrainArrivals({ type: 'train', code: s[0], name: s[1] }).then(ds => ds.map(d => ({ ...d, icon: MODE_ICON.train })))));
            FGC_STATIONS.filter(s => getDistance(pt.lat, pt.lon, s[2], s[3]) <= 300).slice(0, 1)
                .forEach(s => jobs.push(fetchFgcArrivals({ code: s[0], name: s[1] }).then(ds => ds.map(d => ({ ...d, icon: MODE_ICON.fgc })))));
            try {
                const hd = await ensureCatBus();
                hd.stops.map((s, i) => ({ i, code: s[0], dist: getDistance(pt.lat, pt.lon, s[2], s[3]) }))
                    .filter(x => x.dist <= 200).slice(0, 1)
                    .forEach(x => jobs.push(fetchHbusArrivals({ type: 'hbus', code: x.code, idx: x.i }).then(ds => ds.map(d => ({ ...d, icon: MODE_ICON.hbus })))));
            } catch {}
            const res = await Promise.allSettled(jobs);
            const deps = res.flatMap(r => r.status === 'fulfilled' ? r.value : []);
            deps.sort((a, b) => a.arriveAt - b.arriveAt);
            return deps;
        }

        // Al tocar una parada del trayecto: sus salidas, marcando en verde las que
        // llegan antes a tu destino (tocarlas cambia la ruta)
        let tripStopAlts = null; // { from, list }
        async function onTripStopTap(li, s, marker) {
            if (!activeTrip) return;
            const seq = (onTripStopTap._seq = (onTripStopTap._seq || 0) + 1);
            const rt = activeTrip.rt;
            const proj = activeTrip.lastProj || projectOnRoute(rt, rt.pts[0][0], rt.pts[0][1]);
            const sAlong = projectOnRoute(rt, s.lat, s.lon).along;
            const now = Date.now();
            const verdad = verdadViaje(proj, now);
            const remMs = (verdad ? verdad.remSecs : activeTrip.it.duration) * 1000;
            const ahead = sAlong > proj.along + 40;
            const paradaVerdad = verdad && verdad.paradas.find(p =>
                Math.abs(p.along - sAlong) < 80 || p.nombre === s.name);
            const when = ahead
                ? (paradaVerdad && verdad.horas.has(paradaVerdad)
                    ? verdad.horas.get(paradaVerdad)
                    : now + remMs * Math.max(0, Math.min(1, (sAlong - proj.along) / Math.max(1, rt.total - proj.along))))
                : now;
            const curEta = verdad ? verdad.eta : now + remMs;
            const lineSig = itn => itn.legs.filter(l => l.transitLeg).map(l => l.routeShortName || l.mode).join('>');
            const curSig = lineSig({ legs: activeTrip.it.legs.slice(li) });

            const [depsR, altsR] = await Promise.allSettled([
                departuresNear(s),
                (ahead && journeyDest) ? gatherJourneys({ lat: s.lat, lon: s.lon }, journeyDest, when) : Promise.resolve([])
            ]);
            if (seq !== onTripStopTap._seq || !activeTrip || !marker.isPopupOpen()) return;
            const deps = depsR.status === 'fulfilled' ? depsR.value : [];
            const alts = (altsR.status === 'fulfilled' ? altsR.value : [])
                .filter(x => x.endTime <= curEta - 120000) // solo si ahorra ≥ 2 min
                .filter(x => lineSig(x) !== curSig)
                .filter(x => journeyWalkDist(x) <= 2500)
                .sort((a, b) => a.endTime - b.endTime);
            tripStopAlts = { from: { lat: s.lat, lon: s.lon, name: s.name, when, legIdx: li }, list: alts };

            // ¿qué salidas son el primer tramo de una alternativa más rápida? Esas
            // van siempre arriba, aunque no sean las más inminentes
            const matchOf = d => alts.findIndex(x => {
                const t = x.legs.find(l => l.transitLeg);
                return t && (t.routeShortName || '') === d.line && Math.abs(t.startTime - d.arriveAt) < 3 * 60000;
            });
            const tagged = deps.map(d => ({ d, ai: matchOf(d) }));
            const flagged = tagged.filter(x => x.ai >= 0).slice(0, 3);
            const plain = tagged.filter(x => x.ai < 0).slice(0, 9 - flagged.length);
            const rows = [...flagged, ...plain].map(({ d, ai }) => {
                const mins = Math.max(0, Math.round((d.arriveAt - now) / 60000));
                const row = `<span class="dep-badge" style="background:${d.color}">${esc(d.line)}</span>
                    <span class="dep-dest">${d.icon || ''} ${esc(d.dest)}</span>
                    <span class="dep-mins">${mins <= 0 ? 'ya' : mins + '&prime;'}</span>`;
                return ai >= 0
                    ? `<div class="dep-row dep-alt" onclick="switchFromStop(${ai})">${row}
                         <div class="dep-alt-tag">⚡ Más rápida a tu destino · llegas a las ${fmtTime(alts[ai].endTime)} · toca para cambiar</div></div>`
                    : `<div class="dep-row">${row}</div>`;
            }).join('');
            marker.setPopupContent(`<div class="dep-pop"><div class="dep-pop-h">${esc(s.name)}</div>` +
                (rows || `<div class="dep-note">${t('Sin salidas previstas ahora mismo aquí.')}</div>`) + '</div>');
        }

        function switchFromStop(i) {
            if (!tripStopAlts || !tripStopAlts.list[i]) return;
            const a = tripStopAlts;
            tripStopAlts = null;
            map.closePopup();
            applyTripSwitch(a.from, a.list[i]);
        }

        /* ================= 15B. PANTALLA INTERIOR (horizontal) =================
           Como la pantalla de dentro del bus: pastilla de línea + destino
           grande, línea horizontal con las próximas paradas y sus
           correspondencias, y banda inferior de estado. SOLO en horizontal
           y con trayecto guiado activo; en vertical vuelve el mapa. No
           bloquea la rotación ni atrapa: ✕ la oculta hasta volver a vertical.
           Todo sale del trayecto real (paradas del tramo, correspondencias
           compiladas, estado del guiado): nada inventado. */
        let interiorOculta = false, interiorManual = false, interiorOcultaEnHorizontal = false, interiorCorrespPedida = false, metroEstCache = null, interiorFirma = '';
        const interiorEnlacesCache = new Map();
        // v201: en Android/WebView innerWidth/innerHeight pueden venir
        // aún con las medidas de vertical cuando salta resize al girar,
        // y el umbral de 560 px dejaba fuera pantallas partidas o con
        // zoom de pantalla. Manda la orientación real del sistema o,
        // si no la hay, el viewport visual; sin umbral de ancho.
        const esHorizontal = () => {
            try {
                if (window.matchMedia && window.matchMedia('(orientation: landscape)').matches) return true;
                if (window.matchMedia && window.matchMedia('(orientation: portrait)').matches &&
                    window.innerWidth <= window.innerHeight) return false;
            } catch {}
            const vv = window.visualViewport;
            const w = vv && vv.width ? vv.width : window.innerWidth;
            const h = vv && vv.height ? vv.height : window.innerHeight;
            return w > h;
        };
        // v203: en la PWA de Josep el giro sigue sin llegar a la app
        // (bloqueo de orientación del sistema/instalación). El panel
        // interior no puede depender solo de girar: botón «Interior»
        // en el HUD del viaje lo abre a mano en cualquier orientación
        // y la ✕ vuelve al mapa. Al girar sigue saliendo solo si el
        // sistema lo permite.
        function abreInterior() {
            if (!activeTrip || activeTrip.arrived) return;
            interiorManual = true;
            interiorOculta = false;
            interiorFirma = '';
            // Gesto del usuario: si el navegador deja desbloquear la
            // orientación, que lo haga; si no, el panel manual manda.
            try {
                const so = window.screen && window.screen.orientation;
                if (so && typeof so.unlock === 'function') so.unlock();
            } catch {}
            pintaInterior();
            // v206: en Chrome la barra de navegación del navegador
            // dejaba una franja gris enorme bajo el panel. Con el
            // gesto del botón se pide pantalla completa del panel;
            // si el navegador la deniega, el panel funciona igual.
            // El giro automático no la pide (sin gesto no la daría).
            try {
                const caja = document.getElementById('pantallaInterior');
                const destino = caja && caja.style.display !== 'none' ? caja : document.documentElement;
                const pedir = destino && (destino.requestFullscreen || destino.webkitRequestFullscreen);
                if (pedir && !document.fullscreenElement) {
                    const r = pedir.call(destino);
                    if (r && typeof r.catch === 'function') r.catch(() => {});
                }
            } catch {}
        }
        function cierraInterior() {
            const c = document.getElementById('pantallaInterior');
            if (!c || c.style.display === 'none') return;
            interiorManual = false; interiorOculta = true;
            interiorOcultaEnHorizontal = esHorizontal(); interiorFirma = '';
            // v206: salir también de la pantalla completa pedida al abrir.
            // v207: solo si la pantalla completa es del panel; si es de
            // toda la app (primer gesto al arrancar), cerrar el panel
            // no debe sacar a Josep de la pantalla completa.
            try {
                if (document.fullscreenElement === c && document.exitFullscreen) {
                    const r = document.exitFullscreen();
                    if (r && typeof r.catch === 'function') r.catch(() => {});
                }
            } catch {}
            pintaInterior();
        }
        // Al girar, repinta varias veces hasta que las medidas se asientan:
        // dentro del tren el GPS puede tardar y no debe hacer falta un fix
        // nuevo para que aparezca la pantalla interior.
        function repintaInteriorAlGirar() {
            // Cerrado a mano en vertical y luego giras: en horizontal
            // vuelve el automático. Cerrado en horizontal: se respeta
            // hasta volver a vertical, como antes.
            if (!esHorizontal() || !interiorOcultaEnHorizontal) interiorOculta = false;
            pintaInterior();
            [60, 250, 600].forEach(ms => setTimeout(() => {
                if (!esHorizontal() || !interiorOcultaEnHorizontal) interiorOculta = false;
                pintaInterior();
                if (aBordoAhora() && miMarcador) {
                    const p = miMarcador.getLatLng();
                    centraEnVisible([p.lat, p.lng], false);
                }
            }, ms));
        }
        try {
            const mqHorizontal = window.matchMedia && window.matchMedia('(orientation: landscape)');
            if (mqHorizontal) {
                if (mqHorizontal.addEventListener) mqHorizontal.addEventListener('change', repintaInteriorAlGirar);
                else if (mqHorizontal.addListener) mqHorizontal.addListener(repintaInteriorAlGirar);
            }
        } catch {}
        window.addEventListener('resize', repintaInteriorAlGirar);
        window.addEventListener('orientationchange', repintaInteriorAlGirar);
        if (window.visualViewport) window.visualViewport.addEventListener('resize', repintaInteriorAlGirar);
        try {
            if (window.screen && window.screen.orientation)
                window.screen.orientation.addEventListener('change', repintaInteriorAlGirar);
        } catch {}
        document.addEventListener('keydown', e => { if (e.key === 'Escape') cierraInterior(); });

        // v205: dónde va el vehículo sobre la línea interior, en % del
        // ancho de la pista. Las paradas ocupan columnas iguales (el
        // «···» de hueco pesa un cuarto de columna) y el progreso real
        // —GPS proyectado o estimación sin GPS, ambos en proj.along—
        // se interpola entre los centros de las paradas que lo rodean.
        function posicionVehiculoInterior(ventana, along, hueco, viniendo) {
            // v252: cuánto antes de tu estación se pinta un vehículo que
            // TODAVÍA viene. Seis minutos es la ventana en la que la
            // aproximación se nota en la cinta; más lejos, al principio del
            // tramo gris y punto.
            const ACERCAMIENTO_MS = 6 * 60000;
            const n = ventana.length;
            const total = n + (hueco ? .25 : 0);
            const centro = i => ((i + (hueco && i === n - 1 ? .25 : 0) + .5) / total) * 100;
            if (!n) return null;
            // v252: tu ruta EMPIEZA en tu estación, así que un vehículo que
            // aún no ha llegado cae por detrás del primer punto y
            // projectOnRoute lo recorta a along = 0. Pintarlo entonces en
            // centro(0) era ponerlo en tu andén: la captura del R16, con el
            // tren dibujado en Altafulla-Tamarit mientras la banda de la
            // misma pantalla decía «entra en 3 min 55 s». Mientras viene va
            // en el tramo de aproximación, acercándose con la cuenta.
            if (viniendo && viniendo.viene) {
                const fin = centro(0);
                const ini = fin * .15;
                const falta = viniendo.falta;
                const frac = Number.isFinite(falta) && falta > 0
                    ? 1 - Math.max(0, Math.min(1, falta / ACERCAMIENTO_MS))
                    : (falta != null && falta <= 0 ? 1 : .5);
                return Math.min(fin - 1.5, ini + (fin - ini) * frac);
            }
            if (along == null) return null;
            if (n === 1 || along <= ventana[0].along) return centro(0);
            if (along >= ventana[n - 1].along) return centro(n - 1);
            for (let i = 1; i < n; i++) {
                if (along <= ventana[i].along) {
                    const a = ventana[i - 1].along, b = ventana[i].along;
                    const f = b > a ? (along - a) / (b - a) : 0;
                    return centro(i - 1) + (centro(i) - centro(i - 1)) * f;
                }
            }
            return centro(n - 1);
        }

        // v206: hora estimada de llegada a cada parada del panel.
        // Solo si la fuente trae hora real por parada (arrival): se
        // corrige con el retraso observado —dónde deberías ir según
        // horario frente a dónde vas (GPS o estimación sin GPS)—. Sin
        // hora de la fuente no se inventa ninguna.
        function horasInterior(deTramo, along, aBordo, ahora) {
            const conHora = (deTramo || []).filter(p => p && p.arrival != null && p.along != null)
                .slice().sort((a, b) => a.along - b.along);
            if (!conHora.length) return new Map();
            let retraso = 0;
            if (aBordo && along != null && conHora.length >= 2 &&
                along > conHora[0].along && along < conHora[conHora.length - 1].along) {
                for (let i = 1; i < conHora.length; i++) {
                    if (along <= conHora[i].along) {
                        const a = conHora[i - 1], b = conHora[i];
                        const f = b.along > a.along ? (along - a.along) / (b.along - a.along) : 0;
                        const tHorario = a.arrival + (b.arrival - a.arrival) * f;
                        retraso = ahora - tHorario;
                        break;
                    }
                }
                // Ni adelantos ni retrasos absurdos por un GPS raro
                retraso = Math.max(-10 * 60000, Math.min(90 * 60000, retraso));
            }
            const out = new Map();
            conHora.forEach(p => out.set(p, p.arrival + retraso));
            return out;
        }

        /* v217: UNA sola fuente de verdad del viaje. Captura R16 09:22:
           HUD decía 28 min y llegada 09:50 (-19), el interior llegada
           10:09 con Sants 09:39 y Passeig 09:44. Tres cuentas: HUD
           repartía la duración por distancia, interior corregía el
           horario con el retraso observado y su cabecera enseñaba el
           endTime del plan. Ahora todo sale de aquí: retraso observado
           una vez, horas de parada = horario + ese retraso, llegada a
           tu parada = hora de esa parada, ETA destino = esa llegada +
           resto del plan, minutos restantes = ETA - ahora y deriva =
           ETA - plan. HUD, interior, aviso de bajada y ficha de tu
           vehículo leen este mismo objeto. */
        function paradasDeTramoViaje(li, leg) {
            const rt = activeTrip && activeTrip.rt;
            const norm = (p, i, arr) => ({
                li, nombre: p.nombre || p.name, name: p.nombre || p.name,
                lat: p.lat, lon: p.lon, code: p.code || p.stopCode || null,
                arrival: p.arrival != null ? p.arrival
                    : (p.departure != null ? p.departure : (p.en != null ? p.en : null)),
                along: p.along != null ? p.along
                    : (rt && p.lat != null && typeof projectOnRoute === 'function'
                        ? projectOnRoute(rt, p.lat, p.lon).along : null),
                ultima: i === arr.length - 1
            });
            let deTramo = ((activeTrip && activeTrip.paradas) || [])
                .filter(p => p.li === li && p.along != null);
            if (deTramo.length >= 2)
                return deTramo.map(norm).sort((a, b) => a.along - b.along);
            let crudas = (leg && leg._stops && leg._stops.length > 1) ? leg._stops
                : (leg && leg.intermediateStops && leg.intermediateStops.length
                    ? [leg.from, ...leg.intermediateStops, leg.to] : []);
            crudas = crudas.filter(p => p && p.lat != null);
            return crudas.map(norm).filter(p => p.along != null)
                .sort((a, b) => a.along - b.along);
        }

        // ¿Cuándo entra TU vehículo en TU parada? Solo se da el dato si el
        // vehículo fijado dice que su próxima parada es esa: una cuenta atrás
        // hacia otra estación sería peor que no dar ninguna.
        function cuentaHastaTuParada(it, leg) {
            if (!it || !leg || !window.Fichas || !window.Vehiculos || !window.Vehiculos.etaDe) return null;
            const clave = it._vehClave;
            if (!clave) return null;
            if (/^e:/.test(clave) && window.Estimados && window.Estimados.etaEnParada)
                return window.Estimados.etaEnParada(clave, leg.from.name);
            const v = window.Vehiculos.etaDe(clave);
            if (!v || v.obsoleto || !Number.isFinite(v.llegaEn) || v.llegaEn < Date.now() - 5000) return null;
            const mia = String((leg.from || {}).name || '').toLowerCase().trim();
            const suya = String(v.siguiente || '').toLowerCase().trim();
            if (!mia || !suya) return null;
            // Los nombres vienen de dos fuentes y no siempre coinciden letra a
            // letra («Torredembarra» / «Torredembarra-Clarà»): basta con que
            // uno contenga al otro.
            if (!(mia === suya || mia.includes(suya) || suya.includes(mia))) return null;
            return v.llegaEn;
        }

        // La tarjeta de viaje sustituye a la ficha inicial. Seguir el
        // marcador exacto sin disparar otro clic que abra un segundo panel.
        function enfocaElQueEsperas(clave, parada, hasta) {
            if (!clave || !activeTrip || !enEspera() || activeTrip.it._vehClave !== clave) return;
            const it = activeTrip.it;
            window.Espera = { clave, parada, hasta };
            pintaEspera();
            const prefijo = clave.slice(0, 2), id = clave.slice(2);
            const fuente = prefijo === 'e:' ? window.Estimados : window.Vehiculos;
            const origen = it.legs.find(l => l.transitLeg)?.from;
            if (!fuente?.aplicaCapas || !origen) return;
            const sel = {
                viaje: it, prefijo, id, fuente, parada: origen,
                tren: id.match(/^renfe:0*(\d+)$/)?.[1],
                actualiza(vivos) {
                    sel.marca = vivos.get(id)?.marker || null;
                    return sel.marca ? id : null;
                }
            };
            window.salidaMapa = sel;
            fuente.aplicaCapas();
            sigueAcercamiento(sel, true);
        }
        function limpiaEspera() {
            if (window.salidaMapa && window.salidaMapa.viaje) sueltaSalidaMapa(window.salidaMapa);
            window.Espera = null;
        }
        // Primero la flota en vivo; si esa línea no publica posiciones (TMB y
        // AMB no lo hacen), el calculado de estimados.js.
        // Los vehículos calculados de una línea no están siempre en memoria:
        // estimados.js los arma cuando le llegan las tablas de esa línea, y eso
        // puede tardar unos segundos. Pedirlo una vez y rendirse dejaba el
        // viaje sin vehículo justo en las líneas de bus, que son casi todas.
        // Se reintenta un rato: esperas minutos, engancharlo al cuarto segundo
        // sigue siendo «al momento».
        function enganchaCuandoAparezca(it, linea, parada, cuando) {
            if (!it || !linea || !parada) return;
            let intentos = 0;
            const tira = () => {
                // Si ya te subiste, acabaste el viaje o empezaste otro, se deja.
                if (!activeTrip || activeTrip.it !== it || !it._esperaOk || !enEspera()) return;
                const clave = claveDelQueEsperas(linea, parada, cuando);
                if (clave) {
                    it._vehClave = clave;
                    enfocaElQueEsperas(clave, parada, cuando);
                    return;
                }
                if (++intentos < 5) setTimeout(tira, 3000);
                else {
                    // Sin vehículo que enseñar, al menos la cuenta del horario:
                    // es el dato que te dio la parada y es mejor que nada.
                    window.Espera = null;
                }
            };
            setTimeout(tira, 2500);
        }

        function claveDelQueEsperas(linea, parada, cuando) {
            if (!linea || !parada) return null;
            const vivo = window.Vehiculos && window.Vehiculos.claveParaParada
                ? window.Vehiculos.claveParaParada(linea, parada, cuando) : null;
            if (vivo) return vivo;
            return window.Estimados && window.Estimados.claveParaParada
                ? window.Estimados.claveParaParada(linea, parada, cuando) : null;
        }
        window.Espera = null;

        // v226: el vehículo de tu viaje, en vivo. cuentaHastaTuParada solo
        // responde cuando su PRÓXIMA parada es la tuya, que es lo que necesita
        // la banda; aquí hace falta tenerlo siempre, vaya por donde vaya, para
        // poder dibujarlo sobre la línea mientras lo esperas.
        function vehiculoDelViaje(it) {
            if (!it || !window.Vehiculos || !window.Vehiculos.etaDe) return null;
            const clave = it._vehClave;
            if (!clave) return null;
            if (/^e:/.test(clave) && window.Estimados) {
                const pos = window.Estimados.posicionDe(clave);
                if (pos && (pos.obsoleto || Date.now() - pos.desde > 75000)) return null;
                return pos && { ...pos, estimado: true };
            }
            const v = window.Vehiculos.etaDe(clave);
            if (!v || v.obsoleto || !Number.isFinite(v.lat) || !Number.isFinite(v.lon)) return null;
            if (v.desde && Date.now() - v.desde > 50000 && it._esperaOk && enEspera()) return null;
            return v;
        }

        function verdadViaje(proj, ahora) {
            if (!activeTrip || !activeTrip.it || !activeTrip.rt) return null;
            ahora = ahora != null ? ahora : Date.now();
            const it = activeTrip.it, rt = activeTrip.rt;
            proj = proj || activeTrip.lastProj || { along: 0, seg: 0 };
            const liActual = activeTrip.estado ? activeTrip.estado.legIdx
                : (rt.segLeg && proj.seg != null ? rt.segLeg[proj.seg] : 0);
            let li = liActual, leg = it.legs[li];
            if (!leg || !leg.transitLeg) {
                const j = it.legs.findIndex((l, i) => i >= liActual && l.transitLeg);
                if (j >= 0) { li = j; leg = it.legs[li]; }
            }
            const fase = activeTrip.estado ? activeTrip.estado.fase : null;
            const aBordo = fase === 'bordo' || fase === 'bajada'
                || !!(leg && leg.transitLeg && li === liActual && fase !== 'espera' && fase !== 'pie' && fase != null);
            const paradas = leg && leg.transitLeg ? paradasDeTramoViaje(li, leg) : [];
            const total = rt.total || (paradas.length ? paradas[paradas.length - 1].along : 0) || 0;
            const along = Math.max(0, proj.along || 0);
            const frac = total > 0 ? Math.max(0, Math.min(1, along / total)) : 0;
            const remDist = Math.max(0, total - along);
            const conHora = paradas.filter(p => p.arrival != null);
            let retrasoMs = 0, planLeg = null, llegadaLeg = null;
            const horas = new Map();
            if (conHora.length >= 2) {
                planLeg = conHora[conHora.length - 1].arrival;
                if (aBordo) {
                    const primera = conHora[0], ultima = conHora[conHora.length - 1];
                    if (along <= primera.along) retrasoMs = ahora - primera.arrival;
                    else if (along >= ultima.along) retrasoMs = ahora - ultima.arrival;
                    else {
                        for (let i = 1; i < conHora.length; i++) {
                            if (along <= conHora[i].along) {
                                const a = conHora[i - 1], b = conHora[i];
                                const f = b.along > a.along ? (along - a.along) / (b.along - a.along) : 0;
                                retrasoMs = ahora - (a.arrival + (b.arrival - a.arrival) * f);
                                break;
                            }
                        }
                    }
                    // Ni adelantos ni retrasos absurdos por un GPS raro.
                    retrasoMs = Math.max(-10 * 60000, Math.min(90 * 60000, retrasoMs));
                }
            }
            // Tu vehículo en directo (modo túnel) manda sobre la
            // estimación, pero entra por esta misma puerta: desplaza
            // todas las horas igual, no solo una.
            const vivo = activeTrip.etaVehiculoVivo;
            if (aBordo && vivo && vivo.li === li && vivo.at != null
                && ahora - (vivo.t || 0) < 90000 && vivo.at > ahora - 120000) {
                if (planLeg != null)
                    retrasoMs = Math.max(-30 * 60000, Math.min(180 * 60000, vivo.at - planLeg));
                else llegadaLeg = vivo.at;
            }
            if (planLeg != null) {
                llegadaLeg = planLeg + retrasoMs;
                // A bordo y aún lejos de bajar, la llegada no puede
                // quedar en el pasado: se desplaza el retraso entero.
                if (aBordo && llegadaLeg < ahora + 30000 && remDist > 40) {
                    retrasoMs += (ahora + 30000) - llegadaLeg;
                    llegadaLeg = ahora + 30000;
                }
                conHora.forEach(p => horas.set(p, p.arrival + retrasoMs));
            }
            const sumaRestoMs = it.legs.slice(li + 1)
                .reduce((m, l) => m + (l.duration || 0), 0) * 1000;
            let esperaPlanMs = (it.endTime && leg && leg.endTime)
                ? (it.endTime - leg.endTime) - sumaRestoMs : 0;
            // Plan viejo incoherente con el horario por parada (el
            // 10:09 de la captura): su espera inventada no se suma.
            if (planLeg != null && leg && leg.endTime
                && Math.abs(planLeg - leg.endTime) > 10 * 60000) esperaPlanMs = 0;
            const restoMs = sumaRestoMs + Math.max(0, Math.min(2 * 3600000, esperaPlanMs));
            const planEta = planLeg != null ? planLeg + restoMs
                : (it.endTime || ahora + (it.duration || 0) * 1000);
            let eta;
            if (aBordo && llegadaLeg != null) eta = llegadaLeg + restoMs;
            else if (aBordo) {
                eta = ahora + Math.max(0, (it.duration || 0) * (1 - frac)) * 1000;
                if (leg && leg.transitLeg) llegadaLeg = eta - restoMs;
            } else eta = Math.max(planEta, ahora);
            const remSecs = Math.max(0, Math.round((eta - ahora) / 1000));
            const futuras = paradas.filter(p => p.along > along + 40);
            // v251: ¿este GPS está siquiera sobre la ruta de este tramo? A
            // bordo nunca se miraba, y un tramo mal nacido (el de 273 m que
            // dejaba cogerVehiculo cuando tocabas un bus que ya te había
            // pasado) daba órdenes con total aplomo: timbre a ocho paradas
            // de la tuya. Fuera de la ruta no se sabe por dónde vas, y eso
            // se dice en vez de contar paradas inventadas. MAX_DESVIO_GPS
            // es el criterio que la app ya usa para «ese fix no está sobre
            // la línea»; sin el registro cargado, su mismo valor.
            const topeDesvio = (window.Linea && window.Linea.MAX_DESVIO_GPS) || 250;
            const fueraDeRuta = !!(aBordo && leg && leg.transitLeg
                && proj && Number.isFinite(proj.dist) && proj.dist > topeDesvio);
            const verdad = {
                t: ahora, li, leg, fase, aBordo, along, paradas, horas,
                frac, remDist, remSecs, eta, planEta,
                derivaMin: Math.round((eta - planEta) / 60000),
                retrasoMs, retrasoMin: Math.round(retrasoMs / 60000),
                llegadaLeg, planLeg,
                minutosBajar: llegadaLeg != null
                    ? Math.max(0, Math.round((llegadaLeg - ahora) / 60000)) : null,
                futuras, proxima: futuras[0] || null, fueraDeRuta,
                bajada: paradas.length ? paradas[paradas.length - 1] : null
            };
            activeTrip.verdad = verdad;
            activeTrip.lastRemSecs = remSecs;
            return verdad;
        }

        // La ficha de TU vehículo dice lo mismo que HUD e interior:
        // misma siguiente parada, misma hora y mismo retraso. Solo si
        // es de verdad el tuyo (línea + destino/siguiente + cercanía);
        // otro tren de la misma línea conserva sus propios datos.
        const normNombreViaje = s => String(s || '').toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/^(barcelona|bcn)\s*[-–]\s*/, '')
            .replace(/[^a-z0-9]/g, '');
        window.verdadViajeFicha = info => {
            try {
                if (!activeTrip || !info) return null;
                const v = (activeTrip.verdad && Date.now() - activeTrip.verdad.t < 15000)
                    ? activeTrip.verdad : verdadViaje(activeTrip.lastProj, Date.now());
                if (!v || !v.aBordo || !v.leg) return null;
                if (normNombreViaje(info.linea) !== normNombreViaje(v.leg.routeShortName)) return null;
                const destinoOk = [v.leg.headsign, v.leg.to && v.leg.to.name]
                    .some(n => n && normNombreViaje(n) === normNombreViaje(info.destino));
                const siguienteOk = [v.proxima && v.proxima.nombre, v.bajada && v.bajada.nombre]
                    .some(n => n && normNombreViaje(n) === normNombreViaje(info.siguiente));
                let cerca = null;
                if (info.lat != null && info.lon != null
                    && typeof userPos !== 'undefined' && userPos) {
                    const dx = (info.lon - userPos.lon) * 85000;
                    const dy = (info.lat - userPos.lat) * 111000;
                    cerca = Math.hypot(dx, dy) < 600;
                }
                if (cerca === false || (!destinoOk && !siguienteOk)
                    || (cerca == null && !(destinoOk && siguienteOk))) return null;
                const horaDe = p => p && v.horas.has(p) ? v.horas.get(p)
                    : (p && v.bajada && p === v.bajada ? v.llegadaLeg : null);
                return {
                    siguiente: v.proxima ? v.proxima.nombre : '',
                    llegaEn: horaDe(v.proxima),
                    proximas: v.futuras.slice(1, 5)
                        .map(p => ({ nombre: p.nombre, en: horaDe(p) }))
                        .filter(p => p.en != null),
                    retrasoMin: v.retrasoMin, derivaMin: v.derivaMin,
                    eta: v.eta, llegadaLeg: v.llegadaLeg, remSecs: v.remSecs
                };
            } catch { return null; }
        };

        function pintaInterior() {
            const caja = document.getElementById('pantallaInterior');
            if (!caja) return;
            const oculta = () => { caja.style.display = 'none'; caja.innerHTML = ''; interiorFirma = ''; };
            if (!activeTrip || activeTrip.arrived || interiorOculta || (!interiorManual && !esHorizontal()) || arState.open) { oculta(); return; }
            const it = activeTrip.it, rt = activeTrip.rt;
            const proj = activeTrip.lastProj || projectOnRoute(rt, rt.pts[0][0], rt.pts[0][1]);
            const liActual = activeTrip.estado ? activeTrip.estado.legIdx : rt.segLeg[proj.seg];
            let li = liActual, leg = it.legs[li];
            if (!leg || !leg.transitLeg) { // andando hacia la parada: el próximo transporte manda
                li = it.legs.findIndex((l, i) => i >= liActual && l.transitLeg);
                leg = it.legs[li];
            }
            if (!leg) { oculta(); return; } // tramo final a pie: mapa normal
            if (!correspData && !interiorCorrespPedida) {
                interiorCorrespPedida = true;
                ensureCorresp().then(() => pintaInterior()).catch(() => {});
            }
            if (leg.mode === 'SUBWAY' && !metroEstCache) {
                getMetroStations().then(est => { metroEstCache = est; pintaInterior(); }).catch(() => {});
            }
            const color = leg.routeColor ? '#' + String(leg.routeColor).replace(/^#/, '') : '#0a84ff';
            const destino = leg.headsign || leg.to.name;
            const fase = activeTrip.estado ? activeTrip.estado.fase : null;
            // v217: paradas, horas y llegada salen de verdadViaje, la
            // misma cuenta que el HUD y la ficha de tu vehículo.
            const conHoraAhora = (activeTrip.paradas || [])
                .filter(p => p.li === li && p.arrival != null).length;
            const verdad = (activeTrip.verdad && activeTrip.verdad.li === li
                && activeTrip.verdad.fase === fase
                && activeTrip.verdad.along === proj.along
                && (!(activeTrip.paradas || []).some(p => p.li === li)
                    || activeTrip.verdad.horas.size === conHoraAhora)
                && Math.abs((activeTrip.verdad.t || 0) - Date.now()) < 15000)
                ? activeTrip.verdad : verdadViaje(proj, Date.now());
            const aBordo = verdad ? verdad.aBordo
                : fase === 'bordo' || fase === 'bajada' || (it.legs[liActual] && it.legs[liActual].transitLeg && li === liActual && fase !== 'espera' && fase !== 'pie');
            const deTramo = verdad && verdad.li === li ? verdad.paradas : [];
            // Hasta subir, la referencia es el andén elegido. El GPS del
            // teléfono, incluso si cae más adelante, no adelanta el viaje.
            const futuras = aBordo ? deTramo.filter(p => p.along > proj.along + 40) : deTramo.slice(1);
            const pasadas = aBordo ? deTramo.filter(p => p.along <= proj.along + 40) : deTramo.slice(0, 1);
            const n = futuras.length;
            // ventana: la actual/última pasada + próximas; la de bajada siempre visible
            let ventana = [...pasadas.slice(-1), ...futuras.slice(0, 5)];
            const bajada = deTramo[deTramo.length - 1];
            let hueco = false;
            if (bajada && !ventana.includes(bajada) && aBordo) { ventana.push(bajada); hueco = n > 5; }
            if (!ventana.length) ventana = [{ nombre: leg.from.name, lat: leg.from.lat, lon: leg.from.lon, code: leg.from.stopCode || null, along: projectOnRoute(rt, leg.from.lat, leg.from.lon).along },
                                           { nombre: leg.to.name, lat: leg.to.lat, lon: leg.to.lon, code: leg.to.stopCode || null, ultima: true, along: projectOnRoute(rt, leg.to.lat, leg.to.lon).along }];
            const proxima = aBordo ? futuras[0] || null : ventana[0];
            const enlacesDe = p => {
                const claveE = (p.code || p.nombre) + '|' + leg.routeShortName + '|' + (correspData ? 1 : 0) + (metroEstCache ? 1 : 0);
                if (interiorEnlacesCache.has(claveE)) return interiorEnlacesCache.get(claveE);
                let ls = correspAt({ code: p.code, lat: p.lat, lon: p.lon }, leg.routeShortName);
                if (!ls.length && leg.mode === 'SUBWAY' && metroEstCache)
                    ls = metroLinksAt(p, leg.routeShortName, metroEstCache);
                ls = ls.slice(0, 5); interiorEnlacesCache.set(claveE, ls); return ls;
            };
            const horas = verdad && verdad.li === li ? verdad.horas
                : horasInterior(deTramo, proj.along, aBordo, Date.now());
            const omitida = hueco ? futuras[5] : null;   // primera que no cabe tras el «···»
            const horaDe = p => horas.has(p) ? fmtTime(horas.get(p)) : '';
            const nodos = ventana.map((p, i) => {
                const esProxima = proxima && p === proxima;
                const esBajada = bajada ? p === bajada : p.ultima;
                const esActual = !esProxima && pasadas.length && p === pasadas[pasadas.length - 1] && aBordo;
                const badges = enlacesDe(p).map(([nom, col, kind]) =>
                    `<span class="pi-badge${kind === 'B' ? ' bus' : ' quad'}" style="background:${String(col).startsWith('#') ? col : '#' + col}">${esc(nom)}</span>`).join('');
                return `${hueco && i === ventana.length - 1 ? `<div class="pi-hueco" title="${esc(omitida ? omitida.nombre : '')}">···${omitida && horaDe(omitida) ? `<span class="pi-hueco-hora">${esc(horaDe(omitida))}</span>` : ''}</div>` : ''}
                <div class="pi-stop${esProxima ? ' proxima' : ''}${esBajada ? ' bajada' : ''}${esActual ? ' actual' : ''}">
                    <div class="pi-dot" style="border-color:${color}"></div>
                    <div class="pi-name">${esc(p.nombre)}</div>
                    ${horaDe(p) ? `<div class="pi-time">${esc(horaDe(p))}</div>` : ''}
                    ${esBajada && aBordo ? `<div class="pi-tag">${esc(t('Tu parada de bajada'))}</div>` : ''}
                    ${badges ? `<div class="pi-badges">${badges}</div>` : ''}
                </div>`;
            }).join('');
            let banda, claseBanda = '';
            // v223: esperando en el andén, lo único que quieres saber es
            // cuánto falta para que entre TU vehículo. La banda decía «espera
            // el R16» y nada más, y el dato lo teníamos delante: es la misma
            // cuenta viva que la ficha enseña en el mapa.
            let cuentaEspera = '', etaEspera = null;
            if (!aBordo) {
                etaEspera = cuentaHastaTuParada(it, leg);
                if (etaEspera && it._vehClave && !vehiculoDelViaje(it)) etaEspera = null;
                if (etaEspera) cuentaEspera = ' · ' + t('entra en') + ' '
                    + window.Fichas.cuentaLargaHTML(etaEspera, 'pi-espera-cuenta');
                // v232: en cuanto hay dato en vivo de que TU parada es su
                // próxima, esa cuenta manda sobre la del horario también en la
                // ficha del mapa: las dos pantallas dicen el mismo número.
                if (window.Espera && window.Espera.clave === it._vehClave) window.Espera.hasta = etaEspera || null;
            }
            if (!aBordo) banda = it._esperaOk ? t('Espera el {l} · pulsa OK al subir', { l: leg.routeShortName || leg.mode })
                : t('Espera en {x} · sube al {l}', { x: leg.from.name, l: leg.routeShortName || leg.mode });
            else if (n === 0 || fase === 'bajada') { banda = t('Bájate aquí: {x}', { x: leg.to.name }); claseBanda = ' alerta'; }
            else if (n === 1) { banda = t('Prepárate para bajar en {x}', { x: leg.to.name }); claseBanda = ' alerta'; }
            else banda = t('Próxima parada: {x}', { x: proxima ? proxima.nombre : leg.to.name })
                + ' · ' + t('Quedan {n} paradas', { n });
            // v217: la cabecera dice la llegada de verdadViaje (la hora
            // de tu parada de bajada), no el endTime del plan.
            const llegadaMs = verdad && verdad.li === li ? verdad.llegadaLeg : leg.endTime;
            const llegada = llegadaMs && llegadaMs > Date.now() - 60000
                && (aBordo || (!leg._obsoleto && llegadaMs > Math.max(etaEspera || 0, Date.now())
                    && (!leg._directo || leg._stops?.at(-1)?.arrival != null)))
                ? ` · ${esc(t('llega a las {t}', { t: fmtTime(llegadaMs) }))}` : '';
            // v205: el vehículo, sobre la línea y encima de ella, donde
            // estimamos que va: proj.along ya es GPS proyectado o la
            // estimación sin GPS de v202. Solo a bordo; esperando no
            // hay vehículo tuyo todavía.
            // v226: y ESPERANDO también. Antes solo se pintaba a bordo, así
            // que la pantalla no enseñaba el tren por ninguna parte y el punto
            // blanco de TU estación se leía como si fuera él: parecía que ya
            // estaba en Torredembarra cuando aún no había llegado a Altafulla.
            // Va apagado -sin pulso ni cambio de color- hasta que lo cojas:
            // esos son los de tu vehículo, y todavía no es tuyo.
            let pctVehiculo = aBordo ? posicionVehiculoInterior(ventana, proj.along, hueco) : null;
            let vivoEspera = null;
            if (!aBordo) {
                vivoEspera = vehiculoDelViaje(it);
                if (vivoEspera) {
                    const pv = projectOnRoute(rt, vivoEspera.lat, vivoEspera.lon);
                    const topeV = (window.Linea && window.Linea.MAX_DESVIO_GPS) || 250;
                    // v252: ¿ya está en tu trecho o todavía viene? Si su
                    // proyección está recortada al arranque de tu ruta y de
                    // verdad queda lejos, no ha llegado: ni se pinta en tu
                    // andén ni se finge que sí.
                    const viene = !!(pv && ((pv.seg === 0 && pv.t <= 0 && pv.dist > topeV)
                        || (etaEspera && etaEspera > Date.now() && pv.along < 40)));
                    if (viene) {
                        pctVehiculo = posicionVehiculoInterior(ventana, null, hueco,
                            { viene: true, falta: etaEspera != null ? etaEspera - Date.now() : null });
                    } else if (pv && pv.along != null && pv.dist <= topeV) {
                        pctVehiculo = posicionVehiculoInterior(ventana, pv.along, hueco);
                    } else {
                        pctVehiculo = null;   // lejos de tu trecho: no sé dónde ponerlo
                    }
                }
            }
            const claveVeh = typeof claveVehiculo === 'function' ? claveVehiculo(leg.mode) : 'tren';
            const iconoVeh = { tren: '🚆', metro: '🚇', tram: '🚊', bus: '🚌', ferry: '⛴️', vehiculo: '🚆' }[claveVeh] || '🚆';
            // Cuánto le falta para SU próxima parada, no para la tuya: es lo
            // que dice si va con retraso mucho antes de que te toque.
            // Pero solo cuando su próxima parada NO es la tuya: si ya viene a
            // por ti, ese número lo canta la banda de abajo y repetirlo sobra.
            const mismaParada = (a, b) => {
                a = String(a || '').toLowerCase().trim(); b = String(b || '').toLowerCase().trim();
                return !!a && !!b && (a === b || a.includes(b) || b.includes(a));
            };
            const etaSuya = vivoEspera && Number.isFinite(vivoEspera.llegaEn)
                && vivoEspera.llegaEn > Date.now() - 5000 && vivoEspera.siguiente
                && !mismaParada(vivoEspera.siguiente, (leg.from || {}).name)
                ? vivoEspera.llegaEn : null;
            // Colgado del icono se salía por el borde y pisaba los nombres de
            // las paradas. Va en su propia línea, debajo del recorrido, donde
            // hay sitio de sobra y no tapa nada.
            const avisoVeh = etaSuya
                ? `<div class="pi-veh-aviso">${iconoVeh} ${esc(t('Próxima parada del {l}', { l: leg.routeShortName || leg.mode }))} `
                  + `<b>${esc(vivoEspera.siguiente)}</b> · `
                  + window.Fichas.cuentaLargaHTML(etaSuya, 'pi-veh-cuenta') + '</div>'
                : '';
            // En espera reservamos una entrada para el tren antes del andén.
            const persona = aBordo || (fase !== 'espera' && !it._esperaOk) ? '' : `<div class="pi-persona" role="img" aria-label="${esc(t('Espera en {x}', { x: leg.from.name }))}"
                style="left:${50 / ventana.length}%"><svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 7 0 0 1 16 0v2Z"/></svg></div>`;
            const sinPosicion = !aBordo && pctVehiculo == null && it._esperaOk
                ? `<div class="pi-veh-aviso">${esc(lineaVisibleTramo(leg))} · ${esc(t('Sin posición en directo'))}</div>` : '';
            const marcadorVehiculo = pctVehiculo == null ? '' :
                `<div class="pi-vehiculo pi-vehiculo-${claveVeh}${activeTrip.sinGps ? ' estimado' : ''}${aBordo ? '' : ' ajeno'}" style="left:${pctVehiculo.toFixed(2)}%"${aBordo ? ' aria-hidden="true"' : ''}>${aBordo ? '<span class="pi-vehiculo-pulse"></span>' : ''}<span class="pi-vehiculo-core">${iconoVeh}</span></div>`;
            const firma = [aBordo, pctVehiculo != null, interiorManual ? 'manual' : 'auto', li, fase, n, proxima && proxima.nombre, ventana.map(p => p.nombre + '@' + horaDe(p)).join('|'), omitida ? horaDe(omitida) : '', llegada, banda,
                // La cuenta lleva dentro la hora de llegada: si la fuente la
                // mueve y no repintamos, el número sigue bajando desde la
                // vieja y se nos va de las manos.
                etaEspera || '', fmtTime(Date.now()), lang, claveVeh, activeTrip.sinGps ? 'sinGps' : 'gps',
                // su parada siguiente y su hora: si la fuente las mueve y no
                // repintamos, el rótulo del tren se queda contando desde la vieja
                (vivoEspera ? vivoEspera.siguiente : ''), etaSuya || ''].join('§');
            if (firma === interiorFirma && caja.style.display !== 'none') {
                // Mismo panel: solo se mueve el vehículo, con transición
                // CSS, sin repintar paradas ni perder el pulse.
                const m = caja.querySelector && caja.querySelector('.pi-vehiculo');
                if (m && pctVehiculo != null) m.style.left = pctVehiculo.toFixed(2) + '%';
                return;
            }
            interiorFirma = firma;
            caja.innerHTML = `
                <div class="pi-head">
                    <span class="pi-line" style="background:${color}">${esc(lineaVisibleTramo(leg))}</span>
                    <div class="pi-dest">${esc(destino)}
                        <div class="pi-sub">${esc(t('Baja en'))} <b>${esc(leg.to.name)}</b>${llegada}</div>
                    </div>
                    <span class="pi-clock">${esc(fmtTime(Date.now()))}</span>
                    <button type="button" class="pi-close" onclick="cierraInterior()" aria-label="${esc(t('Cerrar vista interior'))}">✕</button>
                </div>
                <div class="pi-track${aBordo ? '' : ' esperando'}" style="--pi-color:${color}"><div class="pi-rail"></div>${persona}${marcadorVehiculo}${nodos}</div>
                ${!aBordo && fase === 'espera' ? '<div id="piEspera" class="wait-board"></div>' : (avisoVeh || sinPosicion)}
                <div class="pi-band${claseBanda}" role="status">${esc(banda)}${fase === 'espera' ? '' : cuentaEspera}${!aBordo && it._esperaOk
                    ? ` <button type="button" class="pi-ok" onclick="confirmaEmbarqueOk()">${esc(t('OK · He subido al {l}', { l: leg.routeShortName || leg.mode }))}</button>` : ''}${aBordo && (n <= 1 || fase === 'bajada')
                    ? ` <button type="button" class="pi-ok" onclick="confirmaBajada()">${esc(t('He bajado'))}</button>` : ''}</div>`;
            caja.style.display = 'flex';
        }

        /* ===================== 16. MODO AR / CÁMARA ===================== */
        // Cámara con rumbo absoluto o lista consultable sin sensores.
        const AR_HALF_FOV = 33; // grados visibles a cada lado del centro
        const arState = { open: false, stream: null, heading: null, stops: [], labels: new Map(),
                          watchId: null, timer: null, orientHandler: null, tier: null, destEl: null };

        function bearingTo(lat1, lon1, lat2, lon2) {
            const φ1 = lat1 * Math.PI / 180, φ2 = lat2 * Math.PI / 180, Δλ = (lon2 - lon1) * Math.PI / 180;
            const y = Math.sin(Δλ) * Math.cos(φ2);
            const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
            return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
        }
        const relAngle = a => ((a % 360) + 540) % 360 - 180; // normaliza a [-180,180]

        function setArHint(msg) {
            const h = document.getElementById('arHint');
            if (!msg) { h.style.display = 'none'; return; }
            h.style.display = 'block';
            if (h.dataset.message !== msg) { h.dataset.message = msg; h.textContent = msg; } // se llama por fotograma
        }

        /* La AR SOLO se abre apretando su icono (orden de Josep): nada de
           activarse al levantar/inclinar el móvil, y ningún permiso de
           cámara u orientación se pide antes de ese toque. */
        async function openAR() {
            if (arState.open) return;
            arState.gen = (arState.gen || 0) + 1;
            const gen = arState.gen;
            arState.previoFoco = document.activeElement;
            document.getElementById('arOverlay').style.display = 'flex';
            document.body.classList.add('ar-abierta');
            arState.open = true;
            arState.timer = setInterval(() => {
                if (document.hidden) return;
                document.querySelectorAll('#arOverlay .ar-arrivals:not([hidden])').forEach(box => {
                    if (box.hub) arLoadArrivals(box.hub, box);
                });
            }, 30000);
            document.querySelector('.ar-close').focus();
            arState.loading = true;
            arState.reason = '';
            document.getElementById('arVideo').hidden = false;
            document.getElementById('arTools').hidden = true;
            document.getElementById('arFallback').hidden = true;
            document.getElementById('arScene').hidden = true;
            setArHint(t('Preparando cámara…'));
            ensureArData();

            const canCamera = navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
            const orientOk = canCamera && window.DeviceOrientationEvent && await enableOrientation(gen);
            if (!arState.open || arState.gen !== gen) return;

            if (orientOk) {
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
                    if (!arState.open || arState.gen !== gen) {
                        stream.getTracks().forEach(track => track.stop());
                        return;
                    }
                    arState.stream = stream;
                    const video = document.getElementById('arVideo');
                    video.srcObject = stream;
                    await video.play();
                    if (arState.gen !== gen) return;
                    arState.tier = 'compass';
                    stream.getVideoTracks()[0].addEventListener('ended', () => {
                        if (arState.gen === gen) arListOnly(t('Cámara no disponible'));
                    }, { once: true });
                    setArView(false);
                    return;
                } catch {
                    if (arState.gen !== gen) return;
                }
            }
            arListOnly(t(canCamera && !orientOk ? 'Brújula no disponible' : 'Cámara no disponible'));
        }

        function arListOnly(reason) {
            if (arState.stream) arState.stream.getTracks().forEach(track => track.stop());
            document.getElementById('arVideo').srcObject = null;
            arState.stream = null;
            if (arState.orientHandler) {
                window.removeEventListener('deviceorientationabsolute', arState.orientHandler, true);
                window.removeEventListener('deviceorientation', arState.orientHandler, true);
                arState.orientHandler = null;
            }
            arState.reason = reason;
            arState.tier = 'list';
            setArView(true);
        }

        function setArView(list) {
            if (!arState.open || (!list && !arState.stream)) return;
            arState.list = list;
            if (arState.raf) cancelAnimationFrame(arState.raf);
            if (arState.stream) arState.stream.getVideoTracks().forEach(track => track.enabled = !list);
            document.getElementById('arVideo').hidden = list;
            document.getElementById('arTools').hidden = arState.tier !== 'compass';
            document.getElementById('arCameraBtn').setAttribute('aria-pressed', String(!list));
            document.getElementById('arListBtn').setAttribute('aria-pressed', String(list));
            document.getElementById('arCompass').hidden = list;
            document.getElementById('arScene').hidden = list;
            document.getElementById('arFallback').hidden = !list;
            document.getElementById('arGuide').style.display = 'none';
            arClearDock();
            setArHint(null);
            if (list) arPanelFallback();
            else { document.getElementById('arFallback').replaceChildren(); arState.pos = null; arState.heading = null; arLoop(); }
        }


        // Suavizado de sensores: media móvil circular del rumbo (adaptativa: giros
        // rápidos siguen rápido) y lerp de la posición GPS, a ritmo de fotograma
        function arLoop() {
            if (!arState.open) return;
            const now = performance.now();
            const dt = Math.min(120, now - (arState._t || now));
            arState._t = now;
            if (arState.headingRaw != null) {
                if (arState.heading == null) arState.heading = arState.headingRaw;
                const d = ((arState.headingRaw - arState.heading + 540) % 360) - 180;
                // constante de tiempo adaptativa (medida: giro de 40° seguido hasta ±4°
                // en ~370 ms; ruido de ±5° reducido a ~2° de deriva suave)
                const tau = 50 + 280 * Math.exp(-Math.abs(d) / 14);
                const k = 1 - Math.exp(-dt / tau);
                arState.heading = (arState.heading + d * k + 360) % 360;
            }
            if (userPos) {
                if (!arState.pos) arState.pos = { lat: userPos.lat, lon: userPos.lon };
                else {
                    const kp = 1 - Math.exp(-dt / 400); // GPS: medio segundo de asentamiento
                    arState.pos.lat += (userPos.lat - arState.pos.lat) * kp;
                    arState.pos.lon += (userPos.lon - arState.pos.lon) * kp;
                }
            }
            renderArScene();
            arState.raf = requestAnimationFrame(arLoop);
        }

        // Rumbo de la cámara a partir de alpha/beta/gamma: proyección horizontal del
        // eje -Z del dispositivo (a donde mira la cámara trasera). Funciona con el
        // móvil en vertical (pose AR), en horizontal o inclinado — sin apaños de
        // ángulo de pantalla. Devuelve null si la cámara mira al suelo/cielo.
        function cameraHeading(alpha, beta, gamma) {
            const d = Math.PI / 180;
            const cA = Math.cos(alpha * d), sA = Math.sin(alpha * d);
            const cB = Math.cos(beta * d), sB = Math.sin(beta * d);
            const cG = Math.cos(gamma * d), sG = Math.sin(gamma * d);
            const vx = -cA * sG - sA * sB * cG; // este
            const vy = -sA * sG + cA * sB * cG; // norte
            if (Math.hypot(vx, vy) < 0.15) return null; // casi vertical: rumbo indefinido
            return (Math.atan2(vx, vy) * 180 / Math.PI + 360) % 360;
        }

        // Permiso + escucha de la orientación del dispositivo (brújula)
        function enableOrientation(gen) {
            return new Promise(resolve => {
                const attach = () => {
                    if (!arState.open || arState.gen !== gen) { resolve(false); return; }
                    let done = false;
                    const handler = e => {
                        let h = null;
                        if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) {
                            h = e.webkitCompassHeading; // iOS: ya es rumbo de brújula
                        } else if (typeof e.alpha === 'number' && e.alpha !== null) {
                            const isAbsolute = e.type === 'deviceorientationabsolute' || e.absolute === true;
                            // Un giróscopo relativo no sabe dónde está el norte.
                            if (!isAbsolute) return;
                            h = cameraHeading(e.alpha, e.beta || 0, e.gamma || 0);
                        }
                        if (!Number.isFinite(h) || h < 0) return;
                        arState.headingRaw = (h + 360) % 360; // el bucle rAF lo suaviza
                        if (!done) { done = true; resolve(true); }
                    };
                    arState.orientHandler = handler;
                    window.addEventListener('deviceorientationabsolute', handler, true);
                    window.addEventListener('deviceorientation', handler, true);
                    setTimeout(() => { if (!done) resolve(false); }, 1400);
                };
                const DOE = window.DeviceOrientationEvent;
                if (DOE && typeof DOE.requestPermission === 'function') {
                    DOE.requestPermission().then(s => s === 'granted' ? attach() : resolve(false)).catch(() => resolve(false));
                } else attach();
            });
        }

        async function ensureArData() {
            const gen = arState.gen;
            arState.loading = true;
            arState.error = '';
            if (arState.list) arPanelFallback();
            try {
                const p = await ensureOrigin();
                if (gen !== arState.gen) return;
                const cacheadas = (nearbyStops || []).filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lon))
                    .map(s => ({ ...s, dist: getDistance(p.lat, p.lon, s.lat, s.lon) }));
                const locales = arParadasLocales(p.lat, p.lon);
                const preliminares = arTrim([...cacheadas, ...locales]);
                if (preliminares.length) {
                    // Una estación conocida debe estar en la lista sin
                    // esperar a la red, sobre todo al abrir sin cámara.
                    arState.stops = preliminares;
                    arState.loading = false;
                    if (arState.list) arPanelFallback();
                }
                const stops = arTrim(cacheadas).length ? preliminares : await gatherArStops(p.lat, p.lon);
                if (gen !== arState.gen) return;
                arState.stops = stops;
                if (!stops.length) arState.error = t('No se han encontrado paradas a 300 m.');
                if (arState.watchId == null && navigator.geolocation) {
                    arState.watchId = navigator.geolocation.watchPosition(pos => {
                        if (gen !== arState.gen) return;
                        userPos = { lat: pos.coords.latitude, lon: pos.coords.longitude };
                        if (arState.list) arState.stops.forEach((s, i) => {
                            const row = document.getElementById('arRow' + i);
                            if (row) arDistance(row, s, userPos);
                        });
                    }, () => {}, { enableHighAccuracy: true, maximumAge: 2000 });
                }
            } catch {
                if (gen !== arState.gen) return;
                arState.error = userPos ? t('No se pudieron consultar las paradas.') : t('Necesito tu ubicación para situar las paradas.');
            }
            if (gen !== arState.gen) return;
            arState.loading = false;
            if (arState.list) arPanelFallback();
        }


        const capaArOn = id => !window.Capas || window.Capas.on(id);
        const modoAr = s => s.type === 'nap' ? (s.modoIcono === 'nap' ? 'bus' : s.modoIcono || 'bus') : s.type;
        function arParadasLocales(lat, lon) {
            const cerca = ([, , la, lo]) => Math.abs(la - lat) < .004 && Math.abs(lo - lon) < .006;
            const tren = capaArOn('renfe') ? RENFE_STATIONS.filter(cerca).map(([code]) => renfeStation(code)) : [];
            const fgc = capaArOn('fgc') ? FGC_STATIONS.filter(cerca).map(([code]) => fgcStation(code)) : [];
            const tram = capaArOn('tram') ? TRAM_STOPS.map(([name, slat, slon, out, ret]) =>
                ({ type: 'tram', name, out, ret, lat: slat, lon: slon })) : [];
            return [...tren, ...fgc, ...tram].filter(Boolean)
                .map(s => ({ ...s, dist: getDistance(lat, lon, s.lat, s.lon) }));
        }
        async function gatherArStops(lat, lon) {
            const locales = arParadasLocales(lat, lon);
            const [busRes, metroRes, napRes] = await Promise.allSettled([
                capaArOn('bus') || capaArOn('amb') ? findBusStops(lat, lon) : [],
                capaArOn('metro') ? getMetroStations() : [],
                capaArOn('nap') && window.Nap?.aseguraZona
                    ? window.Nap.aseguraZona(lat, lon).then(() => window.Nap.paradasCargadas()) : []
            ]);
            const aDist = s => ({ ...s, dist: getDistance(lat, lon, s.lat, s.lon) });
            const bus = (busRes.status === 'fulfilled' ? busRes.value : [])
                .filter(s => capaArOn(s.amb ? 'amb' : 'bus')).map(aDist);
            const metro = (metroRes.status === 'fulfilled' ? metroRes.value : []).map(s =>
                aDist({ type: 'metro', id: s.id, name: s.name, lines: s.lines, lat: s.lat, lon: s.lon }));
            const repetida = window.Paradas?.filtroNapRail?.([...locales, ...metro]);
            const nap = (napRes.status === 'fulfilled' ? napRes.value : []).map(aDist)
                .filter(s => s.dist <= 300 && (!window.Nap?.modoVisible || window.Nap.modoVisible(s))
                    && !repetida?.(s) && !(modoAr(s) === 'bus' && bus.some(b => getDistance(b.lat, b.lon, s.lat, s.lon) <= 40)));
            const stops = arTrim([...bus, ...metro, ...locales, ...nap]);
            if (!stops.length && [busRes, metroRes, napRes].some(r => r.status === 'rejected')) throw new Error();
            return stops;
        }

        // Menos ruido en AR: solo 300 m, sin paradas con el mismo nombre (nos quedamos
        // con la más cercana) y como mucho 7 — para no saturar la vista de la cámara
        const MODE_ORDER = { train: 0, metro: 1, fgc: 2, tram: 3, bus: 4 };
        const MODE_RING = { bus: '#ffae65', metro: '#ff677f', tram: '#50dfb3', train: '#d8a2ff', fgc: '#ffc05c' };

        function arTrim(list) {
            // 1. filtra a 300 m y quita paradas con el mismo nombre (deja la más cercana)
            const byName = new Map();
            for (const s of list) {
                if (s.dist > 300) continue;
                const k = modoAr(s) + '|' + String(s.name || '').toLowerCase().replace(/\s+/g, ' ').trim();
                const cur = byName.get(k);
                if (!cur || s.dist < cur.dist) byName.set(k, s);
            }
            const uniq = [...byName.values()].sort((a, b) => a.dist - b.dist);

            // 2. agrupa en un mismo hub las paradas cercanas (a ≤100 m de CUALQUIER
            //    miembro ya añadido), para que plazas grandes con metro+bus se unan
            const HUB_RADIUS = 100;
            const hubs = [];
            for (const s of uniq) {
                let hub = hubs.find(h => h.members.some(mem => getDistance(mem.lat, mem.lon, s.lat, s.lon) <= HUB_RADIUS));
                if (!hub) { hub = { members: [], modes: [], name: s.name, lat: s.lat, lon: s.lon, dist: s.dist }; hubs.push(hub); }
                hub.members.push(s);
                const modo = modoAr(s);
                if (!hub.modes.includes(modo)) hub.modes.push(modo);
                if (s.dist < hub.dist) hub.dist = s.dist;
            }
            // nombre y ancla del hub = su modo de mayor prioridad (metro > tram > bus)
            for (const h of hubs) {
                h.modes.sort((a, b) => (MODE_ORDER[a] ?? 9) - (MODE_ORDER[b] ?? 9));
                const lead = h.members.slice().sort((a, b) => (MODE_ORDER[modoAr(a)] ?? 9) - (MODE_ORDER[modoAr(b)] ?? 9) || a.dist - b.dist)[0];
                // v227: el metro mandaba siempre, y a 100 m de radio eso se come
                // la parada que tienes DEBAJO. En Via Laietana, estando en la
                // parada de bus «Comtal», la etiqueta decía «Urquinaona»: el
                // metro estaba a 90 m y ganaba por prioridad de modo. Si hay un
                // miembro mucho más cerca (a menos de 60 m y a menos de la
                // mitad de distancia), manda ese: es el que estás pisando.
                const cerca = h.members.slice().sort((a, b) => a.dist - b.dist)[0];
                const manda = (cerca && cerca !== lead && cerca.dist < 60 && cerca.dist * 2 < lead.dist)
                    ? cerca : lead;
                h.name = manda.name; h.lat = manda.lat; h.lon = manda.lon;
            }
            // 3. prioriza hubs con metro/tram y multimodales; como mucho 7
            // v227: la prima de 150 m al metro/tram podía tirar fuera del corte
            // una parada a la que estás pegado. Lo que tienes a menos de 80 m
            // entra siempre: es imposible explicarle a nadie que no salga la
            // parada en la que está plantado.
            const rank = h => h.dist - (h.modes.some(m => m !== 'bus') ? 150 : 0) - (h.modes.length > 1 ? 40 : 0);
            const pegadas = hubs.filter(h => h.dist <= 80).sort((a, b) => a.dist - b.dist);
            const resto = hubs.filter(h => h.dist > 80).sort((a, b) => rank(a) - rank(b));
            return [...pegadas, ...resto].slice(0, 7).sort((a, b) => a.dist - b.dist);
        }

        function arSymbol(mode) {
            const tipo = ({ train: 'tren', fgc: 'trenc', hbus: 'bus', cbus: 'bus', nap: 'bus' })[mode] || mode;
            const glyph = (window.VehiculoDibujo || {})[tipo];
            return `<span class="ar-symbol" aria-hidden="true" style="--ring:${MODE_RING[mode] || '#64c4ff'}">` +
                (glyph ? `<svg viewBox="0 0 20 20">${glyph}</svg>` : esc(MODE_ICON[mode] || '•')) + '</span>';
        }

        function arDistance(row, hub, pos) {
            const d = getDistance(pos.lat, pos.lon, hub.lat, hub.lon);
            const text = fmtDist(d) + ' · ' + t('{n} min a pie', { n: Math.max(1, Math.ceil(d / (pasoMs() * 60))) });
            const meta = row.querySelector('.ar-distance');
            if (meta.textContent !== text) meta.textContent = text;
        }

        function arStopRow(hub, id) {
            const row = document.createElement('div');
            row.className = 'ar-stop';
            row.id = id;
            const modes = [...new Set(hub.modes.map(m => MODE_NAME[m]))].join(' · ');
            row.innerHTML = `<button type="button" class="ar-summary" aria-expanded="false" aria-controls="${id}Arr">
                ${arSymbol(hub.modes[0])}
                <span class="ar-info"><span class="ar-modes">${esc(modes)}</span>
                    <strong>${esc(hub.name)}</strong><span class="ar-distance"></span></span>
                <span class="ar-action">${esc(t('Llegadas'))}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></span>
                </button><div class="ar-arrivals" id="${id}Arr" role="status" hidden></div>`;
            arDistance(row, hub, userPos);
            row.querySelector('button').onclick = () => toggleArArrivals(hub, row);
            return row;
        }

        function toggleArArrivals(hub, row) {
            const box = row.querySelector('.ar-arrivals');
            box.hidden = !box.hidden;
            row.querySelector('button').setAttribute('aria-expanded', String(!box.hidden));
            if (!arState.list) arState.pinned = box.hidden ? null : hub;
            if (box.hidden) return;
            box.hub = hub;
            box.textContent = t('Consultando llegadas…');
            if (arState.list) row.scrollIntoView({ block: 'nearest' });
            arLoadArrivals(hub, box);
        }

        async function arLoadArrivals(hub, box) {
            const request = box.request = {};
            const initial = !box.children.length;
            const results = await Promise.allSettled(hub.members.map(salidasDe));
            if (!arState.open || !box.isConnected || box.hidden || box.request !== request) return;
            box.innerHTML = hub.modes.map(mode => {
                const deps = [];
                let failed = false;
                results.forEach((r, i) => {
                    const stop = hub.members[i];
                    if (stop.type !== mode) return;
                    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) { failed = true; return; }
                    r.value.forEach(d => {
                        if (d && Number.isFinite(d.arriveAt) && !d.enMarcha && d.arriveAt > Date.now() - 30000)
                            deps.push({ d, stop });
                    });
                });
                deps.sort((a, b) => a.d.arriveAt - b.d.arriveAt);
                const head = `<div class="ar-grp-h">${esc(MODE_NAME[mode])}</div>`;
                const note = failed ? t('No se pudieron consultar todas las llegadas.') : !deps.length ? t('Sin próximos pasos ahora') : '';
                return head + deps.slice(0, 4).map(({ d, stop }) => {
                    const color = /^#[a-f0-9]{3,8}$/i.test(d.color) ? d.color : '#56647b';
                    const ink = /^#[a-f0-9]{3,8}$/i.test(d.textColor) ? d.textColor : '#fff';
                    return `<div class="ar-dep"><b style="background:${color};color:${ink}">${esc(d.line)}</b>
                        <span>${esc(d.dest || '')}${d.numeroTren ? '<small>' + esc(t('Tren {n}', { n: d.numeroTren })) + '</small>' : ''}${stop.name !== hub.name ? '<small>' + esc(stop.name) + '</small>' : ''}</span>
                        <div class="ar-eta">${etaHTML(d.arriveAt, d.sched, d.caducado, d.enMarcha, d.obsoleto)}</div></div>`;
                }).join('') + (note ? `<div class="ar-note">${esc(note)}</div>` : '');
            }).join('');
            if (arState.list && initial) box.parentElement.scrollIntoView({ block: 'nearest' });
        }

        function arClearDock() {
            const dock = document.getElementById('arDock');
            dock.hidden = true;
            dock.replaceChildren();
            arState.selected = arState.pinned = null;
        }

        function arSelect(hub) {
            if (hub === arState.selected) return;
            arClearDock();
            if (!hub) return;
            arState.selected = hub;
            const dock = document.getElementById('arDock');
            dock.replaceChildren(arStopRow(hub, 'arFocus'));
            dock.hidden = false;
        }

        function buildArLabel(hub) {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'ar-label';
            el.setAttribute('aria-label', hub.name + ' · ' + t('Llegadas'));
            el.innerHTML = arSymbol(hub.modes[0]) + '<span class="ar-mini"></span>';
            el.onclick = () => {
                arSelect(hub);
                toggleArArrivals(hub, document.getElementById('arFocus'));
                document.querySelector('#arFocus button').focus({ preventScroll: true });
            };
            return el;
        }

        // Las etiquetas ocupan 98 × 46 px. Conservan la fila al girar y la
        // parada enfocada siempre tiene hueco, incluso en apaisado.
        function arLayout(items, width, height, focus) {
            const rows = Math.floor(height / 56);
            const used = [];
            const order = Array.from({ length: rows }, (_, i) => i)
                .sort((a, b) => Math.abs(a - (rows - 1) / 2) - Math.abs(b - (rows - 1) / 2));
            items.sort((a, b) => Number(b.s === focus) - Number(a.s === focus) || a.dist - b.dist);
            for (const v of items) {
                const x = Math.max(52, Math.min(width - 52, width * (.5 + v.rel / (2 * AR_HALF_FOV))));
                const fits = i => i >= 0 && i < rows && !used.some(p => p.i === i && Math.abs(p.x - x) < 105);
                const i = fits(v.el._row) ? v.el._row : order.find(fits);
                if (i == null || width < 104) { v.el.hidden = true; continue; }
                used.push({ x, i });
                v.el._row = i;
                v.el.hidden = false;
                v.el.style.transform = `translate3d(${(x - 49).toFixed(1)}px,${Math.round((i + .5) * height / rows) - 23}px,0)`;
            }
        }

        function renderArScene() {
            const up = arState.pos || userPos;
            const hdg = arState.heading;
            if (hdg == null) return;
            const degrees = Math.round(hdg) % 360;
            if (arState.degrees !== degrees) {
                arState.degrees = degrees;
                const dirs = lang === 'en' ? 'N NE E SE S SW W NW' : 'N NE E SE S SO O NO';
                document.getElementById('arTier').textContent = dirs.split(' ')[Math.round(degrees / 45) % 8] + ' ' + degrees + '°';
                document.querySelector('#arCompass svg').style.transform = `rotate(${-degrees}deg)`;
            }
            updateArGuide();
            if (arState.loading || arState.error || !up) {
                setArHint(arState.error || t('Buscando paradas cercanas…'));
                if (arState.error) arRetry(document.getElementById('arHint'));
                return;
            }
            const scene = document.getElementById('arScene');
            const vis = [];
            let closest = null;
            for (const s of arState.stops) {
                let el = arState.labels.get(s);
                if (!el) { el = buildArLabel(s); arState.labels.set(s, el); scene.appendChild(el); }
                const dist = getDistance(up.lat, up.lon, s.lat, s.lon);
                const rel = relAngle(bearingTo(up.lat, up.lon, s.lat, s.lon) - hdg);
                if (!closest || Math.abs(rel) < Math.abs(closest.rel)) closest = { rel, s };
                // Histéresis en los bordes. A menos de 30 m el rumbo es ruido.
                el._vis = dist <= 30 || Math.abs(rel) <= AR_HALF_FOV + (el._vis ? 14 : 4);
                if (!el._vis) { el.hidden = true; continue; }
                vis.push({ s, el, rel, dist });
            }
            const near = vis.filter(v => v.dist <= 30).sort((a, b) => a.dist - b.dist)[0];
            const aimed = vis.sort((a, b) => Math.abs(a.rel) - Math.abs(b.rel))[0];
            const prior = vis.find(v => v.s === arState.selected);
            const best = near || (prior && Math.abs(prior.rel) <= Math.abs(aimed.rel) + 5 ? prior : aimed);
            arSelect(arState.pinned || (best && best.s) || null);
            if (arState.selected) arDistance(document.getElementById('arFocus'), arState.selected, up);
            setArHint(arState.selected || !closest ? null :
                t(closest.rel < 0 ? 'Gira a la izquierda hacia {s}' : 'Gira a la derecha hacia {s}', { s: closest.s.name }));
            for (const { s, el, dist } of vis) {
                el.classList.toggle('focus', s === arState.selected);
                const mini = el.lastElementChild, text = fmtDist(dist);
                if (mini.textContent !== text) mini.textContent = text;
            }
            let de = arState.destEl;
            if (journeyDest) {
                if (!de) {
                    de = arState.destEl = document.createElement('div');
                    de.className = 'ar-dest';
                    scene.prepend(de);
                }
                const rel = relAngle(bearingTo(up.lat, up.lon, journeyDest.lat, journeyDest.lon) - hdg);
                de.hidden = Math.abs(rel) > AR_HALF_FOV + 6;
                const text = t('Destino · {d}', { d: fmtDist(getDistance(up.lat, up.lon, journeyDest.lat, journeyDest.lon)) }) + ' · ' + journeyDest.name;
                if (de.textContent !== text) de.textContent = text;
                const half = de.offsetWidth / 2;
                de.style.left = Math.max(half, Math.min(scene.clientWidth - half, scene.clientWidth * (.5 + rel / (2 * AR_HALF_FOV)))) + 'px';
            } else if (de) de.hidden = true;
            scene.classList.toggle('con-destino', !!de && !de.hidden);
            arLayout(vis, scene.clientWidth, scene.clientHeight - (de && !de.hidden ? 44 : 0), arState.selected);
        }


        // Flecha grande que apunta al siguiente punto del trayecto activo
        function updateArGuide() {
            const g = document.getElementById('arGuide');
            if (!arState.open) return;
            const up = arState.pos || userPos; // posición suavizada
            if (arState.list || !activeTrip || arState.heading == null || arState.tier !== 'compass' || !up) { g.style.display = 'none'; return; }
            const rt = activeTrip.rt;
            const proj = projectOnRoute(rt, up.lat, up.lon);
            const leg = activeTrip.it.legs[rt.segLeg[proj.seg]];
            if (!(leg && leg.to && leg.to.lat) && !journeyDest) { g.style.display = 'none'; return; }
            let target = leg && leg.to && leg.to.lat ? [leg.to.lat, leg.to.lon] : [journeyDest.lat, journeyDest.lon];
            const rel = relAngle(bearingTo(up.lat, up.lon, target[0], target[1]) - arState.heading);
            const dist = getDistance(up.lat, up.lon, target[0], target[1]);
            g.style.display = 'block';
            document.getElementById('arGuideArrow').style.transform = `rotate(${rel}deg)`;
            const txt = `${fmtDist(dist)} · ${leg && leg.transitLeg ? t('baja en {x}', { x: leg.to.name }) : (leg ? t('siguiente punto') : t('destino'))}`;
            const tEl = document.getElementById('arGuideText');
            if (tEl.innerText !== txt) tEl.innerText = txt;
        }

        function arRetry(parent) {
            if (parent.querySelector('button')) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'ar-retry';
            button.textContent = t('Reintentar');
            button.onclick = () => ensureArData();
            parent.appendChild(button);
        }

        function arPanelFallback() {
            const fb = document.getElementById('arFallback');
            fb.replaceChildren();
            const note = document.createElement('div');
            note.className = 'ar-note';
            note.setAttribute('role', 'status');
            note.textContent = arState.loading ? t('Buscando paradas cercanas…') :
                arState.error || [t('A menos de 300 m'), arState.reason].filter(Boolean).join(' · ');
            fb.appendChild(note);
            if (arState.error) arRetry(note);
            if (!arState.loading) arState.stops.forEach((s, i) => fb.appendChild(arStopRow(s, 'arRow' + i)));
            fb.scrollTop = 0;
        }

        document.addEventListener('keydown', e => {
            if (!arState.open || e.key !== 'Tab') return;
            const buttons = [...document.querySelectorAll('#arOverlay button')].filter(el => el.getClientRects().length);
            const first = buttons[0], last = buttons[buttons.length - 1];
            if (!buttons.includes(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
            }
        });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && arState.open) closeAR(); });
        function closeAR() {
            // Salir no puede depender de que la limpieza salga bien: primero
            // se esconde el overlay (aunque un foco viejo o clearWatch
            // revienten) y luego se limpia a trozos, cada uno en su try.
            arState.open = false;
            arState.gen = (arState.gen || 0) + 1;
            const ov = document.getElementById('arOverlay');
            if (ov) ov.style.display = 'none';
            document.body.classList.remove('ar-abierta');
            const seguro = fn => { try { fn(); } catch { /* la salida manda */ } };
            seguro(() => { if (arState.raf) cancelAnimationFrame(arState.raf); });
            arState.raf = null;
            arState.headingRaw = null; arState.pos = null; arState.focusId = null; arState.hasAbsolute = false;
            if (arState.timer) { clearInterval(arState.timer); arState.timer = null; }
            if (arState.orientHandler) {
                seguro(() => window.removeEventListener('deviceorientationabsolute', arState.orientHandler, true));
                seguro(() => window.removeEventListener('deviceorientation', arState.orientHandler, true));
                arState.orientHandler = null;
            }
            if (arState.watchId != null) {
                seguro(() => navigator.geolocation && navigator.geolocation.clearWatch(arState.watchId));
                arState.watchId = null;
            }
            if (arState.stream) { seguro(() => arState.stream.getTracks().forEach(t => t.stop())); arState.stream = null; }
            seguro(() => { document.getElementById('arVideo').srcObject = null; });
            seguro(() => arState.labels.forEach(el => el.remove())); arState.labels.clear();
            if (arState.destEl) { seguro(() => arState.destEl.remove()); arState.destEl = null; }
            seguro(() => arClearDock());
            arState.stops = [];
            arState.tier = arState.degrees = null;
            arState.list = false;
            seguro(() => { document.getElementById('arGuide').style.display = 'none'; });
            seguro(() => { document.getElementById('arFallback').replaceChildren(); });
            arState.heading = null;
            seguro(() => { if (arState.previoFoco && arState.previoFoco.focus) arState.previoFoco.focus(); });
        }
/* --- HUD A LA CARRERA (Acelerómetro) --- */
let hudEnabled = true;
let isRunning = false;
let runTimeout = null;

// Dejar el móvil de un porrazo sobre la mesa daba un pico de 30-50 m/s2 y el
// HUD se abría solo: bastaba UNA muestra por encima de 15. Pero un golpe es un
// pico aislado y correr son muchos picos seguidos al ritmo de la zancada, así
// que ahora se mide la cadencia. Un porrazo no la tiene y ya no entra.
const HUD_PICO = 12;        // m/s2 a partir de los cuales cuenta como zancada
const HUD_PASO_MIN = 220;   // ms entre zancadas: por debajo es el rebote del mismo golpe
const HUD_PASO_MAX = 700;   // y por encima no es correr, es andar o moverse
const HUD_ZANCADAS = 4;     // cuántas seguidas hacen falta para creérselo
let hudUltimoPico = 0, hudZancadas = 0, hudArmado = true;

if (window.DeviceMotionEvent) {
    window.addEventListener('devicemotion', event => {
        if (!hudEnabled || !window._departures || window._departures.length === 0) return;

        const acc = event.acceleration;
        if (!acc) return;
        const fuerza = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);

        // Fuera del pico se rearma: así un pico largo cuenta una vez, no cien
        if (fuerza < HUD_PICO) { hudArmado = true; return; }
        if (!hudArmado) return;
        hudArmado = false;

        const ahora = Date.now(), hueco = ahora - hudUltimoPico;
        hudUltimoPico = ahora;
        hudZancadas = (hueco >= HUD_PASO_MIN && hueco <= HUD_PASO_MAX) ? hudZancadas + 1 : 1;
        if (hudZancadas < HUD_ZANCADAS) return;

        if (!isRunning) { isRunning = true; showHUD(); }
        clearTimeout(runTimeout);
        runTimeout = setTimeout(cierraHUD, 3000);   // 3 s sin correr y se va
    });
}

// Si se abre cuando no toca, que se pueda cerrar de un toque y no haya que
// esperar mirando una pantalla de color.
function cierraHUD() {
    clearTimeout(runTimeout);
    isRunning = false;
    hudZancadas = 0;
    hideHUD();
}

function showHUD() {
    let hud = document.getElementById('hudLayer');
    if (!hud) {
        hud = document.createElement('div');
        hud.id = 'hudLayer';
        hud.innerHTML = '<div id="hudLine"></div><div id="hudTime"></div><div id="hudUnit">min</div>';
        hud.addEventListener('click', cierraHUD);
        document.body.appendChild(hud);
    }
    
    // Obtener la línea más inminente que el usuario está esperando
    const nextDep = window._departures[0];
    if (!nextDep) return;
    
    const min = nextDep.mins > 0 ? nextDep.mins : 0;
    const rawCol = String(nextDep.color || '#da291c');
    const col = rawCol.startsWith('#') ? rawCol : '#' + rawCol;
    
    hud.style.backgroundColor = col + 'E6'; // 90% opacity
    document.getElementById('hudLine').innerText = nextDep.line || '';
    document.getElementById('hudTime').innerText = min;
    
    hud.classList.add('active');
}

function hideHUD() {
    const hud = document.getElementById('hudLayer');
    if (hud) hud.classList.remove('active');
}
