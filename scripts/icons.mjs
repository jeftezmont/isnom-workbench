import { writeFileSync } from "node:fs";
import { glyphs, svg } from "../src/glyphs.js";

const dir = "com.jeftezmont.apple-music.sdPlugin/imgs";
const actions = {
	playpause: glyphs.play(),
	next: glyphs.next(),
	previous: glyphs.prev(),
	shuffle: glyphs.shuffle(),
	love: glyphs.heart(true),
	nowplaying: glyphs.note(),
	dial: glyphs.note(),
	upnext: glyphs.queue(),
	playlists: glyphs.playlist(),
	clock: glyphs.clock(),
	matrix: glyphs.matrix(),
};
for (const [name, body] of Object.entries(actions)) writeFileSync(`${dir}/actions/${name}.svg`, svg(body));

// Los iconos del plugin y de la categoria se generan con scripts/logo.mjs a partir de assets/logo-white.png.
