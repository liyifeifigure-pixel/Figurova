import { useNavigate } from "react-router-dom";
import type { Grade } from "../lib/srs/types";
import { IconCheck } from "./Icons";
import { t } from "../lib/i18n";

interface Result {
  word: string;
  grade: Grade;
  correct: boolean;
}

interface Props {
  results: Result[];
  onAgain: () => void;
}

export function StudyResults({ results, onAgain }: Props) {
  const navigate = useNavigate();
  const total = results.length;
  const correct = results.filter((r) => r.correct).length;
  const acc = total ? Math.round((correct / total) * 100) : 0;

  return (
    <div className="page">
      <div className="card hero center">
        <div className="big-check"><IconCheck size={48} /></div>
        <div className="page-title">{t("study.roundDone")}</div>
        <div className="stat-row">
          <div className="stat"><div className="stat-num">{total}</div><div className="stat-label">{t("study.reviewTimes")}</div></div>
          <div className="stat"><div className="stat-num accent">{correct}</div><div className="stat-label">{t("study.correct")}</div></div>
          <div className="stat"><div className="stat-num">{acc}%</div><div className="stat-label">{t("study.accuracyRate")}</div></div>
        </div>
        <div className="row gap">
          <button className="btn btn-ghost" onClick={() => navigate("/")}>{t("study.backToday")}</button>
          <button className="btn btn-primary" onClick={onAgain}>{t("study.again")}</button>
        </div>
      </div>
    </div>
  );
}
