# iSNOM Workbench

Plugin de Stream Deck (Stream Deck + / macOS) para controlar la app Música y mostrar relojes en los diales.
Hecho con el SDK de Elgato (Node/TypeScript), AppleScript y una pequeña librería en Objective-C para leer la cola de Música. Sin dependencias nativas de npm.

## Acciones

| Acción | Tipo | Qué hace |
|---|---|---|
| Reproducir / Pausar, Anterior, Siguiente | Tecla | Controles básicos |
| Aleatorio, Me gusta | Tecla | Alternan el estado (se iluminan al estar activos) |
| Ahora suena | Tecla | Carátula y título; pulsar reproduce/pausa |
| Música (dial) | Dial | Reproductor: carátula, título, tiempos, aleatorio/repetir, barra. Girar = volumen |
| Up Next (dial) | Dial | Lo que suena (en rojo), las pistas anteriores (girar a la izquierda) y la cola real de Música, también con aleatorio. Pulsar reproduce la elegida |
| Biblioteca (dial) | Dial | Playlists y sus pistas. Girar con el dial presionado: derecha entra, izquierda vuelve |
| Reloj (dial) | Dial | Reloj de contorno verde neón sobre negro. Pulsar alterna 12/24 h |
| Matrix (dial) | Dial | Reloj con lluvia de caracteres, pista actual y progreso. Girar = anterior/siguiente |

## Desarrollo

```bash
npm install
npm run build                                   # compila a com.jeftezmont.apple-music.sdPlugin/bin
npx streamdeck link com.jeftezmont.apple-music.sdPlugin   # enlaza el plugin en la app de Stream Deck
npx streamdeck restart com.jeftezmont.apple-music         # reinicia tras cada build
npx streamdeck validate com.jeftezmont.apple-music.sdPlugin
node scripts/icons.mjs                          # regenera los iconos de las acciones
node scripts/logo.mjs                           # regenera el icono del plugin y de la categoría desde assets/logo-white.png (requiere ffmpeg)
```

Requisitos: Stream Deck 7.1+, macOS 13+, Node 20+. La primera vez macOS pide permiso de Automatización para controlar Música.

## Notas

- Música no expone la cola real por AppleScript. "Up Next" la lee de MediaRemote, la API privada de macOS que usa el Centro de control: respeta el aleatorio y lo agregado con "Reproducir después". Desde macOS 15.4 MediaRemote solo contesta a procesos autorizados por Apple, así que `native/mrqueue.m` se compila como librería (`bin/libmrqueue.dylib`, lo hace `npm run build` con las Command Line Tools) y la carga `/usr/bin/perl`, que sí tiene permiso. Es una API privada: una actualización de macOS puede romperla. En ese caso, o si Música solo publica la pista actual, se vuelve al modo inferido de abajo.
- Modo inferido (sin MediaRemote): "Up Next" se deduce del contexto: en una playlist, las pistas vecinas; si Música reporta la "Biblioteca" (al reproducir un álbum), las pistas del mismo álbum ordenadas por disco y número. Con el aleatorio activo no se puede saber el orden y se muestra un aviso.
- En modo álbum, reproducir una pista avanza o retrocede con "siguiente"/"anterior" las veces necesarias para respetar la cola real; las pistas intermedias empiezan un instante.
- El identificador interno del plugin (`com.jeftezmont.apple-music`) se conserva para no perder los diales ya colocados.
- Los relojes son diseños propios (cifras geométricas dibujadas en SVG); el estilo "Flux" fue solo una inspiración.
