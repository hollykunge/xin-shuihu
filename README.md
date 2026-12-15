# 我是王伦

水浒背景的文字放置 RPG：你是白衣秀士王伦，在梁山泊立寨，收留上山的好汉，稳住人心，出征打祝家庄、高唐州、青州。

## 开发

```bash
npm install
npm run dev      # 本地预览
npm test         # 单元测试（vitest）
npm run build    # 类型检查 + 打包
```

## iOS

基于 Capacitor：

```bash
npm run ios      # 打包并同步到 ios/
```

然后用 Xcode 打开 `ios/App/App.xcodeproj` 运行。

## 目录

- `src/core/` 纯逻辑（状态、战斗、营地、剧情），不依赖界面
- `src/App.tsx` 界面
- `src/art.tsx` 美术资源映射，图片在 `src/assets/`
