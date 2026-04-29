export function detectHardware() {
    const cpuCores = navigator.hardwareConcurrency || 4;
    
    let memoryGB = 8;
    if (navigator.deviceMemory) {
        memoryGB = navigator.deviceMemory;
    }
    
    const videoConcurrency = Math.min(
        Math.max(1, Math.floor(cpuCores / 2)),
        4
    );
    
    const imageConcurrency = Math.min(
        Math.max(2, cpuCores),
        8
    );
    
    let performanceLevel = 'medium';
    if (cpuCores >= 8 && memoryGB >= 8) {
        performanceLevel = 'high';
    } else if (cpuCores <= 2 || memoryGB <= 4) {
        performanceLevel = 'low';
    }
    
    return {
        cpuCores,
        memoryGB,
        videoConcurrency,
        imageConcurrency,
        performanceLevel,
        description: `${cpuCores}核 CPU, ${memoryGB}GB 内存`
    };
}

export function formatHardwareInfo(hw) {
    const levelText = {
        'high': '高性能',
        'medium': '中等性能',
        'low': '低性能'
    };
    
    return `${hw.description} (${levelText[hw.performanceLevel]}) - 视频并行数: ${hw.videoConcurrency}`;
}
