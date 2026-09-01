export const APP_CONFIG = {
  name: 'Figurova',
  nameInitial: 'F',
  slogan: '每日单词打卡',
  description: '记住一个词，只需要在对的时间见到它',
  version: '0.6.0',
};

export const GRADES = [
  { value: 0, label: '忘记', hint: '完全没印象', color: '#e34d59' },
  { value: 1, label: '模糊', hint: '想了很久', color: '#ed7b2f' },
  { value: 2, label: '认识', hint: '想起来了', color: '#0052d9' },
  { value: 3, label: '秒懂', hint: '脱口而出', color: '#00a870' },
] as const;

export default APP_CONFIG;
