import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const wasmPath = path.join(__dirname, 'public', 'ffmpeg', 'ffmpeg-core.wasm');
const jsPath = path.join(__dirname, 'public', 'ffmpeg', 'ffmpeg-core.js');

const wasmBuffer = fs.readFileSync(wasmPath);
const jsBuffer = fs.readFileSync(jsPath);

const wasmBase64 = wasmBuffer.toString('base64');
const jsBase64 = jsBuffer.toString('base64');

const output = `// Auto-generated file - do not edit manually
// Run node generate-ffmpeg-base64.js to regenerate

export const FFMPEG_WASM_BASE64 = "${wasmBase64}";
export const FFMPEG_JS_BASE64 = "${jsBase64}";
`;

const outputPath = path.join(__dirname, 'src', 'js', 'ffmpeg-base64.js');
fs.writeFileSync(outputPath, output);

console.log("Generated ffmpeg-base64.js");
console.log("WASM size: " + (wasmBase64.length / 1024 / 1024).toFixed(2) + " MB (base64)");
console.log("JS size: " + (jsBase64.length / 1024).toFixed(2) + " KB (base64)");