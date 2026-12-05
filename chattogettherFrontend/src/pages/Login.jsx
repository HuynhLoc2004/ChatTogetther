import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  User, Lock, Eye, EyeOff, AlertCircle, Loader2, 
  ArrowRight 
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

  // Trình lướt ảnh dọc từ dưới lên (hỗ trợ tự động lướt, kéo chuột & vuốt tay)
  const [activeSlide, setActiveSlide] = useState(0);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingSlide, setIsDraggingSlide] = useState(false);
  const [focusSide, setFocusSide] = useState('split'); // 'split' | 'photo' | 'content'
  const dragStartYRef = useRef(null);
  const wheelLockRef = useRef(0);

  useEffect(() => {
    if (hasSeenWelcome || isDraggingSlide) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % WELCOME_SLIDES.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [hasSeenWelcome, isDraggingSlide]);

  const handleSlidePointerDown = (e) => {
    dragStartYRef.current = e.clientY;
    setIsDraggingSlide(true);
    setDragOffsetY(0);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleSlidePointerMove = (e) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    setDragOffsetY(Math.max(-140, Math.min(140, delta)));
  };

  const handleSlidePointerEnd = () => {
    if (dragStartYRef.current === null) return;
    if (dragOffsetY < -40) {
      setActiveSlide((prev) => (prev + 1) % WELCOME_SLIDES.length);
    } else if (dragOffsetY > 40) {
      setActiveSlide((prev) => (prev - 1 + WELCOME_SLIDES.length) % WELCOME_SLIDES.length);
    }
    dragStartYRef.current = null;
    setIsDraggingSlide(false);
    setDragOffsetY(0);
  };

  const handleSlideWheel = (e) => {
    const now = Date.now();
    if (now - wheelLockRef.current < 450) return;
    if (Math.abs(e.deltaY) < 18) return;
    wheelLockRef.current = now;
    if (e.deltaY > 0) {
      setActiveSlide((prev) => (prev + 1) % WELCOME_SLIDES.length);
    } else {
      setActiveSlide((prev) => (prev - 1 + WELCOME_SLIDES.length) % WELCOME_SLIDES.length);
    }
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
        {/* NỀN ẢNH TOÀN MÀN HÌNH PHÍA SAU: Lướt dọc từ dưới lên (ẩn dưới lớp kính mờ & lộ ra khi kéo chuột qua vùng sáng) */}
        <div
          className={`absolute inset-0 w-full h-full overflow-hidden touch-none select-none ${
            isDraggingSlide ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          onPointerDown={handleSlidePointerDown}
          onPointerMove={handleSlidePointerMove}
          onPointerUp={handleSlidePointerEnd}
          onPointerCancel={handleSlidePointerEnd}
          onWheel={handleSlideWheel}
        >
          <div
            className={`w-full h-full ${isDraggingSlide ? '' : 'transition-transform duration-700 ease-out'}`}
            style={{
              transform: `translateY(calc(-${activeSlide * 100}% + ${dragOffsetY}px))`
            }}
          >
            {WELCOME_SLIDES.map((slide, idx) => (
              <div key={slide.src} className="relative w-full h-full shrink-0">
                <img
                  src={slide.src}
                  alt={slide.alt}
                  draggable={false}
                  className="w-full h-full object-cover object-[50%_20%] lg:object-center pointer-events-none"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                />
              </div>
            ))}
          </div>

          {/* Lớp làm dịu vùng ảnh khi người dùng tập trung vào vùng nội dung bên trái */}
          <div
            className={`absolute inset-0 pointer-events-none transition-all duration-500 ${
              focusSide === 'content'
                ? 'bg-[#0F131F]/35 backdrop-blur-[2px]'
                : 'bg-transparent backdrop-blur-0'
            }`}
          />
        </div>

        {/* NỬA NỘI DUNG KÍNH MỜ TRONG SUỐT: Bớt đen, cho ảnh bên dưới lấp ló & tự thu gọn/mờ nhẹ khi rê chuột sang vùng ảnh */}
        <div
          onMouseEnter={() => setFocusSide('content')}
          className={`order-2 lg:order-1 relative z-10 flex flex-col justify-between px-6 sm:px-10 lg:px-14 xl:px-20 pt-5 pb-8 sm:py-10 lg:py-14 transition-all duration-500 ease-out backdrop-blur-xl border-t lg:border-t-0 lg:border-r border-white/[0.1] rounded-t-3xl lg:rounded-none ${
            focusSide === 'photo'
              ? 'lg:w-[41%] bg-[#0F131F]/58 opacity-80'
              : focusSide === 'content'
                ? 'lg:w-[53%] bg-[#0F131F]/80 opacity-100'
                : 'lg:w-[48%] bg-[#0F131F]/74 opacity-100'
          } flex-1 lg:flex-none lg:h-[100dvh]`}
        >
          {/* Logo nổi bật rõ nét */}
          <div className="flex items-center justify-between">
            <TalovinLogo size={34} showText={true} />
            {/* Nút nhỏ trên mobile để xem/thu gọn lớp kính */}
            <button
              type="button"
              onClick={() => setFocusSide((prev) => (prev === 'photo' ? 'split' : 'photo'))}
              className="lg:hidden px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.12] text-[11px] font-medium text-zinc-200 cursor-pointer"
            >
              {focusSide === 'photo' ? 'Thu gọn ảnh' : 'Xem ảnh'}
            </button>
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

        {/* VÙNG SÁNG TƯƠNG TÁC (Trên ở Mobile / Phải ở Desktop): Rê chuột hoặc kéo để lộ ảnh & lướt dọc */}
        <div
          onMouseEnter={() => setFocusSide('photo')}
          onPointerDown={handleSlidePointerDown}
          onPointerMove={handleSlidePointerMove}
          onPointerUp={handleSlidePointerEnd}
          onPointerCancel={handleSlidePointerEnd}
          onWheel={handleSlideWheel}
          className={`order-1 lg:order-2 relative z-10 w-full transition-all duration-500 ease-out shrink-0 touch-none select-none ${
            focusSide === 'photo'
              ? 'h-[58dvh] lg:h-[100dvh] lg:flex-1'
              : 'h-[43dvh] sm:h-[46dvh] lg:h-[100dvh] lg:flex-1'
          } ${isDraggingSlide ? 'cursor-grabbing' : 'cursor-grab'}`}
        >
          {/* Nhãn mô tả ngắn gọn ở góc dưới vùng ảnh */}
          <div className="absolute bottom-5 left-4 right-12 lg:bottom-8 lg:left-8 pointer-events-none">
            <span className="inline-block px-3 py-1.5 rounded-xl bg-[#0F131F]/60 backdrop-blur-sm border border-white/15 text-xs font-medium text-white">
              {WELCOME_SLIDES[activeSlide].label}
            </span>
          </div>

          {/* Chấm chỉ báo lướt dọc bên phải */}
          <div
            className="absolute right-3.5 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {WELCOME_SLIDES.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Xem khoảnh khắc ${idx + 1}`}
                className={`w-1.5 rounded-full transition-all cursor-pointer ${
                  activeSlide === idx
                    ? 'h-6 bg-white'
                    : 'h-1.5 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. FORM ĐĂNG NHẬP / ĐĂNG KÝ: MODERN DARK CRAFT (ARC / RAYCAST STYLE)
  // =========================================================================
  return (
    <div className="min-h-[100dvh] w-full bg-[#0F131F] text-[#F4F4F5] flex flex-col justify-center items-center px-4 py-8 select-none relative overflow-hidden font-sans animate-in fade-in duration-300">
      {/* Khối thẻ trung tâm */}
      <div className="w-full max-w-[420px] bg-[#151A28] rounded-2xl border border-white/[0.08] shadow-2xl p-6 sm:p-8 relative z-10 animate-in zoom-in-95 duration-200">
        
        {/* Phần đầu thẻ: Logo Talovin + Trạng thái Sảnh */}
        <div className="flex items-center justify-between pb-4">
          <div className="flex items-center gap-2.5">
            <TalovinLogo size={30} showText={true} />
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1D2335] border border-white/[0.08] text-zinc-300 text-[11px] font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>Sảnh đang mở</span>
          </div>
        </div>

        {/* AUDIO VISUALIZER */}
        <div className="flex items-center justify-center gap-1.5 h-7 my-3 select-none" aria-hidden="true">
          {AUDIO_BAR_HEIGHTS.map((height, i) => (
            <span
              key={i}
              className="w-[2.5px] rounded-full bg-zinc-400/50"
              style={{
                height: `${height}px`,
                animation: 'talovinWave 1.4s ease-in-out infinite',
                animationDelay: `${(i * 0.08).toFixed(2)}s`
              }}
            />
          ))}
        </div>

        {/* Dòng giới thiệu */}
        <p className="text-[13px] text-zinc-400 text-center font-normal leading-relaxed mb-6">
          Trò chuyện, gửi voice 5s và nghe nhạc cùng nhau.
        </p>

        {/* Thông báo lỗi nếu có */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-start gap-2.5 text-rose-300 text-xs leading-relaxed">
            <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>{error}</span>
          </div>
        )}

        {/* Form Đăng nhập / Đăng ký */}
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
                className="w-full h-11 pl-10 pr-3.5 bg-[#0F131F] border border-white/[0.08] hover:border-white/[0.15] focus:border-white/25 rounded-xl text-sm text-[#F4F4F5] placeholder-zinc-500 outline-none transition-colors"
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
                className="w-full h-11 pl-10 pr-10 bg-[#0F131F] border border-white/[0.08] hover:border-white/[0.15] focus:border-white/25 rounded-xl text-sm text-[#F4F4F5] placeholder-zinc-500 outline-none transition-colors"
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
            <div className="p-2.5 rounded-xl bg-[#1D2335] border border-white/[0.08] text-zinc-300 text-[11px] leading-relaxed">
              Máy chủ đang được đánh thức, vui lòng giữ trang trong giây lát...
            </div>
          )}

          {/* Nút bấm chính */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 mt-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 size={16} className="animate-spin text-white" strokeWidth={2} />
                <span>{isRegisterMode ? 'Đang tạo tài khoản...' : 'Đang vào Sảnh...'}</span>
              </>
            ) : (
              <span>{isRegisterMode ? 'Tạo tài khoản và vào Sảnh' : 'Tiếp tục vào Sảnh'}</span>
            )}
          </button>
        </form>

        {/* Đường phân cách mảnh */}
        <div className="relative flex items-center justify-center my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-white/[0.06]" />
          </div>
          <span className="relative px-3 bg-[#151A28] text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
            hoặc
          </span>
        </div>

        {/* Nút chuyển đổi Đăng nhập / Đăng ký */}
        <button
          type="button"
          onClick={() => {
            setIsRegisterMode(!isRegisterMode);
            setError('');
          }}
          className="w-full h-10 rounded-xl bg-[#1D2335] hover:bg-[#252C42] border border-white/[0.08] text-xs font-medium text-zinc-200 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
        >
          {isRegisterMode ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Tạo tài khoản mới'}
        </button>
      </div>

      {/* Footer */}
      <div className="mt-6 text-center text-[11px] text-zinc-500 relative z-10">
        Talovin · Social Lounge
      </div>

      <style>{`
        @keyframes talovinWave {
          0%, 100% { transform: scaleY(0.4); opacity: 0.35; }
          50% { transform: scaleY(1); opacity: 0.85; }
        }
      `}</style>
    </div>
  );
};

export default Login;
