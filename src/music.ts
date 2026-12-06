import streamDeck from "@elgato/streamdeck";
import { execFile } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const SEP = "\u001f";

export interface NowPlaying {
	state: "off" | "stopped" | "playing" | "paused";
	id: string;
	title: string;
	artist: string;
	album: string;
	position: number;
	duration: number;
	volume: number;
	loved: boolean;
	shuffle: boolean;
	repeat: "off" | "one" | "all";
	/** Siguiente pista segun la lista de reproduccion actual ("" si no se puede saber). */
	next: string;
	/** Caratula como data URI, o null. */
	art: string | null;
	/** Color medio de la caratula (RGB), para teñir el fondo. */
	color: [number, number, number] | null;
}

export const EMPTY: NowPlaying = {
	state: "off",
	id: "",
	title: "",
	artist: "",
	album: "",
	position: 0,
	duration: 0,
	volume: 0,
	loved: false,
	shuffle: false,
	repeat: "off",
	next: "",
	art: null,
	color: null,
};

async function osa(script: string): Promise<string> {
	const { stdout } = await run("/usr/bin/osascript", ["-e", script], { timeout: 8000 });
	return stdout.trim();
}

const num = (s: string): number => Number(s.replace(",", ".")) || 0;

/** Lectura ligera del estado. No lanza Musica si esta cerrada. */
export async function readState(): Promise<Omit<NowPlaying, "next" | "art" | "color">> {
	const out = await osa(`
if application "Music" is not running then return "off"
tell application "Music"
	if player state is stopped then return "stopped"
	set ps to player state as text
	set tr to current track
	set ld to false
	try
		set ld to loved of tr
	end try
	set AppleScript's text item delimiters to (ASCII character 31)
	set d to {ps, persistent ID of tr, name of tr, artist of tr, album of tr, (player position as text), (duration of tr as text), (sound volume as text), (ld as text), (shuffle enabled as text), (song repeat as text)}
	return d as text
end tell`);

	if (out === "off" || out === "stopped" || out === "") {
		return { ...EMPTY, state: out === "stopped" ? "stopped" : "off" };
	}
	const [ps, id, title, artist, album, pos, dur, vol, loved, shuffle, rep] = out.split(SEP);
	return {
		state: ps === "playing" ? "playing" : "paused",
		id,
		title,
		artist,
		album,
		position: num(pos),
		duration: num(dur),
		volume: Math.round(num(vol)),
		loved: loved === "true",
		shuffle: shuffle === "true",
		repeat: rep === "all" ? "all" : rep === "one" ? "one" : "off",
	};
}

/** Pista que sigue en la lista actual. Musica no expone la cola "A continuacion". */
export async function readNext(): Promise<string> {
	try {
		return await osa(`
tell application "Music"
	set tr to current track
	set i to index of tr
	set n to track (i + 1) of current playlist
	return (name of n) & " - " & (artist of n)
end tell`);
	} catch {
		return "";
	}
}

let artSeq = 0;

/** Caratula de cualquier referencia de Musica (por defecto la pista actual). */
export async function readArtwork(target = "current track", size = 160): Promise<string | null> {
	return (await readArtworkEx(target, size, false))?.uri ?? null;
}

/** Como readArtwork, y opcionalmente el color medio (sips reduce la imagen a 1 pixel). */
export async function readArtworkEx(
	target: string,
	size: number,
	withColor: boolean,
): Promise<{ uri: string; color: [number, number, number] | null } | null> {
	const file = join(tmpdir(), `streamdeck-apple-music-art-${++artSeq}.bin`);
	try {
		const res = await osa(`
tell application "Music"
	try
		set d to raw data of artwork 1 of ${target}
		set f to open for access (POSIX file "${file}") with write permission
		set eof f to 0
		write d to f
		close access f
		return "ok"
	on error
		try
			close access (POSIX file "${file}")
		end try
		return "none"
	end try
end tell`);
		if (res !== "ok") return null;
		// Reduce a 160 px (JPEG) para que el lienzo/pixmap pese pocos KB.
		const small = `${file}.${size}.jpg`;
		await run("/usr/bin/sips", ["-Z", String(size), "-s", "format", "jpeg", "-s", "formatOptions", "75", file, "--out", small], { timeout: 8000 });
		const buf = await readFile(small);
		await rm(file, { force: true });
		let color: [number, number, number] | null = null;
		if (withColor) color = await averageColor(small).catch(() => null);
		await rm(small, { force: true });
		return { uri: `data:image/jpeg;base64,${buf.toString("base64")}`, color };
	} catch (e) {
		streamDeck.logger.warn(`readArtwork fallo (${target}): ${String(e).slice(0, 200)}`);
		return null;
	}
}

/** Color medio de una imagen: la reduce a 1x1 con sips y lee el pixel del BMP resultante. */
async function averageColor(img: string): Promise<[number, number, number] | null> {
	const px = `${img}.px.bmp`;
	try {
		await run("/usr/bin/sips", ["-z", "1", "1", "-s", "format", "bmp", img, "--out", px], { timeout: 5000 });
		const b = await readFile(px);
		const off = b.readUInt32LE(10);
		return [b[off + 2], b[off + 1], b[off]];
	} finally {
		await rm(px, { force: true });
	}
}

export const playPause = (): Promise<string> => osa(`tell application "Music" to playpause`);
export const nextTrack = (): Promise<string> => osa(`tell application "Music" to next track`);
export const previousTrack = (): Promise<string> => osa(`tell application "Music" to previous track`);
export const toggleShuffle = (): Promise<string> =>
	osa(`tell application "Music" to set shuffle enabled to (not shuffle enabled)`);
const NEXT_REPEAT = { off: "all", all: "one", one: "off" } as const;
/** Cicla el modo de repeticion: off -> todo -> una -> off. */
export const cycleRepeat = (current: "off" | "one" | "all"): Promise<string> =>
	osa(`tell application "Music" to set song repeat to ${NEXT_REPEAT[current]}`);
export const toggleLoved = (): Promise<string> =>
	osa(`tell application "Music" to set loved of current track to (not (loved of current track))`);

let volumeBusy = false;
let volumePending: number | null = null;

/** Cambia el volumen agrupando giros rapidos del dial en una sola llamada. */
export async function setVolume(value: number): Promise<void> {
	volumePending = Math.max(0, Math.min(100, Math.round(value)));
	if (volumeBusy) return;
	volumeBusy = true;
	try {
		while (volumePending !== null) {
			const v = volumePending;
			volumePending = null;
			await osa(`tell application "Music" to set sound volume to ${v}`).catch(() => undefined);
		}
	} finally {
		volumeBusy = false;
	}
}

export interface ListItem {
	/** Referencia interna para reproducir y buscar la caratula. */
	ref: string;
	title: string;
	subtitle: string;
	/** Modo album: veces que hay que avanzar para llegar a esta pista (respeta la cola del album). */
	skip?: number;
	/** Modo album: veces que hay que retroceder para llegar a esta pista anterior. */
	back?: number;
	/** Modo album: todas las filas comparten la caratula de la pista que suena. */
	sameArt?: boolean;
	/** Caratula ya cargada (cola real de MediaRemote); si existe, no se busca por AppleScript. */
	art?: string | null;
}

const RS = "\u001e";
const HEX = /^[0-9A-Fa-f]+$/;

/** Pistas anteriores (de mas antigua a mas reciente) y siguientes, segun el contexto de reproduccion. */
export interface UpNext {
	prev: ListItem[];
	next: ListItem[];
}

const PREV_MAX = 10;

/**
 * Pistas anteriores y siguientes. Musica no expone la cola real, asi que se infiere del contexto:
 * - Playlist normal: las pistas vecinas en esa playlist.
 * - Contexto "Biblioteca" (lo que reporta Musica al reproducir un album desde la Biblioteca): las pistas
 *   del mismo album, ordenadas por disco y numero de pista.
 * null = no hay contexto de reproduccion.
 */
export async function readUpNext(max = 20): Promise<UpNext | null> {
	try {
		const out = await osa(`
tell application "Music"
	if player state is stopped then return ""
	set ct to current track
	set pl to current playlist
	set us to (ASCII character 31)
	set rs to (ASCII character 30)
	if (class of pl) is library playlist then
		set alb to album of ct
		set aa to album artist of ct
		set tr to (every track of pl whose album is alb and album artist is aa)
		set out to "A" & us & (disc number of ct) & us & (track number of ct)
		repeat with t in tr
			set out to out & rs & (disc number of t) & us & (track number of t) & us & (name of t) & us & (artist of t)
		end repeat
		return out
	end if
	set i to index of ct
	set out to "P" & us & (persistent ID of pl)
	repeat with k from 1 to ${PREV_MAX}
		if i - k >= 1 then
			try
				set t to track (i - k) of pl
				set out to out & rs & "B" & us & ((i - k) as text) & us & (name of t) & us & (artist of t)
			end try
		end if
	end repeat
	repeat with k from 1 to ${max}
		try
			set t to track (i + k) of pl
			set out to out & rs & "N" & us & ((i + k) as text) & us & (name of t) & us & (artist of t)
		on error
			exit repeat
		end try
	end repeat
	return out
end tell`);
		if (!out) return null;
		const [head, ...rows] = out.split(RS);
		const [mode, a, b] = head.split(SEP);
		if (mode === "A") {
			const disc = Number(a);
			const num = Number(b);
			const tracks = rows
				.map((r) => {
					const [d, n, title, artist] = r.split(SEP);
					return { d: Number(d), n: Number(n), title, artist: artist ?? "" };
				})
				.sort((x, y) => x.d - y.d || x.n - y.n);
			const at = tracks.findIndex((t) => t.d === disc && t.n === num);
			if (at < 0) return null;
			const before = tracks.slice(Math.max(0, at - PREV_MAX), at);
			return {
				prev: before.map((t, i) => ({ ref: `a|${t.d}-${t.n}`, title: t.title, subtitle: t.artist, back: before.length - i, sameArt: true })),
				next: tracks.slice(at + 1, at + 1 + max).map((t, i) => ({ ref: `a|${t.d}-${t.n}`, title: t.title, subtitle: t.artist, skip: i + 1, sameArt: true })),
			};
		}
		const prev: ListItem[] = [];
		const next: ListItem[] = [];
		for (const r of rows) {
			const [side, idx, title, artist] = r.split(SEP);
			const item = { ref: `${a}:${idx}`, title, subtitle: artist ?? "" };
			(side === "B" ? prev : next).push(item);
		}
		// Las anteriores llegan de la mas cercana a la mas lejana; en la lista van de la mas antigua a la reciente.
		return { prev: prev.reverse(), next };
	} catch {
		return null;
	}
}

export interface QueueItem {
	/** Identificador del elemento en la cola de MediaRemote (para reproducirlo). */
	id: string;
	title: string;
	artist: string;
	album: string;
	/** Caratula como data URI, o null. */
	art: string | null;
}

/** Libreria nativa (native/mrqueue.m) junto a plugin.js en bin/. */
const MRQ_LIB = fileURLToPath(new URL("libmrqueue.dylib", import.meta.url));
/** perl tiene permiso para usar MediaRemote: carga la libreria y llama a su funcion run(). */
const MRQ_PERL =
	'use DynaLoader; my $h = DynaLoader::dl_load_file($ARGV[0]) or die DynaLoader::dl_error(); DynaLoader::dl_install_xsub("main::run", DynaLoader::dl_find_symbol($h, "run")); run();';

function artUri(b64: unknown): string | null {
	if (typeof b64 !== "string" || !b64) return null;
	if (b64.startsWith("/9j/")) return `data:image/jpeg;base64,${b64}`;
	if (b64.startsWith("iVBOR")) return `data:image/png;base64,${b64}`;
	return null;
}

/**
 * Cola real de reproduccion ("A continuacion") segun MediaRemote, la API privada que usa el Centro de control.
 * El elemento 0 es lo que suena. Respeta el aleatorio y lo agregado con "Reproducir despues".
 * null = no disponible (libreria sin compilar, macOS la bloqueo, Musica no contesto...).
 */
export async function readRealQueue(count = 25, artSize = 96): Promise<QueueItem[] | null> {
	try {
		const { stdout } = await run("/usr/bin/perl", ["-e", MRQ_PERL, MRQ_LIB], {
			timeout: 6000,
			maxBuffer: 8 * 1024 * 1024,
			env: { ...process.env, MRQ_COUNT: String(count), MRQ_ART: String(artSize) },
		});
		const d = JSON.parse(stdout) as { items?: Record<string, unknown>[]; error?: string };
		if (!Array.isArray(d.items)) {
			streamDeck.logger.warn(`cola real no disponible: ${d.error ?? "sin datos"}`);
			return null;
		}
		return d.items.map((i) => ({
			id: String(i.id ?? ""),
			title: String(i.title ?? ""),
			artist: String(i.artist ?? ""),
			album: String(i.album ?? ""),
			art: artUri(i.art),
		}));
	} catch (e) {
		streamDeck.logger.warn(`cola real fallo: ${String(e).slice(0, 200)}`);
		return null;
	}
}

/** Reproduce un elemento de la cola real por su identificador. false = MediaRemote no lo acepto. */
export async function playQueueItem(id: string): Promise<boolean> {
	if (!id) return false;
	try {
		const { stdout } = await run("/usr/bin/perl", ["-e", MRQ_PERL, MRQ_LIB], { timeout: 6000, env: { ...process.env, MRQ_PLAY: id } });
		return (JSON.parse(stdout) as { ok?: boolean | number }).ok ? true : false;
	} catch (e) {
		streamDeck.logger.warn(`reproducir de la cola fallo: ${String(e).slice(0, 200)}`);
		return false;
	}
}

/** Playlists del usuario (sin carpetas ni listas del sistema). */
export async function readPlaylists(): Promise<ListItem[]> {
	try {
		const out = await osa(`
tell application "Music"
	set us to (ASCII character 31)
	set rs to (ASCII character 30)
	set ids to persistent ID of every user playlist
	set nms to name of every user playlist
	set sks to special kind of every user playlist
	set cls to class of every user playlist
	set out to ""
	repeat with k from 1 to count of ids
		if (item k of sks) is none and (item k of cls) is not folder playlist then
			if out is not "" then set out to out & rs
			set out to out & (item k of ids) & us & (item k of nms)
		end if
	end repeat
	return out
end tell`);
		if (!out) return [];
		return out.split(RS).map((r) => {
			const [ref, title] = r.split(SEP);
			return { ref, title: title.trim(), subtitle: "Playlist" };
		});
	} catch {
		return [];
	}
}

/** Reproduce una pista de la cola; solo si la lista actual sigue siendo la misma. */
export function playUpNext(ref: string): Promise<string> {
	const [pid, idx] = ref.split(":");
	if (!HEX.test(pid) || !/^\d+$/.test(idx)) return Promise.resolve("");
	return osa(`
tell application "Music"
	if persistent ID of current playlist is "${pid}" then play track ${idx} of current playlist
end tell`);
}

export function playPlaylist(ref: string): Promise<string> {
	if (!HEX.test(ref)) return Promise.resolve("");
	return osa(`tell application "Music" to play (first user playlist whose persistent ID is "${ref}")`);
}

export const upNextArtTarget = (ref: string): string => {
	const [pid, idx] = ref.split(":");
	return `track ${idx} of (first user playlist whose persistent ID is "${pid}")`;
};

export const playlistArtTarget = (ref: string): string => `track 1 of (first user playlist whose persistent ID is "${ref}")`;

export interface PlaylistTracks {
	total: number;
	items: ListItem[];
}

/** Hasta 100 pistas de una playlist, con el total real. */
export async function readPlaylistTracks(pid: string): Promise<PlaylistTracks> {
	if (!HEX.test(pid)) return { total: 0, items: [] };
	try {
		const out = await osa(`
tell application "Music"
	set pl to first user playlist whose persistent ID is "${pid}"
	set c to count of tracks of pl
	set us to (ASCII character 31)
	set rs to (ASCII character 30)
	if c is 0 then return "0"
	set m to c
	if m > 100 then set m to 100
	set nms to name of (tracks 1 thru m of pl)
	set ars to artist of (tracks 1 thru m of pl)
	set out to c as text
	repeat with k from 1 to m
		set out to out & rs & (item k of nms) & us & (item k of ars)
	end repeat
	return out
end tell`);
		const [total, ...rows] = out.split(RS);
		return {
			total: Number(total) || 0,
			items: rows.map((r, i) => {
				const [title, artist] = r.split(SEP);
				return { ref: `${pid}:${i + 1}`, title, subtitle: artist ?? "" };
			}),
		};
	} catch {
		return { total: 0, items: [] };
	}
}

/** Reproduce una pista dentro de su playlist. */
export function playPlaylistTrack(ref: string): Promise<string> {
	const [pid, idx] = ref.split(":");
	if (!HEX.test(pid) || !/^\d+$/.test(idx)) return Promise.resolve("");
	return osa(`tell application "Music" to play (track ${idx} of (first user playlist whose persistent ID is "${pid}"))`);
}

export const playlistTrackArtTarget = (ref: string): string => {
	const [pid, idx] = ref.split(":");
	return `track ${idx} of (first user playlist whose persistent ID is "${pid}")`;
};

/** Nombre completo del usuario de macOS; se usa como "creador" de las playlists propias. */
export async function ownerName(): Promise<string> {
	try {
		const { stdout } = await run("/usr/bin/id", ["-F"], { timeout: 3000 });
		return stdout.trim();
	} catch {
		return "";
	}
}

/** Retrocede `n` pistas (previous track siempre va a la pista anterior, no reinicia la actual). */
export function skipBack(n: number): Promise<string> {
	const count = Math.max(1, Math.min(50, Math.floor(n)));
	return osa(`tell application "Music"
	repeat ${count} times
		previous track
	end repeat
end tell`);
}

/** Avanza `n` pistas para llegar a la elegida (respeta la cola real del album en reproduccion). */
export function skipForward(n: number): Promise<string> {
	const count = Math.max(1, Math.min(50, Math.floor(n)));
	return osa(`tell application "Music"
	repeat ${count} times
		next track
	end repeat
end tell`);
}
