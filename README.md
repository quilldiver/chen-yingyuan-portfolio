# 陈英元 · 设计作品集

个人设计作品网站，包含三屏首页、分类作品列表和作品详情。页面、图片、动图、视频、字体、Three.js 和 3D 场景素材均保存在仓库内。

当前以私有 GitHub 仓库存档，尚未启用 GitHub Pages，网站未公开发布。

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

仓库保留 `.github/workflows/pages.yml` 作为后续发布配置，仅支持手动运行，推送代码不会触发发布。当前未启用 GitHub Pages，工作流保持禁用。将来决定发布时，再配置 Pages 并启用工作流。

全部资源使用相对路径，可直接部署在 GitHub Pages 的项目子目录中。页面无需服务器端程序。

## 更新内容

修改 `dist/` 中的文件后提交并推送即可更新私有仓库，不会发布网站。作品条目由 `dist/portfolio-data.js` 维护，作品素材放在 `dist/assets/projects/` 对应目录中。
