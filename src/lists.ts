import streamDeck, {
	type DialDownEvent,
	type DialRotateEvent,
	type DialUpEvent,
	SingletonAction,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";

import { frame, type RowData } from "./canvas.js";
import {
	type ListItem,
	ownerName,
	playPlaylist,
	playPlaylistTrack,
	playPause,
	playQueueItem,
	playUpNext,
	readArtwork,
	skipBack,
	skipForward,
	readPlaylists,
	readPlaylistTracks,
	readRealQueue,
	readUpNext,
} from "./music.js";
import { getState, refresh, subscribe } from "./state.js";

const ID = "com.jeftezmont.apple-music";
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

type Action = WillAppearEvent["action"];

interface View {
	action: Action;
	/** "lists" = lista principal; "tracks" = dentro de una playlist (solo PlaylistsDial). */
	level: "lists" | "tracks";
	items: ListItem[];
	sel: number;
	loadedAt: number;
	open?: ListItem;
	tracks: ListItem[];
	total: number;
	/** 0 = fila "reproducir playlist"; 1..n = pistas. */
	tsel: number;
	pressedTurn: boolean;
	/** Posicion (fraccionaria) que se dibuja ahora; se acerca a la fila elegida con suavizado. */
	pos: number;
	animating: boolean;
	dirty: boolean;
	unsub?: () => void;
}

// --- Miniaturas: cache global y una sola cola para no lanzar muchos osascript a la vez. ---
const thumbs = new Map<string, string | null>();
const pending = new Set<string>();
let chain: Promise<void> = Promise.resolve();

/** Recargas extra de Up Next tras cada cambio de pista (ms), para recoger la cola cuando Musica la completa. */
const FOLLOW_UP_MS = [3_000, 10_000, 30_000];

/** Reintenta las carátulas que fallaron despues de este tiempo (ms). */
const RETRY_MS = 60_000;
const failedAt = new Map<string, number>();

/**
 * Referencias de AppleScript donde buscar la caratula, en orden de preferencia.
 * Una playlist tiene su propia caratula; si no, se prueba con sus primeras pistas (la primera puede no tener).
 */
function artTargets(ref: string): string[] {
	const [pid, idx] = ref.split(":");
	const pl = `(first user playlist whose persistent ID is "${pid}")`;
	if (idx) return [`track ${idx} of ${pl}`];
	return [pl, `track 1 of ${pl}`, `track 2 of ${pl}`, `track 3 of ${pl}`];
}

abstract class ListDial extends SingletonAction {
	protected views = new Map<string, View>();
	protected abstract load(): Promise<ListItem[]>;
	protected abstract activateItem(v: View): Promise<unknown>;
	protected abstract headerFor(v: View): string;
	protected abstract rowsFor(v: View): RowData[];
	protected abstract selIndex(v: View): number;
	protected abstract readonly emptyText: string;
	/** Si es true, la lista se recarga cuando cambia la pista que suena. */
	protected readonly followsPlayback: boolean = false;
	/** Fila inicial al cargar la lista y fila desde la que se oculta el encabezado. */
	protected initialSel(_items: ListItem[]): number {
		return 0;
	}

	override onWillAppear(ev: WillAppearEvent): void {
		if (!ev.action.isDial()) return;
		const v: View = { action: ev.action, level: "lists", items: [], sel: 0, loadedAt: 0, tracks: [], total: 0, tsel: 0, pressedTurn: false, pos: 0, animating: false, dirty: false };
		this.views.set(ev.action.id, v);
		void this.show(v);
		if (this.followsPlayback) {
			let last = "";
			let timers: NodeJS.Timeout[] = [];
			const unsub = subscribe((n) => {
				const key = `${n.state}:${n.id}:${n.shuffle}`;
				if (key === last) return;
				last = key;
				void this.reload(v, true);
				// Musica completa la cola (p. ej. la reproduccion automatica) unos segundos despues del cambio.
				for (const t of timers) clearTimeout(t);
				timers = FOLLOW_UP_MS.map((ms) => setTimeout(() => void this.reload(v, false), ms));
			});
			v.unsub = () => {
				unsub();
				for (const t of timers) clearTimeout(t);
			};
		} else {
			void this.reload(v, false);
		}
	}

	override onWillDisappear(ev: WillDisappearEvent): void {
		this.views.get(ev.action.id)?.unsub?.();
		this.views.delete(ev.action.id);
	}

	/** Girar desplaza. Girar con el dial presionado entra (derecha) o vuelve (izquierda). */
	override onDialRotate(ev: DialRotateEvent): void {
		const v = this.views.get(ev.action.id);
		if (!v) return;
		const ticks = ev.payload.ticks;
		if (ev.payload.pressed) {
			v.pressedTurn = true;
			void (ticks > 0 ? this.enter(v) : this.back(v));
			return;
		}
		if (v.level === "lists" && Date.now() - v.loadedAt > (this.followsPlayback ? 10_000 : 30_000)) void this.reload(v, false);
		const before = this.selIndex(v);
		const max = this.rowsFor(v).length - 1;
		if (max < 0) return;
		const after = Math.max(0, Math.min(max, before + ticks));
		if (after === before) return;
		this.setSel(v, after);
		void this.show(v);
	}

	protected setSel(v: View, i: number): void {
		if (v.level === "tracks") v.tsel = i;
		else v.sel = i;
	}

	override onDialDown(ev: DialDownEvent): void {
		const v = this.views.get(ev.action.id);
		if (v) v.pressedTurn = false;
	}

	/** Se actua al soltar, para no reproducir si el dial solo se uso para entrar/volver. */
	override async onDialUp(ev: DialUpEvent): Promise<void> {
		const v = this.views.get(ev.action.id);
		if (v && !v.pressedTurn) await this.activate(v);
	}

	override onTouchTap(ev: TouchTapEvent): Promise<void> {
		const v = this.views.get(ev.action.id);
		return v ? this.activate(v) : Promise.resolve();
	}

	protected async enter(_v: View): Promise<void> {}
	protected async back(_v: View): Promise<void> {}

	protected async activate(v: View): Promise<void> {
		await this.activateItem(v).catch(() => undefined);
		await refresh();
	}

	protected async reload(v: View, resetSel: boolean): Promise<void> {
		v.items = await this.load();
		v.loadedAt = Date.now();
		v.sel = resetSel ? this.initialSel(v.items) : Math.min(v.sel, Math.max(0, v.items.length - 1));
		if (v.level === "lists" && !v.animating) v.pos = v.sel;
		await this.show(v);
	}

	/**
	 * Dibuja la lista. `pos` avanza hacia la fila elegida con suavizado exponencial, asi que varios giros
	 * seguidos se funden en un solo movimiento continuo en lugar de saltar entre posiciones.
	 */
	protected async show(v: View): Promise<void> {
		this.loadThumbs(v);
		if (v.animating) {
			v.dirty = true;
			return;
		}
		v.animating = true;
		try {
			for (;;) {
				if (this.views.get(v.action.id) !== v || !v.action.isDial()) return;
				const target = this.selIndex(v);
				const diff = target - v.pos;
				const done = Math.abs(diff) < 0.02;
				v.pos = done ? target : v.pos + diff * 0.36;
				v.dirty = false;
				await v.action
					.setFeedback({ canvas: frame(this.headerFor(v), this.rowsFor(v), v.pos, this.emptyText, v.level === "lists" ? this.initialSel(v.items) : 0) })
					.catch((e: unknown) => streamDeck.logger.warn(`setFeedback fallo: ${String(e).slice(0, 150)}`));
				if (done && !v.dirty && Math.abs(this.selIndex(v) - v.pos) < 0.02) return;
				await sleep(16);
			}
		} finally {
			v.animating = false;
		}
	}

	/** Carga, en orden, las miniaturas de las filas visibles que aun no estan en cache. */
	protected loadThumbs(v: View): void {
		const rows = this.rowsFor(v);
		const sel = this.selIndex(v);
		for (const r of rows.slice(sel, sel + 3)) {
			const ref = r.ref;
			if (!ref) continue;
			const retry = thumbs.get(ref) === null && Date.now() - (failedAt.get(ref) ?? 0) > RETRY_MS;
			if ((thumbs.has(ref) && !retry) || pending.has(ref)) continue;
			pending.add(ref);
			chain = chain.then(async () => {
				const visible = this.views.get(v.action.id) === v && this.rowsFor(v).slice(this.selIndex(v), this.selIndex(v) + 3).some((x) => x.ref === ref);
				if (!visible) {
					pending.delete(ref);
					return;
				}
				let got: string | null = null;
				for (const target of artTargets(ref)) {
					got = await readArtwork(target, 96);
					if (got) break;
				}
				streamDeck.logger.info(`miniatura ${ref}: ${got ? `${got.length} bytes` : "ninguna"}`);
				thumbs.set(ref, got);
				if (got) failedAt.delete(ref);
				else failedAt.set(ref, Date.now());
				pending.delete(ref);
				if (this.views.get(v.action.id) === v) void this.show(v);
			});
		}
	}
}

let owner: string | undefined;

/** A continuacion: lista de las pistas que siguen. */
export class UpNextDial extends ListDial {
	override readonly manifestId = `${ID}.upnext`;
	protected readonly emptyText = "Nada en Up Next";
	protected override readonly followsPlayback = true;
	/** Para registrar en el log solo los cambios entre cola real y modo inferido. */
	private lastSource = "";

	/**
	 * Primera fila: lo que suena ahora (pulsar = reproducir/pausa). Despues, lo que sigue:
	 * - Si MediaRemote da la cola real, esa (tambien con aleatorio). Las anteriores siguen saliendo de la playlist.
	 * - Si no, se infiere de la playlist o del album actual por AppleScript.
	 * Sin playlist o al final de la lista se muestra un aviso corto en lugar de dejar la lista vacia.
	 */
	protected load = async (): Promise<ListItem[]> => {
		const n = getState();
		if (n.state === "off" || n.state === "stopped") return [{ ref: "idle", title: "Nada sonando", subtitle: "" }];
		const now: ListItem = { ref: "now", title: n.title, subtitle: n.artist };
		const real = await readRealQueue();
		// Musica a veces publica solo la pista actual; y al cambiar de pista la cola puede venir atrasada.
		const usable = real !== null && real.length > 1 && real[0].title === n.title;
		const source = usable ? `real (${real.length - 1} siguientes)` : real === null ? "inferida (sin MediaRemote)" : `inferida (MediaRemote dio ${real.length})`;
		if (source !== this.lastSource) streamDeck.logger.info(`Up Next: cola ${source}`);
		this.lastSource = source;
		if (usable) {
			const prev = n.shuffle ? [] : ((await readUpNext())?.prev ?? []);
			const next = real.slice(1).map((q, i): ListItem => ({ ref: `q|${q.id}`, title: q.title, subtitle: q.artist, skip: i + 1, art: q.art }));
			return [...prev, now, ...next];
		}
		if (n.shuffle) return [now, { ref: "none", title: "Aleatorio activo", subtitle: "" }];
		const ctx = await readUpNext();
		if (ctx === null) return [now, { ref: "none", title: "Sin playlist", subtitle: "" }];
		const tail = ctx.next.length > 0 ? ctx.next : [{ ref: "none", title: "Fin de la lista", subtitle: "" }];
		return [...ctx.prev, now, ...tail];
	};
	/** Al cargar, la seleccion queda en lo que suena; girar hacia atras recorre las pistas anteriores. */
	protected override initialSel(items: ListItem[]): number {
		return Math.max(0, items.findIndex((i) => i.ref === "now"));
	}
	protected headerFor = (): string => "Up Next";
	protected selIndex = (v: View): number => v.sel;
	protected rowsFor = (v: View): RowData[] =>
		v.items.map((i) => {
			if (i.ref === "now") return { title: i.title, sub: i.subtitle, thumb: getState().art, accent: true };
			if (i.ref === "none" || i.ref === "idle") return { title: i.title };
			if (i.sameArt) return { title: i.title, sub: i.subtitle, thumb: getState().art };
			if (i.art !== undefined) return { title: i.title, sub: i.subtitle, thumb: i.art };
			return { title: i.title, sub: i.subtitle, ref: i.ref, thumb: thumbs.get(i.ref) };
		});
	protected activateItem = (v: View): Promise<unknown> => {
		const item = v.items[v.sel];
		const ref = item?.ref;
		if (!item || !ref || ref === "none" || ref === "idle") return Promise.resolve();
		if (ref === "now") return playPause();
		if (item.back) return skipBack(item.back);
		if (ref.startsWith("q|")) return this.playFromQueue(ref.slice(2), item.skip ?? 1);
		return item.skip ? skipForward(item.skip) : playUpNext(ref);
	};

	/** Cola real: se pide a MediaRemote que salte a esa pista; si no lo acepta, se avanza con "siguiente". */
	private async playFromQueue(id: string, skip: number): Promise<unknown> {
		if (await playQueueItem(id)) return;
		streamDeck.logger.warn("MediaRemote no reprodujo la pista elegida; se avanza con siguiente");
		return skipForward(skip);
	}
}

/** Playlists: lista de playlists -> dentro, fila con caratula y play, y sus pistas. */
export class PlaylistsDial extends ListDial {
	override readonly manifestId = `${ID}.playlists`;
	protected readonly emptyText = "Biblioteca vacía";
	protected load = async (): Promise<ListItem[]> => {
		owner ??= await ownerName();
		return readPlaylists();
	};

	protected headerFor = (v: View): string => "Biblioteca";
	protected selIndex = (v: View): number => (v.level === "lists" ? v.sel : v.tsel);

	protected rowsFor = (v: View): RowData[] => {
		if (v.level === "lists") {
			return v.items.map((i) => ({ title: i.title, sub: owner, ref: i.ref, thumb: thumbs.get(i.ref) }));
		}
		if (!v.open) return [];
		const head: RowData = { title: v.open.title, sub: owner, ref: v.open.ref, thumb: thumbs.get(v.open.ref), play: true };
		return [head, ...v.tracks.map((t) => ({ title: t.title, sub: t.subtitle, ref: t.ref, thumb: thumbs.get(t.ref) ?? (thumbs.has(t.ref) ? thumbs.get(v.open!.ref) : undefined) }))];
	};

	protected async activateItem(v: View): Promise<unknown> {
		if (v.level === "lists") return v.items[v.sel] ? playPlaylist(v.items[v.sel].ref) : undefined;
		if (!v.open) return;
		return v.tsel === 0 ? playPlaylist(v.open.ref) : playPlaylistTrack(v.tracks[v.tsel - 1].ref);
	}

	protected override async enter(v: View): Promise<void> {
		const item = v.items[v.sel];
		if (v.level !== "lists" || !item) return;
		v.level = "tracks";
		v.open = item;
		v.tracks = [];
		v.total = 0;
		v.tsel = 0;
		v.pos = -1;
		await this.show(v);
		const res = await readPlaylistTracks(item.ref);
		if (v.open !== item) return;
		v.tracks = res.items;
		v.total = res.total;
		await this.show(v);
	}

	protected override async back(v: View): Promise<void> {
		if (v.level !== "tracks") return;
		v.level = "lists";
		v.open = undefined;
		v.pos = v.sel + 1;
		await this.show(v);
	}
}
