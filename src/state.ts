import { EMPTY, type NowPlaying, readArtworkEx, readNext, readState } from "./music.js";

type Listener = (n: NowPlaying) => void;

const listeners = new Set<Listener>();
let current: NowPlaying = EMPTY;
let timer: NodeJS.Timeout | undefined;
let busy = false;
let lastId = "";
let lastShuffle = false;

export const getState = (): NowPlaying => current;

function emit(): void {
	for (const fn of listeners) fn(current);
}

/** Consulta Musica; la caratula y la siguiente pista solo se piden al cambiar de pista. */
export async function refresh(): Promise<void> {
	if (busy) return;
	busy = true;
	try {
		const s = await readState();
		let { next, art, color } = current;
		if (s.id !== lastId || s.shuffle !== lastShuffle) {
			const changedTrack = s.id !== lastId;
			lastId = s.id;
			lastShuffle = s.shuffle;
			next = s.id && !s.shuffle ? await readNext() : "";
			if (changedTrack) {
				const got = s.id ? await readArtworkEx("current track", 160, true) : null;
				art = got?.uri ?? null;
				color = got?.color ?? null;
			}
		}
		current = { ...s, next, art, color };
	} catch {
		current = EMPTY;
		lastId = "";
	} finally {
		busy = false;
	}
	emit();
}

function schedule(): void {
	const delay = current.state === "off" ? 3000 : 1000;
	timer = setTimeout(async () => {
		await refresh();
		if (listeners.size > 0) schedule();
	}, delay);
}

/** Suscribe un listener; consulta Musica solo mientras haya alguna accion visible. */
export function subscribe(fn: Listener): () => void {
	listeners.add(fn);
	fn(current);
	if (listeners.size === 1) {
		void refresh();
		schedule();
	}
	return () => {
		listeners.delete(fn);
		if (listeners.size === 0 && timer) {
			clearTimeout(timer);
			timer = undefined;
		}
	};
}

/** Actualiza el estado local al instante (p. ej. volumen) sin esperar al siguiente sondeo. */
export function patch(partial: Partial<NowPlaying>): void {
	current = { ...current, ...partial };
	emit();
}
