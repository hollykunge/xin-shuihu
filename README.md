# 乱世枭雄

东汉末年背景的文字放置 RPG：经营一座坞堡，招募流民与将领，出征探索关隘与战场。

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
