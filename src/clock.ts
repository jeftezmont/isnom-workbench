// Reloj estilo Matrix: fondo negro y cifras huecas con contorno verde neon. Al cambiar el minuto las
// cifras que cambian se deslizan. Cifras geometricas propias (monolinea).

const NEON = "#39ff14";

/** Una sola fila HH MM: cuatro cifras altas y gruesas. */
const CW = 36;
const CH = 76;
const SW = 12;
const CELLS = [{ x: 12 }, { x: 53 }, { x: 111 }, { x: 152 }].map((c) => ({ ...c, y: 12 }));

/** Trazo de una cifra (monolinea, esquinas redondeadas) dentro de una celda. */
function glyph(d: string, x: number, y: number, w: number, h: number, sw: number): string {
	const a = x + sw / 2;
	const b = x + w - sw / 2;
	const t = y + sw / 2;
	const u = y + h - sw / 2;
	const m = (t + u) / 2;
	const c = (a + b) / 2;
	const P = (pts: number[][]): string => `M${pts.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join(" L")}`;
	const paths: Record<string, string[]> = {
		"0": [`${P([[a, t], [b, t], [b, u], [a, u]])} Z`],
		"1": [P([[c - w * 0.3, t + h * 0.15], [c, t + sw * 0.4], [c, u]]), P([[c - w * 0.3, u], [c + w * 0.3, u]])],
		"2": [P([[a, t], [b, t], [b, m], [a, m], [a, u], [b, u]])],
		"3": [P([[a, t], [b, t], [b, u], [a, u]]), P([[a + w * 0.3, m], [b, m]])],
		"4": [P([[a, t], [a, m], [b, m]]), P([[b, t], [b, u]])],
		"5": [P([[b, t], [a, t], [a, m], [b, m], [b, u], [a, u]])],
		"6": [P([[b, t], [a, t], [a, u], [b, u], [b, m], [a, m]])],
		"7": [P([[a, t], [b, t], [b, u]])],
		"8": [`${P([[a, t], [b, t], [b, u], [a, u]])} Z`, P([[a, m], [b, m]])],
		"9": [P([[b, m], [a, m], [a, t], [b, t], [b, u], [a, u]])],
	};
	return (paths[d] ?? []).map((p) => `<path d="${p}"/>`).join("");
}

export interface ClockOptions {
	/** 24 horas (true) o 12 horas (false). */
	h24: boolean;
}

export interface Snap {
	/** Cifras (indices 0-3) que cambiaron y sus valores anteriores. */
	prev: string;
	/** Progreso 0..1 del deslizamiento. */
	p: number;
}

export function digitsOf(now: Date, h24: boolean): string {
	let h = now.getHours();
	if (!h24) h = h % 12 === 0 ? 12 : h % 12;
	return `${String(h).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
}

export const NEON_GREEN = NEON;

export interface NeonLayout {
	cells: { x: number; y: number }[];
	cw: number;
	ch: number;
	sw: number;
}

/** Cifras huecas de contorno neon (trazo verde grueso + trazo negro mas delgado encima) con resplandor. */
export function neonDigits(lay: NeonLayout, digits: string, snap?: Snap): { defs: string; body: string } {
	const ease = snap ? 1 - (1 - snap.p) ** 3 : 1;
	const { cells, cw, ch, sw } = lay;
	const cellGlyph = (d: string, i: number): string => {
		const g = glyph(d, cells[i].x, cells[i].y, cw, ch, sw);
		return (
			`<g fill="none" stroke-linejoin="round" stroke-linecap="square">` +
			`<g stroke="${NEON}" stroke-opacity="0.16" stroke-width="${sw + 7}">${g}</g>` +
			`<g stroke="${NEON}" stroke-width="${sw}">${g}</g>` +
			`<g stroke="#000000" stroke-width="${sw - 5}">${g}</g></g>`
		);
	};
	let body = "";
	cells.forEach((_c, i) => {
		const changed = snap && snap.prev[i] !== digits[i];
		body += `<g clip-path="url(#cell${i})">`;
		if (changed) {
			const dy = ch * ease;
			body += `<g transform="translate(0 ${(-dy).toFixed(1)})">${cellGlyph(snap.prev[i], i)}</g>`;
			body += `<g transform="translate(0 ${(ch - dy).toFixed(1)})">${cellGlyph(digits[i], i)}</g>`;
		} else body += cellGlyph(digits[i], i);
		body += "</g>";
	});
	const pad = 8;
	const defs = cells
		.map((c, i) => `<clipPath id="cell${i}"><rect x="${c.x - pad}" y="${c.y - 2}" width="${cw + pad * 2}" height="${ch + 4}"/></clipPath>`)
		.join("");
	return { defs, body };
}

/** Dos puntos fijos entre horas y minutos, en el mismo estilo de contorno. */
export function neonColon(cx: number, y: number, h: number, size: number): string {
	const dot = (cy: number): string => {
		const x0 = cx - size / 2;
		const y0 = cy - size / 2;
		const r = size * 0.2;
		return (
			`<rect x="${(x0 - 3).toFixed(1)}" y="${(y0 - 3).toFixed(1)}" width="${size + 6}" height="${size + 6}" rx="${r + 2}" fill="${NEON}" fill-opacity="0.16"/>` +
			`<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${size}" height="${size}" rx="${r}" fill="${NEON}"/>` +
			`<rect x="${(x0 + 2.5).toFixed(1)}" y="${(y0 + 2.5).toFixed(1)}" width="${size - 5}" height="${size - 5}" rx="${Math.max(0, r - 1)}" fill="#000000"/>`
		);
	};
	return `<g>${dot(y + h * 0.32)}${dot(y + h * 0.68)}</g>`;
}

export function clockCanvas(now: Date, opt: ClockOptions, snap?: Snap): string {
	const { defs, body } = neonDigits({ cells: CELLS, cw: CW, ch: CH, sw: SW }, digitsOf(now, opt.h24), snap);
	return `data:image/svg+xml;base64,${Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><defs>${defs}</defs><rect width="200" height="100" fill="#000000"/>${body}${neonColon(100, CELLS[0].y, CH, 11)}</svg>`,
	).toString("base64")}`;
}
