import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

interface Props {
  tex: string;
  block?: boolean;
  className?: string;
}

/** KaTeX 公式渲染。throwOnError=false 时公式语法错误降级为红字，不崩页面。
 *  离线可用：katex CSS + 字体由 vite 打进 bundle，无需联网。 */
export function Math({ tex, block, className }: Props) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: !!block,
        throwOnError: false,
        output: "html",
      });
    } catch {
      return `<span class="math-error">${tex}</span>`;
    }
  }, [tex, block]);

  return (
    <span
      className={"math-render" + (block ? " math-block" : "") + (className ? " " + className : "")}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
