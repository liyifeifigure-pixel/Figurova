// i18n 类型定义（仅 UI 壳文案，词库内容不参与翻译）。
export type Lang = "zh" | "en";

export interface Dict {
  [key: string]: string;
}
