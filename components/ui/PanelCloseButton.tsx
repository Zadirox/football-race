'use client';

type PanelCloseButtonProps = {
  onClose: (trusted: boolean) => void;
};

export function PanelCloseButton({ onClose }: PanelCloseButtonProps) {
  return (
    <button
      type="button"
      className="icon-btn panel__close"
      aria-label="Закрыть"
      title="Закрыть"
      onClick={(event) => onClose(event.nativeEvent.isTrusted)}
    >
      ✕
    </button>
  );
}