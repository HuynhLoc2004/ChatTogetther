import React, { useEffect, useState } from 'react';
import TalovinLogo from './TalovinLogo';

/**
 * Màn hình Intro nhẹ khi tải lại trang hoặc bấm vào logo Talovin:
 * - Hiển thị hình ảnh cộng đồng đa quốc gia đang kết nối trên nền tảng Talovin.
 * - Kèm logo thương hiệu Talovin và thanh tiến trình mượt, responsive trên mọi màn hình.
 */
const IntroSplash = ({ isOpen, onClose, durationMs = 1100 }) => {
  const [visible, setVisible] = useState(isOpen);
  const [phase, setPhase] = useState('enter'); // 'enter' | 'active' | 'exit'

  useEffect(() => {
    if (!isOpen) {
      setVisible(false);
      setPhase('enter');
      return;
    }

    setVisible(true);
    setPhase('enter');

    const activeTimer = requestAnimationFrame(() => {
      requestAnimationFrame(() => setPhase('active'));
    });

    const exitTimer = setTimeout(() => {
      setPhase('exit');
    }, Math.max(450, durationMs - 280));

    const closeTimer = setTimeout(() => {
      setVisible(false);
      setPhase('enter');
      onClose?.();
    }, durationMs);

    return () => {
      cancelAnimationFrame(activeTimer);
      clearTimeout(exitTimer);
      clearTimeout(closeTimer);
    };
  }, [isOpen, durationMs, onClose]);

  if (!visible) return null;

  const handleDismiss = () => {
    setPhase('exit');
    setTimeout(() => {
      setVisible(false);
      onClose?.();
    }, 220);
  };

  return (
    <div
      onClick={handleDismiss}
      className={`fixed inset-0 z-[9998] bg-[#0F131F] flex items-center justify-center overflow-hidden select-none cursor-pointer transition-all duration-300 ease-out ${
        phase === 'exit'
          ? 'opacity-0 scale-[1.03] pointer-events-none'
          : phase === 'active'
            ? 'opacity-100 scale-100'
            : 'opacity-0 scale-100'
      }`}
      aria-label="Talovin Intro"
    >
      {/* Subtle concentric frequency rings echoing Talovin's soundwave identity */}
      <div className="relative flex items-center justify-center">
        <span
          className={`absolute w-44 h-44 sm:w-56 sm:h-56 rounded-full border border-indigo-400/15 transition-all duration-1000 ease-out pointer-events-none ${
            phase === 'active' ? 'scale-110 opacity-100' : 'scale-75 opacity-0'
          }`}
        />
        <span
          className={`absolute w-64 h-64 sm:w-80 sm:h-80 rounded-full border border-indigo-400/[0.07] transition-all duration-1000 ease-out delay-75 pointer-events-none ${
            phase === 'active' ? 'scale-110 opacity-100' : 'scale-75 opacity-0'
          }`}
        />

        {/* Hero Talovin Wordmark — clean, unboxed, centered */}
        <div
          className={`relative z-10 flex flex-col items-center justify-center transition-all duration-500 ease-out ${
            phase === 'active'
              ? 'opacity-100 translate-y-0 scale-100'
              : phase === 'exit'
                ? 'opacity-0 -translate-y-1 scale-95'
                : 'opacity-0 translate-y-2 scale-95'
          }`}
        >
          <TalovinLogo size={48} showText={true} />
        </div>
      </div>
    </div>
  );
};

export default IntroSplash;
