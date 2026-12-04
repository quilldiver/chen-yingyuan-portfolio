# 陈英元 · 设计作品集

个人设计作品网站，包含三屏首页、分类作品列表和作品详情。页面、图片、动图、视频、字体、Three.js 和 3D 场景素材均保存在仓库内。

在线浏览：https://quilldiver.github.io/chen-yingyuan-portfolio/

本仓库公开保存网站源码与全部素材，网站通过 GitHub Pages 发布。

## 本地预览

本项目为静态网站，无需安装依赖或构建。在仓库根目录运行：

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

使用 Microsoft Edge 打开 http://127.0.0.1:8000/ 。3D 场景通过 HTTP 加载，请使用本地服务预览源码。

## 目录

- `dist/index.html`：三屏首页。
- `dist/works.html`、`project.html`：分类作品列表、详情页和图片预览。
- `dist/style.css`、`site.js`：首页样式、导航、加载与滚动交互。
- `dist/pages.css`、`pages.js`、`portfolio-data.js`：作品内容、筛选、媒体及详情交互。
- `dist/dot-grid.js`：鼠标交互点阵背景。
- `dist/scene.js`：首屏工业园区 3D 场景。
- `dist/assets/`：字体、照片、3D 模型、场景贴图和作品媒体。
- `dist/vendor/`：本地 Three.js、Draco 解码器及依赖；Three.js 许可见 `dist/vendor/three/LICENSE`。

## GitHub Pages

`.github/workflows/pages.yml` 将 `dist/` 中的完整网站与素材发布到 GitHub Pages。推送到 `main` 分支后自动部署，也支持在 Actions 中手动运行。Settings → Pages → Source 使用 GitHub Actions。

全部资源使用相对路径，可直接部署在 GitHub Pages 的项目子目录中。页面无需服务器端程序。

## 更新内容

修改 `dist/` 中的文件后提交并推送到 `main`，即可自动更新在线网站。作品条目由 `dist/portfolio-data.js` 维护，作品素材放在 `dist/assets/projects/` 对应目录中。
