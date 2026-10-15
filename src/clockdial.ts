import streamDeck, {
	type DialDownEvent,
	SingletonAction,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";

import { clockCanvas, digitsOf, type Snap } from "./clock.js";

type Action = WillAppearEvent["action"];

interface View {
	action: Action;
	h24: boolean;
	last: string;
	snapPrev?: string;
	snapAt: number;
	timer?: NodeJS.Timeout;
	alive: boolean;
}

const SNAP_MS = 450;

/** Dial "Reloj": estilo Matrix (contorno verde neon sobre negro). Pulsar o tocar alterna 12/24 h. */
export class ClockDial extends SingletonAction {
	override readonly manifestId = "com.jeftezmont.apple-music.clock";
	private views = new Map<string, View>();

	override onWillAppear(ev: WillAppearEvent): void {
		if (!ev.action.isDial()) return;
		const saved = (ev.payload.settings as { h24?: boolean }).h24;
		const v: View = { action: ev.action, h24: saved ?? true, last: "", snapAt: 0, alive: true };
		this.views.set(ev.action.id, v);
		void this.tick(v);
	}

	override onWillDisappear(ev: WillDisappearEvent): void {
		const v = this.views.get(ev.action.id);
		if (v) {
			v.alive = false;
			if (v.timer) clearTimeout(v.timer);
		}
		this.views.delete(ev.action.id);
	}

	override onDialDown(ev: DialDownEvent): void {
		this.toggle(ev.action.id);
	}

	override onTouchTap(ev: TouchTapEvent): void {
		this.toggle(ev.action.id);
	}

	private toggle(id: string): void {
		const v = this.views.get(id);
		if (!v) return;
		v.h24 = !v.h24;
		v.last = "";
		void v.action.setSettings({ h24: v.h24 });
	}

	/** Dibuja ~4 veces por segundo; durante el deslizamiento de cifras sube a ~25 cuadros por segundo. */
	private async tick(v: View): Promise<void> {
		if (!v.alive || !v.action.isDial()) return;
		const now = new Date();
		const digits = digitsOf(now, v.h24);
		if (v.last && v.last !== digits) {
			v.snapPrev = v.last;
			v.snapAt = Date.now();
		}
		v.last = digits;
		let snap: Snap | undefined;
		const el = Date.now() - v.snapAt;
		if (v.snapPrev && el < SNAP_MS) snap = { prev: v.snapPrev, p: el / SNAP_MS };
		else v.snapPrev = undefined;

		await v.action
			.setFeedback({ canvas: clockCanvas(now, { h24: v.h24 }, snap) })
			.catch((e: unknown) => streamDeck.logger.warn(`reloj setFeedback fallo: ${String(e).slice(0, 150)}`));
		if (v.alive) v.timer = setTimeout(() => void this.tick(v), snap ? 40 : 250);
	}
}
