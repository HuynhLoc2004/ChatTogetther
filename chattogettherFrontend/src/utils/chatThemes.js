/**
 * HỆ THỐNG CHỦ ĐỀ GIAO DIỆN PHÒNG CHAT (TALOVIN CHAT THEMES)
 * Thiết kế: Midnight Indigo-Slate (#0F121C) kết hợp bảng màu thương hiệu Talovin
 * (Indigo #6366F1 -> Violet #8B5CF6, Aurora Emerald, Velvet Rose).
 */

export const CHAT_THEMES = [
  {
    id: 'obsidian',
    name: 'Talovin Indigo (Mặc định)',
    tag: 'Signature Indigo-Violet',
    bg: '#0F121C',
    headerBg: 'rgba(19, 23, 36, 0.88)',
    sidebarBg: '#121624',
    border: 'rgba(148, 163, 184, 0.12)',
    myBubbleBg: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 100%)',
    myBubbleText: '#ffffff',
    theirBubbleBg: '#1B2133',
    theirBubbleText: '#F1F5F9',
    senderColor: '#A5B4FC',
    accent: '#6366F1',
    inputBg: '#151A28'
  },
  {
    id: 'aurora_teal',
    name: 'Aurora Emerald',
    tag: 'Ngọc Lục Bảo Sâu',
    bg: '#0B1317',
    headerBg: 'rgba(15, 25, 31, 0.88)',
    sidebarBg: '#0E171D',
    border: 'rgba(45, 212, 191, 0.14)',
    myBubbleBg: 'linear-gradient(135deg, #10B981 0%, #0D9488 100%)',
    myBubbleText: '#ffffff',
    theirBubbleBg: '#15232B',
    theirBubbleText: '#E2E8F0',
    senderColor: '#5EEAD4',
    accent: '#10B981',
    inputBg: '#121E25'
  },
  {
    id: 'sunset_rose',
    name: 'Velvet Rose',
    tag: 'Hoa Hồng Tím Ấm',
    bg: '#140F19',
    headerBg: 'rgba(25, 18, 32, 0.88)',
    sidebarBg: '#171120',
    border: 'rgba(244, 63, 94, 0.15)',
    myBubbleBg: 'linear-gradient(135deg, #F43F5E 0%, #9333EA 100%)',
    myBubbleText: '#ffffff',
    theirBubbleBg: '#221A2D',
    theirBubbleText: '#F8FAFC',
    senderColor: '#FDA4AF',
    accent: '#F43F5E',
    inputBg: '#1C1525'
  },
  {
    id: 'slate',
    name: 'Midnight Slate',
    tag: 'Xám Lam Tối Giản',
    bg: '#0D1017',
    headerBg: 'rgba(17, 21, 31, 0.9)',
    sidebarBg: '#10141E',
    border: 'rgba(148, 163, 184, 0.14)',
    myBubbleBg: 'linear-gradient(135deg, #3B82F6 0%, #6366F1 100%)',
    myBubbleText: '#ffffff',
    theirBubbleBg: '#1A202E',
    theirBubbleText: '#E2E8F0',
    senderColor: '#93C5FD',
    accent: '#3B82F6',
    inputBg: '#131824'
  }
];

export const getThemeById = (themeId) => {
  return CHAT_THEMES.find(t => t.id === themeId) || CHAT_THEMES[0];
};
