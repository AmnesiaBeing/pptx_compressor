export function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    if (bytes === null || bytes === undefined) return '-';
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

export function getFileTypeLabel(extension) {
    const imageExts = ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'tif', 'webp', 'svg'];
    if (imageExts.includes(extension)) {
        return `图片 (${extension.toUpperCase()})`;
    }
    if (extension === 'gif') {
        return 'GIF动图';
    }
    return `视频 (${extension.toUpperCase()})`;
}

export function calculateCompressionStats(mediaFiles) {
    let totalOriginal = 0;
    let totalCompressed = 0;
    let successCount = 0;
    
    for (const file of mediaFiles) {
        totalOriginal += file.originalSize || 0;
        if (file.compressedSize !== null && file.compressedSize !== undefined) {
            totalCompressed += file.compressedSize;
            successCount++;
        }
    }
    
    const savedPercentage = totalOriginal > 0 ? 
        ((totalOriginal - totalCompressed) / totalOriginal * 100).toFixed(1) : 0;
    
    return {
        totalOriginal,
        totalCompressed,
        successCount,
        totalCount: mediaFiles.length,
        savedPercentage
    };
}
