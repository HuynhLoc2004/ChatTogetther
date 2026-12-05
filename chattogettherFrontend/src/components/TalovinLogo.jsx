import React, { useId } from 'react';

/**
 * TALOVIN ARTISTIC WORDMARK & MONOGRAM
 * - Thiết kế Wordmark thuần túy, loại bỏ hoàn toàn hộp vuông chữ T đóng khung.
 * - Chữ cái T đầu tiên cách điệu với nét gạch ngang vát nhịp lướt mượt mà nối tự nhiên sang "alovin".
 * - Typography: Modern Sans-Serif font-bold text-[21px] tracking-[-0.04em] text-[#F4F4F5].
 */
export const TalovinLogo = ({
  size = 21,
  showText = true,
  brandName = 'Talovin',
  textClassName = "",
  className = "",
  style = {}
}) => {
  const fontSize = typeof size === 'number' ? size : 21;
  const uid = useId().replace(/:/g, '');
  const markGradId = `talovinMarkGrad_${uid}`;
  const logoGradId = `talovinLogoGrad_${uid}`;

  // Nếu showText = false: chỉ render biểu tượng Monogram chữ T kiểu nghệ thuật
  if (!showText) {
    return (
      <svg
        viewBox="0 0 28 28"
        className={`talovin-t-monogram inline-block shrink-0 select-none ${className}`}
        style={{
          height: `${fontSize}px`,
          width: `${fontSize}px`,
          ...style
        }}
      >
        <defs>
          <linearGradient id={markGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="55%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#C4B5FD" />
          </linearGradient>
        </defs>
        {/* Nét ngang uốn lượn kiểu thư pháp hiện đại */}
        <path
          fill={`url(#${markGradId})`}
          d="M3.2 10.6C2.7 10.9 2.2 10.3 2.5 9.7C4.2 6.4 7.7 4.7 11.7 5.2C14.7 5.6 17.6 6.8 20.5 6.6C22.4 6.5 24.0 5.7 25.1 4.4C25.5 3.9 26.2 4.4 25.8 5.0C24.5 7.4 22.1 8.8 19.2 8.9C16.3 9.0 13.7 7.8 10.9 7.6C7.8 7.4 5.2 8.6 3.2 10.6Z"
        />
        {/* Thân chữ T vát nghiêng nhẹ thanh thoát với chân móc mềm */}
        <path
          fill={`url(#${markGradId})`}
          d="M15.1 7.6C15.8 7.6 16.3 8.2 16.1 8.9L13.1 21.8C12.7 23.4 13.4 24.1 14.8 23.7C15.3 23.5 15.7 24.1 15.3 24.5C14.1 25.6 12.1 25.9 10.9 25.1C9.7 24.3 9.5 22.8 10.0 20.8L12.9 8.6C13.1 8.0 13.7 7.6 14.4 7.6H15.1Z"
        />
      </svg>
    );
  }

  // Wordmark Talovin đầy đủ với chữ T kiểu nghệ thuật & font Plus Jakarta Sans thanh thoát
  return (
    <span
      className={`talovin-wordmark inline-flex items-baseline font-bold select-none text-[#F8FAFC] ${className}`}
      style={{
        fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
        fontSize: `${fontSize}px`,
        lineHeight: 1,
        letterSpacing: '-0.03em',
        ...style
      }}
    >
      {/* Chữ T kiểu cách điệu nghệ thuật */}
      <svg
        viewBox="0 0 28 28"
        className="talovin-t-mark inline-block shrink-0 self-center"
        style={{
          height: '1.08em',
          width: '1.02em',
          marginRight: '-0.12em',
          transform: 'translateY(0.03em)'
        }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={logoGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="55%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#C4B5FD" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#${logoGradId})`}
          d="M3.2 10.6C2.7 10.9 2.2 10.3 2.5 9.7C4.2 6.4 7.7 4.7 11.7 5.2C14.7 5.6 17.6 6.8 20.5 6.6C22.4 6.5 24.0 5.7 25.1 4.4C25.5 3.9 26.2 4.4 25.8 5.0C24.5 7.4 22.1 8.8 19.2 8.9C16.3 9.0 13.7 7.8 10.9 7.6C7.8 7.4 5.2 8.6 3.2 10.6Z"
        />
        <path
          fill={`url(#${logoGradId})`}
          d="M15.1 7.6C15.8 7.6 16.3 8.2 16.1 8.9L13.1 21.8C12.7 23.4 13.4 24.1 14.8 23.7C15.3 23.5 15.7 24.1 15.3 24.5C14.1 25.6 12.1 25.9 10.9 25.1C9.7 24.3 9.5 22.8 10.0 20.8L12.9 8.6C13.1 8.0 13.7 7.6 14.4 7.6H15.1Z"
        />
      </svg>
      <span className={`font-semibold tracking-[-0.03em] ${textClassName}`}>
        {brandName.startsWith('T') || brandName.startsWith('t') ? brandName.slice(1) : brandName}
      </span>
    </span>
  );
};

export default TalovinLogo;
