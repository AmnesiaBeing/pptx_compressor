const MAX_LONG_EDGE = 1600;
const JPEG_QUALITY = 0.85;
const MIN_COMPRESS_SIZE_NORMAL = 100 * 1024; // 普通模式：100KB以下不压缩
const MIN_COMPRESS_SIZE_EXTREME = 10 * 1024;  // 极限模式：10KB以下不压缩

export async function compressImage(blob, fileName) {
    const img = await createImageBitmap(blob);
    let width = img.width;
    let height = img.height;
    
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
    
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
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
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
            
            for (let i = 3; i < data.length; i += 4) {
                if (data[i] < 255) {
                    return true;
                }
            }
            return false;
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
        return {
            width: img.width,
            height: img.height,
            longEdge: Math.max(img.width, img.height)
        };
    } catch (e) {
        return { width: 0, height: 0, longEdge: 0 };
    }
}

export function needsCompression(file, mode) {
    const { extension, originalSize } = file;
    
    // SVG是矢量图，不需要压缩
    if (extension === 'svg') {
        return { 
            needs: false, 
            reason: 'SVG矢量图，跳过' 
        };
    }
    
    const minSize = mode === 'extreme' ? MIN_COMPRESS_SIZE_EXTREME : MIN_COMPRESS_SIZE_NORMAL;
    
    // 文件太小，压缩收益不大
    if (originalSize < minSize) {
        return { 
            needs: false, 
            reason: `文件太小（${formatBytes(originalSize)}），跳过` 
        };
    }
    
    // 关键：提前检查图片分辨率
    // 如果图片已经很小（长边<800），且文件大小也不大，跳过
    if (file.width && file.height) {
        const longEdge = Math.max(file.width, file.height);
        if (longEdge < 800 && originalSize < 200 * 1024) {
            return {
                needs: false,
                reason: `分辨率低(${longEdge}px)，跳过`
            };
        }
    }
    
    return { needs: true, reason: '' };
}

export function getCompressionAdvice(file, mode) {
    const { extension, originalSize } = file;
    const minSize = mode === 'extreme' ? MIN_COMPRESS_SIZE_EXTREME : MIN_COMPRESS_SIZE_NORMAL;
    
    if (extension === 'svg') {
        return 'SVG矢量图，跳过';
    } else if (originalSize < minSize) {
        return `文件太小，跳过`;
    } else if (file.width && file.height) {
        const longEdge = Math.max(file.width, file.height);
        if (longEdge < 800 && originalSize < 200 * 1024) {
            return `分辨率低(${longEdge}px)，跳过`;
        }
        return `${file.width}x${file.height}`;
    } else if (extension === 'png') {
        return 'PNG转JPEG';
    } else if (extension === 'jpg' || extension === 'jpeg') {
        return 'JPEG优化';
    } else {
        return '压缩并转JPEG';
    }
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    if (bytes === null || bytes === undefined) return '-';
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
