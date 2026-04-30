import { describe, it, expect } from 'vitest';
import { formatBytes, getFileTypeLabel, escapeHtml, calculateCompressionStats } from '@/js/utils.js';

describe('formatBytes', () => {
    it('should format zero bytes', () => {
        expect(formatBytes(0)).toBe('0 B');
    });
    
    it('should format bytes correctly', () => {
        expect(formatBytes(500)).toBe('500 B');
    });
    
    it('should format KB correctly', () => {
        expect(formatBytes(1024)).toBe('1 KB');
        expect(formatBytes(1536)).toBe('1.5 KB');
    });
    
    it('should format MB correctly', () => {
        expect(formatBytes(1048576)).toBe('1 MB');
        expect(formatBytes(1572864)).toBe('1.5 MB');
    });
    
    it('should format GB correctly', () => {
        expect(formatBytes(1073741824)).toBe('1 GB');
    });
    
    it('should handle null', () => {
        expect(formatBytes(null)).toBe('-');
    });
    
    it('should handle undefined', () => {
        expect(formatBytes(undefined)).toBe('-');
    });
});

describe('getFileTypeLabel', () => {
    it('should return image label for jpg', () => {
        expect(getFileTypeLabel('jpg')).toBe('图片 (JPG)');
    });
    
    it('should return image label for png', () => {
        expect(getFileTypeLabel('png')).toBe('图片 (PNG)');
    });
    
    it('should return GIF label', () => {
        expect(getFileTypeLabel('gif')).toBe('GIF动图');
    });
    
    it('should return video label for mp4', () => {
        expect(getFileTypeLabel('mp4')).toBe('视频 (MP4)');
    });
    
    it('should return video label for mov', () => {
        expect(getFileTypeLabel('mov')).toBe('视频 (MOV)');
    });
});

describe('escapeHtml', () => {
    it('should escape script tags', () => {
        const result = escapeHtml('<script>alert("xss")</script>');
        expect(result).toContain('&lt;script&gt;');
        expect(result).toContain('&lt;/script&gt;');
        expect(result).not.toContain('<script>');
    });
    
    it('should escape angle brackets', () => {
        expect(escapeHtml('<div>')).toBe('&lt;div&gt;');
    });
    
    it('should handle quotes safely', () => {
        expect(escapeHtml('"hello"')).toBe('"hello"');
        expect(escapeHtml("'hello'")).toBe("'hello'");
    });
    
    it('should not escape safe text', () => {
        expect(escapeHtml('normal text')).toBe('normal text');
    });
    
    it('should handle numbers', () => {
        expect(escapeHtml(123)).toBe('123');
    });
});

describe('calculateCompressionStats', () => {
    it('should calculate stats for mixed files', () => {
        const files = [
            { originalSize: 1000, compressedSize: 500, status: 'success' },
            { originalSize: 2000, compressedSize: 1000, status: 'success' },
            { originalSize: 500, compressedSize: 500, status: 'skipped' },
        ];
        
        const stats = calculateCompressionStats(files);
        
        expect(stats.totalOriginal).toBe(3500);
        expect(stats.totalCompressed).toBe(2000);
        expect(stats.successCount).toBe(3);
        expect(stats.totalCount).toBe(3);
        expect(stats.savedPercentage).toBe('42.9');
    });
    
    it('should handle empty array', () => {
        const stats = calculateCompressionStats([]);
        
        expect(stats.totalOriginal).toBe(0);
        expect(stats.totalCompressed).toBe(0);
        expect(stats.successCount).toBe(0);
        expect(stats.totalCount).toBe(0);
        expect(stats.savedPercentage).toBe(0);
    });
    
    it('should handle files without compressedSize', () => {
        const files = [
            { originalSize: 1000, compressedSize: null },
            { originalSize: 2000, compressedSize: 1000, status: 'success' },
        ];
        
        const stats = calculateCompressionStats(files);
        
        expect(stats.totalOriginal).toBe(3000);
        expect(stats.totalCompressed).toBe(1000);
        expect(stats.successCount).toBe(1);
    });
});
