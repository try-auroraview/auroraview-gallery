const english = {
  view: 'View Source',
  preview: 'Open the source preview dialog',
  run: 'Run Demo',
  close: 'Close source preview',
  loading: 'Loading source…',
  unavailable: 'Connect to the AuroraView host to view this file.',
  failed: 'Could not read the source file.',
  empty: 'This source file is empty.',
  retry: 'Retry',
  copy: 'Copy source',
  copying: 'Copying…',
  copied: 'Copied',
  copyError: 'Copy failed. Select the code and copy it manually.',
  lines: (count: number) => count === 1 ? '1 line' : `${count} lines`,
};

const chinese: typeof english = {
  view: '查看源码',
  preview: '打开源码预览对话框',
  run: '运行示例',
  close: '关闭源码预览',
  loading: '正在读取源码…',
  unavailable: '连接 AuroraView 宿主后即可查看源码。',
  failed: '无法读取源码文件。',
  empty: '源码文件为空。',
  retry: '重试',
  copy: '复制源码',
  copying: '正在复制…',
  copied: '已复制',
  copyError: '复制失败，请选中代码后手动复制。',
  lines: (count) => `${count} 行`,
};

export function sourceLabels() {
  const lang = document.documentElement.lang || navigator.language;
  return /^zh(?:-|$)/i.test(lang) ? chinese : english;
}
