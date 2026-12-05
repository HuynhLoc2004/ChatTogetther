import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  User, Lock, Eye, EyeOff, AlertCircle, Loader2, 
  ArrowRight, Sparkles, Mic, Music, Radio 
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import TalovinLogo from '../components/TalovinLogo';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

// 16 thanh Audio Visualizer chuẩn cho hiệu ứng âm thanh trên form đăng nhập
const AUDIO_BAR_HEIGHTS = [10, 18, 26, 14, 30, 22, 12, 28, 16, 24, 8, 20, 28, 14, 18, 10];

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
        className={`min-h-[100dvh] w-full bg-[#0F131F] text-[#F4F4F5] flex flex-col justify-between relative overflow-x-hidden select-none font-sans transition-all duration-300 ease-out ${
          isExitingWelcome ? 'opacity-0 scale-[0.98] pointer-events-none' : 'opacity-100 scale-100'
        }`}
      >
        {/* Top Navigation / Brand Bar */}
        <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-5 sm:pt-7 pb-2 flex items-center justify-between">
          <TalovinLogo size={28} showText={true} />
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#151A28] border border-white/[0.08] text-[11px] sm:text-xs font-medium text-zinc-400">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />
            <span>Social Audio Lounge</span>
          </span>
        </header>

        {/* Main Responsive Editorial Split Layout */}
        <main className="flex-1 flex items-center w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 sm:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center w-full">

            {/* Left Column (Desktop) / Bottom (Mobile): Editorial Copy, Matte Chips & CTAs */}
            <div className="order-2 lg:order-1 lg:col-span-5 flex flex-col items-start text-left">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#151A28] border border-white/[0.08] text-[11px] font-medium text-indigo-300 mb-4">
                <Sparkles size={13} strokeWidth={2} />
                <span>Không gian kết nối toàn cầu</span>
              </div>

              <h1 className="text-[28px] sm:text-4xl lg:text-[42px] font-bold text-white tracking-tight leading-[1.18] mb-3.5 font-sans">
                Bắt đúng tần số.
                <br />
                Chuyện gì cũng dễ mở lời.
              </h1>

              <p className="text-sm sm:text-[15px] text-zinc-400 leading-relaxed max-w-md mb-6 font-sans">
                Gửi nhanh đoạn voice 5 giây, nghe chung một giai điệu và trò chuyện tự nhiên cùng bạn bè ở khắp mọi nơi.
              </p>

              {/* 3 Flat Matte Feature Chips */}
              <div className="flex flex-wrap items-center gap-2 mb-7">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#151A28] border border-white/[0.08] text-xs font-medium text-zinc-200">
                  <Mic size={13} className="text-indigo-400" strokeWidth={2} />
                  <span>Voice 5s</span>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#151A28] border border-white/[0.08] text-xs font-medium text-zinc-200">
                  <Music size={13} className="text-indigo-400" strokeWidth={2} />
                  <span>Nghe nhạc chung</span>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#151A28] border border-white/[0.08] text-xs font-medium text-zinc-200">
                  <Radio size={13} className="text-indigo-400" strokeWidth={2} />
                  <span>Radar FM</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handleEnterApp(true)}
                  className="h-11 sm:h-12 px-6 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-sm transition-colors active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Bắt đầu khám phá</span>
                  <ArrowRight size={16} strokeWidth={2} />
                </button>

                <button
                  type="button"
                  onClick={() => handleEnterApp(false)}
                  className="h-11 sm:h-12 px-5 rounded-xl bg-[#1D2335] hover:bg-[#252C42] border border-white/[0.08] text-zinc-200 font-medium text-sm transition-colors active:scale-[0.99] cursor-pointer flex items-center justify-center"
                >
                  Tôi đã có tài khoản
                </button>
              </div>
            </div>

            {/* Right Column (Desktop) / Top (Mobile): Global Community Showcase Card */}
            <div className="order-1 lg:order-2 lg:col-span-7 w-full">
              <div className="rounded-2xl bg-[#151A28] border border-white/[0.08] overflow-hidden">
                <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden bg-[#0F131F]">
                  <img
                    src="/talovin-global-intro.jpg"
                    alt="Cộng đồng Talovin kết nối từ nhiều quốc gia"
                    className="w-full h-full object-cover object-center"
                    loading="eager"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#151A28] via-[#151A28]/20 to-transparent pointer-events-none" />

                  {/* Subtle Brand Tag on Image */}
                  <div className="absolute top-3.5 left-3.5 sm:top-4 sm:left-4 px-2.5 py-1.5 rounded-lg bg-[#0F131F]/85 border border-white/[0.1] flex items-center">
                    <TalovinLogo size={18} showText={true} />
                  </div>
                </div>

                {/* Clean Matte Card Footer */}
                <div className="px-4 sm:px-5 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#151A28]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-2 h-2 rounded-full bg-[#4F46E5] shrink-0" />
                    <span className="text-xs sm:text-sm font-medium text-zinc-200 truncate">
                      Kết nối đa quốc gia • Âm thanh &amp; Khoảnh khắc thực
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                    talovin.lounge
                  </span>
                </div>
              </div>
            </div>

          </div>
        </main>

        {/* Subtle Footer */}
        <footer className="w-full max-w-6xl mx-auto px-5 sm:px-8 pb-5 pt-2 flex items-center justify-between text-[11px] text-zinc-500">
          <span>Talovin — Social Audio Lounge</span>
          <span>Voice • Music • Community</span>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // 2. FORM ĐĂNG NHẬP / ĐĂNG KÝ: MODERN DARK CRAFT (ARC / RAYCAST STYLE)
  // =========================================================================
  return (
    <div className="min-h-[100dvh] w-full bg-[#08090C] text-[#F4F4F5] flex flex-col justify-center items-center px-4 py-8 select-none relative overflow-hidden font-sans animate-in fade-in duration-300">
      {/* 1. Nguồn sáng khuếch tán cực dịu từ đỉnh màn hình xuống */}
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse 60% 40% at 50% 0%, rgba(255,255,255,0.06), transparent)'
        }}
      />

      {/* 2. Khối thẻ trung tâm (w-full max-w-[420px]) có chiều sâu vật lý */}
      <div className="w-full max-w-[420px] bg-[#11131A] rounded-2xl border-t border-white/[0.14] border-x border-b border-white/[0.06] shadow-[0_24px_64px_rgba(0,0,0,0.75)] p-6 sm:p-8 relative z-10 animate-in zoom-in-95 duration-200">
        
        {/* Phần đầu thẻ: Logo Talovin + Status Pill "Sảnh đang mở" */}
        <div className="flex items-center justify-between pb-4">
          <div className="flex items-center gap-2.5">
            <TalovinLogo size={30} showText={true} />
          </div>

          {/* Viên thuốc trạng thái nhịp nhẹ */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-medium tracking-tight">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Sảnh đang mở</span>
          </div>
        </div>

        {/* AUDIO VISUALIZER: 16 thanh dọc màu trắng mờ đóng vai trò đường phân cách nghệ thuật */}
        <div className="flex items-center justify-center gap-1.5 h-7 my-3 select-none" aria-hidden="true">
          {AUDIO_BAR_HEIGHTS.map((height, i) => (
            <span
              key={i}
              className="w-[2.5px] rounded-full bg-white/40"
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
            <label className="block text-xs font-medium text-zinc-400">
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
                className="w-full h-11 pl-10 pr-3.5 bg-[#090A0E] border border-white/[0.08] hover:border-white/[0.14] focus:border-white/30 focus:ring-1 focus:ring-white/20 rounded-xl text-sm text-[#F4F4F5] placeholder-zinc-600 outline-none transition-all shadow-inner"
              />
            </div>
          </div>

          {/* Ô nhập Mật khẩu */}
          <div className="space-y-1.5 text-left">
            <label className="block text-xs font-medium text-zinc-400">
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
                className="w-full h-11 pl-10 pr-10 bg-[#090A0E] border border-white/[0.08] hover:border-white/[0.14] focus:border-white/30 focus:ring-1 focus:ring-white/20 rounded-xl text-sm text-[#F4F4F5] placeholder-zinc-600 outline-none transition-all shadow-inner"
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
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200/90 text-[11px] leading-relaxed">
              Máy chủ đang được đánh thức, vui lòng giữ trang trong giây lát...
            </div>
          )}

          {/* Nút bấm chính */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 mt-2 rounded-xl bg-[#F4F4F5] hover:bg-white text-[#09090B] font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 size={16} className="animate-spin text-[#09090B]" strokeWidth={2} />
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
          <span className="relative px-3 bg-[#11131A] text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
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
          className="w-full h-10 rounded-xl bg-transparent hover:bg-white/[0.04] border border-white/[0.08] hover:border-white/[0.14] text-xs font-medium text-zinc-300 hover:text-white transition-all cursor-pointer flex items-center justify-center"
        >
          {isRegisterMode ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Tạo tài khoản mới'}
        </button>
      </div>

      {/* Footer */}
      <div className="mt-6 text-center text-[11px] text-zinc-600 font-mono tracking-tight relative z-10">
        Talovin · Social Lounge & Real-time Audio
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
