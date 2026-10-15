import {
	type DialDownEvent,
	type DialRotateEvent,
	type KeyDownEvent,
	SingletonAction,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";

import { dataUri, DIM, glyphs, RED, WHITE } from "./glyphs.js";
import { cycleRepeat, nextTrack, type NowPlaying, playPause, previousTrack, setVolume, toggleLoved, toggleShuffle } from "./music.js";
import { playerCanvas, REPEAT_X, SHUFFLE_X } from "./player.js";
import { getState, patch, refresh, subscribe } from "./state.js";

type Action = WillAppearEvent["action"];

const ID = "com.jeftezmont.apple-music";

/** Accion que se redibuja cuando cambia el estado de Musica. */
abstract class Reactive extends SingletonAction {
	private subs = new Map<string, () => void>();
	private last = new Map<string, string>();

	/** Huella de lo que muestra la accion: si no cambia, no se vuelve a dibujar. */
	protected abstract sig(n: NowPlaying): string;
	protected abstract render(a: Action, n: NowPlaying): Promise<void>;

	override onWillAppear(ev: WillAppearEvent): void {
		const a = ev.action;
		this.subs.get(a.id)?.();
		this.last.delete(a.id);
		this.subs.set(
			a.id,
			subscribe((n) => {
				const s = this.sig(n);
				if (this.last.get(a.id) === s) return;
				this.last.set(a.id, s);
				void this.render(a, n).catch(() => undefined);
			}),
		);
	}

	override onWillDisappear(ev: WillDisappearEvent): void {
		this.subs.get(ev.action.id)?.();
		this.subs.delete(ev.action.id);
		this.last.delete(ev.action.id);
	}
}

async function press(fn: () => Promise<unknown>): Promise<void> {
	await fn().catch(() => undefined);
	await refresh();
}

export class PlayPause extends Reactive {
	override readonly manifestId = `${ID}.playpause`;
	protected sig = (n: NowPlaying): string => n.state;
	protected async render(a: Action, n: NowPlaying): Promise<void> {
		if (a.isKey()) await a.setImage(dataUri(n.state === "playing" ? glyphs.pause() : glyphs.play()));
	}
	override onKeyDown(_ev: KeyDownEvent): Promise<void> {
		return press(playPause);
	}
}

export class Next extends Reactive {
	override readonly manifestId = `${ID}.next`;
	protected sig = (): string => "static";
	protected async render(a: Action): Promise<void> {
		if (a.isKey()) await a.setImage(dataUri(glyphs.next()));
	}
	override onKeyDown(_ev: KeyDownEvent): Promise<void> {
		return press(nextTrack);
	}
}

export class Previous extends Reactive {
	override readonly manifestId = `${ID}.previous`;
	protected sig = (): string => "static";
	protected async render(a: Action): Promise<void> {
		if (a.isKey()) await a.setImage(dataUri(glyphs.prev()));
	}
	override onKeyDown(_ev: KeyDownEvent): Promise<void> {
		return press(previousTrack);
	}
}

export class Shuffle extends Reactive {
	override readonly manifestId = `${ID}.shuffle`;
	protected sig = (n: NowPlaying): string => String(n.shuffle);
	protected async render(a: Action, n: NowPlaying): Promise<void> {
		if (a.isKey()) await a.setImage(dataUri(glyphs.shuffle(n.shuffle ? RED : DIM)));
	}
	override onKeyDown(_ev: KeyDownEvent): Promise<void> {
		return press(toggleShuffle);
	}
}

export class Love extends Reactive {
	override readonly manifestId = `${ID}.love`;
	protected sig = (n: NowPlaying): string => `${n.id}:${n.loved}`;
	protected async render(a: Action, n: NowPlaying): Promise<void> {
		if (a.isKey()) await a.setImage(dataUri(glyphs.heart(n.loved)));
	}
	override onKeyDown(_ev: KeyDownEvent): Promise<void> {
		return press(toggleLoved);
	}
}

export class NowPlayingKey extends Reactive {
	override readonly manifestId = `${ID}.nowplaying`;
	protected sig = (n: NowPlaying): string => `${n.state}:${n.id}:${n.art?.length ?? 0}`;
	protected async render(a: Action, n: NowPlaying): Promise<void> {
		if (!a.isKey()) return;
		if (n.state === "off" || n.state === "stopped") {
			await a.setImage(dataUri(glyphs.note(n.state === "off" ? DIM : RED)));
			await a.setTitle(n.state === "off" ? "Musica\ncerrada" : "Detenido");
			return;
		}
		await a.setImage(n.art ?? dataUri(glyphs.note()));
		await a.setTitle(n.title.length > 14 ? `${n.title.slice(0, 13)}…` : n.title);
	}
	override onKeyDown(_ev: KeyDownEvent): Promise<void> {
		return press(playPause);
	}
}

let volUntil = 0;
const VOLUME_STEP = 3;

export class Dial extends Reactive {
	override readonly manifestId = `${ID}.dial`;

	protected sig = (n: NowPlaying): string =>
		[n.state, n.id, n.art?.length ?? 0, Math.floor(n.position), n.shuffle, n.repeat, n.volume, Date.now() < volUntil].join("|");

	protected async render(a: Action, n: NowPlaying): Promise<void> {
		if (!a.isDial()) return;
		await a.setFeedback({
			canvas: playerCanvas({
				state: n.state,
				title: n.title,
				artist: n.artist,
				position: n.position,
				duration: n.duration,
				shuffle: n.shuffle,
				repeat: n.repeat,
				art: n.art,
				color: n.color,
				volume: Date.now() < volUntil ? n.volume : null,
			}),
		});
	}

	override onDialRotate(ev: DialRotateEvent): void {
		const v = Math.max(0, Math.min(100, getState().volume + ev.payload.ticks * VOLUME_STEP));
		volUntil = Date.now() + 1500;
		patch({ volume: v });
		void setVolume(v);
		setTimeout(() => patch({}), 1600);
	}

	override onDialDown(_ev: DialDownEvent): Promise<void> {
		return press(playPause);
	}

	/** Tocar los iconos de aleatorio o repetir los activa; en cualquier otro lado reproduce/pausa. */
	override onTouchTap(ev: TouchTapEvent): Promise<void> {
		const [x, y] = ev.payload.tapPos;
		const row = y > 48 && y < 82;
		if (row && Math.abs(x - SHUFFLE_X) < 20) return press(toggleShuffle);
		if (row && Math.abs(x - REPEAT_X) < 20) return press(() => cycleRepeat(getState().repeat));
		return press(playPause);
	}
}
