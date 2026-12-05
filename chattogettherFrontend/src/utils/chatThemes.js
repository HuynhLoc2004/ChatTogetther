/**
 * HỆ THỐNG CHỦ ĐỀ GIAO DIỆN PHÒNG CHAT (TALOVIN CHAT THEMES)
 * Thiết kế: Midnight Indigo-Slate (#0F121C) kết hợp bảng màu thương hiệu Talovin
 * (Indigo #6366F1 -> Violet #8B5CF6, Aurora Emerald, Velvet Rose).
 */

export const CHAT_THEMES = [
  {
    id: 'obsidian',
    name: 'Talovin (Mặc định)',
    tag: 'Tối giản chuẩn mực',
    bg: '#0F131F',
    headerBg: 'rgba(15, 19, 31, 0.92)',
    sidebarBg: '#131724',
    border: 'rgba(255, 255, 255, 0.08)',
    myBubbleBg: '#4F46E5',
    myBubbleText: '#ffffff',
    theirBubbleBg: '#1B2133',
    theirBubbleText: '#F1F5F9',
    senderColor: '#A5B4FC',
    accent: '#4F46E5',
    inputBg: '#151A28'
  },
  {
    id: 'slate',
    name: 'Xám Lam',
    tag: 'Trung tính dịu mắt',
    bg: '#0D1017',
    headerBg: 'rgba(13, 16, 23, 0.92)',
    sidebarBg: '#11151F',
    border: 'rgba(255, 255, 255, 0.08)',
    myBubbleBg: '#334155',
    myBubbleText: '#F8FAFC',
    theirBubbleBg: '#1A202C',
    theirBubbleText: '#E2E8F0',
    senderColor: '#94A3B8',
    accent: '#64748B',
    inputBg: '#141923'
  },
  {
    id: 'forest',
    name: 'Rêu Trầm',
    tag: 'Tự nhiên thư giãn',
    bg: '#0C1210',
    headerBg: 'rgba(12, 18, 16, 0.92)',
    sidebarBg: '#101815',
    border: 'rgba(255, 255, 255, 0.08)',
    myBubbleBg: '#2A5446',
    myBubbleText: '#F8FAFC',
    theirBubbleBg: '#16211D',
    theirBubbleText: '#E2E8F0',
    senderColor: '#86EFAC',
    accent: '#3B7A65',
    inputBg: '#131C19'
  },
  {
    id: 'espresso',
    name: 'Nâu Ấm',
    tag: 'Ấm áp nhẹ nhàng',
    bg: '#13100E',
    headerBg: 'rgba(19, 16, 14, 0.92)',
    sidebarBg: '#181411',
    border: 'rgba(255, 255, 255, 0.08)',
    myBubbleBg: '#6B4C3B',
    myBubbleText: '#FAF7F5',
    theirBubbleBg: '#221C18',
    theirBubbleText: '#F5EFEA',
    senderColor: '#D6B8A6',
    accent: '#8B634E',
    inputBg: '#1B1613'
  }
];

export const getThemeById = (themeId) => {
  return CHAT_THEMES.find(t => t.id === themeId) || CHAT_THEMES[0];
};
