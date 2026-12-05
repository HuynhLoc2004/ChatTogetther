import React, { useEffect, useState } from 'react';
import TalovinLogo from './TalovinLogo';

/**
 * Màn hình Intro nhẹ khi tải lại trang hoặc bấm vào logo Talovin:
 * - Hiển thị hình ảnh cộng đồng đa quốc gia đang kết nối trên nền tảng Talovin.
 * - Kèm logo thương hiệu Talovin và thanh tiến trình mượt, responsive trên mọi màn hình.
 */
const IntroSplash = ({ isOpen, onClose, durationMs = 1350 }) => {
  const [visible, setVisible] = useState(isOpen);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setVisible(false);
      setFadingOut(false);
      return;
    }

    setVisible(true);
    setFadingOut(false);

    const fadeTimer = setTimeout(() => {
      setFadingOut(true);
    }, Math.max(400, durationMs - 260));

    const closeTimer = setTimeout(() => {
      setVisible(false);
      setFadingOut(false);
      onClose?.();
    }, durationMs);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(closeTimer);
    };
  }, [isOpen, durationMs, onClose]);

  if (!visible) return null;

  const handleDismiss = () => {
    setFadingOut(true);
    setTimeout(() => {
      setVisible(false);
      onClose?.();
    }, 180);
  };

  return (
    <div
      onClick={handleDismiss}
      className={`fixed inset-0 z-[9998] bg-[#0F131F]/92 backdrop-blur-md flex items-center justify-center p-4 select-none cursor-pointer transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="Talovin Intro"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[#151A28] border border-white/[0.1] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Ảnh cộng đồng người dùng toàn cầu kết nối trên Talovin */}
        <div className="relative w-full aspect-[16/10] sm:aspect-[16/9] bg-[#0F131F] overflow-hidden">
          <img
            src="/talovin-global-intro.jpg"
            alt="Cộng đồng Talovin kết nối toàn cầu"
            className="w-full h-full object-cover object-center"
            loading="eager"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#151A28] via-[#151A28]/25 to-transparent" />

          {/* Logo thương hiệu nổi bật trên góc ảnh */}
          <div className="absolute top-3.5 left-4 sm:top-4 sm:left-5 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0F131F]/75 backdrop-blur-sm border border-white/[0.1]">
            <TalovinLogo size={20} showText={true} />
          </div>
        </div>

        {/* Chân thẻ intro: Thông điệp & thanh tải mượt */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <TalovinLogo size={24} showText={true} />
            <span className="hidden sm:inline-block w-px h-4 bg-white/15 shrink-0" />
            <p className="text-xs sm:text-[13px] text-slate-300 truncate">
              Kết nối giọng nói & khoảnh khắc khắp mọi nơi
            </p>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className="self-end sm:self-center text-[11px] font-medium text-slate-400 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            Vào ngay →
          </button>
        </div>

        {/* Thanh tiến trình mỏng dưới đáy */}
        <div className="h-[2px] w-full bg-white/[0.06] overflow-hidden">
          <div
            className="h-full bg-[#4F46E5] transition-all ease-out"
            style={{
              width: fadingOut ? '100%' : '88%',
              transitionDuration: `${Math.max(400, durationMs - 200)}ms`
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default IntroSplash;
