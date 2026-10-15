// Lienzos SVG de 200x100 para la franja tactil (una fila de dial en Stream Deck +).

const FONT = 'font-family="Helvetica Neue, Helvetica, Arial, sans-serif"';
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const cut = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Alto del encabezado visible y posicion superior de la fila elegida (con y sin encabezado). */
const HEADER_H = 26;
const TOP_SHOWN = 26;
const TOP_HIDDEN = 5;
const THUMB = 52;
const RED = "#fa243c";
/** Radio del cilindro (px) y giro por fila (rad): d=1 queda ~50 px mas abajo, ~24 % mas chica. */
const K = 0.7;
const R = 48 / Math.sin(K);

export interface RowData {
	title: string;
	sub?: string;
	/** Clave para cargar la miniatura. */
	ref?: string;
	thumb?: string | null;
	/** Dibuja un boton play sobre la miniatura (fila "reproducir playlist"). */
	play?: boolean;
	/** Fila de lo que suena ahora: titulo en rojo y una bocina a la derecha. */
	accent?: boolean;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const gray = (v: number): string => {
	const h = Math.round(v).toString(16).padStart(2, "0");
	return `#${h}${h}${h}`;
};

/** Fila a distancia `d` de la elegida, proyectada sobre un cilindro: se achica y se desvanece al alejarse. */
function row(r: RowData, d: number, top: number): string {
	const th = d * K;
	const c = Math.cos(th);
	const s = c;
	const o = Math.pow(c, 1.3);
	const t = THUMB * s;
	const center = top + THUMB / 2 + R * Math.sin(th);
	const yy = center - t / 2;
	const near = Math.min(Math.abs(d), 1);
	const f = (n: number): string => n.toFixed(1);

	let out = `<g opacity="${o.toFixed(2)}">`;
	out += r.thumb
		? `<image x="8" y="${f(yy)}" width="${f(t)}" height="${f(t)}" xlink:href="${r.thumb}"/>`
		: `<rect x="8" y="${f(yy)}" width="${f(t)}" height="${f(t)}" rx="${f(6 * s)}" fill="#2c2c2e"/><g transform="translate(8 ${f(yy)}) scale(${(t / 40).toFixed(3)})"><path d="M24 28 V12 L36 10 V26" fill="none" stroke="#636366" stroke-width="2.5"/><circle cx="22" cy="28" r="3.5" fill="#636366"/><circle cx="34" cy="26" r="3.5" fill="#636366"/></g>`;
	if (r.play) {
		const cx = 8 + t / 2;
		const cy = yy + t / 2;
		out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(14.5 * s)}" fill="#000000" fill-opacity="0.55"/><path d="M${f(cx - 5 * s)} ${f(cy - 8.5 * s)} L${f(cx + 8 * s)} ${f(cy)} L${f(cx - 5 * s)} ${f(cy + 8.5 * s)} Z" fill="#ffffff"/>`;
	}
	const fs = 16.5 * s;
	const fsub = 13 * s;
	const x = 8 + t + 9;
	const room = 194 - x - (r.accent ? 20 : 0);
	const chars = Math.floor(room / (fs * 0.5));
	const ty = yy + (r.sub ? t * 0.42 : t * 0.6);
	out += `<text x="${f(x)}" y="${f(ty)}" fill="${r.accent ? RED : gray(lerp(255, 160, near))}" font-size="${f(fs)}" font-weight="700" ${FONT}>${esc(cut(r.title, chars))}</text>`;
	if (r.sub) {
		out += `<text x="${f(x)}" y="${f(yy + t * 0.82)}" fill="${gray(lerp(160, 120, near))}" font-size="${f(fsub)}" ${FONT}>${esc(cut(r.sub, Math.floor(room / (fsub * 0.52))))}</text>`;
	}
	if (r.accent) {
		const k = (14 * s) / 24;
		out += `<g transform="translate(${f(178)} ${f(yy + t / 2 - 7 * s)}) scale(${k.toFixed(3)})"><path d="M4 9.5v5h3.5l5 4v-13l-5 4z" fill="${RED}"/><path d="M16 9a4 4 0 0 1 0 6" fill="none" stroke="${RED}" stroke-width="2" stroke-linecap="round"/></g>`;
	}
	return `${out}</g>`;
}

/**
 * Lista como un tambor visto de frente: `pos` (fraccionario) es la fila que esta al frente, arriba.
 * Las demas giran hacia abajo sobre el cilindro (mas chicas y tenues). Con `pos` animado el giro es continuo.
 */
export function frame(header: string, rows: RowData[], pos: number, empty = "", anchor = 0): string {
	let body = "";
	if (rows.length === 0) {
		body += `<text x="100" y="62" text-anchor="middle" fill="#8e8e93" font-size="13" ${FONT}>${esc(empty)}</text>`;
	}
	// El encabezado se esconde al bajar en la lista y las filas ganan ese espacio.
	const h = Math.max(0, Math.min(1, pos - anchor));
	const top = lerp(TOP_SHOWN, TOP_HIDDEN, h);
	const lo = Math.max(0, Math.floor(pos) - 1);
	const hi = Math.min(rows.length - 1, Math.floor(pos) + 3);
	for (let j = hi; j >= lo; j--) {
		const d = j - pos;
		if (Math.abs(d * K) > 1.45) continue;
		body += row(rows[j], d, top);
	}
	// Barra de posicion.
	const n = rows.length;
	if (n > 2) {
		const len = 96 - top;
		const th = Math.max(8, len / n);
		const ty = top + (n > 1 ? (Math.max(0, Math.min(n - 1, pos)) / (n - 1)) * (len - th) : 0);
		body += `<rect x="197" y="${top.toFixed(1)}" width="2" height="${len.toFixed(1)}" rx="1" fill="#2c2c2e"/><rect x="197" y="${ty.toFixed(1)}" width="2" height="${th.toFixed(1)}" rx="1" fill="${RED}"/>`;
	}
	// Desvanecido inferior y encabezado opaco que tapa las filas que suben.
	body += `<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.8"/></linearGradient></defs><rect x="0" y="78" width="200" height="22" fill="url(#f)"/>`;
	const shift = -h * HEADER_H;
	body += `<rect x="0" y="${shift.toFixed(1)}" width="200" height="${HEADER_H - 3}" fill="#000000"/>`;
	body += `<g transform="translate(0 ${shift.toFixed(1)})" opacity="${(1 - h).toFixed(2)}"><g fill="#ffffff"><rect x="8" y="6" width="2.5" height="14" rx="1"/><rect x="13.5" y="6" width="2.5" height="14" rx="1"/><rect x="19" y="7" width="7" height="13" rx="2" fill="none" stroke="#ffffff" stroke-width="2.2"/></g><text x="34" y="18" fill="#ffffff" font-size="14" font-weight="700" ${FONT}>${esc(cut(header, 20))}</text></g>`;
	return `data:image/svg+xml;base64,${Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" viewBox="0 0 200 100">${body}</svg>`,
	).toString("base64")}`;
}
