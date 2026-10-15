import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { glyphs, svg, RED } from "../src/glyphs.js";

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

// Iconos del plugin y de la categoria (PNG, via rsvg-convert).
const big = svg(glyphs.note(RED));
writeFileSync(`${dir}/plugin-icon.svg`, big);
for (const [file, size] of [["plugin-icon.png", 256], ["plugin-icon@2x.png", 512], ["category-icon.png", 28], ["category-icon@2x.png", 56]]) {
	execFileSync("rsvg-convert", ["-w", String(size), "-h", String(size), `${dir}/plugin-icon.svg`, "-o", `${dir}/${file}`]);
}
execFileSync("cp", [`${dir}/plugin-icon.png`, `${dir}/category-icon-src.png`]);
