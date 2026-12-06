import { context, build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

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
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/package.json`, JSON.stringify({ type: "module" }) + "\n");

// Libreria nativa para leer la cola real de Musica (MediaRemote). Sin ella, Up Next usa el modo inferido.
try {
	execFileSync(
		"xcrun",
		["clang", "-dynamiclib", "-fobjc-arc", "-arch", "arm64e", "-arch", "x86_64", "-mmacosx-version-min=13.0", "-framework", "Foundation", "native/mrqueue.m", "-o", `${out}/libmrqueue.dylib`],
		{ stdio: "inherit" },
	);
	console.log("libmrqueue.dylib compilada");
} catch {
	console.warn("No se pudo compilar native/mrqueue.m (¿faltan las Command Line Tools?). Up Next usará la cola inferida.");
}

if (process.argv.includes("--watch")) {
	const ctx = await context(options);
	await ctx.watch();
} else {
	await build(options);
}
