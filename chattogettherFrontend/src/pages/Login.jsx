import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  User, Lock, Eye, EyeOff, AlertCircle, Loader2, 
  ArrowRight, ArrowLeft 
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import TalovinLogo from '../components/TalovinLogo';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

// 16 thanh Audio Visualizer chuẩn cho hiệu ứng âm thanh trên form đăng nhập
const AUDIO_BAR_HEIGHTS = [10, 18, 26, 14, 30, 22, 12, 28, 16, 24, 8, 20, 28, 14, 18, 10];

// Danh sách ảnh khoảnh khắc lướt dọc từ dưới lên trên màn hình chào đón
const WELCOME_SLIDES = [
  {
    src: '/talovin-crowd-banner.jpg',
    alt: 'Cộng đồng Talovin kết nối tự nhiên cùng mọi người',
    label: 'Kết nối tự nhiên cùng cộng đồng'
  },
  {
    src: '/talovin-slide-2.jpg',
    alt: 'Nghe nhạc và chia sẻ khoảnh khắc trên phố',
    label: 'Nghe chung một giai điệu mọi lúc'
  },
  {
    src: '/talovin-slide-3.jpg',
    alt: 'Gửi nhanh đoạn voice 5s và trò chuyện',
    label: 'Gửi nhanh voice 5s & mở lời dễ dàng'
  }
];

// Helper giải mã & kiểm tra JWT token còn hạn sử dụng
const isTokenValid = (token) => {
  if (!token || typeof token !== 'string') return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1]));
    if (!payload.exp) return true;
    return payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
};

const Login = () => {
  const { updateCurrentUser, refreshProfile } = useAuth();
  const navigate = useNavigate();

  // Kiểm tra cờ xem màn hình Welcome Intro lần đầu
  const [hasSeenWelcome, setHasSeenWelcome] = useState(() => {
    return localStorage.getItem('talovin_welcome_seen') === 'true';
  });
  const [isExitingWelcome, setIsExitingWelcome] = useState(false);

  // Trạng thái Form Đăng nhập / Đăng ký
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [formData, setFormData] = useState({ account: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [slowMessage, setSlowMessage] = useState(false);

  const elapsedTimerRef = useRef(null);

  // Tự động vào Sảnh chính nếu token còn hạn
  useEffect(() => {
    const token = localStorage.getItem('accesstoken');
    if (token && isTokenValid(token)) {
      navigate('/', { replace: true });
    }
  }, [navigate]);

  // Làm ấm máy chủ ngay khi mở màn hình
  useEffect(() => {
    axiosClient.get('/ping').catch(() => {});
  }, []);

  // Trình lướt ảnh xếp chồng 120fps (GPU transform + opacity trực tiếp qua ref, không re-render React khi cuộn)
  const [isUserInteracting, setIsUserInteracting] = useState(false);
  const [focusSide, setFocusSide] = useState('split'); // 'split' | 'photo' | 'content'
  const photoScrollRef = useRef(null);
  const slideLayerRefs = useRef([]);
  const slideDimRefs = useRef([]);
  const pointerDragRef = useRef({ active: false, startY: 0, startScrollTop: 0 });
  const scrollRafRef = useRef(null);

  const applySlideTransforms = (progress) => {
    WELCOME_SLIDES.forEach((_, idx) => {
      const layerEl = slideLayerRefs.current[idx];
      const dimEl = slideDimRefs.current[idx];
      if (!layerEl) return;
      const delta = progress - idx;
      const isIncoming = delta < 0;
      const translatePct = isIncoming ? Math.min(100, Math.abs(delta) * 100) : 0;
      const coverRatio = isIncoming ? 0 : Math.min(1, Math.max(0, delta));
      const scaleVal = 1 - coverRatio * 0.05;
      layerEl.style.transform = `translate3d(0, ${translatePct.toFixed(2)}%, 0) scale(${scaleVal.toFixed(4)})`;
      if (dimEl) {
        dimEl.style.opacity = String((coverRatio * 0.75).toFixed(3));
      }
    });
  };

  useEffect(() => {
    if (!hasSeenWelcome) {
      applySlideTransforms(0);
    }
  }, [hasSeenWelcome]);

  const handlePhotoScroll = () => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = photoScrollRef.current;
      if (!el || !el.clientHeight) return;
      applySlideTransforms(el.scrollTop / el.clientHeight);
    });
  };

  useEffect(() => {
    if (hasSeenWelcome || isUserInteracting) return;
    const timer = setInterval(() => {
      const el = photoScrollRef.current;
      if (!el || !el.clientHeight) return;
      const currentIdx = Math.round(el.scrollTop / el.clientHeight);
      const nextIdx = (currentIdx + 1) % WELCOME_SLIDES.length;
      el.scrollTo({
        top: nextIdx * el.clientHeight,
        behavior: 'smooth'
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [hasSeenWelcome, isUserInteracting]);

  const handleSlidePointerDown = (e) => {
    // Trên màn hình cảm ứng, để trình duyệt tự cuộn native 120fps mượt nhất
    if (e.pointerType === 'touch') return;
    const el = photoScrollRef.current;
    if (!el) return;
    pointerDragRef.current = {
      active: true,
      startY: e.clientY,
      startScrollTop: el.scrollTop
    };
    setIsUserInteracting(true);
  };

  const handleSlidePointerMove = (e) => {
    if (!pointerDragRef.current.active) return;
    const el = photoScrollRef.current;
    if (!el) return;
    const deltaY = e.clientY - pointerDragRef.current.startY;
    el.scrollTop = pointerDragRef.current.startScrollTop - deltaY;
  };

  const handleSlidePointerEnd = () => {
    if (!pointerDragRef.current.active) return;
    pointerDragRef.current.active = false;
    setIsUserInteracting(false);
    const el = photoScrollRef.current;
    if (!el || !el.clientHeight) return;
    const targetIdx = Math.round(el.scrollTop / el.clientHeight);
    el.scrollTo({
      top: targetIdx * el.clientHeight,
      behavior: 'smooth'
    });
  };

  // Chuyển mượt 350ms từ Welcome Intro sang Form Đăng nhập / Đăng ký
  const handleEnterApp = (forRegister = false) => {
    if (isExitingWelcome) return;
    setIsExitingWelcome(true);
    setTimeout(() => {
      localStorage.setItem('talovin_welcome_seen', 'true');
      setIsRegisterMode(forRegister);
      setHasSeenWelcome(true);
      setIsExitingWelcome(false);
    }, 350);
  };

  // Xử lý gửi Form Đăng nhập / Đăng ký
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.account.trim() || !formData.password) {
      setError('Vui lòng nhập đầy đủ tài khoản và mật khẩu.');
      return;
    }

    setError('');
    setSubmitting(true);
    setSlowMessage(false);

    const timer = setTimeout(() => {
      setSlowMessage(true);
    }, 2500);

    try {
      if (isRegisterMode) {
        // Luồng Đăng ký tài khoản mới
        const res = await axiosClient.post('/users/create', {
          account: formData.account.trim(),
          password: formData.password
        });
        clearTimeout(timer);

        if (res.status === 200) {
          toast.success('Đăng ký thành công! Hãy đăng nhập để vào Sảnh.');
          setIsRegisterMode(false);
        }
      } else {
        // Luồng Đăng nhập
        const response = await axiosClient.post('/auth/login', {
          account: formData.account.trim(),
          password: formData.password
        });

        clearTimeout(timer);
        if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);

        if (response.status === 200) {
          const { token, refreshToken } = response.data.data;
          localStorage.setItem('accesstoken', token);
          if (refreshToken) {
            localStorage.setItem('refreshToken', refreshToken);
          }

          localStorage.setItem('talovin_intro_seen', 'true');
          localStorage.setItem('talovin_has_seen_onboarding', 'true');
          localStorage.setItem('talovin_welcome_seen', 'true');
          localStorage.removeItem('talovin_cached_posts');
          localStorage.removeItem('hasCheckedActiveRoom');
          sessionStorage.removeItem('talovin_active_room_session');
          localStorage.removeItem('talovin_active_room_session');

          try {
            const payloadBase64 = token.split('.')[1];
            const decodedPayload = JSON.parse(atob(payloadBase64));
            const userId = decodedPayload.user_id;
            const userAccount = decodedPayload.sub || formData.account.trim();

            if (userId) localStorage.setItem('user_id', userId);
            if (userAccount) {
              localStorage.setItem('account', userAccount);
              localStorage.setItem('username', userAccount);
              localStorage.setItem('nickname', userAccount);
            }
            if (userId || userAccount) {
              updateCurrentUser({
                id: userId,
                account: userAccount,
                username: userAccount,
                nickname: userAccount
              });
              refreshProfile().catch(() => {});
            }
          } catch (_) {}

          sessionStorage.setItem('hasCheckedActiveRoom', 'true');
          navigate('/', { replace: true });
        }
      }
    } catch (err) {
      if (err.response) {
        const status = err.response.status;
        if (status === 401 || status === 400) {
          setError(isRegisterMode ? (err.response.data?.message || 'Tài khoản đã tồn tại!') : 'Tài khoản hoặc mật khẩu không chính xác!');
        } else if (status === 404) {
          setError('Tài khoản không tồn tại trên hệ thống!');
        } else if (status === 429) {
          setError(err.response.data?.message || 'Bạn đang thao tác quá nhanh. Vui lòng đợi 30 giây rồi thử lại!');
        } else {
          setError(err.response.data?.message || 'Đã có lỗi xảy ra trong quá trình xác thực!');
        }
      } else {
        setError('Máy chủ đang khởi động từ chế độ ngủ. Vui lòng đợi khoảng 30 - 45 giây rồi thử lại!');
      }
    } finally {
      clearTimeout(timer);
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
      setSubmitting(false);
      setSlowMessage(false);
    }
  };

  // =========================================================================
  // 1. MÀN HÌNH WELCOME INTRO: CỤM 3 THẺ KÍNH MỜ XẾP CHỒNG NGHỆ THUẬT & ÁNH SÁNG ẤM
  // =========================================================================
  if (!hasSeenWelcome) {
    return (
      <div
        onMouseLeave={() => setFocusSide('split')}
        className={`min-h-[100dvh] w-full bg-[#0F131F] text-white flex flex-col lg:flex-row relative overflow-hidden select-none font-sans transition-all duration-300 ease-out ${
          isExitingWelcome ? 'opacity-0 scale-[0.98] pointer-events-none' : 'opacity-100 scale-100'
        }`}
      >
        {/* NỀN ẢNH XẾP CHỒNG: Trên mobile vừa khít nửa trên để không bị cắt mặt người & cuộn đúng tỉ lệ 1:1 */}
        <div className="absolute inset-x-0 top-0 h-[48dvh] sm:h-[50dvh] lg:inset-0 lg:h-full overflow-hidden pointer-events-none">
          {WELCOME_SLIDES.map((slide, idx) => (
            <div
              key={slide.src}
              ref={(el) => { slideLayerRefs.current[idx] = el; }}
              className="absolute inset-0 w-full h-full will-change-transform"
              style={{
                zIndex: idx + 1,
                transform: idx === 0 ? 'translate3d(0, 0%, 0) scale(1)' : 'translate3d(0, 100%, 0) scale(1)'
              }}
            >
              <img
                src={slide.src}
                alt={slide.alt}
                draggable={false}
                className="w-full h-full object-cover object-[50%_22%] lg:object-center"
                loading="eager"
                decoding="async"
              />
              {/* Lớp phủ làm mờ/dịu ảnh bị đè phía dưới bằng GPU opacity */}
              <div
                ref={(el) => { slideDimRefs.current[idx] = el; }}
                className="absolute inset-0 bg-[#0F131F] pointer-events-none"
                style={{ opacity: 0 }}
              />
            </div>
          ))}

          {/* Chuyển sắc cực nhẹ ở mép dưới trên mobile */}
          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0F131F] to-transparent lg:hidden z-10 pointer-events-none" />

          {/* Lớp làm dịu vùng ảnh khi người dùng tập trung vào vùng nội dung bên trái (Desktop) */}
          <div
            className={`hidden lg:block absolute inset-0 z-10 pointer-events-none transition-opacity duration-300 ${
              focusSide === 'content' ? 'bg-[#0F131F]/35 opacity-100' : 'opacity-0'
            }`}
          />
        </div>

        {/* NỬA NỘI DUNG: Matte sạch sẽ trên Mobile / Kính mờ tương tác trên Desktop */}
        <div
          onMouseEnter={() => setFocusSide('content')}
          className={`order-2 lg:order-1 relative z-20 flex flex-col justify-between px-6 sm:px-10 lg:px-14 xl:px-20 pt-4 pb-8 sm:py-10 lg:py-14 transition-[width,background-color,opacity] duration-300 ease-out bg-[#0F131F] lg:backdrop-blur-xl border-t lg:border-t-0 lg:border-r border-white/[0.08] ${
            focusSide === 'photo'
              ? 'lg:w-[41%] lg:bg-[#0F131F]/58 lg:opacity-85'
              : focusSide === 'content'
                ? 'lg:w-[53%] lg:bg-[#0F131F]/80 lg:opacity-100'
                : 'lg:w-[48%] lg:bg-[#0F131F]/74 lg:opacity-100'
          } flex-1 lg:flex-none lg:h-[100dvh]`}
        >
          {/* Logo nổi bật rõ nét */}
          <div className="flex items-center">
            <TalovinLogo size={34} showText={true} />
          </div>

          {/* Nội dung chính */}
          <div className="my-auto py-5 lg:py-0 max-w-md">
            <h1 className="text-[28px] sm:text-4xl lg:text-[44px] font-bold text-white tracking-tight leading-[1.16] mb-3.5 font-sans">
              Bắt đúng tần số.
              <br />
              Chuyện gì cũng dễ mở lời.
            </h1>

            <p className="text-sm sm:text-[15px] text-zinc-200/85 leading-relaxed mb-7 font-sans">
              Kết nối giọng nói, âm nhạc và khoảnh khắc cùng mọi người.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handleEnterApp(true)}
                className="h-12 px-7 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-sm transition-colors active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Bắt đầu khám phá</span>
                <ArrowRight size={16} strokeWidth={2} />
              </button>

              <button
                type="button"
                onClick={() => handleEnterApp(false)}
                className="h-12 px-6 rounded-xl bg-[#1D2335]/85 hover:bg-[#252C42] border border-white/[0.12] text-zinc-100 font-medium text-sm transition-colors active:scale-[0.99] cursor-pointer flex items-center justify-center"
              >
                Đăng nhập
              </button>
            </div>
          </div>

          <div className="text-[11px] text-zinc-400">
            Talovin Social Lounge
          </div>
        </div>

        {/* VÙNG CUỘN MƯỢT TƯƠNG TÁC (Trên ở Mobile / Phải ở Desktop) */}
        <div
          ref={photoScrollRef}
          onScroll={handlePhotoScroll}
          onMouseEnter={() => setFocusSide('photo')}
          onPointerDown={handleSlidePointerDown}
          onPointerMove={handleSlidePointerMove}
          onPointerUp={handleSlidePointerEnd}
          onPointerCancel={handleSlidePointerEnd}
          className={`order-1 lg:order-2 relative z-20 w-full h-[48dvh] sm:h-[50dvh] lg:h-[100dvh] lg:flex-1 overflow-y-auto snap-y snap-proximity no-scrollbar shrink-0 select-none ${
            isUserInteracting ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {WELCOME_SLIDES.map((slide) => (
            <div key={slide.src} className="w-full h-full snap-start relative shrink-0">
              <div className="absolute bottom-5 left-4 lg:bottom-8 lg:left-8 pointer-events-none">
                <span className="inline-block px-3 py-1.5 rounded-xl bg-[#0F131F]/55 backdrop-blur-sm border border-white/15 text-xs font-medium text-white">
                  {slide.label}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. FORM ĐĂNG NHẬP / ĐĂNG KÝ: EDITORIAL SPLIT ĐỒNG BỘ VỚI WELCOME
  // =========================================================================
  return (
    <div className="min-h-[100dvh] w-full bg-[#0F131F] text-[#F4F4F5] flex flex-col lg:grid lg:grid-cols-2 select-none relative overflow-x-hidden font-sans animate-in fade-in duration-300">
      {/* CỘT FORM (Full màn hình trên Mobile / Nửa trái trên Desktop) */}
      <div className="flex-1 flex flex-col justify-between px-6 sm:px-10 lg:px-14 xl:px-20 py-7 sm:py-10 lg:py-14 bg-[#0F131F]">
        {/* Header: Logo + Nút Quay lại */}
        <div className="flex items-center justify-between gap-3">
          <TalovinLogo size={32} showText={true} />
          <button
            type="button"
            onClick={() => {
              setHasSeenWelcome(false);
              setError('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#151A28] hover:bg-[#1D2335] border border-white/[0.08] text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Quay lại</span>
          </button>
        </div>

        {/* Nội dung Form không đóng hộp nặng nề */}
        <div className="my-auto py-8 lg:py-0 w-full max-w-md mx-auto lg:mx-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-2 font-sans">
            {isRegisterMode ? 'Tạo tài khoản mới.' : 'Chào mừng trở lại.'}
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed mb-7">
            {isRegisterMode
              ? 'Tham gia sảnh âm thanh, kết nối và chia sẻ khoảnh khắc cùng mọi người.'
              : 'Đăng nhập để tiếp tục trò chuyện và nghe nhạc cùng bạn bè.'}
          </p>

          {/* Thông báo lỗi nếu có */}
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-start gap-2.5 text-rose-300 text-xs leading-relaxed">
              <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Ô nhập Tài khoản */}
            <div className="space-y-1.5 text-left">
              <label className="block text-xs font-medium text-zinc-300">
                Tài khoản
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-zinc-500 pointer-events-none">
                  <User size={16} strokeWidth={1.75} />
                </div>
                <input
                  type="text"
                  name="account"
                  autoComplete="username"
                  required
                  placeholder="Nhập tên tài khoản"
                  value={formData.account}
                  onChange={(e) => setFormData({ ...formData, account: e.target.value })}
                  className="w-full h-12 pl-10 pr-3.5 bg-[#151A28] border border-white/[0.08] hover:border-white/[0.15] focus:border-white/25 rounded-xl text-sm text-[#F4F4F5] placeholder-zinc-500 outline-none transition-colors"
                />
              </div>
            </div>

            {/* Ô nhập Mật khẩu */}
            <div className="space-y-1.5 text-left">
              <label className="block text-xs font-medium text-zinc-300">
                Mật khẩu
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-zinc-500 pointer-events-none">
                  <Lock size={16} strokeWidth={1.75} />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={isRegisterMode ? "new-password" : "current-password"}
                  required
                  placeholder="Nhập mật khẩu"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full h-12 pl-10 pr-10 bg-[#151A28] border border-white/[0.08] hover:border-white/[0.15] focus:border-white/25 rounded-xl text-sm text-[#F4F4F5] placeholder-zinc-500 outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                </button>
              </div>
            </div>

            {/* Thông báo đánh thức máy chủ */}
            {slowMessage && (
              <div className="p-3 rounded-xl bg-[#151A28] border border-white/[0.08] text-zinc-300 text-xs leading-relaxed">
                Máy chủ đang được đánh thức, vui lòng giữ trang trong giây lát...
              </div>
            )}

            {/* Nút bấm chính */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 mt-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin text-white" strokeWidth={2} />
                  <span>{isRegisterMode ? 'Đang tạo tài khoản...' : 'Đang vào Sảnh...'}</span>
                </>
              ) : (
                <span>{isRegisterMode ? 'Tạo tài khoản và vào Sảnh' : 'Đăng nhập'}</span>
              )}
            </button>
          </form>

          {/* Chuyển chế độ Đăng nhập / Đăng ký */}
          <div className="mt-6 text-center sm:text-left">
            <button
              type="button"
              onClick={() => {
                setIsRegisterMode(!isRegisterMode);
                setError('');
              }}
              className="text-xs sm:text-sm text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              {isRegisterMode ? (
                <>Đã có tài khoản? <span className="text-white font-medium underline underline-offset-4">Đăng nhập</span></>
              ) : (
                <>Chưa có tài khoản? <span className="text-white font-medium underline underline-offset-4">Đăng ký ngay</span></>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="text-[11px] text-zinc-500">
          Talovin Social Lounge
        </div>
      </div>

      {/* NỬA PHẢI TRÊN DESKTOP: Ảnh cộng đồng đồng bộ liền mạch */}
      <div className="hidden lg:block relative h-[100dvh] overflow-hidden bg-[#151A28]">
        <img
          src="/talovin-crowd-banner.jpg"
          alt="Cộng đồng Talovin"
          className="w-full h-full object-cover object-center"
          loading="eager"
          decoding="async"
        />
        <div className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#0F131F] to-transparent pointer-events-none" />
      </div>
    </div>
  );
};

export default Login;
