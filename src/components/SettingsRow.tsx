import type { ReactNode } from "react";

type RowProps = {
  label: string;
  value: string;
  editing: boolean;
  onToggle: () => void;
  children: ReactNode;
};

// 設定頁共用的一列：標籤＋目前的值＋鉛筆，點鉛筆就地展開編輯
export function Row({ label, value, editing, onToggle, children }: RowProps) {
  return (
    <div className="ps-row">
      <div className="ps-row-head">
        <div>
          <div className="ps-row-label">{label}</div>
          <div className="ps-row-value">{value}</div>
        </div>
        <button
          type="button"
          className="ps-pencil"
          aria-label={`編輯${label}`}
          onClick={onToggle}
        >
          {editing ? "✓" : "✎"}
        </button>
      </div>
      {editing && <div className="ps-row-editor">{children}</div>}
    </div>
  );
}
