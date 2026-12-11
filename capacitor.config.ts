import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.feishengpianju.sanguo',
  appName: '乱世枭雄',
  webDir: 'dist',
  // 启动和切页时露出的底色与游戏一致，不闪白
  backgroundColor: '#12110f',
  // iOS：整页不再上下回弹（游戏里各个可滚动区域照常滚动）
  ios: { scrollEnabled: false },
};

export default config;
