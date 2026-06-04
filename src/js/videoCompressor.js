import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import { formatBytes } from './utils.js';

const ffmpegInstances = new Map();
const ffmpegPool = [];
const MAX_POOL_SIZE = 4;
let instanceCounter = 0;
let ffmpegLoadPromise = null;

export async function loadFFmpegCore() {
  if (ffmpegLoadPromise) return ffmpegLoadPromise;

  ffmpegLoadPromise = (async () => {
    const ffmpeg = new FFmpeg();

    console.log('正在加载 FFmpeg...');
    await ffmpeg.load();
    console.log('FFmpeg 加载完成！');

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
  if (!ffmpeg) return;
  if (ffmpegPool.length < MAX_POOL_SIZE) {
    ffmpegPool.push(ffmpeg);
  } else {
    const result = ffmpeg.terminate();
    if (result && result.catch) result.catch(() => {});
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

export async function compressVideo(blob, fileName, mode = 'normal', instanceId = 'default') {
  const ffmpeg = await getFFmpeg(instanceId);

  const inputExt = fileName.split('.').pop();
  const inputName = `input_${Date.now()}.${inputExt}`;
  const outputName = `output_${Date.now()}.mp4`;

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

  console.log('正在执行 FFmpeg 命令:', args.join(' '));
  await ffmpeg.exec(args);

  const data = await ffmpeg.readFile(outputName);
        const compressedBlob = new Blob([data.buffer], { type: 'video/mp4' });
        
        // 清理临时文件，使用try/catch避免错误中断流程
        try {
            await ffmpeg.deleteFile(inputName).catch(() => {});
            await ffmpeg.deleteFile(outputName).catch(() => {});
        } catch (e) {
            // 静默处理，不影响结果
        }
        
        return { blob: compressedBlob, extension: 'mp4' };
}

const VideoSkipReason = {
  TOO_SMALL: 'too_small',
  LOW_RESOLUTION: 'low_resolution'
};

export function needsVideoCompression(file, mode) {
  const { originalSize } = file;
  const minSize = mode === 'extreme' ? 500 * 1024 : 3 * 1024 * 1024;

  if (originalSize < minSize) {
    return {
      needs: false,
      reason: `视频较小（${formatBytes(originalSize)}），跳过`,
      skipReason: VideoSkipReason.TOO_SMALL
    };
  }

  if (mode === 'normal' && file.videoHeight && file.videoHeight <= 720) {
    return {
      needs: false,
      reason: `分辨率已是${file.videoHeight}p，跳过`,
      skipReason: VideoSkipReason.LOW_RESOLUTION,
      videoHeight: file.videoHeight
    };
  }

  if (mode === 'extreme' && file.videoHeight && file.videoHeight <= 480 && originalSize < 2 * 1024 * 1024) {
    return {
      needs: false,
      reason: `分辨率已是${file.videoHeight}p，跳过`,
      skipReason: VideoSkipReason.LOW_RESOLUTION,
      videoHeight: file.videoHeight
    };
  }

  return { needs: true, reason: '' };
}

export function getVideoCompressionAdvice(file, mode) {
  const { extension } = file;

  if (extension === 'gif') {
    return 'GIF转MP4';
  }

  if (extension === 'mov') {
    return 'MOV转MP4';
  }

  const result = needsVideoCompression(file, mode);

  if (!result.needs) {
    switch (result.skipReason) {
      case VideoSkipReason.TOO_SMALL:
        return '视频较小，跳过';
      case VideoSkipReason.LOW_RESOLUTION:
        return `分辨率已是${result.videoHeight}p，跳过`;
      default:
        return '跳过';
    }
  }

  return mode === 'extreme' ? '视频压缩至480p' : '视频压缩至720p';
}

export function checkSharedArrayBufferSupport() {
  return typeof SharedArrayBuffer !== 'undefined';
}
