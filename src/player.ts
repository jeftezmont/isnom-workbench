// Lienzo del reproductor (dial "Musica"): caratula, titulo/artista, tiempos con controles y barra.

const FONT = 'font-family="Helvetica Neue, Helvetica, Arial, sans-serif"';
const RED = "#fa243c";
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const cut = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const clock = (sec: number): string => {
	const t = Math.max(0, Math.floor(sec));
	return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

export interface PlayerView {
	state: "off" | "stopped" | "playing" | "paused";
	title: string;
	artist: string;
	position: number;
	duration: number;
	shuffle: boolean;
	repeat: "off" | "one" | "all";
	art: string | null;
	color: [number, number, number] | null;
	/** Si no es null, se muestra el volumen (0-100) en lugar de los controles. */
	volume: number | null;
}

/** Zonas tactiles (x) de los iconos de aleatorio y repetir; el resto reproduce/pausa. */
export const SHUFFLE_X = 62;
export const REPEAT_X = 138;
const ICON_Y = 66;

// Iconos en una caja de 24x24.
const ICONS = {
	shuffle: (c: string) =>
		`<g fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h4c4 0 5 10 9 10h3"/><path d="M3 17h4c1.5 0 2.7-.8 3.6-2"/><path d="M13.4 9C14.3 7.8 15.2 7 16.5 7H19"/><path d="M17 4l3.5 3-3.5 3"/><path d="M17 14l3.5 3-3.5 3"/></g>`,
	repeat: (c: string) =>
		`<g fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12v-1.5A3.5 3.5 0 0 1 8.5 7H19"/><path d="M16.5 3.5L20 7l-3.5 3.5"/><path d="M19 12v1.5a3.5 3.5 0 0 1-3.5 3.5H5"/><path d="M7.5 13.5L4 17l3.5 3.5"/></g>`,
	play: (c: string) => `<path d="M7 4.5v15l12.5-7.5z" fill="${c}"/>`,
	pause: (c: string) => `<rect x="6" y="4.5" width="4.2" height="15" rx="1.2" fill="${c}"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" fill="${c}"/>`,
	speaker: (c: string) =>
		`<path d="M4 9.5v5h3.5l5 4v-13l-5 4z" fill="${c}"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
};

const icon = (body: string, cx: number, cy: number, size: number): string =>
	`<g transform="translate(${(cx - size / 2).toFixed(1)} ${(cy - size / 2).toFixed(1)}) scale(${(size / 24).toFixed(3)})">${body}</g>`;

const wrap = (body: string, color: PlayerView["color"]): string => {
	const c = (color ?? [58, 58, 62]).map((v) => Math.round(v * 0.5));
	const bg = `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgb(${c[0]},${c[1]},${c[2]})"/><stop offset="1" stop-color="#000000"/></linearGradient></defs><rect width="200" height="100" fill="url(#bg)"/>`;
	return `data:image/svg+xml;base64,${Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" viewBox="0 0 200 100">${bg}${body}</svg>`,
	).toString("base64")}`;
};

export function playerCanvas(v: PlayerView): string {
	if (v.state === "off" || v.state === "stopped") {
		const body =
			icon(`<path d="M9 18V6l8-1.5V16" fill="none" stroke="${v.state === "off" ? "#8e8e93" : RED}" stroke-width="2"/><circle cx="7" cy="18" r="2.5" fill="${v.state === "off" ? "#8e8e93" : RED}"/><circle cx="15" cy="16" r="2.5" fill="${v.state === "off" ? "#8e8e93" : RED}"/>`, 100, 38, 34) +
			`<text x="100" y="78" text-anchor="middle" fill="#a0a0a5" font-size="14" font-weight="700" ${FONT}>${v.state === "off" ? "Música cerrada" : "Detenido"}</text>`;
		return wrap(body, null);
	}

	let body = v.art
		? `<image x="8" y="8" width="44" height="44" xlink:href="${v.art}"/>`
		: `<rect x="8" y="8" width="44" height="44" rx="6" fill="#2c2c2e"/>`;
	body += `<text x="60" y="27" fill="#ffffff" font-size="15" font-weight="700" ${FONT}>${esc(cut(v.title, 17))}</text>`;
	body += `<text x="60" y="46" fill="#ffffff" fill-opacity="0.7" font-size="13" ${FONT}>${esc(cut(v.artist, 20))}</text>`;

	let pct = v.duration > 0 ? v.position / v.duration : 0;
	if (v.volume !== null) {
		// Volumen: icono de bocina y porcentaje en lugar de tiempos y controles.
		pct = v.volume / 100;
		body += icon(ICONS.speaker("#ffffff"), 84, ICON_Y, 20);
		body += `<text x="100" y="${ICON_Y + 5}" fill="#ffffff" font-size="15" font-weight="700" ${FONT}>${v.volume}%</text>`;
	} else {
		body += `<text x="8" y="${ICON_Y + 5}" fill="#ffffff" font-size="13" font-weight="700" ${FONT}>${clock(v.position)}</text>`;
		body += `<text x="192" y="${ICON_Y + 5}" text-anchor="end" fill="#ffffff" fill-opacity="0.75" font-size="13" ${FONT}>${clock(v.duration)}</text>`;
		const sc = v.shuffle ? RED : "#ffffff";
		body += icon(ICONS.shuffle(sc), SHUFFLE_X, ICON_Y, 17);
		if (v.shuffle) body += `<circle cx="${SHUFFLE_X}" cy="${ICON_Y + 13}" r="1.8" fill="${RED}"/>`;
		body += icon(v.state === "playing" ? ICONS.pause("#ffffff") : ICONS.play("#ffffff"), 100, ICON_Y, 21);
		const rc = v.repeat === "off" ? "#ffffff" : RED;
		body += icon(ICONS.repeat(rc), REPEAT_X, ICON_Y, 17);
		if (v.repeat === "one") body += `<text x="${REPEAT_X}" y="${ICON_Y + 3}" text-anchor="middle" fill="${RED}" font-size="8" font-weight="700" ${FONT}>1</text>`;
		if (v.repeat !== "off") body += `<circle cx="${REPEAT_X}" cy="${ICON_Y + 13}" r="1.8" fill="${RED}"/>`;
	}
	const w = 184 * Math.max(0, Math.min(1, pct));
	body += `<rect x="8" y="84" width="184" height="4" rx="2" fill="#ffffff" fill-opacity="0.25"/><rect x="8" y="84" width="${w.toFixed(1)}" height="4" rx="2" fill="#ffffff"/>`;
	return wrap(body, v.color);
}
