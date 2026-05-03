# PPTX 媒体压缩工具

PPTX 媒体压缩工具是一个基于浏览器的纯前端应用，用于压缩 PPTX 演示文稿中的图片与视频资源，也可以直接压缩独立视频文件。所有处理均在本地完成，不会上传任何数据到服务器。

## 功能特点

- **纯浏览器端处理**：无需服务器，所有数据在本地完成压缩，保护隐私
- **PPTX 文件压缩**：解析 PPTX 文件，自动提取并压缩其中的图片和视频
- **视频文件压缩**：支持直接压缩 MP4、MOV、AVI、MKV、WMV、WebM、GIF 等格式
- **双档压缩模式**：
  - **普通压缩**：快速压缩，适合大多数场景，目标缩小 30-50%
  - **极限压缩**：更激进策略，目标缩小 50-80%
- **实时进度显示**：压缩过程中显示详细进度信息
- **压缩报告**：提供详细的压缩前后对比数据

## 技术栈

- **Vite**：现代化的前端构建工具
- **Tauri**：Rust 后端的桌面应用框架
- **FFmpeg.wasm**：浏览器端的 FFmpeg，用于视频编码压缩
- **JSZip**：用于解析和打包 PPTX 文件
- **Vitest**：单元测试框架

## 安装与使用

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

启动开发服务器后，在浏览器中打开显示的本地地址即可使用。

### 构建生产版本

```bash
npm run build
```

### 预览生产版本

```bash
npm run preview
```

### Tauri 开发模式

```bash
npm run tauri:dev
```

### Tauri 构建生产版本

```bash
npm run tauri:build
```

### 运行测试

```bash
# 运行一次
npm run test

# 监听模式
npm run test:watch
```

## 项目结构

```
pptx_compressor/
├── index.html              # 主页面
├── package.json            # 项目配置
├── vite.config.js          # Vite 配置
├── src-tauri/              # Tauri 后端配置
│   ├── Cargo.toml          # Rust 依赖配置
│   ├── tauri.conf.json     # Tauri 配置
│   └── src/                # Rust 源代码
├── src/
│   ├── css/
│   │   └── style.css       # 样式文件
│   └── js/
│       ├── main.js         # 主入口文件
│       ├── pptxParser.js   # PPTX 解析器
│       ├── pptxPacker.js   # PPTX 打包器
│       ├── imageCompressor.js  # 图片压缩模块
│       ├── videoCompressor.js  # 视频压缩模块（使用 FFmpeg.wasm）
│       ├── hardware.js     # 硬件信息检测
│       └── utils.js        # 工具函数
└── tests/                  # 测试文件目录
```

## 使用说明

1. 打开应用后，拖拽 PPTX 文件或视频文件到指定区域，或点击按钮选择文件
2. 选择压缩模式（普通压缩或极限压缩）
3. 点击"开始压缩"按钮
4. 等待压缩完成，查看压缩报告
5. 点击"下载压缩后的文件"保存结果

## 注意事项

- 首次使用视频压缩功能时，浏览器会自动下载 FFmpeg.wasm 核心文件，可能需要一些时间
- 大文件压缩可能需要较长时间，请耐心等待
- 浏览器性能和内存限制可能会影响处理大文件的能力

## FFmpeg 二进制文件说明

视频压缩功能依赖 FFmpeg.wasm，其二进制文件以 base64 形式存储在 `src/js/ffmpeg-base64.js` 中。

如果需要更新 FFmpeg 版本或重新生成该文件，请运行：

```bash
node generate-ffmpeg-base64.js
```

此脚本会从 CDN 下载最新的 FFmpeg.wasm 核心文件并生成对应的 base64 数据。

## 协议

本项目采用 [MIT License](LICENSE)
