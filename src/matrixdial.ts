import streamDeck, {
	type DialDownEvent,
	type DialRotateEvent,
	SingletonAction,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";

import { digitsOf, type Snap } from "./clock.js";
import { matrixCanvas } from "./matrix.js";
import { type NowPlaying, nextTrack, playPause, previousTrack } from "./music.js";
import { refresh, subscribe } from "./state.js";

type Action = WillAppearEvent["action"];

interface View {
	action: Action;
	now?: NowPlaying;
	/** Momento en que llego `now`, para interpolar la posicion entre sondeos. */
	at: number;
	last: string;
	snapPrev?: string;
	snapAt: number;
	timer?: NodeJS.Timeout;
	unsub?: () => void;
	alive: boolean;
	lastSkip: number;
}

const SNAP_MS = 450;
const FRAME_MS = 110;
const SKIP_COOLDOWN_MS = 300;

/**
 * Dial "Matrix": reloj de contorno neon con lluvia de caracteres, pista actual y progreso.
 * Girar = anterior / siguiente, pulsar = reproducir/pausa, tocar la franja = izquierda anterior, derecha siguiente.
 */
export class MatrixDial extends SingletonAction {
	override readonly manifestId = "com.jeftezmont.apple-music.matrix";
	private views = new Map<string, View>();

	override onWillAppear(ev: WillAppearEvent): void {
		if (!ev.action.isDial()) return;
		const v: View = { action: ev.action, at: 0, last: "", snapAt: 0, alive: true, lastSkip: 0 };
		v.unsub = subscribe((n) => {
			v.now = n;
			v.at = Date.now();
		});
		this.views.set(ev.action.id, v);
		void this.tick(v);
	}

	override onWillDisappear(ev: WillDisappearEvent): void {
		const v = this.views.get(ev.action.id);
		if (v) {
			v.alive = false;
			v.unsub?.();
			if (v.timer) clearTimeout(v.timer);
		}
		this.views.delete(ev.action.id);
	}

	/** Un salto por giro; el enfriamiento evita saltar muchas pistas con un giro rapido. */
	override async onDialRotate(ev: DialRotateEvent): Promise<void> {
		const v = this.views.get(ev.action.id);
		if (!v || Date.now() - v.lastSkip < SKIP_COOLDOWN_MS) return;
		v.lastSkip = Date.now();
		await this.press(ev.payload.ticks > 0 ? nextTrack : previousTrack);
	}

	override onDialDown(_ev: DialDownEvent): Promise<void> {
		return this.press(playPause);
	}

	override onTouchTap(ev: TouchTapEvent): Promise<void> {
		return this.press(ev.payload.tapPos[0] < 100 ? previousTrack : nextTrack);
	}

	private async press(fn: () => Promise<unknown>): Promise<void> {
		await fn().catch(() => undefined);
		await refresh();
	}

	private async tick(v: View): Promise<void> {
		if (!v.alive || !v.action.isDial()) return;
		const now = new Date();
		const digits = digitsOf(now, true);
		if (v.last && v.last !== digits) {
			v.snapPrev = v.last;
			v.snapAt = Date.now();
		}
		v.last = digits;
		let snap: Snap | undefined;
		const el = Date.now() - v.snapAt;
		if (v.snapPrev && el < SNAP_MS) snap = { prev: v.snapPrev, p: el / SNAP_MS };
		else v.snapPrev = undefined;

		const n = v.now;
		const advance = n?.state === "playing" ? (Date.now() - v.at) / 1000 : 0;
		await v.action
			.setFeedback({
				canvas: matrixCanvas({
					now,
					h24: true,
					state: n?.state ?? "off",
					title: n?.title ?? "",
					artist: n?.artist ?? "",
					position: (n?.position ?? 0) + advance,
					duration: n?.duration ?? 0,
					snap,
				}),
			})
			.catch((e: unknown) => streamDeck.logger.warn(`matrix setFeedback fallo: ${String(e).slice(0, 150)}`));
		if (v.alive) v.timer = setTimeout(() => void this.tick(v), FRAME_MS);
	}
}
