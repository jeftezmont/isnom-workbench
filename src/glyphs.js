// Iconos como SVG de 144x144. Compartido por el plugin y por scripts/icons.mjs.
export const RED = "#fa243c";
export const WHITE = "#ffffff";
export const DIM = "#8e8e93";

const wrap = (body) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144"><rect width="144" height="144" fill="#1c1c1e"/>${body}</svg>`;

export const glyphs = {
	play: (c = WHITE) => `<path d="M52 36 L110 72 L52 108 Z" fill="${c}"/>`,
	pause: (c = WHITE) => `<rect x="44" y="38" width="20" height="68" rx="4" fill="${c}"/><rect x="80" y="38" width="20" height="68" rx="4" fill="${c}"/>`,
	next: (c = WHITE) => `<path d="M40 40 L92 72 L40 104 Z" fill="${c}"/><rect x="98" y="40" width="12" height="64" rx="3" fill="${c}"/>`,
	prev: (c = WHITE) => `<path d="M104 40 L52 72 L104 104 Z" fill="${c}"/><rect x="34" y="40" width="12" height="64" rx="3" fill="${c}"/>`,
	shuffle: (c = WHITE) =>
		`<g fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"><path d="M28 50 H48 C70 50 68 94 90 94 H104"/><path d="M28 94 H48 C58 94 63 86 67 78"/><path d="M76 62 C80 54 84 50 90 50 H104"/></g><path d="M102 38 L122 50 L102 62 Z" fill="${c}"/><path d="M102 82 L122 94 L102 106 Z" fill="${c}"/>`,
	heart: (filled, c = RED) =>
		`<path d="M72 112 C16 74 32 34 58 38 C66 39 70 44 72 49 C74 44 78 39 86 38 C112 34 128 74 72 112 Z" fill="${filled ? c : "none"}" stroke="${filled ? c : DIM}" stroke-width="8" stroke-linejoin="round"/>`,
	queue: (c = WHITE) => `<g stroke="${c}" stroke-width="9" stroke-linecap="round"><path d="M34 44 H96"/><path d="M34 72 H96"/><path d="M34 100 H72"/></g><path d="M100 84 L124 100 L100 116 Z" fill="${c}"/>`,
	playlist: (c = WHITE) => `<g stroke="${c}" stroke-width="9" stroke-linecap="round"><path d="M30 44 H84"/><path d="M30 72 H84"/><path d="M30 100 H62"/></g><path d="M112 40 V92" stroke="${c}" stroke-width="9"/><ellipse cx="102" cy="94" rx="14" ry="11" fill="${c}"/>`,
	clock: (c = WHITE) => `<circle cx="72" cy="72" r="36" fill="none" stroke="${c}" stroke-width="9"/><path d="M72 50 V72 L88 82" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
	matrix: (c = "#39ff14") => `<g fill="${c}"><rect x="32" y="28" width="10" height="26" rx="3"/><rect x="32" y="62" width="10" height="12" rx="3" opacity="0.5"/><rect x="62" y="46" width="10" height="34" rx="3"/><rect x="62" y="20" width="10" height="18" rx="3" opacity="0.5"/><rect x="92" y="22" width="10" height="22" rx="3"/><rect x="92" y="56" width="10" height="28" rx="3" opacity="0.5"/><rect x="122" y="40" width="10" height="30" rx="3"/></g>`,
	note: (c = RED) => `<path d="M62 100 V42 L100 34 V92" fill="none" stroke="${c}" stroke-width="9" stroke-linejoin="round"/><ellipse cx="50" cy="102" rx="15" ry="12" fill="${c}"/><ellipse cx="88" cy="94" rx="15" ry="12" fill="${c}"/>`,
};

export const svg = (body) => wrap(body);
export const dataUri = (body) => `data:image/svg+xml;base64,${Buffer.from(wrap(body)).toString("base64")}`;
