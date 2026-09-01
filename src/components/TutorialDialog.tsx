import { useState } from "react";
import { t } from "../lib/i18n";

interface Props {
  onClose: () => void;
}

const STEPS = [
  {
    key: "welcome",
    title: () => t("tutorial.welcomeTitle"),
    body: () => t("tutorial.welcomeBody"),
  },
  {
    key: "wordbooks",
    title: () => t("tutorial.wordbooksTitle"),
    body: () => t("tutorial.wordbooksBody"),
  },
  {
    key: "daily",
    title: () => t("tutorial.dailyTitle"),
    body: () => t("tutorial.dailyBody"),
  },
  {
    key: "srs",
    title: () => t("tutorial.srsTitle"),
    body: () => t("tutorial.srsBody"),
  },
  {
    key: "challenge",
    title: () => t("tutorial.challengeTitle"),
    body: () => t("tutorial.challengeBody"),
  },
  {
    key: "formula",
    title: () => t("tutorial.formulaTitle"),
    body: () => t("tutorial.formulaBody"),
  },
  {
    key: "ai",
    title: () => t("tutorial.aiTitle"),
    body: () => t("tutorial.aiBody"),
  },
];

export function TutorialDialog({ onClose }: Props) {
  const [step, setStep] = useState(0);
  const total = STEPS.length;
  const s = STEPS[step];

  return (
    <div className="tutorial-overlay" onClick={onClose}>
      <div className="tutorial-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tutorial-progress">
          {STEPS.map((_, i) => (
            <div key={i} className={"tutorial-dot" + (i === step ? " active" : i < step ? " done" : "")} />
          ))}
        </div>
        <div className="tutorial-title">{s.title()}</div>
        <div className="tutorial-body">{s.body()}</div>
        <div className="tutorial-actions">
          {step > 0 && (
            <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>
              {t("common.prev")}
            </button>
          )}
          {step < total - 1 ? (
            <button className="btn btn-primary" onClick={() => setStep(step + 1)}>
              {t("common.next")}
            </button>
          ) : (
            <button className="btn btn-primary" onClick={onClose}>
              {t("common.gotIt")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
