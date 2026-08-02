/**
 * 应用配置文件
 * 统一管理应用名称和其他全局配置
 */

export const APP_CONFIG = {
  /** 应用名称 */
  name: 'Fiwords',

  /** 应用名称首字母（用于 Logo） */
  nameInitial: 'F',

  /** 应用副标题 */
  slogan: '每日单词打卡',

  /** 应用描述 */
  description: '记住一个词，只需要在对的时间见到它',

  /** 版本号 */
  version: '0.1.0',
};

/** 复习评分档位（对应 SM-2 quality） */
export const GRADES = [
  { value: 0, label: '忘记', hint: '完全没印象', color: '#e34d59' },
  { value: 1, label: '模糊', hint: '想了很久', color: '#ed7b2f' },
  { value: 2, label: '认识', hint: '想起来了', color: '#0052d9' },
  { value: 3, label: '秒懂', hint: '脱口而出', color: '#00a870' },
] as const;

export default APP_CONFIG;
