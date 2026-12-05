/**
 * TALOVIN DYNAMIC FONT & MOTION ENGINE
 * - Cho phép Admin thay đổi font chữ toàn hệ thống theo thời gian thực (Google Fonts hoặc CSS URL tùy biến).
 * - Đồng bộ nhất quán font-sans, font-body và toàn bộ component trên mọi màn hình.
 */

const FONT_STORAGE_KEY = 'talovin_active_font_cfg';
const DEFAULT_FONT_FAMILY = 'Be Vietnam Pro';

export const buildGoogleFontUrl = (fontName) => {
  const clean = (fontName || '').trim().replace(/['"]/g, '');
  if (!clean) return '';
  const encoded = clean.replace(/\s+/g, '+');
  return `https://fonts.googleapis.com/css2?family=${encoded}:wght@300;400;500;600;700;800&display=swap`;
};

export const applySystemFont = ({ fontFamily, fontUrl } = {}) => {
  if (typeof document === 'undefined') return;

  const cleanFamily = (fontFamily || '').trim().replace(/['"]/g, '') || DEFAULT_FONT_FAMILY;
  const resolvedUrl = (fontUrl || '').trim() || buildGoogleFontUrl(cleanFamily);

  // 1. Nạp stylesheet Google Fonts / Custom Font URL vào <head>
  if (resolvedUrl) {
    let linkEl = document.getElementById('talovin-dynamic-font');
    if (!linkEl) {
      linkEl = document.createElement('link');
      linkEl.id = 'talovin-dynamic-font';
      linkEl.rel = 'stylesheet';
      document.head.appendChild(linkEl);
    }
    if (linkEl.getAttribute('href') !== resolvedUrl) {
      linkEl.setAttribute('href', resolvedUrl);
    }
  }

  // 2. Đồng bộ CSS Variables trên :root để toàn hệ thống dùng chung 1 font
  const fontStack = `'${cleanFamily}', 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--font-talovin-active', fontStack);
  rootStyle.setProperty('--font-sans', fontStack);
  rootStyle.setProperty('--font-body', fontStack);
  rootStyle.setProperty('--font-mono', fontStack);
  rootStyle.fontFamily = fontStack;
  document.body.style.fontFamily = fontStack;

  // 3. Lưu cache để lần tải lại trang tiếp theo áp dụng tức thì 0ms
  try {
    localStorage.setItem(FONT_STORAGE_KEY, JSON.stringify({
      fontFamily: cleanFamily,
      fontUrl: resolvedUrl
    }));
  } catch (_) { }
};

export const initCachedSystemFont = () => {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(FONT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.fontFamily) {
        applySystemFont(parsed);
        return;
      }
    }
  } catch (_) { }
  applySystemFont({ fontFamily: DEFAULT_FONT_FAMILY });
};

export const applySystemConfigTheme = (cfg) => {
  if (!cfg || typeof cfg !== 'object') return;
  if (cfg.system_font_family || cfg.system_font_url) {
    applySystemFont({
      fontFamily: cfg.system_font_family || DEFAULT_FONT_FAMILY,
      fontUrl: cfg.system_font_url || ''
    });
  }
};
