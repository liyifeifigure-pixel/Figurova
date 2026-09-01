import type { WordEntry } from "../lib/types";

interface Props {
  /** 美式音标（KP/IPA），可带或不带斜杠；空则不显示 */
  us?: string;
  /** 英式音标（DJ/IPA）；空则不显示 */
  uk?: string;
}

/**
 * 双音标展示：美式 + 英式并排，各带「美 / 英」小标签。
 * 数据来源：WordEntry.phonetic（美）+ WordEntry.phoneticUk（英），
 * 词库内已存为带斜杠形式（/.../）。在线查词的美式可能不带斜杠，由调用处包好再传入。
 * 智能隐藏逻辑由调用处控制（打字版新词、挑战「中译英」题不渲染本组件）。
 */
export function Phonetic({ us, uk }: Props) {
  const u = us?.trim();
  const k = uk?.trim();
  if (!u && !k) return null;
  return (
    <div className="phon">
      {u && (
        <span className="phon-item">
          <span className="phon-tag">美</span>
          <span className="phon-ipa">{u}</span>
        </span>
      )}
      {k && (
        <span className="phon-item">
          <span className="phon-tag">英</span>
          <span className="phon-ipa">{k}</span>
        </span>
      )}
    </div>
  );
}

/** 便捷：直接吃 WordEntry */
export function EntryPhonetic({ entry }: { entry: WordEntry }) {
  return <Phonetic us={entry.phonetic} uk={entry.phoneticUk} />;
}
