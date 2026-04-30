import JSZip from 'jszip';

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'tif', 'webp', 'svg'];
const VIDEO_EXTENSIONS = ['mp4', 'mov', 'avi', 'mkv', 'wmv', 'flv', 'webm', 'm4v'];
const GIF_EXTENSION = ['gif'];

export async function parsePptx(file) {
    const zip = await JSZip.loadAsync(file);
    const mediaFiles = [];
    
    zip.forEach((relativePath, zipEntry) => {
        if (relativePath.startsWith('ppt/media/')) {
            const fileName = relativePath.split('/').pop();
            const extension = fileName.split('.').pop().toLowerCase();
            
            let type = null;
            if (IMAGE_EXTENSIONS.includes(extension)) {
                type = 'image';
            } else if (VIDEO_EXTENSIONS.includes(extension)) {
                type = 'video';
            } else if (GIF_EXTENSION.includes(extension)) {
                type = 'gif';
            }
            
            if (type) {
                mediaFiles.push({
                    path: relativePath,
                    fileName: fileName,
                    extension: extension,
                    type: type,
                    originalSize: zipEntry._data.uncompressedSize || 0,
                    blob: null,
                    compressedBlob: null,
                    compressedSize: null,
                    status: 'pending'
                });
            }
        }
    });
    
    return { zip, mediaFiles };
}

export async function extractMediaBlobs(zip, mediaFiles) {
    const promises = mediaFiles.map(async (file) => {
        const zipEntry = zip.file(file.path);
        if (zipEntry) {
            file.blob = await zipEntry.async('blob');
            if (file.originalSize === 0) {
                file.originalSize = file.blob.size;
            }
        }
    });
    await Promise.all(promises);
    return mediaFiles;
}
