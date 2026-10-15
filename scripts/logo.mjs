// Genera los iconos del plugin y de la categoria a partir de assets/logo-white.png (logo blanco con fondo transparente).
import { execFileSync } from "node:child_process";

const dir = "com.jeftezmont.apple-music.sdPlugin/imgs";
const outputs = [["plugin-icon.png", 256], ["plugin-icon@2x.png", 512], ["category-icon.png", 28], ["category-icon@2x.png", 56]];

for (const [file, size] of outputs) {
	// Ajusta el logo al 84 % del lienzo cuadrado y lo centra sobre transparente.
	const box = Math.round(size * 0.84);
	execFileSync("ffmpeg", [
		"-loglevel", "error", "-y", "-i", "assets/logo-white.png",
		"-vf", `format=rgba,scale=${box}:${box}:force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=black@0`,
		`${dir}/${file}`,
	]);
}
