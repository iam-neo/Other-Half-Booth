import React, { useEffect, useRef } from 'react';

interface LightboxModalProps {
  stripCanvas: HTMLCanvasElement | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (canvas: HTMLCanvasElement) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  stripCanvas,
  isOpen,
  onClose,
  onSave,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen || !stripCanvas || !canvasRef.current) return;
    const c = canvasRef.current;
    c.width = stripCanvas.width;
    c.height = stripCanvas.height;
    const ctx = c.getContext('2d');
    ctx?.drawImage(stripCanvas, 0, 0);
    closeBtnRef.current?.focus();
  }, [isOpen, stripCanvas]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  return (
    <div
      id="light"
      hidden={!isOpen}
      className={isOpen ? 'show' : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Photo strip preview"
    >
      <canvas
        id="lightC"
        ref={canvasRef}
        aria-label="Photo strip"
        onClick={onClose}
      />
      <div className="lacts">
        <button
          id="lightSave"
          type="button"
          onClick={() => {
            if (canvasRef.current) onSave(canvasRef.current);
          }}
        >
          Save this strip
        </button>
        <button
          id="lightClose"
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
        >
          Close
        </button>
      </div>
    </div>
  );
};
