// Dial "Matrix": lluvia de caracteres verdes de fondo, la hora en cifras de contorno neon,
// y debajo la pista que suena con su progreso.

import { digitsOf, NEON_GREEN, neonColon, neonDigits, type NeonLayout, type Snap } from "./clock.js";

const MONO = 'font-family="Menlo, Monaco, Courier New, monospace"';
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const cut = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Katakana de media anchura y algunos digitos, como en la lluvia original. */
const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789:.=*+-<>";

const COLS = 17;
const STEP = 10;
const TRAIL = 7;

/** Parametros fijos por columna (velocidad y fase), generados de forma determinista. */
const COL = Array.from({ length: COLS }, (_v, i) => ({
	x: 6 + i * 11.5,
	speed: 22 + ((i * 37) % 40),
	phase: (i * 53) % 140,
}));

function rain(t: number): string {
	let out = `<g ${MONO} font-size="10" text-anchor="middle" fill="${NEON_GREEN}">`;
	for (let c = 0; c < COLS; c++) {
		const { x, speed, phase } = COL[c];
		const span = 100 + TRAIL * STEP;
		const head = ((t * speed + phase) % span) - 4;
		const row0 = Math.floor((t * speed + phase) / span);
		for (let k = 0; k < TRAIL; k++) {
			const y = head - k * STEP;
			if (y < -STEP || y > 104) continue;
			const idx = (c * 7 + k * 13 + row0 * 5 + Math.floor(t * 3 + k * 0.5)) % GLYPHS.length;
			const o = k === 0 ? 0.6 : 0.34 * (1 - k / TRAIL) ** 1.4;
			out += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" opacity="${o.toFixed(2)}">${esc(GLYPHS[idx])}</text>`;
		}
	}
	return `${out}</g>`;
}

const LAY: NeonLayout = {
	cells: [{ x: 17, y: 7 }, { x: 56, y: 7 }, { x: 110, y: 7 }, { x: 149, y: 7 }],
	cw: 34,
	ch: 50,
	sw: 10,
};

export interface MatrixView {
	now: Date;
	h24: boolean;
	state: "off" | "stopped" | "playing" | "paused";
	title: string;
	artist: string;
	/** Posicion y duracion en segundos (la posicion ya interpolada). */
	position: number;
	duration: number;
	snap?: Snap;
}

export function matrixCanvas(v: MatrixView): string {
	const t = v.now.getTime() / 1000;
	const { defs, body } = neonDigits(LAY, digitsOf(v.now, v.h24), v.snap);

	let info: string;
	if (v.state === "off" || v.state === "stopped") {
		info = `<text x="10" y="80" ${MONO} font-size="10" fill="${NEON_GREEN}" opacity="0.55">${v.state === "off" ? "// musica cerrada" : "// detenido"}</text>`;
	} else {
		const label = `${v.state === "playing" ? ">" : "||"} ${v.title}${v.artist ? ` - ${v.artist}` : ""}`;
		info = `<text x="10" y="80" ${MONO} font-size="10" fill="${NEON_GREEN}" opacity="0.9">${esc(cut(label, 29))}</text>`;
		const pct = v.duration > 0 ? Math.max(0, Math.min(1, v.position / v.duration)) : 0;
		info += `<rect x="10" y="88" width="180" height="2" fill="${NEON_GREEN}" opacity="0.2"/><rect x="10" y="88" width="${(180 * pct).toFixed(1)}" height="2" fill="${NEON_GREEN}"/>`;
	}

	// Banda negra tras la linea de texto para que se lea sobre la lluvia.
	const strip = `<rect x="0" y="68" width="200" height="32" fill="#000000" opacity="0.72"/>`;
	return `data:image/svg+xml;base64,${Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><defs>${defs}</defs><rect width="200" height="100" fill="#000000"/>${rain(t)}${strip}${body}${neonColon(100, LAY.cells[0].y, LAY.ch, 9)}${info}</svg>`,
	).toString("base64")}`;
}
