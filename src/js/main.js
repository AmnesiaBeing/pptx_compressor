import { parsePptx, extractMediaBlobs } from './pptxParser.js';
import { compressImage, needsCompression, getCompressionAdvice, getImageInfo } from './imageCompressor.js';
import { compressVideo, needsVideoCompression, getVideoCompressionAdvice, checkSharedArrayBufferSupport, createFFmpegInstance, cleanupFFmpeg, loadFFmpegCore } from './videoCompressor.js';
import { replaceMediaInZip, generatePptx, downloadFile } from './pptxPacker.js';
import { formatBytes, getFileTypeLabel, escapeHtml } from './utils.js';
import { detectHardware, formatHardwareInfo } from './hardware.js';

const VIDEO_EXTENSIONS = ['mp4', 'mov', 'avi', 'mkv', 'wmv', 'webm', 'gif'];
const MAX_PPTX_SIZE = 500 * 1024 * 1024; // 500MB
const MAX_VIDEO_SIZE = 200 * 1024 * 1024; // 200MB

class PPTXCompressor {
    constructor() {
        this.zip = null;
        this.mediaFiles = [];
        this.originalFileName = '';
        this.outputBlob = null;
        this.outputFileName = '';
        this.compressionMode = 'normal';
        this.hardwareInfo = detectHardware();
        this.inputMode = null;
        this.isTauri = false;
        this.ffmpegLoaded = false;
        this.processedCount = 0;
        this.totalFiles = 0;
        
        this.initElements();
        this.bindEvents();
        this.initVersion();
        this.initTauriSupport();
        this.initCompressionMode();
        this.preloadFFmpeg();
    }
    
    initElements() {
        this.dropZone = document.getElementById('dropZone');
        this.fileInput = document.getElementById('fileInput');
        this.selectBtn = document.getElementById('selectBtn');
        this.fileSelectSection = document.getElementById('fileSelectSection');
        this.compressionSection = document.getElementById('compressionSection');
        this.resultSection = document.getElementById('resultSection');
        this.fileInfo = document.getElementById('fileInfo');
        this.summaryInfo = document.getElementById('summaryInfo');
        this.mediaTableBody = document.getElementById('mediaTableBody');
        this.compressBtn = document.getElementById('compressBtn');
        this.progressContainer = document.getElementById('progressContainer');
        this.progressFill = document.getElementById('progressFill');
        this.progressText = document.getElementById('progressText');
        this.resultSummary = document.getElementById('resultSummary');
        this.downloadBtn = document.getElementById('downloadBtn');
        this.resetBtn = document.getElementById('resetBtn');
        this.versionBadge = document.getElementById('versionBadge');
        
        this.modeRadios = document.querySelectorAll('input[name="compressionMode"]');
        this.estimateInfo = document.getElementById('estimateInfo');
        this.savingsFill = document.getElementById('savingsFill');
        this.savingsText = document.getElementById('savingsText');
    }
    
    initVersion() {
        try {
            if (typeof __APP_VERSION__ !== 'undefined') {
                this.versionBadge.textContent = `v${__APP_VERSION__}`;
            } else {
                this.versionBadge.textContent = 'v1.0.0';
            }
        } catch (e) {
            this.versionBadge.textContent = 'v1.0.0';
        }
    }
    
    async initTauriSupport() {
        this.isTauri = false;
    }

    async preloadFFmpeg() {
        try {
            console.log('正在预加载 FFmpeg...');
            await loadFFmpegCore();
            this.ffmpegLoaded = true;
            console.log('FFmpeg 预加载完成！');
        } catch (error) {
            console.warn('FFmpeg 预加载失败，将在需要时加载:', error);
        }
    }

    initCompressionMode() {
        try {
            const saved = localStorage.getItem('compressionMode');
            if (saved) {
                this.compressionMode = saved;
                const radio = document.querySelector(`input[name="compressionMode"][value="${saved}"]`);
                if (radio) radio.checked = true;
            }
        } catch (e) {
            // localStorage 不可用时忽略
        }
    }

    showToast(message, type = '') {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.textContent = message;
        container.appendChild(el);
        setTimeout(() => el.remove(), 3000);
    }
    
    bindEvents() {
        this.selectBtn.addEventListener('click', () => this.fileInput.click());
        this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
        
        this.dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.dropZone.classList.add('dragging');
        });
        
        this.dropZone.addEventListener('dragleave', () => {
            this.dropZone.classList.remove('dragging');
        });
        
        this.dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            this.dropZone.classList.remove('dragging');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleFile(files[0]);
            }
        });
        
        this.modeRadios.forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.compressionMode = e.target.value;
                try { localStorage.setItem('compressionMode', this.compressionMode); } catch (e) {}
                this.filterAndSortFiles();
                this.renderMediaList();
                this.updateEstimate();
            });
        });
        
        this.compressBtn.addEventListener('click', () => this.startCompression());
        this.downloadBtn.addEventListener('click', () => this.downloadResult());
        this.resetBtn.addEventListener('click', () => this.reset());
    }
    
    handleFileSelect(e) {
        const file = e.target.files[0];
        if (file) {
            this.handleFile(file);
        }
    }
    
    handleFile(file) {
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (ext === 'pptx') {
            if (file.size > MAX_PPTX_SIZE) {
                this.showToast(`PPTX 文件过大，最大支持 ${formatBytes(MAX_PPTX_SIZE)}`, 'toast-error');
                return;
            }
            this.processPptx(file);
        } else if (VIDEO_EXTENSIONS.includes(ext)) {
            if (file.size > MAX_VIDEO_SIZE) {
                this.showToast(`视频文件过大，最大支持 ${formatBytes(MAX_VIDEO_SIZE)}`, 'toast-error');
                return;
            }
            this.processVideoFile(file);
        } else {
            this.showToast('请选择 PPTX 或视频文件（MP4/MOV/AVI/MKV/WMV/WebM/GIF）', 'toast-error');
        }
    }
    
    async processPptx(file) {
        this.inputMode = 'pptx';
        this.originalFileName = file.name;
        this.showLoading('正在解析 PPTX 文件...');
        
        try {
            const { zip, mediaFiles } = await parsePptx(file);
            this.zip = zip;
            this.mediaFiles = mediaFiles;
            
            if (mediaFiles.length === 0) {
                this.showToast('该 PPTX 文件中没有找到可压缩的媒体文件', 'toast-warn');
                this.reset();
                return;
            }
            
            await extractMediaBlobs(zip, mediaFiles);
            
            this.showLoading('正在分析媒体文件...');
            await this.preloadMediaInfo();
            
            this.filterAndSortFiles();
            this.renderFileInfo();
            this.renderMediaList();
            this.updateEstimate();
            
            this.fileSelectSection.classList.add('hidden');
            this.compressionSection.classList.remove('hidden');
        } catch (error) {
            console.error('解析失败:', error);
            this.showToast('解析 PPTX 文件失败：' + error.message, 'toast-error');
            this.reset();
        }
    }
    
    async processVideoFile(file) {
        const ext = file.name.split('.').pop().toLowerCase();
        
        this.inputMode = 'video';
        this.originalFileName = file.name;
        
        const type = ext === 'gif' ? 'gif' : 'video';
        this.mediaFiles = [{
            path: file.name,
            fileName: file.name,
            extension: ext,
            type: type,
            originalSize: file.size,
            blob: file,
            compressedBlob: null,
            compressedSize: null,
            status: 'pending',
            width: 0,
            height: 0,
            videoWidth: 0,
            videoHeight: 0,
            duration: 0
        }];
        
        this.showLoading('正在分析视频文件...');
        await this.preloadMediaInfo();
        
        this.filterAndSortFiles();
        this.renderFileInfo();
        this.renderMediaList();
        this.updateEstimate();
        
        this.fileSelectSection.classList.add('hidden');
        this.compressionSection.classList.remove('hidden');
    }
    
    async preloadMediaInfo() {
        const imageFiles = this.mediaFiles.filter(f => f.type === 'image');
        const videoFiles = this.mediaFiles.filter(f => f.type === 'video');
        const gifFiles = this.mediaFiles.filter(f => f.type === 'gif');
        
        const imageInfoPromises = imageFiles.map(async (file) => {
            const info = await getImageInfo(file.blob, file.fileName);
            file.width = info.width;
            file.height = info.height;
            file.longEdge = info.longEdge;
        });
        
        const videoInfoPromises = videoFiles.map(async (file) => {
            const info = await this.getVideoInfo(file.blob);
            file.videoWidth = info.width;
            file.videoHeight = info.height;
            file.duration = info.duration;
        });
        
        const gifInfoPromises = gifFiles.map(async (file) => {
            const info = await this.getVideoInfo(file.blob);
            file.videoWidth = info.width;
            file.videoHeight = info.height;
            file.duration = info.duration;
        });
        
        await Promise.all([...imageInfoPromises, ...videoInfoPromises, ...gifInfoPromises]);
    }
    
    async getVideoInfo(blob) {
        return new Promise((resolve) => {
            const video = document.createElement('video');
            video.preload = 'metadata';
            
            video.onloadedmetadata = () => {
                window.URL.revokeObjectURL(video.src);
                resolve({
                    width: video.videoWidth,
                    height: video.videoHeight,
                    duration: video.duration
                });
            };
            
            video.onerror = () => {
                resolve({ width: 0, height: 0, duration: 0 });
            };
            
            video.src = URL.createObjectURL(blob);
        });
    }
    
    renderFileInfo() {
        const totalSize = this.mediaFiles.reduce((sum, f) => sum + f.originalSize, 0);
        
        if (this.inputMode === 'video') {
            const file = this.mediaFiles[0];
            let infoText = '';
            if (file.videoHeight) {
                infoText = `分辨率：${file.videoWidth}x${file.videoHeight} | 时长：${file.duration ? file.duration.toFixed(1) + 's' : '-'}`;
            }
            
            this.fileInfo.innerHTML = `
                <h3>${escapeHtml(this.originalFileName)}</h3>
                <p>文件大小：<strong>${formatBytes(totalSize)}</strong></p>
                ${infoText ? `<p>${infoText}</p>` : ''}
            `;
        } else {
            const imageCount = this.mediaFiles.filter(f => f.type === 'image').length;
            const videoCount = this.mediaFiles.filter(f => f.type === 'video').length;
            const gifCount = this.mediaFiles.filter(f => f.type === 'gif').length;
            
            let typeText = `${imageCount} 张图片，${videoCount} 个视频`;
            if (gifCount > 0) {
                typeText += `，${gifCount} 个GIF`;
            }
            
            this.fileInfo.innerHTML = `
                <h3>${this.originalFileName}</h3>
                <p>找到 <strong>${this.mediaFiles.length}</strong> 个媒体文件（${typeText}）</p>
                <p>媒体文件总大小：<strong>${formatBytes(totalSize)}</strong></p>
            `;
        }
        
        const hardwareEl = document.getElementById('hardwareInfo');
        if (hardwareEl) {
            hardwareEl.textContent = formatHardwareInfo(this.hardwareInfo);
        }
    }
    
    filterAndSortFiles() {
        for (const file of this.mediaFiles) {
            if (file.type === 'image') {
                const check = needsCompression(file, this.compressionMode);
                file.needsCompression = check.needs;
                file.skipReason = check.reason;
            } else if (file.type === 'video' || file.type === 'gif') {
                const check = needsVideoCompression(file, this.compressionMode);
                file.needsCompression = check.needs;
                file.skipReason = check.reason;
            }
        }
        
        this.mediaFiles.sort((a, b) => b.originalSize - a.originalSize);
    }
    
    renderMediaList() {
        const needCompressCount = this.mediaFiles.filter(f => f.needsCompression).length;
        const skipCount = this.mediaFiles.length - needCompressCount;
        
        this.summaryInfo.innerHTML = `
            <p>需要压缩：<strong>${needCompressCount}</strong> 个 | 跳过：<strong>${skipCount}</strong> 个</p>
        `;
        
        this.mediaTableBody.innerHTML = '';
        
        for (const file of this.mediaFiles) {
            let infoColumn = '';
            if (file.type === 'image' && file.width && file.height) {
                infoColumn = `${file.width}x${file.height}`;
            } else if ((file.type === 'video' || file.type === 'gif') && file.videoHeight) {
                infoColumn = `${file.videoHeight}p (${file.duration ? file.duration.toFixed(0) + 's' : '-'})`;
            } else {
                infoColumn = '-';
            }
            
            const advice = file.type === 'image' ? 
                getCompressionAdvice(file, this.compressionMode) : 
                getVideoCompressionAdvice(file, this.compressionMode);
            
            const row = document.createElement('tr');
            if (!file.needsCompression) {
                row.classList.add('skipped-row');
            }
            
            row.innerHTML = `
                <td>${escapeHtml(file.fileName)}</td>
                <td>${getFileTypeLabel(file.extension)}</td>
                <td>${formatBytes(file.originalSize)}</td>
                <td>${infoColumn}</td>
                <td>${file.needsCompression ? '待处理' : file.skipReason}</td>
                <td class="compressed-size" data-filename="${escapeHtml(file.fileName)}">-</td>
            `;
            this.mediaTableBody.appendChild(row);
        }
    }

    updateEstimate() {
        if (!this.estimateInfo) return;
        const files = this.mediaFiles.filter(f => f.needsCompression);
        if (files.length === 0) {
            this.estimateInfo.innerHTML = '👌 所有文件无需压缩，直接输出';
            return;
        }

        const totalSize = files.reduce((s, f) => s + f.originalSize, 0);
        const imageCount = files.filter(f => f.type === 'image').length;
        const videoCount = files.filter(f => f.type === 'video' || f.type === 'gif').length;

        const ratioMin = this.compressionMode === 'extreme' ? 50 : 30;
        const ratioMax = this.compressionMode === 'extreme' ? 80 : 60;
        const estMinSize = totalSize * (1 - ratioMax / 100);
        const estMaxSize = totalSize * (1 - ratioMin / 100);

        let timeText = '';
        if (videoCount > 0 && imageCount > 0) {
            timeText = `预计耗时约 ${Math.ceil(imageCount * 0.5 + videoCount * 20)} 秒`;
        } else if (videoCount > 0) {
            timeText = `预计耗时约 ${Math.ceil(videoCount * 20)} 秒`;
        } else {
            timeText = `预计耗时约 ${Math.ceil(imageCount * 0.5)} 秒`;
        }

        this.estimateInfo.innerHTML = `
            将压缩 <strong>${files.length}</strong> 个文件（${formatBytes(totalSize)}） |
            预计可节省 <strong>${ratioMin}%-${ratioMax}%</strong> 空间 |
            ${timeText}
        `;
    }
    
    async startCompression() {
        this.compressBtn.disabled = true;
        this.progressContainer.classList.remove('hidden');
        
        this.modeRadios.forEach(radio => {
            radio.disabled = true;
            radio.parentElement.style.opacity = '0.5';
            radio.parentElement.style.pointerEvents = 'auto';
        });
        
        const filesToCompress = this.mediaFiles.filter(f => f.needsCompression);
        this.totalFiles = filesToCompress.length;
        this.processedCount = 0;
        
        if (this.totalFiles === 0) {
            if (this.inputMode === 'video') {
                this.progressText.textContent = '该文件不需要压缩，直接输出';
                this.mediaFiles[0].compressedBlob = this.mediaFiles[0].blob;
                this.mediaFiles[0].compressedSize = this.mediaFiles[0].originalSize;
                this.mediaFiles[0].status = 'skipped';
                this.outputBlob = this.mediaFiles[0].blob;
                const baseName = this.originalFileName.replace(/\.[^.]+$/, '');
                this.outputFileName = `${baseName}_compressed.${this.mediaFiles[0].extension}`;
                setTimeout(() => this.showResult(), 1000);
            } else {
                this.progressText.textContent = '没有需要压缩的文件，直接打包';
                setTimeout(() => this.packageAndShowResult(), 1000);
            }
            return;
        }
        
        const hasVideo = filesToCompress.some(f => f.type === 'video' || f.type === 'gif');
        if (hasVideo && !checkSharedArrayBufferSupport()) {
            if (!confirm('视频压缩需要浏览器支持 SharedArrayBuffer。\n\n当前环境可能不支持，建议通过本地HTTP服务器访问此工具。\n\n是否继续尝试压缩？')) {
                this.compressBtn.disabled = false;
                this.modeRadios.forEach(radio => {
                    radio.disabled = false;
                    radio.parentElement.style.opacity = '1';
                    radio.parentElement.style.pointerEvents = 'auto';
                });
                return;
            }
        }
        
        const imageFiles = filesToCompress.filter(f => f.type === 'image');
        const videoFiles = filesToCompress.filter(f => f.type === 'video' || f.type === 'gif');
        
        if (imageFiles.length > 0) {
            await this.compressImagesConcurrently(imageFiles);
        }
        
        if (videoFiles.length > 0) {
            await this.compressVideosConcurrently(videoFiles);
        }
        
        if (this.inputMode === 'video') {
            this.outputBlob = this.mediaFiles[0].compressedBlob || this.mediaFiles[0].blob;
            const baseName = this.originalFileName.replace(/\.[^.]+$/, '');
            this.outputFileName = `${baseName}_compressed.mp4`;
            this.showResult();
        } else {
            await this.packageAndShowResult();
        }
    }
    
    async compressImagesConcurrently(imageFiles) {
        const queue = [...imageFiles];
        const running = new Set();
        
        const processNext = async () => {
            while (queue.length > 0) {
                const file = queue.shift();
                // 设置处理中状态
                file.status = 'processing';
                this.updateCompressedSize(file);
                
                const promise = this.compressSingleImage(file)
                    .finally(() => {
                        running.delete(promise);
                        this.processedCount++;
                        this.updateProgress();
                        this.updateCompressedSize(file);
                    });
                
                running.add(promise);
                
                if (running.size >= this.hardwareInfo.imageConcurrency) {
                    await Promise.race(running);
                }
            }
            
            await Promise.all(running);
        };
        
        await processNext();
    }
    
    async compressVideosConcurrently(videoFiles) {
        const maxConcurrency = this.hardwareInfo.videoConcurrency;
        const queue = [...videoFiles];
        const running = [];
        
        while (queue.length > 0 || running.length > 0) {
            while (queue.length > 0 && running.length < maxConcurrency) {
                const file = queue.shift();
                const instanceId = createFFmpegInstance();
                
                // 设置处理中状态
                file.status = 'processing';
                this.updateCompressedSize(file);
                
                const promise = this.compressSingleVideo(file, instanceId)
                    .finally(() => {
                        const index = running.indexOf(promise);
                        if (index > -1) running.splice(index, 1);
                        cleanupFFmpeg(instanceId);
                        this.processedCount++;
                        this.updateProgress();
                        this.updateCompressedSize(file);
                    });
                
                running.push(promise);
            }
            
            if (running.length > 0) {
                await Promise.race(running);
            }
        }
    }
    
    async compressSingleVideo(file, instanceId) {
        try {
            const result = await compressVideo(file.blob, file.fileName, this.compressionMode, instanceId);
            
            if (result.blob.size < file.originalSize) {
                file.compressedBlob = result.blob;
                file.compressedSize = result.blob.size;
                file.status = 'success';
                file.blob = null;
            } else {
                file.compressedBlob = file.blob;
                file.compressedSize = file.originalSize;
                file.status = 'skipped';
            }
        } catch (error) {
            console.error(`压缩失败 ${file.fileName}:`, error);
            file.status = 'error';
            file.error = error.message;
            file.compressedBlob = file.blob;
            file.compressedSize = file.originalSize;
        }
    }
    
    async compressSingleImage(file) {
        try {
            const result = await compressImage(file.blob, file.fileName);
            
            if (result.blob.size < file.originalSize) {
                file.compressedBlob = result.blob;
                file.compressedSize = result.blob.size;
                file.status = 'success';
                file.blob = null;
            } else {
                file.compressedBlob = file.blob;
                file.compressedSize = file.originalSize;
                file.status = 'skipped';
            }
        } catch (error) {
            console.error(`压缩失败 ${file.fileName}:`, error);
            file.status = 'error';
            file.error = error.message;
            file.compressedBlob = file.blob;
            file.compressedSize = file.originalSize;
        }
    }
    
    updateProgress(customText) {
        const processed = this.processedCount;
        const total = this.totalFiles;
        const percentage = total > 0 ? Math.round((processed / total) * 100) : 0;
        this.progressFill.style.width = `${percentage}%`;
        this.progressText.textContent = customText || `已处理 ${processed}/${total} 个文件 (${percentage}%)`;
    }
    
    updateCompressedSize(file) {
        const cell = this.mediaTableBody.querySelector(`[data-filename="${escapeHtml(file.fileName)}"]`);
        if (!cell) return;
        const row = cell.parentElement;
        const statusCell = row.children[4];
        
        if (file.status === 'processing') {
            cell.textContent = '处理中...';
            cell.className = 'compressed-size';
            if (statusCell) statusCell.textContent = '处理中...';
        } else if (file.status === 'error') {
            cell.textContent = '失败，使用原文件';
            cell.className = 'compressed-size error';
            if (statusCell) {
                statusCell.textContent = '压缩失败，使用原文件';
                statusCell.className = 'error';
            }
        } else if (file.status === 'skipped') {
            cell.textContent = formatBytes(file.compressedSize);
            cell.className = 'compressed-size';
            if (statusCell) statusCell.textContent = '压缩后未变小';
        } else if (file.status === 'success') {
            const saved = ((file.originalSize - file.compressedSize) / file.originalSize * 100).toFixed(1);
            cell.textContent = `${formatBytes(file.compressedSize)} (-${saved}%)`;
            cell.className = 'compressed-size success';
            if (statusCell) {
                statusCell.textContent = `已压缩 (-${saved}%)`;
                statusCell.className = 'success';
            }
        }
    }
    
    async packageAndShowResult() {
        this.updateProgress('正在打包 PPTX 文件...');
        
        try {
            const updatedZip = await replaceMediaInZip(this.zip, this.mediaFiles);
            const { blob, fileName } = await generatePptx(updatedZip, this.originalFileName);
            
            this.outputBlob = blob;
            this.outputFileName = fileName;
            this.actualCompressedSize = blob.size;
            
            this.showResult();
        } catch (error) {
            console.error('打包失败:', error);
            this.showToast('打包 PPTX 文件失败：' + error.message, 'toast-error');
            this.compressBtn.disabled = false;
        }
    }
    
    showResult() {
        const totalOriginal = this.mediaFiles.reduce((sum, f) => sum + f.originalSize, 0);
        const totalCompressed = this.actualCompressedSize || this.mediaFiles.reduce((sum, f) => sum + (f.compressedSize || f.originalSize), 0);
        const savedPct = totalOriginal > 0 ? 
            ((totalOriginal - totalCompressed) / totalOriginal * 100).toFixed(1) : 0;
        const savedNum = parseFloat(savedPct);
        
        const successCount = this.mediaFiles.filter(f => f.status === 'success').length;
        const skippedCount = this.mediaFiles.filter(f => f.status === 'skipped').length;
        const errorCount = this.mediaFiles.filter(f => f.status === 'error').length;

        const circumference = 326.73;
        if (this.savingsFill) {
            setTimeout(() => {
                this.savingsFill.style.strokeDashoffset = circumference - (savedNum / 100) * circumference;
            }, 100);
        }
        if (this.savingsText) {
            this.savingsText.textContent = `${savedPct}%`;
        }

        const resultDetailsText = document.getElementById('resultDetailsText');
        if (resultDetailsText) {
            if (this.inputMode === 'video') {
                resultDetailsText.innerHTML = `
                    <h3>压缩完成！</h3>
                    <p>压缩前：${formatBytes(totalOriginal)}</p>
                    <p>压缩后：${formatBytes(totalCompressed)}</p>
                    <p>节省：${formatBytes(totalOriginal - totalCompressed)} (${savedPct}%)</p>
                `;
            } else {
                resultDetailsText.innerHTML = `
                    <h3>压缩完成！</h3>
                    <p>成功：${successCount} 个 | 跳过：${skippedCount} 个 | 失败：${errorCount} 个</p>
                    <p>压缩前：${formatBytes(totalOriginal)}</p>
                    <p>压缩后：${formatBytes(totalCompressed)}</p>
                    <p>节省：${formatBytes(totalOriginal - totalCompressed)} (${savedPct}%)</p>
                `;
            }
        }
        
        this.renderResultDetails();
        
        this.compressionSection.classList.add('hidden');
        this.resultSection.classList.remove('hidden');
        
        setTimeout(() => {
            this.resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
    }
    
    renderResultDetails() {
        const resultSummaryInfo = document.getElementById('resultSummaryInfo');
        const resultMediaTableBody = document.getElementById('resultMediaTableBody');
        
        if (!resultSummaryInfo || !resultMediaTableBody) return;
        
        const successCount = this.mediaFiles.filter(f => f.status === 'success').length;
        const skippedCount = this.mediaFiles.filter(f => f.status === 'skipped').length;
        const errorCount = this.mediaFiles.filter(f => f.status === 'error').length;
        const skippedNoNeedCount = this.mediaFiles.filter(f => !f.needsCompression).length;
        
        resultSummaryInfo.innerHTML = `
            <p><strong>处理结果：</strong>成功压缩 ${successCount} 个 | 压缩后未变小 ${skippedCount} 个 | 处理失败 ${errorCount} 个 | 无需压缩 ${skippedNoNeedCount} 个</p>
        `;
        
        resultMediaTableBody.innerHTML = '';
        
        for (const file of this.mediaFiles) {
            const row = document.createElement('tr');
            
            let infoColumn = '';
            if (file.type === 'image' && file.width && file.height) {
                infoColumn = `${file.width}x${file.height}`;
            } else if ((file.type === 'video' || file.type === 'gif') && file.videoHeight) {
                infoColumn = `${file.videoHeight}p (${file.duration ? file.duration.toFixed(0) + 's' : '-'})`;
            } else {
                infoColumn = '-';
            }
            
            let resultText = '';
            let resultClass = '';
            if (!file.needsCompression) {
                resultText = `跳过（${file.skipReason}）`;
                resultClass = '';
            } else if (file.status === 'success') {
                const saved = ((file.originalSize - file.compressedSize) / file.originalSize * 100).toFixed(1);
                resultText = `已压缩 (-${saved}%)`;
                resultClass = 'success';
            } else if (file.status === 'skipped') {
                resultText = '压缩后未变小';
                resultClass = '';
            } else if (file.status === 'error') {
                resultText = `压缩失败，使用原文件`;
                resultClass = 'error';
            }
            
            const compressedSizeText = file.compressedSize !== null ? 
                formatBytes(file.compressedSize) : '-';
            
            row.innerHTML = `
                <td>${escapeHtml(file.fileName)}</td>
                <td>${getFileTypeLabel(file.extension)}</td>
                <td>${formatBytes(file.originalSize)}</td>
                <td>${infoColumn}</td>
                <td class="${resultClass}">${resultText}</td>
                <td>${compressedSizeText}</td>
            `;
            resultMediaTableBody.appendChild(row);
        }
    }
    
    async downloadResult() {
        if (this.outputBlob && this.outputFileName) {
            downloadFile(this.outputBlob, this.outputFileName);
        }
    }
    
    reset() {
        this.mediaFiles.forEach(file => {
            file.blob = null;
            file.compressedBlob = null;
        });
        
        this.zip = null;
        this.mediaFiles = [];
        this.originalFileName = '';
        this.outputBlob = null;
        this.outputFileName = '';
        this.actualCompressedSize = null;
        this.inputMode = null;
        this.processedCount = 0;
        this.totalFiles = 0;
        
        this.fileInput.value = '';
        this.compressBtn.disabled = false;
        this.progressContainer.classList.add('hidden');
        this.progressFill.style.width = '0%';
        
        this.modeRadios.forEach(radio => {
            radio.disabled = false;
            radio.parentElement.style.opacity = '1';
            radio.parentElement.style.pointerEvents = 'auto';
        });
        
        this.compressionSection.classList.add('hidden');
        this.resultSection.classList.add('hidden');
        this.fileSelectSection.classList.remove('hidden');
    }
    
    showLoading(text) {
        this.selectBtn.textContent = text;
        this.selectBtn.disabled = true;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new PPTXCompressor();
});
