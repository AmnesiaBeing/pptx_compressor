import { describe, it, expect } from 'vitest';
import { detectHardware, formatHardwareInfo } from '@/js/hardware.js';

describe('detectHardware', () => {
    it('should return hardware info object', () => {
        const hw = detectHardware();
        
        expect(hw).toHaveProperty('cpuCores');
        expect(hw).toHaveProperty('memoryGB');
        expect(hw).toHaveProperty('videoConcurrency');
        expect(hw).toHaveProperty('imageConcurrency');
        expect(hw).toHaveProperty('performanceLevel');
        expect(hw).toHaveProperty('description');
    });
    
    it('should have valid cpu cores', () => {
        const hw = detectHardware();
        expect(hw.cpuCores).toBeGreaterThan(0);
        expect(Number.isInteger(hw.cpuCores)).toBe(true);
    });
    
    it('should have valid memory', () => {
        const hw = detectHardware();
        expect(hw.memoryGB).toBeGreaterThan(0);
    });
    
    it('should have valid concurrency limits', () => {
        const hw = detectHardware();
        expect(hw.videoConcurrency).toBeGreaterThanOrEqual(1);
        expect(hw.videoConcurrency).toBeLessThanOrEqual(4);
        expect(hw.imageConcurrency).toBeGreaterThanOrEqual(2);
        expect(hw.imageConcurrency).toBeLessThanOrEqual(8);
    });
    
    it('should have valid performance level', () => {
        const hw = detectHardware();
        expect(['low', 'medium', 'high']).toContain(hw.performanceLevel);
    });
});

describe('formatHardwareInfo', () => {
    it('should format high performance info', () => {
        const hw = {
            cpuCores: 16,
            memoryGB: 16,
            videoConcurrency: 4,
            imageConcurrency: 8,
            performanceLevel: 'high',
            description: '16核 CPU, 16GB 内存'
        };
        
        const result = formatHardwareInfo(hw);
        expect(result).toContain('高性能');
        expect(result).toContain('16核');
        expect(result).toContain('视频并行数: 4');
    });
    
    it('should format medium performance info', () => {
        const hw = {
            cpuCores: 4,
            memoryGB: 8,
            videoConcurrency: 2,
            imageConcurrency: 4,
            performanceLevel: 'medium',
            description: '4核 CPU, 8GB 内存'
        };
        
        const result = formatHardwareInfo(hw);
        expect(result).toContain('中等性能');
    });
    
    it('should format low performance info', () => {
        const hw = {
            cpuCores: 2,
            memoryGB: 4,
            videoConcurrency: 1,
            imageConcurrency: 2,
            performanceLevel: 'low',
            description: '2核 CPU, 4GB 内存'
        };
        
        const result = formatHardwareInfo(hw);
        expect(result).toContain('低性能');
    });
});
