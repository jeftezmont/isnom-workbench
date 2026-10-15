import { context, build } from "esbuild";
import { writeFileSync } from "node:fs";

const out = "com.jeftezmont.apple-music.sdPlugin/bin";
const options = {
	entryPoints: ["src/plugin.ts"],
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node20",
	outfile: `${out}/plugin.js`,
	sourcemap: true,
	logLevel: "info",
	// Algunas dependencias del SDK usan require() de modulos nativos de Node.
	banner: { js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);' },
};

// Node ejecuta plugin.js como ESM gracias a este package.json.
writeFileSync(`${out}/package.json`, JSON.stringify({ type: "module" }) + "\n");

if (process.argv.includes("--watch")) {
	const ctx = await context(options);
	await ctx.watch();
} else {
	await build(options);
}
