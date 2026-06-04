import { formatBytes } from './utils.js';

const MAX_LONG_EDGE = 1600;
const JPEG_QUALITY = 0.85;
const MIN_COMPRESS_SIZE_NORMAL = 100 * 1024;
const MIN_COMPRESS_SIZE_EXTREME = 10 * 1024;

const canvasPool = [];
const MAX_CANVAS_POOL_SIZE = 3;

function getCanvas(width, height) {
    let canvas = canvasPool.pop();
    if (!canvas) {
        canvas = document.createElement('canvas');
    }
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

function releaseCanvas(canvas) {
    if (canvasPool.length < MAX_CANVAS_POOL_SIZE) {
        canvasPool.push(canvas);
    }
}

export async function compressImage(blob, fileName) {
    const img = await createImageBitmap(blob);
    let width = img.width;
    let height = img.height;
    
    try {
        const maxLongEdge = MAX_LONG_EDGE;
        if (Math.max(width, height) > maxLongEdge) {
            if (width >= height) {
                height = Math.round(height * maxLongEdge / width);
                width = maxLongEdge;
            } else {
                width = Math.round(width * maxLongEdge / height);
                height = maxLongEdge;
            }
        }
        
        const canvas = getCanvas(width, height);
        try {
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            
            let outputBlob, outputType;
            const extension = fileName.split('.').pop().toLowerCase();
            
            if (extension === 'png') {
                const hasAlpha = await checkTransparency(blob);
                if (!hasAlpha) {
                    outputBlob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);
                    outputType = 'jpeg';
                } else {
                    outputBlob = await canvasToBlob(canvas, 'image/png');
                    outputType = 'png';
                }
            } else if (extension === 'jpg' || extension === 'jpeg') {
                outputBlob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);
                outputType = 'jpeg';
            } else if (extension === 'bmp' || extension === 'tiff' || extension === 'tif') {
                outputBlob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);
                outputType = 'jpeg';
            } else {
                outputBlob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);
                outputType = 'jpeg';
            }
            
            return { blob: outputBlob, extension: outputType };
        } finally {
            releaseCanvas(canvas);
        }
    } finally {
        img.close();
    }
}

function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => {
        canvas.toBlob((blob) => {
            resolve(blob);
        }, type, quality);
    });
}

async function checkTransparency(blob) {
    try {
        if (blob.type === 'image/png') {
            const img = await createImageBitmap(blob);
            try {
                const canvas = document.createElement('canvas');
                const sampleSize = 100;
                canvas.width = sampleSize;
                canvas.height = sampleSize;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
                
                const imageData = ctx.getImageData(0, 0, sampleSize, sampleSize);
                const data = imageData.data;
                
                for (let i = 3; i < data.length; i += 4 * 10) {
                    if (data[i] < 255) {
                        return true;
                    }
                }
                return false;
            } finally {
                img.close();
            }
        }
        return false;
    } catch (e) {
        return false;
    }
}

// 提前获取图片信息，用于智能判断
export async function getImageInfo(blob, fileName) {
    try {
        const img = await createImageBitmap(blob);
        try {
            return {
                width: img.width,
                height: img.height,
                longEdge: Math.max(img.width, img.height)
            };
        } finally {
            img.close();
        }
    } catch (e) {
        return { width: 0, height: 0, longEdge: 0 };
    }
}

const SkipReason = {
    SVG: 'svg',
    TOO_SMALL: 'too_small',
    LOW_RESOLUTION: 'low_resolution'
};

export function needsCompression(file, mode) {
    const { extension, originalSize } = file;
    
    // SVG是矢量图，不需要压缩
    if (extension === 'svg') {
        return { 
            needs: false, 
            reason: 'SVG矢量图，跳过',
            skipReason: SkipReason.SVG
        };
    }
    
    const minSize = mode === 'extreme' ? MIN_COMPRESS_SIZE_EXTREME : MIN_COMPRESS_SIZE_NORMAL;
    
    // 文件太小，压缩收益不大
    if (originalSize < minSize) {
        return { 
            needs: false, 
            reason: `文件太小（${formatBytes(originalSize)}），跳过`,
            skipReason: SkipReason.TOO_SMALL
        };
    }
    
    // 检查图片分辨率
    if (file.width && file.height) {
        const longEdge = Math.max(file.width, file.height);
        if (longEdge < 800 && originalSize < 200 * 1024) {
            return {
                needs: false,
                reason: `分辨率低(${longEdge}px)，跳过`,
                skipReason: SkipReason.LOW_RESOLUTION,
                longEdge
            };
        }
        return { 
            needs: true, 
            reason: '',
            width: file.width,
            height: file.height
        };
    }
    
    return { needs: true, reason: '' };
}

export function getCompressionAdvice(file, mode) {
    const result = needsCompression(file, mode);
    
    if (!result.needs) {
        switch (result.skipReason) {
            case SkipReason.SVG:
                return 'SVG矢量图，跳过';
            case SkipReason.TOO_SMALL:
                return '文件太小，跳过';
            case SkipReason.LOW_RESOLUTION:
                return `分辨率低(${result.longEdge}px)，跳过`;
            default:
                return '跳过';
        }
    }
    
    if (result.width && result.height) {
        return `${result.width}x${result.height}`;
    }
    
    const { extension } = file;
    if (extension === 'png') {
        return 'PNG转JPEG';
    } else if (extension === 'jpg' || extension === 'jpeg') {
        return 'JPEG优化';
    } else {
        return '压缩并转JPEG';
    }
}
