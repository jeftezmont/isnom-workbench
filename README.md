<p align="center"><img src="com.jeftezmont.apple-music.sdPlugin/imgs/plugin-icon@2x.png" width="96" alt="iSNOM Workbench"></p>

<h1 align="center">iSNOM Workbench</h1>

<p align="center">
  <b>Plugin de Stream Deck + para controlar Apple Music y mostrar relojes en los diales.</b><br>
  <i>A Stream Deck + plugin to control Apple Music and show clocks on the dials.</i>
</p>

<p align="center">
  <img alt="Stream Deck" src="https://img.shields.io/badge/Stream%20Deck-7.1%2B-8A2BE2">
  <img alt="macOS" src="https://img.shields.io/badge/macOS-13%2B-000000?logo=apple&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="Node" src="https://img.shields.io/badge/Node-20%2B-339933?logo=nodedotjs&logoColor=white">
  <img alt="AppleScript" src="https://img.shields.io/badge/AppleScript-Apple%20Music-FA243C?logo=applemusic&logoColor=white">
</p>

<p align="center">
  <a href="#-espa%C3%B1ol">🇲🇽 Español</a> · <a href="#-english">🇺🇸 English</a>
</p>

---

# 🇲🇽 Español

Plugin de Stream Deck (Stream Deck + / macOS) para controlar la app Música y mostrar relojes en los diales. Hecho con el SDK de Elgato (Node/TypeScript) y AppleScript. Sin dependencias nativas.

## ✨ Acciones

| Acción | Tipo | Qué hace |
|---|---|---|
| Reproducir / Pausar, Anterior, Siguiente | Tecla | Controles básicos |
| Aleatorio, Me gusta | Tecla | Alternan el estado (se iluminan al estar activos) |
| Ahora suena | Tecla | Carátula y título; pulsar reproduce/pausa |
| Música (dial) | Dial | Reproductor: carátula, título, tiempos, aleatorio/repetir, barra. Girar = volumen |
| Up Next (dial) | Dial | Lo que suena (en rojo), las pistas anteriores (girar a la izquierda) y las siguientes de la playlist o del álbum en reproducción. Pulsar reproduce la elegida |
| Biblioteca (dial) | Dial | Playlists y sus pistas. Girar con el dial presionado: derecha entra, izquierda vuelve |
| Reloj (dial) | Dial | Reloj de contorno verde neón sobre negro. Pulsar alterna 12/24 h |
| Matrix (dial) | Dial | Reloj con lluvia de caracteres, pista actual y progreso. Girar = anterior/siguiente |

## 🧭 Cómo funciona

El plugin corre como un proceso de Node que habla con la app de Stream Deck por el SDK de Elgato y con Música por AppleScript. Un estado compartido consulta Música cada cierto tiempo y avisa a las teclas y los diales.

```mermaid
flowchart LR
    HW["Stream Deck +<br/>teclas y diales"] <--> SD["App de Stream Deck<br/>7.1+"]
    SD <-->|"SDK de Elgato"| PL["Plugin · bin/plugin.js<br/>Node 20"]

    subgraph PL2["src/"]
        ACT["actions.ts · lists.ts<br/>teclas y diales de música"]
        CLK["clockdial.ts · matrixdial.ts<br/>relojes"]
        ST["state.ts<br/>estado compartido"]
        MU["music.ts<br/>lee y controla Música"]
        CV["canvas.ts · glyphs.js<br/>dibujo de los diales"]
        ACT --> ST
        CLK --> CV
        ACT --> CV
        ST --> MU
    end
    PL --- PL2
    MU -->|"AppleScript (osascript)"| AM["App Música"]
    AM -.->|"estado, pista y carátula"| MU
```

## 🗂️ Estructura

```
com.jeftezmont.apple-music.sdPlugin/   el plugin: manifest.json, layouts/ e imgs/ (bin/ se genera al compilar)
src/                                    código TypeScript: plugin, acciones, estado, música, relojes, listas
scripts/icons.mjs · logo.mjs            generan los iconos de acciones y el logo del plugin
assets/logo-white.png                   logo base
build.mjs                               compila con esbuild a …sdPlugin/bin
```

## 🛠️ Desarrollo

```bash
npm install
npm run build                                   # compila a com.jeftezmont.apple-music.sdPlugin/bin
npx streamdeck link com.jeftezmont.apple-music.sdPlugin   # enlaza el plugin en la app de Stream Deck
npx streamdeck restart com.jeftezmont.apple-music         # reinicia tras cada build
npx streamdeck validate com.jeftezmont.apple-music.sdPlugin
node scripts/icons.mjs                          # regenera los iconos de las acciones
node scripts/logo.mjs                           # regenera el icono del plugin y de la categoría desde assets/logo-white.png (requiere ffmpeg)
```

También hay `npm run watch` (compila al guardar) y `npm run typecheck`.

Requisitos: Stream Deck 7.1+, macOS 13+, Node 20+. La primera vez macOS pide permiso de Automatización para controlar Música.

## 📝 Notas

- Música no expone la cola real de reproducción por AppleScript, así que "Up Next" se infiere del contexto: en una playlist, las pistas vecinas; si Música reporta la "Biblioteca" (al reproducir un álbum), las pistas del mismo álbum ordenadas por disco y número. Con el aleatorio activo no se puede saber el orden y se muestra un aviso.
- En modo álbum, reproducir una pista avanza o retrocede con "siguiente"/"anterior" las veces necesarias para respetar la cola real; las pistas intermedias empiezan un instante.
- El identificador interno del plugin (`com.jeftezmont.apple-music`) se conserva para no perder los diales ya colocados.
- Los relojes son diseños propios (cifras geométricas dibujadas en SVG); el estilo "Flux" fue solo una inspiración.

## 📄 Licencia y autoría

Sin licencia publicada: todos los derechos reservados. Hecho por [Jefté Montenegro](https://github.com/jeftezmont).

---

# 🇺🇸 English

A Stream Deck plugin (Stream Deck + / macOS) to control the Music app and show clocks on the dials. Built with Elgato's SDK (Node/TypeScript) and AppleScript. No native dependencies.

## ✨ Actions

| Action | Type | What it does |
|---|---|---|
| Play / Pause, Previous, Next | Key | Basic controls |
| Shuffle, Love | Key | Toggle the state (they light up when active) |
| Now Playing | Key | Artwork and title; pressing plays/pauses |
| Music (dial) | Dial | Player: artwork, title, times, shuffle/repeat, progress bar. Turn = volume |
| Up Next (dial) | Dial | What's playing (in red), the previous tracks (turn left) and the next ones from the current playlist or album. Press to play the selected one |
| Library (dial) | Dial | Playlists and their tracks. Turn while pressed: right goes in, left goes back |
| Clock (dial) | Dial | A neon-green outline clock on black. Press to toggle 12/24 h |
| Matrix (dial) | Dial | A clock with falling characters, the current track and progress. Turn = previous/next |

## 🧭 How it works

The plugin runs as a Node process that talks to the Stream Deck app through Elgato's SDK and to Music through AppleScript. A shared state polls Music periodically and notifies the keys and dials.

```mermaid
flowchart LR
    HW["Stream Deck +<br/>keys and dials"] <--> SD["Stream Deck app<br/>7.1+"]
    SD <-->|"Elgato SDK"| PL["Plugin · bin/plugin.js<br/>Node 20"]

    subgraph PL2["src/"]
        ACT["actions.ts · lists.ts<br/>music keys and dials"]
        CLK["clockdial.ts · matrixdial.ts<br/>clocks"]
        ST["state.ts<br/>shared state"]
        MU["music.ts<br/>reads and controls Music"]
        CV["canvas.ts · glyphs.js<br/>dial drawing"]
        ACT --> ST
        CLK --> CV
        ACT --> CV
        ST --> MU
    end
    PL --- PL2
    MU -->|"AppleScript (osascript)"| AM["Music app"]
    AM -.->|"state, track and artwork"| MU
```

## 🗂️ Structure

```
com.jeftezmont.apple-music.sdPlugin/   the plugin: manifest.json, layouts/ and imgs/ (bin/ is generated on build)
src/                                    TypeScript code: plugin, actions, state, music, clocks, lists
scripts/icons.mjs · logo.mjs            generate the action icons and the plugin logo
assets/logo-white.png                   base logo
build.mjs                               builds with esbuild into …sdPlugin/bin
```

## 🛠️ Development

```bash
npm install
npm run build                                   # builds into com.jeftezmont.apple-music.sdPlugin/bin
npx streamdeck link com.jeftezmont.apple-music.sdPlugin   # link the plugin in the Stream Deck app
npx streamdeck restart com.jeftezmont.apple-music         # restart after every build
npx streamdeck validate com.jeftezmont.apple-music.sdPlugin
node scripts/icons.mjs                          # regenerate the action icons
node scripts/logo.mjs                           # regenerate the plugin and category icon from assets/logo-white.png (needs ffmpeg)
```

There are also `npm run watch` (rebuild on save) and `npm run typecheck`.

Requirements: Stream Deck 7.1+, macOS 13+, Node 20+. The first time, macOS asks for Automation permission to control Music.

## 📝 Notes

- Music does not expose the real play queue through AppleScript, so "Up Next" is inferred from context: in a playlist, the neighboring tracks; if Music reports "Library" (when playing an album), the tracks of the same album ordered by disc and number. With shuffle on, the order can't be known and a notice is shown.
- In album mode, playing a track moves forward or back with "next"/"previous" as many times as needed to respect the real queue; the tracks in between start for a split second.
- The plugin's internal identifier (`com.jeftezmont.apple-music`) is kept so dials already placed are not lost.
- The clocks are original designs (geometric digits drawn in SVG); the "Flux" style was only an inspiration.

## 📄 License and author

No published license: all rights reserved. Made by [Jefté Montenegro](https://github.com/jeftezmont).
