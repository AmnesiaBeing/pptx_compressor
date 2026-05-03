import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import { formatBytes } from './utils.js';
import { FFMPEG_WASM_BASE64, FFMPEG_JS_BASE64 } from './ffmpeg-base64.js';

const ffmpegInstances = new Map();
const ffmpegPool = [];
const MAX_POOL_SIZE = 4;
let instanceCounter = 0;
let ffmpegLoadPromise = null;

async function loadFFmpegCore() {
    if (ffmpegLoadPromise) return ffmpegLoadPromise;

    ffmpegLoadPromise = (async () => {
        const ffmpeg = new FFmpeg();

        const wasmBinary = Uint8Array.from(atob(FFMPEG_WASM_BASE64), c => c.charCodeAt(0));
        const jsCode = atob(FFMPEG_JS_BASE64);
        const jsBlob = new Blob([jsCode], { type: 'text/javascript' });
        const jsURL = URL.createObjectURL(jsBlob);

        await ffmpeg.load({
            coreURL: jsURL,
            wasmBinary: wasmBinary,
        });

        URL.revokeObjectURL(jsURL);

        return ffmpeg;
    })();

    return ffmpegLoadPromise;
}

export async function getFFmpeg(instanceId = 'default') {
    if (ffmpegInstances.has(instanceId)) {
        const instance = ffmpegInstances.get(instanceId);
        if (instance.loaded) {
            return instance.ffmpeg;
        }
    }
    
    const ffmpeg = await loadFFmpegCore();
    ffmpegInstances.set(instanceId, { ffmpeg, loaded: true });
    return ffmpeg;
}

export async function getFFmpegFromPool() {
    if (ffmpegPool.length > 0) {
        return ffmpegPool.pop();
    }
    return await loadFFmpegCore();
}

export function returnFFmpegToPool(ffmpeg) {
    if (ffmpegPool.length < MAX_POOL_SIZE) {
        ffmpegPool.push(ffmpeg);
    } else {
        ffmpeg.terminate().catch(() => {});
    }
}

export function createFFmpegInstance() {
    instanceCounter++;
    const instanceId = `instance_${instanceCounter}`;
    return instanceId;
}

export async function cleanupFFmpeg(instanceId) {
    if (ffmpegInstances.has(instanceId)) {
        const instance = ffmpegInstances.get(instanceId);
        returnFFmpegToPool(instance.ffmpeg);
        ffmpegInstances.delete(instanceId);
    }
}

async function toBlobURL(url, mimeType) {
    const response = await fetch(url);
    const buffer = await response.arrayBuffer();
    const blob = new Blob([buffer], { type: mimeType });
    return URL.createObjectURL(blob);
}

export async function compressVideo(blob, fileName, mode = 'normal', instanceId = 'default') {
    const ffmpeg = await getFFmpeg(instanceId);
    
    const inputExt = fileName.split('.').pop();
    const inputName = `input_${instanceId}_${Date.now()}.${inputExt}`;
    const outputName = `output_${instanceId}_${Date.now()}.mp4`;
    
    await ffmpeg.writeFile(inputName, await fetchFile(blob));
    
    // 根据压缩档位选择参数
    const isExtreme = mode === 'extreme';
    
    // 预设：ultrafast 比 fast 快 2-3 倍
    const preset = isExtreme ? 'veryfast' : 'ultrafast';
    
    // CRF：极限模式用23（稍高质量），普通模式用28（更快更小）
    const crf = isExtreme ? '23' : '28';
    
    // 音频码率：PPT视频通常不需要高质量音频
    const audioBitrate = isExtreme ? '96k' : '64k';
    
    // 分辨率：极限模式可以进一步降低到480p
    const scale = isExtreme ? 'scale=-2:480' : 'scale=-2:720';
    
    const args = [
        '-i', inputName,
        '-vf', scale,
        '-c:v', 'libx264',
        '-preset', preset,
        '-tune', 'fastdecode',
        '-crf', crf,
        '-c:a', 'aac',
        '-b:a', audioBitrate,
        '-movflags', '+faststart',
        '-y',
        outputName
    ];
    
    await ffmpeg.exec(args);
    
    const data = await ffmpeg.readFile(outputName);
    const compressedBlob = new Blob([data.buffer], { type: 'video/mp4' });
    
    try {
        await ffmpeg.deleteFile(inputName);
    } catch (e) {}
    try {
        await ffmpeg.deleteFile(outputName);
    } catch (e) {}
    
    return { blob: compressedBlob, extension: 'mp4' };
}

export function needsVideoCompression(file, mode) {
    const { originalSize } = file;
    
    // 普通模式：只处理大于3MB的视频
    const minSize = mode === 'extreme' ? 500 * 1024 : 3 * 1024 * 1024;
    
    if (originalSize < minSize) {
        return { 
            needs: false, 
            reason: `视频较小（${formatBytes(originalSize)}），跳过` 
        };
    }
    
    // 关键：提前检查视频分辨率
    // 如果视频已经是720p或更低，普通模式下直接跳过（ffmpeg重编码720p视频通常会变大）
    if (mode === 'normal' && file.videoHeight && file.videoHeight <= 720) {
        return {
            needs: false,
            reason: `分辨率已是${file.videoHeight}p，跳过`
        };
    }
    
    // 极限模式下，480p及以下且文件不大的也跳过
    if (mode === 'extreme' && file.videoHeight && file.videoHeight <= 480 && originalSize < 2 * 1024 * 1024) {
        return {
            needs: false,
            reason: `分辨率已是${file.videoHeight}p，跳过`
        };
    }
    
    return { needs: true, reason: '' };
}

export function getVideoCompressionAdvice(file, mode) {
    const { originalSize, extension } = file;
    const minSize = mode === 'extreme' ? 500 * 1024 : 3 * 1024 * 1024;
    
    if (extension === 'gif') {
        return 'GIF转MP4';
    }
    
    if (extension === 'mov') {
        return 'MOV转MP4';
    }
    
    if (originalSize < minSize) {
        return `视频较小，跳过`;
    }
    
    return mode === 'extreme' ? '视频压缩至480p' : '视频压缩至720p';
}

export function checkSharedArrayBufferSupport() {
    return typeof SharedArrayBuffer !== 'undefined';
}
