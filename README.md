# 陈英元 · 设计作品集

本项目是静态网站。Blender 场景、备用渲染图、Three.js 和 Draco 解码器均已随包附带。

在解压后的目录启动本地 HTTP 服务。

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

在浏览器打开 http://127.0.0.1:8000/ 。首屏 WebGL 背景需要通过 HTTP 服务加载。

- `dist/index.html` 包含三屏结构和文字。
- `dist/style.css` 包含页面样式、玻璃文件夹和 Fade In Up 动效。
- `dist/site.js` 包含分类弹层、滚动导航和文字入场。
- `dist/scene.js` 负责首屏实时园区渲染。
