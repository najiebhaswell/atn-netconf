import React from "react";
import { useConsole } from "../context/ConsoleContext";

export const Toasts: React.FC = () => {
  const { toasts, dismissToast, t } = useConsole();
  if (!toasts.length) return null;
  return (
    <div id="toasts">
      {toasts.map((item) => (
        <div key={item.id} className={`toast ${item.kind}`}>
          <div>{item.msg}</div>
          <button type="button" className="x" title={t.common.close} onClick={() => dismissToast(item.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
};
