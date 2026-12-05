import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  X, Dices, Share2, Sparkles, Plus, Loader2,
  RotateCw, Flame, MessageSquareQuote, ChevronLeft, ChevronRight, Send, Users
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import toast from 'react-hot-toast';

const FISHER_YATES_SHUFFLE = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

export const ChallengeDeckModal = ({ isOpen, onClose, onShareToFeed }) => {
  const [allCards, setAllCards] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [currentChallenge, setCurrentChallenge] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState('discover'); // 'discover' | 'contribute'

  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionCategory, setNewQuestionCategory] = useState('DEEP_TALK');
  const [isSubmittingNew, setIsSubmittingNew] = useState(false);

  const chipScrollRef = useRef(null);

  const getQueue = (catKey) => {
    try {
      const raw = localStorage.getItem(`talovin_spark_queue_${catKey}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveQueue = (catKey, ids) => {
    try {
      localStorage.setItem(`talovin_spark_queue_${catKey}`, JSON.stringify(ids));
    } catch { }
  };

  // Danh mục động trích xuất từ kho thẻ + nguồn cộng đồng
  const categories = useMemo(() => {
    const map = new Map();
    allCards.forEach(c => {
      const key = c.category || 'COMMUNITY';
      const label = c.categoryName || c.category || 'Cộng đồng';
      if (!map.has(key)) {
        map.set(key, { key, label, color: c.badgeColor || '#818cf8' });
      }
    });
    return [{ key: 'ALL', label: 'Tất cả', color: '#818cf8' }, ...Array.from(map.values())];
  }, [allCards]);

  // Thuật toán Fisher-Yates Shuffled Queue: đảm bảo không bao giờ trùng lặp cho đến khi đi hết 100% bộ thẻ
  const pickCardFromPool = useCallback((cardsList, catKey, currentId) => {
    if (!cardsList || cardsList.length === 0) return null;

    let pool = catKey === 'ALL' ? cardsList : cardsList.filter(c => c.category === catKey);
    if (pool.length === 0) pool = cardsList;

    const poolIds = new Set(pool.map(c => c.id));
    let queue = getQueue(catKey).filter(id => poolIds.has(id) && id !== currentId);

    if (queue.length === 0) {
      const freshPool = pool.filter(c => c.id !== currentId);
      const source = freshPool.length > 0 ? freshPool : pool;
      queue = FISHER_YATES_SHUFFLE(source.map(c => c.id));
    }

    const nextId = queue.shift();
    saveQueue(catKey, queue);
    return pool.find(c => c.id === nextId) || pool[0];
  }, []);

  const drawCard = useCallback((catKey = selectedCategory) => {
    if (allCards.length === 0 || isShuffling) return;
    setIsShuffling(true);
    const picked = pickCardFromPool(allCards, catKey, currentChallenge?.id);

    setTimeout(() => {
      if (picked) {
        const currentCount = picked.drawCount ?? picked.usageCount ?? 0;
        setCurrentChallenge({
          ...picked,
          drawCount: currentCount + 1,
          usageCount: currentCount + 1
        });
        if (picked.id && !String(picked.id).startsWith('post_')) {
          axiosClient.post(`/public/icebreakers/${picked.id}/draw`).catch(() => { });
        }
      }
      setIsShuffling(false);
    }, 200);
  }, [allCards, selectedCategory, currentChallenge?.id, isShuffling, pickCardFromPool]);

  // Nạp kết hợp Kho Admin (/public/icebreakers) + Câu hỏi/Chủ đề mở từ cộng đồng (/posts/feed) để nội dung tự phát triển liên tục
  useEffect(() => {
    if (!isOpen) return;

    const fetchCommunitySparks = async () => {
      try {
        setIsLoading(true);
        const [iceRes, postsRes] = await Promise.allSettled([
          axiosClient.get('/public/icebreakers'),
          axiosClient.get('/posts/feed', { params: { page: 0, size: 20 } })
        ]);

        const adminCards = (iceRes.status === 'fulfilled' && Array.isArray(iceRes.value.data?.data))
          ? iceRes.value.data.data
          : [];

        const communityCards = [];
        if (postsRes.status === 'fulfilled' && Array.isArray(postsRes.value.data?.data)) {
          postsRes.value.data.data.forEach(p => {
            const raw = (p.content || '').trim();
            if (!raw || raw.length < 15 || raw.length > 200) return;
            if (raw.includes('?') || (p.commentsCount || 0) >= 1) {
              const cleaned = raw
                .replace(/^\[Thử thách\]:?\s*/i, '')
                .replace(/^\[Challenge\]:?\s*/i, '')
                .replace(/\[MEDIA:[^\]]+\]/g, '')
                .replace(/\[VOICE:[^\]]+\]/g, '')
                .trim();
              if (cleaned.length >= 12) {
                communityCards.push({
                  id: `post_${p.id}`,
                  question: cleaned,
                  category: 'COMMUNITY',
                  categoryName: 'Thảo luận cộng đồng',
                  badgeColor: '#34d399',
                  drawCount: (p.likesCount || 0) + (p.commentsCount || 0) + 1,
                  authorUsername: p.authorAccount || p.authorNickname
                });
              }
            }
          });
        }

        // Tránh trùng nội dung câu hỏi giữa kho Admin và bài cộng đồng
        const seenQuestions = new Set(adminCards.map(c => (c.question || c.content || '').trim().toLowerCase()));
        const uniqueCommunityCards = communityCards.filter(c => {
          const q = c.question.toLowerCase();
          if (seenQuestions.has(q)) return false;
          seenQuestions.add(q);
          return true;
        });

        const merged = [...adminCards, ...uniqueCommunityCards];
        setAllCards(merged);
        const firstPick = pickCardFromPool(merged, selectedCategory, null);
        if (firstPick) {
          setCurrentChallenge(firstPick);
          if (firstPick.id && !String(firstPick.id).startsWith('post_')) {
            axiosClient.post(`/public/icebreakers/${firstPick.id}/draw`).catch(() => { });
          }
        }
      } catch (err) {
        console.warn("Lỗi tải Chủ đề cộng đồng:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchCommunitySparks();
  }, [isOpen, pickCardFromPool, selectedCategory]);

  const handleSelectCategory = (catKey) => {
    setSelectedCategory(catKey);
    drawCard(catKey);
  };

  const handleSubmitContribution = async (e) => {
    if (e) e.preventDefault();
    const text = newQuestionText.trim();
    if (!text) return toast.error("Vui lòng nhập nội dung chủ đề hoặc câu hỏi!");
    if (text.length < 10 || text.length > 220) {
      return toast.error("Nội dung phải có từ 10 đến 220 ký tự!");
    }

    try {
      setIsSubmittingNew(true);
      const res = await axiosClient.post('/icebreakers/submit', {
        question: text,
        category: newQuestionCategory
      });
      if (res.data?.data) {
        toast.success("Đã gửi chủ đề đóng góp cho cộng đồng!", { id: 'icebreaker-submitted' });
        setNewQuestionText('');
        setActiveModalTab('discover');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể gửi chủ đề lúc này!");
    } finally {
      setIsSubmittingNew(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200 font-sans"
      onClick={onClose}
    >
      {/* KHUNG MODAL CỐ ĐỊNH KÍCH THƯỚC: h-[540px] max-h-[88dvh], KHÔNG BAO GIỜ THỤT LÊN THỤT XUỐNG */}
      <div
        className="w-full max-w-lg h-[540px] max-h-[88dvh] bg-[#151A28] border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header cố định */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#131724] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#4F46E5] flex items-center justify-center text-white shrink-0">
              <Users size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">Chủ Đề Cộng Đồng</h3>
              <p className="text-[11px] text-slate-400">Khơi nguồn thảo luận & kết nối góc nhìn mỗi ngày</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#1D2335] hover:bg-[#262E45] flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={15} />
          </button>
        </div>

        {/* Thanh chuyển Tab cố định */}
        <div className="px-5 pt-3 pb-2 border-b border-white/[0.06] bg-[#151A28] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModalTab('discover')}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeModalTab === 'discover'
                ? 'bg-[#4F46E5] text-white'
                : 'bg-[#1D2335] text-slate-400 hover:text-white'
            }`}
          >
            Khám phá ({allCards.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveModalTab('contribute')}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              activeModalTab === 'contribute'
                ? 'bg-[#4F46E5] text-white'
                : 'bg-[#1D2335] text-slate-400 hover:text-white'
            }`}
          >
            <Plus size={13} />
            <span>Đề xuất chủ đề mới</span>
          </button>
        </div>

        {/* Thân Modal cuộn độc lập bên trong chiều cao cố định */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col">
          {activeModalTab === 'discover' ? (
            <div className="flex-1 flex flex-col justify-between gap-4">
              {/* Bộ lọc thể loại */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => chipScrollRef.current?.scrollBy({ left: -120, behavior: 'smooth' })}
                  className="w-7 h-7 rounded-lg bg-[#1D2335] hover:bg-[#262E45] text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ChevronLeft size={14} />
                </button>
                <div ref={chipScrollRef} className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
                  {categories.map((cat) => {
                    const isActive = selectedCategory === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => handleSelectCategory(cat.key)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-[#4F46E5] text-white font-semibold'
                            : 'bg-[#1D2335] text-slate-300 hover:bg-[#262E45]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => chipScrollRef.current?.scrollBy({ left: 120, behavior: 'smooth' })}
                  className="w-7 h-7 rounded-lg bg-[#1D2335] hover:bg-[#262E45] text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              {/* Thẻ nội dung chính có chiều cao ổn định */}
              <div className="flex-1 min-h-[210px] rounded-2xl bg-[#1B2133] border border-white/[0.08] p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold border"
                    style={{
                      color: currentChallenge?.badgeColor || '#A5B4FC',
                      borderColor: `${currentChallenge?.badgeColor || '#6366F1'}40`,
                      backgroundColor: `${currentChallenge?.badgeColor || '#6366F1'}18`
                    }}
                  >
                    {currentChallenge?.categoryName || 'Chủ đề mở'}
                  </span>
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <Flame size={12} className="text-amber-400" />
                    <span>{currentChallenge?.drawCount || 1} lượt tương tác</span>
                  </span>
                </div>

                <div className="my-auto py-4">
                  {isLoading ? (
                    <div className="flex flex-col items-center gap-2 text-slate-400">
                      <Loader2 size={20} className="animate-spin text-indigo-400" />
                      <span className="text-xs">Đang tổng hợp chủ đề từ cộng đồng...</span>
                    </div>
                  ) : currentChallenge ? (
                    <p className="text-base sm:text-lg font-semibold text-white leading-relaxed">
                      "{currentChallenge.question || currentChallenge.content}"
                    </p>
                  ) : (
                    <p className="text-sm text-slate-400 text-center">
                      Chưa có chủ đề nào. Hãy là người đầu tiên đề xuất ở tab bên cạnh!
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-white/[0.06]">
                  <span>
                    {currentChallenge?.authorUsername && currentChallenge.authorUsername !== 'talovin' && currentChallenge.authorUsername !== 'admin'
                      ? `Đóng góp bởi @${currentChallenge.authorUsername}`
                      : 'Kho chủ đề Talovin'}
                  </span>
                  <span className="text-indigo-300">Không trùng lặp (Fisher-Yates)</span>
                </div>
              </div>
            </div>
          ) : (
            <form id="contribute-spark-form" onSubmit={handleSubmitContribution} className="flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Chọn thể loại chủ đề
                  </label>
                  <select
                    value={newQuestionCategory}
                    onChange={(e) => setNewQuestionCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B2133] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-indigo-400"
                  >
                    <option value="DEEP_TALK">Tâm sự sâu lắng</option>
                    <option value="TRUTH">Thú nhận</option>
                    <option value="DARE">Thử thách vui</option>
                    <option value="MUSIC">Gu âm nhạc</option>
                    <option value="PHILOSOPHY">Góc nhìn cuộc sống</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-300">
                      Câu hỏi / Chủ đề thảo luận mở *
                    </label>
                    <span className="text-[11px] text-slate-400">{newQuestionText.length}/220</span>
                  </div>
                  <textarea
                    rows={5}
                    maxLength={220}
                    value={newQuestionText}
                    onChange={(e) => setNewQuestionText(e.target.value)}
                    placeholder="VD: Điều gì khiến bạn thay đổi cách nhìn về cuộc sống trong năm nay?"
                    className="w-full px-3.5 py-3 rounded-xl bg-[#1B2133] border border-white/[0.1] focus:border-indigo-400 text-sm text-white placeholder-slate-500 focus:outline-none resize-none"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#1B2133]/70 border border-white/[0.06] text-[11px] text-slate-400 leading-relaxed">
                Chủ đề bạn đề xuất sẽ được đưa vào kho chung của cộng đồng để mọi người cùng thảo luận và trả lời trên Sảnh.
              </div>
            </form>
          )}
        </div>

        {/* Footer cố định */}
        <div className="px-5 py-4 border-t border-white/[0.08] bg-[#131724] flex items-center gap-2.5 shrink-0">
          {activeModalTab === 'discover' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (currentChallenge && onShareToFeed) {
                    onShareToFeed(currentChallenge);
                    onClose();
                  }
                }}
                disabled={!currentChallenge}
                className="flex-1 h-10 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Share2 size={14} />
                <span>Thảo luận lên Sảnh</span>
              </button>
              <button
                type="button"
                onClick={() => drawCard(selectedCategory)}
                disabled={isShuffling || allCards.length === 0}
                className="h-10 px-4 rounded-xl bg-[#1D2335] hover:bg-[#262E45] border border-white/[0.08] text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCw size={14} className={isShuffling ? 'animate-spin' : ''} />
                <span>Đổi chủ đề</span>
              </button>
            </>
          ) : (
            <button
              type="submit"
              form="contribute-spark-form"
              disabled={isSubmittingNew || !newQuestionText.trim()}
              className="w-full h-10 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmittingNew ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              <span>Gửi chủ đề cho cộng đồng</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChallengeDeckModal;
