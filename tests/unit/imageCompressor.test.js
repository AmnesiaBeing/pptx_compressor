import { describe, it, expect, vi, beforeEach } from 'vitest';
import { needsCompression, getCompressionAdvice } from '@/js/imageCompressor.js';

describe('needsCompression', () => {
    it('should skip SVG files', () => {
        const result = needsCompression({ extension: 'svg', originalSize: 1000000 }, 'normal');
        expect(result.needs).toBe(false);
        expect(result.reason).toContain('SVG');
    });
    
    it('should skip small files in normal mode', () => {
        const result = needsCompression({ extension: 'jpg', originalSize: 50 * 1024 }, 'normal');
        expect(result.needs).toBe(false);
        expect(result.reason).toContain('文件太小');
    });
    
    it('should skip small files in extreme mode', () => {
        const result = needsCompression({ extension: 'jpg', originalSize: 5 * 1024 }, 'extreme');
        expect(result.needs).toBe(false);
        expect(result.reason).toContain('文件太小');
    });
    
    it('should compress large files in normal mode', () => {
        const result = needsCompression({ extension: 'jpg', originalSize: 200 * 1024 }, 'normal');
        expect(result.needs).toBe(true);
        expect(result.reason).toBe('');
    });
    
    it('should skip low resolution images with small size', () => {
        const result = needsCompression({
            extension: 'jpg',
            originalSize: 150 * 1024,
            width: 600,
            height: 400
        }, 'normal');
        expect(result.needs).toBe(false);
        expect(result.reason).toContain('分辨率低');
    });
    
    it('should compress high resolution images even if small', () => {
        const result = needsCompression({
            extension: 'jpg',
            originalSize: 150 * 1024,
            width: 1920,
            height: 1080
        }, 'normal');
        expect(result.needs).toBe(true);
    });
});

describe('getCompressionAdvice', () => {
    it('should return SVG skip message', () => {
        expect(getCompressionAdvice({ extension: 'svg' }, 'normal')).toBe('SVG矢量图，跳过');
    });
    
    it('should return small file skip message', () => {
        expect(getCompressionAdvice({ extension: 'jpg', originalSize: 50 * 1024 }, 'normal')).toBe('文件太小，跳过');
    });
    
    it('should return resolution info for known dimensions', () => {
        const advice = getCompressionAdvice({
            extension: 'jpg',
            originalSize: 500 * 1024,
            width: 1920,
            height: 1080
        }, 'normal');
        expect(advice).toBe('1920x1080');
    });
    
    it('should return PNG to JPEG advice', () => {
        expect(getCompressionAdvice({ extension: 'png', originalSize: 500 * 1024 }, 'normal')).toBe('PNG转JPEG');
    });
    
    it('should return JPEG optimization advice', () => {
        expect(getCompressionAdvice({ extension: 'jpg', originalSize: 500 * 1024 }, 'normal')).toBe('JPEG优化');
    });
    
    it('should return compress and convert advice for other formats', () => {
        expect(getCompressionAdvice({ extension: 'bmp', originalSize: 500 * 1024 }, 'normal')).toBe('压缩并转JPEG');
    });
});
