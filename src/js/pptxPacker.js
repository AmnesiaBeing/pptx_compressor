import JSZip from 'jszip';

export async function replaceMediaInZip(zip, mediaFiles) {
    for (const file of mediaFiles) {
        if (file.compressedBlob && file.status === 'success') {
            // 关键：保持原文件名不变！
            // PPTX的XML文件中引用的是原始文件名，如果改了文件名，PPT会找不到资源
            // 所以即使PNG转成了JPEG，也要用原文件名保存
            zip.file(file.path, file.compressedBlob);
        }
    }
    return zip;
}

export async function generatePptx(zip, fileName) {
    const originalName = fileName.replace(/\.pptx$/i, '');
    const outputName = `${originalName}_compressed.pptx`;
    
    const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
    });
    
    return { blob, fileName: outputName };
}

export function downloadFile(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
