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
            : 'opacity-0 scale-[1.02]'
      }`}
      aria-label="Talovin Intro"
    >
      {/* Full-bleed bright community banner */}
      <img
        src="/talovin-global-intro.jpg"
        alt="Cộng đồng Talovin kết nối toàn cầu"
        className={`absolute inset-0 w-full h-full object-cover object-center transition-transform duration-1000 ease-out ${
          phase === 'active' ? 'scale-100' : 'scale-105'
        }`}
        loading="eager"
        decoding="async"
      />

      {/* Balanced soft scrim so logo pops cleanly on both mobile and desktop */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at center, rgba(15, 19, 31, 0.52) 0%, rgba(15, 19, 31, 0.35) 55%, rgba(15, 19, 31, 0.65) 100%)'
        }}
      />

      {/* Centered Brand Logo & Smooth Transition */}
      <div
        className={`relative z-10 flex flex-col items-center justify-center px-6 text-center transition-all duration-500 ease-out ${
          phase === 'active'
            ? 'opacity-100 translate-y-0 scale-100'
            : phase === 'exit'
              ? 'opacity-0 -translate-y-1 scale-95'
              : 'opacity-0 translate-y-2 scale-95'
        }`}
      >
        <div className="px-6 py-4 rounded-2xl bg-[#0F131F]/65 backdrop-blur-md border border-white/15 shadow-2xl">
          <TalovinLogo size={42} showText={true} />
        </div>
      </div>
    </div>
  );
};

export default IntroSplash;
