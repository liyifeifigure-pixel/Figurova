import { Fragment } from "react";
import { Math } from "./Math";

interface Props {
  text?: string;
  className?: string;
}

/** 富文本：把 $...$（行内）与 $$...$$（块级）渲染为 LaTeX 公式，其余原样。
 *  为「公式记忆服务」铺路——词库 meaning 里可直接写 $E=mc^2$ 内联公式。 */
export function RichText({ text, className }: Props) {
  if (!text) return null;
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (!p) return null;
        if (p.startsWith("$$") && p.endsWith("$$")) {
          return <Math key={i} tex={p.slice(2, -2).trim()} block />;
        }
        if (p.startsWith("$") && p.endsWith("$")) {
          return <Math key={i} tex={p.slice(1, -1).trim()} />;
        }
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </span>
  );
}
