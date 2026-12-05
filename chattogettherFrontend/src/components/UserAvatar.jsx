import React, { useState, useEffect } from 'react';
import {
  User, Headphones, Radio, Music, Moon, Sparkles,
  Compass, Coffee, Flame, Gamepad2, Mic, Heart
} from 'lucide-react';

export const AVATAR_ICON_PRESETS = [
  { key: 'user', label: 'Mặc định', Icon: User },
  { key: 'headphones', label: 'Âm nhạc', Icon: Headphones },
  { key: 'radio', label: 'Đài FM', Icon: Radio },
  { key: 'music', label: 'Giai điệu', Icon: Music },
  { key: 'moon', label: 'Đêm khuya', Icon: Moon },
  { key: 'sparkles', label: 'Khoảnh khắc', Icon: Sparkles },
  { key: 'compass', label: 'Khám phá', Icon: Compass },
  { key: 'coffee', label: 'Cà phê', Icon: Coffee },
  { key: 'flame', label: 'Năng lượng', Icon: Flame },
  { key: 'gamepad', label: 'Gaming', Icon: Gamepad2 },
  { key: 'mic', label: 'Giọng nói', Icon: Mic },
  { key: 'heart', label: 'Cảm xúc', Icon: Heart },
];

const ICON_MAP = Object.fromEntries(AVATAR_ICON_PRESETS.map((item) => [item.key, item.Icon]));

/**
 * Component UserAvatar chuẩn duy nhất toàn hệ thống Talovin.
 * - Ưu tiên ảnh thật nếu có (object-cover).
 * - Hỗ trợ biểu tượng Talovin (icon:<key>) do người dùng chọn.
 * - Nếu chưa có ảnh và chưa chọn icon: hiển thị avatar mặc định tối giản (không random hình hoạt hình).
 * - Tự động khớp bo góc theo className (mặc định rounded-full).
 */
const UserAvatar = ({
  user,
  avatar,
  avatarUrl,
  name,
  username,
  account,
  userId,
  size = 36,
  className = '',
  style = {},
  onClick,
  title,
  alt
}) => {
  const rawAvatar = (avatarUrl || avatar || user?.avatarUrl || user?.avatar || user?.authorAvatar || '').trim();

  const candidateUsername = (
    username ||
    account ||
    user?.account ||
    user?.username ||
    user?.authorAccount ||
    name ||
    user?.nickname ||
    user?.displayName ||
    ''
  );

  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [rawAvatar]);

  const hasCustomRadius = /\brounded(-|\[)/.test(className);
  const radiusClass = hasCustomRadius ? '' : 'rounded-full';
  const iconSize = Math.max(14, Math.round(Number(size || 36) * 0.48));

  // 1. Trường hợp người dùng chọn biểu tượng từ danh sách Talovin (icon:<key>)
  if (rawAvatar.startsWith('icon:')) {
    const iconKey = rawAvatar.slice(5).trim().toLowerCase();
    const IconComp = ICON_MAP[iconKey] || User;
    return (
      <div
        onClick={onClick}
        title={title || candidateUsername || 'Avatar'}
        className={`flex items-center justify-center bg-[#1D2335] border border-white/[0.12] text-indigo-300 select-none shrink-0 ${radiusClass} ${className}`}
        style={{
          width: size,
          height: size,
          minWidth: size,
          minHeight: size,
          ...style
        }}
      >
        <IconComp size={iconSize} strokeWidth={1.85} />
      </div>
    );
  }

  // 2. Trường hợp có ảnh thật hợp lệ
  if (rawAvatar && !hasError) {
    return (
      <img
        src={rawAvatar}
        alt={alt || candidateUsername || 'Avatar'}
        title={title || candidateUsername || ''}
        onClick={onClick}
        onError={() => setHasError(true)}
        loading="lazy"
        decoding="async"
        className={`user-avatar-img object-cover select-none shrink-0 bg-[#1D2335] border border-white/[0.12] ${radiusClass} ${className}`}
        style={{
          width: size,
          height: size,
          minWidth: size,
          minHeight: size,
          aspectRatio: '1 / 1',
          ...style
        }}
      />
    );
  }

  // 3. Mặc định tối giản (không random ảnh hoạt hình)
  const displayInitial = (candidateUsername || '').trim().charAt(0).toUpperCase();
  return (
    <div
      onClick={onClick}
      title={title || candidateUsername || 'Avatar'}
      className={`flex items-center justify-center bg-[#1D2335] border border-white/[0.12] text-slate-300 font-semibold select-none shrink-0 ${radiusClass} ${className}`}
      style={{
        width: size,
        height: size,
        minWidth: size,
        minHeight: size,
        fontSize: Math.max(12, Math.round(Number(size || 36) * 0.42)),
        ...style
      }}
    >
      {displayInitial ? displayInitial : <User size={iconSize} strokeWidth={1.85} />}
    </div>
  );
};

export default UserAvatar;
