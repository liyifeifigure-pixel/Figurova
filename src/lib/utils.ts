import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge 不认识本项目的自定义字号（text-caption / text-body …），
 * 会把它们误判成文字颜色类，从而在合并时丢掉 `text-primary-foreground`
 * 这类前景色 —— 实心按钮的文字就会在明暗两种主题下都看不见。
 * 这里把自定义字号登记进 font-size 组，让字号与颜色分属不同组、不再互相覆盖。
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["display", "h1", "h2", "h3", "h4", "lead", "body", "caption", "eyebrow"] },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}