import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Plus, Search, Shield, Crown, CheckCircle2, XCircle,
  Settings, LogOut, Trash2, Camera, Lock, Globe, FileText, ChevronRight, ChevronDown, X,
  ArrowLeft, MessageSquare, PhoneCall, Radio, Send, Image as ImageIcon,
  Heart, MessageCircle, Sparkles, Flame, Check, CornerDownRight, Play, Pause,
  Volume2, VolumeX, Share2, MoreVertical, UserPlus, Flag, Mic, Square, RotateCcw, Star,
  Sliders, Edit3, AlertTriangle, Layers, Pin, Clock, Bookmark
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import GroupCollageAvatar from './GroupCollageAvatar';
import UserAvatar from './UserAvatar';
import PostReactionDock from './PostReactionDock';
import toast from 'react-hot-toast';

// Biểu thức chính quy phòng chống tấn công SQL Injection và Script Injection
export const SQL_INJECTION_REGEX = /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE|TRUNCATE|EXEC|DECLARE|XP_)\b|--|\/\*|\*\/|;|\bOR\b\s+['"\d\w]+\s*=\s*['"\d\w]+|<script)/i;

export const validateInputSafe = (val, fieldName, min = 3, max = 80) => {
  if (!val || !val.trim()) {
    if (min > 0) return `${fieldName} không được để trống!`;
    return null;
  }
  const trimmed = val.trim();
  if (trimmed.length < min) return `${fieldName} phải có ít nhất ${min} ký tự!`;
  if (trimmed.length > max) return `${fieldName} tối đa ${max} ký tự!`;
  if (SQL_INJECTION_REGEX.test(trimmed)) return `${fieldName} chứa ký tự hoặc từ khóa không an toàn (phòng chống SQL injection)!`;
  return null;
};

const DEFAULT_REJECT_REASONS = [
  { id: 'SPAM', label: 'Spam / Quảng cáo / Tin rác' },
  { id: 'RULE_VIOLATION', label: 'Vi phạm quy định & nội quy cộng đồng' },
  { id: 'OFF_TOPIC', label: 'Lạc đề / Không phù hợp với chủ đề nhóm' },
  { id: 'INAPPROPRIATE', label: 'Ngôn từ thù địch / Phản cảm / Độc hại' },
  { id: 'COPYRIGHT', label: 'Vi phạm bản quyền nội dung / hình ảnh' }
];

export const POPULAR_SUGGESTED_TAGS = ['lofi', 'chill', 'coding', 'guitar', 'gaming', 'study', 'coffee', 'english', 'tam-su', 'tech'];

const REACTION_EMOJIS = [
  { type: 'HEART', emoji: '❤️', label: 'Yêu thích' },
  { type: 'FIRE', emoji: '🔥', label: 'Bùng nổ' },
  { type: 'HAHA', emoji: '😂', label: 'Haha' },
  { type: 'WOW', emoji: '😮', label: 'Wow' },
  { type: 'LIKE', emoji: '👍', label: 'Thích' },
  { type: 'CROWN', emoji: '👑', label: 'Đỉnh cao' }
];

const parsePostMedia = (raw, fallbackPost = null) => {
  const directAudio = fallbackPost?.audioUrl || fallbackPost?.voiceUrl || fallbackPost?.audio || null;
  const directDuration = fallbackPost?.audioDuration || null;

  if (!raw && !directAudio) return { mediaUrl: null, mediaType: null, audioUrl: null, audioDuration: null };

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('{\\"') && trimmed.endsWith('\\"}'))) {
      try {
        let jsonStr = trimmed;
        if (jsonStr.startsWith('{\\"')) {
          jsonStr = JSON.parse(`"${jsonStr}"`);
        }
        const parsed = JSON.parse(jsonStr);
        const parsedUrl = parsed.mediaUrl || '';
        const isDetectedVideo = parsed.mediaType === 'video' ||
          parsedUrl.includes('video') ||
          /\.(mp4|mov|webm|m4v|3gp|mkv|avi)(\?.*)?$/i.test(parsedUrl) ||
          parsedUrl.startsWith('data:video/');
        return {
          mediaUrl: parsed.mediaUrl || null,
          mediaType: parsed.mediaType || (isDetectedVideo ? 'video' : 'image'),
          audioUrl: parsed.audioUrl || directAudio || null,
          audioDuration: parsed.audioDuration || directDuration || null
        };
      } catch (e) { }
    }
    const isExplicitAudio = trimmed.includes('voice') || trimmed.includes('audio') || trimmed.startsWith('data:audio/') || trimmed.match(/\.(mp3|wav|ogg|m4a|aac)(\?.*)?$/i);
    const isVideo = !isExplicitAudio && (trimmed.match(/\.(mp4|mov|webm|m4v|3gp|mkv|avi)(\?.*)?$/i) || trimmed.includes('/video/') || trimmed.startsWith('data:video/'));
    const isAudio = isExplicitAudio || trimmed.match(/\.(mp3|wav|ogg|m4a|aac)(\?.*)?$/i);
    if (isAudio) {
      return { mediaUrl: null, mediaType: 'audio', audioUrl: trimmed, audioDuration: directDuration || null };
    }
    return {
      mediaUrl: trimmed,
      mediaType: isVideo ? 'video' : 'image',
      audioUrl: directAudio || null,
      audioDuration: directDuration || null
    };
  }

  return { mediaUrl: null, mediaType: null, audioUrl: directAudio || null, audioDuration: directDuration || null };
};

export const CommunitySection = ({
  currentUserId,
  currentUserName,
  currentUserAvatar = '',
  posts = [],
  setPosts,
  rooms = [],
  friends = [],
  navigate,
  onSelectUser,
  onStartPrivateCall,
  onNavigateFeed,
  onReactPost,
  onPostCardClick,
  onToggleSavePost,
  savedPostIds = [],
  onSharePost
}) => {
  const safeAvatar = currentUserAvatar || localStorage.getItem('user_avatar') || '';
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [categories, setCategories] = useState([]);

  // Nhóm đang mở xem chi tiết
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [groupDetail, setGroupDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('feed'); // 'feed' | 'voice' | 'members' | 'settings'

  // Phê duyệt thành viên & Duyệt bài viết
  const [pendingMembers, setPendingMembers] = useState([]);
  const [loadingPending, setLoadingPending] = useState(false);
  const [pendingPosts, setPendingPosts] = useState([]);
  const [loadingPendingPosts, setLoadingPendingPosts] = useState(false);
  const [groupDedicatedPosts, setGroupDedicatedPosts] = useState([]);
  const [unmutedGroupVideos, setUnmutedGroupVideos] = useState({});

  // Tương tác bài viết trong nhóm
  const [activeReactionPicker, setActiveReactionPicker] = useState(null);
  const reactionTimeoutRef = useRef(null);

  useEffect(() => {
    if (!activeReactionPicker) return;
    const handleGlobalClick = (e) => {
      if (!e.target.closest('.reaction-drop-wrapper') && !e.target.closest('.reactions-popup-menu')) {
        setActiveReactionPicker(null);
      }
    };
    document.addEventListener('pointerdown', handleGlobalClick);
    return () => document.removeEventListener('pointerdown', handleGlobalClick);
  }, [activeReactionPicker]);

  const handleReactPostInternal = async (postId, reactionType) => {
    const targetType = reactionType || 'HEART';
    setActiveReactionPicker(null);

    setGroupDedicatedPosts(prev => prev.map(p => {
      if (String(p.id) !== String(postId)) return p;
      const wasLiked = p.isLikedByMe;
      const sameType = p.myReaction === targetType;
      return {
        ...p,
        isLikedByMe: wasLiked && sameType ? false : true,
        myReaction: wasLiked && sameType ? null : targetType,
        likesCount: wasLiked && sameType ? Math.max(0, (p.likesCount || 1) - 1) : (wasLiked ? p.likesCount : (p.likesCount || 0) + 1)
      };
    }));

    if (onReactPost) {
      onReactPost(postId, targetType);
    } else {
      try {
        await axiosClient.post(`/posts/${postId}/like`, null, {
          params: { type: targetType, reactionType: targetType }
        });
      } catch (err) {
        console.warn("Lỗi thả cảm xúc:", err);
      }
    }
  };

  const handleToggleSavePostInternal = async (postId) => {
    if (onToggleSavePost) {
      onToggleSavePost(postId);
    } else {
      try {
        await axiosClient.post(`/posts/${postId}/save`);
        toast.success("Đã cập nhật lưu bài viết");
      } catch (err) {
        toast.error("Không thể lưu bài viết lúc này");
      }
    }
  };

  const handlePostClickInternal = (e, post, autoFocusComment = false) => {
    const selection = window.getSelection()?.toString();
    if (selection && selection.trim().length > 0) return;

    if (onPostCardClick) {
      onPostCardClick(e, post, autoFocusComment);
    }
  };

  // Quản lý menu & audio bài viết trong nhóm
  const [postMenuOpenId, setPostMenuOpenId] = useState(null);
  const [playingVoicePostId, setPlayingVoicePostId] = useState(null);
  const voiceAudioPlayerRef = useRef(null);

  const handleTogglePlayPostVoice = (postId, audioUrl) => {
    if (playingVoicePostId === postId) {
      if (voiceAudioPlayerRef.current) {
        voiceAudioPlayerRef.current.pause();
      }
      setPlayingVoicePostId(null);
    } else {
      if (voiceAudioPlayerRef.current) {
        voiceAudioPlayerRef.current.pause();
      }
      const audio = new Audio(audioUrl);
      audio.onended = () => setPlayingVoicePostId(null);
      audio.onerror = () => {
        toast.error("Không thể phát bản ghi âm");
        setPlayingVoicePostId(null);
      };
      audio.play().catch(e => console.warn("Lỗi phát audio:", e));
      voiceAudioPlayerRef.current = audio;
      setPlayingVoicePostId(postId);
    }
  };

  const handleDeletePostInternal = async (postId) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa bài thảo luận này?")) return;
    try {
      await axiosClient.delete(`/posts/${postId}`);
      toast.success("Đã xóa bài thảo luận");
      setGroupDedicatedPosts(prev => prev.filter(p => p.id !== postId));
      if (setPosts) {
        setPosts(prev => prev.filter(p => p.id !== postId));
      }
      setPostMenuOpenId(null);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể xóa bài viết");
    }
  };

  // Modal Từ chối bài viết kèm lý do
  const [rejectModalPost, setRejectModalPost] = useState(null);
  const [selectedRejectReason, setSelectedRejectReason] = useState('SPAM');
  const [customRejectReason, setCustomRejectReason] = useState('');
  const [systemRejectReasons, setSystemRejectReasons] = useState(DEFAULT_REJECT_REASONS);
  const [isRejecting, setIsRejecting] = useState(false);

  // Modal Mời bạn bè
  const [isInviteFriendsOpen, setIsInviteFriendsOpen] = useState(false);
  const [invitingFriendId, setInvitingFriendId] = useState(null);

  // Ghi âm 15s giọng nói vào bài viết thảo luận (Audio-First)
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceDuration, setVoiceDuration] = useState(0);
  const [voiceBase64, setVoiceBase64] = useState(null);
  const [isPlayingRecordedVoice, setIsPlayingRecordedVoice] = useState(false);
  const mediaRecorderRef = useRef(null);
  const voiceTimerRef = useRef(null);
  const voiceChunksRef = useRef([]);
  const recordedAudioRef = useRef(null);

  // Modal Báo cáo cộng đồng vi phạm
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('SPAM');
  const [reportDescription, setReportDescription] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  // Tab Quản trị nhóm 2 cột
  const [adminSubTab, setAdminSubTab] = useState('members_queue'); // 'members_queue' | 'posts_queue'
  const [editGroupForm, setEditGroupForm] = useState({
    name: '',
    description: '',
    categoryCode: 'general',
    categoryId: null,
    avatarUrl: '',
    coverUrl: ''
  });
  const [isSavingGroupInfo, setIsSavingGroupInfo] = useState(false);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);

  // Soạn bài viết thảo luận trong nhóm
  const [groupPostText, setGroupPostText] = useState('');
  const [groupAttachedImage, setGroupAttachedImage] = useState(null);
  const [isPostingGroup, setIsPostingGroup] = useState(false);
  const [activePostCommentId, setActivePostCommentId] = useState(null);
  const [commentTextMap, setCommentTextMap] = useState({});

  // Modal Tạo cộng đồng
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    description: '',
    rules: '',
    categoryCode: 'general',
    categoryId: null,
    categoryName: '',
    tags: [],
    coverUrl: '',
    avatarUrl: '',
    isPrivate: false,
    requiresApproval: false
  });
  const [topicInput, setTopicInput] = useState('');
  const [isTopicDropdownOpen, setIsTopicDropdownOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Chỉnh sửa quy định
  const [isEditingRules, setIsEditingRules] = useState(false);
  const [editRulesText, setEditRulesText] = useState('');

  // Lấy 2 chữ cái đầu làm avatar nếu chưa có ảnh
  const getInitials = (name) => {
    if (!name) return 'CĐ';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // Nạp danh mục động từ Backend API (Zero Hardcode)
  const fetchCategories = async () => {
    try {
      const res = await axiosClient.get('/communities/categories');
      if (res.data?.data && Array.isArray(res.data.data)) {
        setCategories(res.data.data);
      }
    } catch (err) {
      console.warn("Lỗi nạp danh mục cộng đồng động:", err);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  // Nạp danh sách cộng đồng (Hỗ trợ overview 2 mục & tìm kiếm)
  const fetchGroups = async (kw = '') => {
    try {
      setLoading(true);
      if (!kw.trim()) {
        try {
          const resOverview = await axiosClient.get('/groups/overview');
          if (resOverview.data?.data) {
            const joined = resOverview.data.data.joinedCommunities || [];
            const suggested = resOverview.data.data.suggestedCommunities || [];
            setGroups([...joined, ...suggested]);
            return;
          }
        } catch (overviewErr) {
          console.warn("Lỗi gọi /groups/overview, dùng fallback /groups:", overviewErr);
        }
      }

      const res = await axiosClient.get('/groups', {
        params: kw.trim() ? { keyword: kw.trim() } : {}
      });
      if (res.data && Array.isArray(res.data.data)) {
        setGroups(res.data.data);
      } else {
        setGroups([]);
      }
    } catch (err) {
      console.warn("Lỗi nạp danh sách cộng đồng:", err);
      setGroups([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups(searchKeyword);
  }, [searchKeyword]);

  // Nạp chi tiết nhóm theo ID (hỗ trợ điều hướng URL /communities/:id)
  const handleOpenGroupById = async (groupId) => {
    if (!groupId) return;
    try {
      setLoadingDetail(true);
      const res = await axiosClient.get(`/groups/${groupId}`);
      if (res.data && res.data.data) {
        const g = res.data.data;
        setSelectedGroup(g);
        setGroupDetail(g);
        setActiveWorkspaceTab('feed');
        fetchGroupDedicatedPosts(g.id);
        setEditGroupForm({
          name: g.name || '',
          description: g.description || '',
          categoryCode: g.categoryCode || 'general',
          categoryId: g.categoryId || null,
          avatarUrl: g.avatarUrl || '',
          coverUrl: g.coverUrl || ''
        });
        setEditRulesText(g.rules || '');
        if (['OWNER', 'DEPUTY'].includes(g.currentUserRole)) {
          fetchPendingMembers(g.id);
          fetchPendingPosts(g.id);
        }
      }
    } catch (err) {
      console.warn("Lỗi nạp chi tiết nhóm theo URL:", err);
    } finally {
      setLoadingDetail(false);
    }
  };

  // Kiểm tra URL khi mount hoặc đổi path để mở đúng nhóm
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/\/(?:communities|groups)\/(\d+)/);
      if (match && match[1]) {
        const targetId = Number(match[1]);
        if (!selectedGroup || selectedGroup.id !== targetId) {
          handleOpenGroupById(targetId);
        }
      }
    }
  }, []);

  // Mở không gian cộng đồng chi tiết
  const handleOpenGroup = async (group) => {
    if (!group) return;
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', `/communities/${group.id}`);
    }
    setSelectedGroup(group);
    setActiveWorkspaceTab('feed');
    fetchGroupDedicatedPosts(group.id);
    setEditGroupForm({
      name: group.name || '',
      description: group.description || '',
      categoryCode: group.categoryCode || 'general',
      categoryId: group.categoryId || null,
      avatarUrl: group.avatarUrl || '',
      coverUrl: group.coverUrl || ''
    });

    try {
      setLoadingDetail(true);
      const res = await axiosClient.get(`/groups/${group.id}`);
      if (res.data && res.data.data) {
        setGroupDetail(res.data.data);
        setEditRulesText(res.data.data.rules || '');
        if (['OWNER', 'DEPUTY'].includes(res.data.data.currentUserRole)) {
          fetchPendingMembers(group.id);
          fetchPendingPosts(group.id);
        }
      }
    } catch (err) {
      console.warn("Lỗi tải chi tiết cộng đồng:", err);
    } finally {
      setLoadingDetail(false);
    }
  };

  // Trở lại danh sách cộng đồng
  const handleBackToList = () => {
    setSelectedGroup(null);
    setGroupDetail(null);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/communities');
    }
    fetchGroups(searchKeyword);
  };

  // Nạp cấu hình lý do từ chối động từ hệ thống
  useEffect(() => {
    const fetchRejectReasons = async () => {
      try {
        const res = await axiosClient.get('/system/config');
        if (res.data?.data?.reject_reasons) {
          const parsed = JSON.parse(res.data.data.reject_reasons);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setSystemRejectReasons(parsed);
          }
        }
      } catch (e) { }
    };
    fetchRejectReasons();
  }, []);

  const fetchGroupDedicatedPosts = async (groupId) => {
    try {
      const res = await axiosClient.get(`/posts/group/${groupId}?status=APPROVED`);
      if (res.data?.data) {
        setGroupDedicatedPosts(res.data.data);
      }
    } catch (e) { }
  };

  const fetchPendingPosts = async (groupId) => {
    try {
      setLoadingPendingPosts(true);
      const res = await axiosClient.get(`/posts/group/${groupId}?status=PENDING`);
      if (res.data?.data) {
        setPendingPosts(res.data.data);
      }
    } catch (e) {
      setPendingPosts([]);
    } finally {
      setLoadingPendingPosts(false);
    }
  };

  const handleApprovePost = async (postId) => {
    try {
      await axiosClient.post(`/posts/${postId}/approve`);
      toast.success("Đã phê duyệt bài viết thành công!");
      if (selectedGroup) {
        fetchPendingPosts(selectedGroup.id);
        fetchGroupDedicatedPosts(selectedGroup.id);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi khi duyệt bài viết");
    }
  };

  const handleRejectPostOpen = (post) => {
    setRejectModalPost(post);
    setSelectedRejectReason(systemRejectReasons[0]?.id || 'SPAM');
    setCustomRejectReason('');
  };

  const handleConfirmRejectPost = async () => {
    if (!rejectModalPost) return;
    try {
      setIsRejecting(true);
      const reasonLabel = selectedRejectReason === 'CUSTOM'
        ? (customRejectReason.trim() || 'Không phù hợp với nội quy cộng đồng')
        : (systemRejectReasons.find(r => r.id === selectedRejectReason)?.label || selectedRejectReason);

      await axiosClient.post(`/posts/${rejectModalPost.id}/reject`, { reason: reasonLabel });
      toast.success("Đã từ chối bài viết");
      setRejectModalPost(null);
      if (selectedGroup) {
        fetchPendingPosts(selectedGroup.id);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi khi từ chối bài viết");
    } finally {
      setIsRejecting(false);
    }
  };

  const handleInviteFriend = async (friendUserId) => {
    if (!selectedGroup) return;
    try {
      setInvitingFriendId(friendUserId);
      const res = await axiosClient.post(`/groups/${selectedGroup.id}/invite/${friendUserId}`);
      toast.success(res.data?.message || "Đã mời bạn bè tham gia cộng đồng!");
      handleOpenGroup(selectedGroup);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể mời bạn bè vào cộng đồng lúc này");
    } finally {
      setInvitingFriendId(null);
    }
  };

  const fetchPendingMembers = async (groupId) => {
    try {
      setLoadingPending(true);
      const res = await axiosClient.get(`/groups/${groupId}/pending`);
      if (res.data && res.data.data) {
        setPendingMembers(res.data.data);
      }
    } catch (err) {
      // Ignored if forbidden
    } finally {
      setLoadingPending(false);
    }
  };

  // Gia nhập cộng đồng
  const handleJoinGroup = async (groupId, e) => {
    if (e) e.stopPropagation();
    try {
      const res = await axiosClient.post(`/groups/${groupId}/join`);
      const status = res.data?.data;
      if (status === 'PENDING') {
        toast.success("Đã gửi yêu cầu gia nhập, vui lòng chờ Ban quản trị duyệt!");
      } else {
        toast.success("Chúc mừng bạn đã gia nhập cộng đồng!");
      }
      fetchGroups(searchKeyword);
      if (selectedGroup && selectedGroup.id === groupId) {
        handleOpenGroup(selectedGroup);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể gia nhập cộng đồng");
    }
  };

  // Rời cộng đồng
  const handleLeaveGroup = async (groupId, e) => {
    if (e) e.stopPropagation();
    try {
      await axiosClient.post(`/groups/${groupId}/leave`);
      toast.success("Đã rời khỏi cộng đồng");
      fetchGroups(searchKeyword);
      if (selectedGroup && selectedGroup.id === groupId) {
        handleBackToList();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi khi rời nhóm");
    }
  };

  // Phê duyệt thành viên
  const handleApproveMember = async (targetUserId) => {
    if (!selectedGroup) return;
    try {
      await axiosClient.post(`/groups/${selectedGroup.id}/approve/${targetUserId}`);
      toast.success("Đã phê duyệt thành viên mới!");
      fetchPendingMembers(selectedGroup.id);
      handleOpenGroup(selectedGroup);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể duyệt thành viên");
    }
  };

  // Từ chối thành viên
  const handleRejectMember = async (targetUserId) => {
    if (!selectedGroup) return;
    try {
      await axiosClient.post(`/groups/${selectedGroup.id}/reject/${targetUserId}`);
      toast.success("Đã từ chối yêu cầu");
      fetchPendingMembers(selectedGroup.id);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể từ chối");
    }
  };

  // Phân quyền
  const handleSetRole = async (targetUserId, newRole) => {
    if (!selectedGroup) return;
    try {
      await axiosClient.post(`/groups/${selectedGroup.id}/set-role`, {
        userId: targetUserId,
        role: newRole
      });
      toast.success(`Đã cập nhật chức vụ thành: ${newRole === 'DEPUTY' ? 'Phó nhóm' : 'Thành viên'}`);
      handleOpenGroup(selectedGroup);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể cập nhật quyền");
    }
  };

  // Chặn thành viên khỏi cộng đồng
  const handleBanMember = async (targetUserId) => {
    if (!selectedGroup) return;
    if (!window.confirm("Bạn có chắc chắn muốn chặn thành viên này? Họ sẽ không thể đăng bài hoặc bình luận trong nhóm.")) return;
    try {
      await axiosClient.post(`/groups/${selectedGroup.id}/ban/${targetUserId}`);
      toast.success("Đã chặn thành viên khỏi cộng đồng!");
      handleOpenGroup(selectedGroup);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể chặn thành viên");
    }
  };

  // Gỡ chặn thành viên
  const handleUnbanMember = async (targetUserId) => {
    if (!selectedGroup) return;
    try {
      await axiosClient.post(`/groups/${selectedGroup.id}/unban/${targetUserId}`);
      toast.success("Đã gỡ chặn thành viên!");
      handleOpenGroup(selectedGroup);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể gỡ chặn thành viên");
    }
  };

  // Lưu quy định
  const handleSaveRules = async () => {
    if (!selectedGroup) return;
    try {
      await axiosClient.put(`/groups/${selectedGroup.id}`, {
        rules: editRulesText
      });
      toast.success("Đã lưu quy định cộng đồng!");
      setIsEditingRules(false);
      handleOpenGroup(selectedGroup);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể lưu quy định");
    }
  };

  // Tạo cộng đồng mới (Đã xác thực đầu vào & chống SQL Injection)
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const nameErr = validateInputSafe(createForm.name, "Tên cộng đồng", 3, 80);
    if (nameErr) {
      toast.error(nameErr);
      return;
    }
    if (createForm.description && createForm.description.trim()) {
      const descErr = validateInputSafe(createForm.description, "Mô tả", 0, 500);
      if (descErr) {
        toast.error(descErr);
        return;
      }
    }
    if (createForm.rules && createForm.rules.trim()) {
      const rulesErr = validateInputSafe(createForm.rules, "Nội quy", 0, 1000);
      if (rulesErr) {
        toast.error(rulesErr);
        return;
      }
    }

    // Xác định tên chủ đề chính
    let finalCategoryName = (createForm.categoryName || '').trim();
    if (!finalCategoryName && topicInput.trim()) {
      finalCategoryName = topicInput.trim();
    }
    if (!finalCategoryName && createForm.categoryId) {
      const matched = categories.find(c => c.id === createForm.categoryId);
      if (matched) finalCategoryName = matched.name;
    }
    if (!finalCategoryName) {
      finalCategoryName = 'Chung • Mọi chủ đề';
    }

    try {
      setIsSubmitting(true);
      const payload = {
        ...createForm,
        categoryName: finalCategoryName,
        tags: Array.isArray(createForm.tags) ? createForm.tags : []
      };
      const res = await axiosClient.post('/groups', payload);
      toast.success("Đã tạo cộng đồng thành công!");
      setIsCreateOpen(false);
      setCreateForm({
        name: '',
        description: '',
        rules: '',
        categoryCode: 'general',
        categoryId: null,
        categoryName: '',
        tags: [],
        coverUrl: '',
        avatarUrl: '',
        isPrivate: false,
        requiresApproval: false
      });
      setTopicInput('');
      setTagInput('');
      fetchGroups();
      fetchCategories();
      if (res.data && res.data.data) {
        handleOpenGroup(res.data.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi khi tạo cộng đồng");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Giải tán cộng đồng
  const handleDeleteGroup = async () => {
    if (!selectedGroup) return;
    if (!window.confirm(`Bạn có chắc chắn muốn giải tán cộng đồng "${selectedGroup.name}"? Toàn bộ bài thảo luận và dữ liệu liên quan sẽ bị xóa vĩnh viễn.`)) return;
    try {
      await axiosClient.delete(`/groups/${selectedGroup.id}`);
      toast.success("Đã giải tán cộng đồng");
      handleBackToList();
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể giải tán cộng đồng");
    }
  };

  // ==========================================
  // AUDIO-FIRST: GHI ÂM 15S CHO THẢO LUẬN NHÓM
  // ==========================================
  const startRecordingVoice = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) voiceChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(voiceChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          setVoiceBase64(reader.result);
          toast.success("Đã ghi lại giọng nói 15s sẵn sàng đính kèm!");
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(track => track.stop());
      };

      recorder.start();
      setIsRecordingVoice(true);
      setVoiceDuration(0);

      voiceTimerRef.current = setInterval(() => {
        setVoiceDuration(prev => {
          if (prev >= 14) {
            stopRecordingVoice();
            return 15;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      toast.error("Vui lòng cấp quyền Microphone để ghi âm!");
    }
  };

  const stopRecordingVoice = () => {
    if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingVoice(false);
  };

  const cancelRecordingVoice = () => {
    if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingVoice(false);
    setVoiceBase64(null);
    setVoiceDuration(0);
    setIsPlayingRecordedVoice(false);
  };

  const togglePlayRecordedVoice = () => {
    if (!recordedAudioRef.current) return;
    if (isPlayingRecordedVoice) {
      recordedAudioRef.current.pause();
      setIsPlayingRecordedVoice(false);
    } else {
      recordedAudioRef.current.currentTime = 0;
      recordedAudioRef.current.play().then(() => {
        setIsPlayingRecordedVoice(true);
      }).catch(() => { });
    }
  };

  // ==========================================
  // BÁO CÁO VI PHẠM CỘNG ĐỒNG
  // ==========================================
  const handleSendCommunityReport = async () => {
    if (!selectedGroup) return;
    try {
      setIsSubmittingReport(true);
      await axiosClient.post('/reports', {
        targetType: 'COMMUNITY',
        targetId: selectedGroup.id,
        communityId: selectedGroup.id,
        reason: reportReason,
        description: reportDescription.trim() || undefined
      });
      toast.success("Cảm ơn bạn! Báo cáo vi phạm đã được gửi đến Ban quản trị kiểm duyệt.");
      setIsReportModalOpen(false);
      setReportReason('SPAM');
      setReportDescription('');
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể gửi báo cáo lúc này");
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // ==========================================
  // QUẢN TRỊ VIÊN: BẬT / TẮT TOGGLES
  // ==========================================
  const handleToggleApproval = async () => {
    if (!selectedGroup) return;
    try {
      const newVal = !selectedGroup.requiresApproval;
      await axiosClient.put(`/groups/${selectedGroup.id}`, { requiresApproval: newVal, requireMemberApproval: newVal });
      setSelectedGroup(prev => ({ ...prev, requiresApproval: newVal, requireMemberApproval: newVal }));
      toast.success(newVal ? "Đã bật chế độ phê duyệt thành viên!" : "Đã chuyển sang gia nhập tự do!");
      fetchGroups(searchKeyword);
    } catch (e) {
      toast.error("Không thể cập nhật chế độ phê duyệt");
    }
  };

  const handleTogglePostApproval = async () => {
    if (!selectedGroup) return;
    try {
      const newVal = !selectedGroup.requiresPostApproval;
      await axiosClient.put(`/groups/${selectedGroup.id}`, { requiresPostApproval: newVal, requirePostApproval: newVal });
      setSelectedGroup(prev => ({ ...prev, requiresPostApproval: newVal, requirePostApproval: newVal }));
      toast.success(newVal ? "Đã bật chế độ kiểm duyệt bài viết!" : "Bài viết giờ đây sẽ được xuất bản trực tiếp!");
      fetchGroups(searchKeyword);
    } catch (e) {
      toast.error("Không thể cập nhật chế độ duyệt bài");
    }
  };

  const handleTogglePublicToFeed = async () => {
    if (!selectedGroup) return;
    try {
      const newVal = selectedGroup.isPublicToFeed === false ? true : false;
      await axiosClient.put(`/groups/${selectedGroup.id}`, { isPublicToFeed: newVal, allowFeedPromotion: newVal });
      setSelectedGroup(prev => ({ ...prev, isPublicToFeed: newVal, allowFeedPromotion: newVal }));
      toast.success(newVal ? "Đã bật đề xuất bài viết ra Sảnh trực tuyến!" : "Bài viết sẽ chỉ hiển thị riêng tư bên trong nhóm!");
      fetchGroups(searchKeyword);
    } catch (e) {
      toast.error("Không thể cập nhật đề xuất feed");
    }
  };

  // Cập nhật thông tin nhóm
  const handleUpdateGroupInfo = async (e) => {
    e.preventDefault();
    if (!selectedGroup) return;
    try {
      setIsSavingGroupInfo(true);
      await axiosClient.put(`/groups/${selectedGroup.id}`, editGroupForm);
      toast.success("Đã cập nhật thông tin cộng đồng!");
      handleOpenGroup({ ...selectedGroup, ...editGroupForm });
      fetchGroups(searchKeyword);
    } catch (e) {
      toast.error("Lỗi cập nhật thông tin nhóm");
    } finally {
      setIsSavingGroupInfo(false);
    }
  };

  // Mở / Tham gia phòng thoại nhóm (Audio-First)
  const handleOpenGroupVoiceRoom = async () => {
    if (!selectedGroup) return;
    if (selectedGroup.status === 'PENDING') {
      toast.error("Cộng đồng đang chờ Admin phê duyệt, chưa thể mở phòng thoại!");
      return;
    }
    const isApproved = ['OWNER', 'DEPUTY', 'MEMBER'].includes(selectedGroup.currentUserRole);
    if (!isApproved) {
      if (selectedGroup.currentUserRole === 'PENDING') {
        toast.error("Yêu cầu tham gia của bạn đang chờ phê duyệt!");
      } else {
        toast.error("Bạn cần gia nhập cộng đồng trước khi mở phòng thoại!");
      }
      return;
    }

    const gNameStr = String(selectedGroup.name || '').toLowerCase().trim();
    const existingRoom = (rooms || []).find(r =>
      r && String(r.nameroom || '').toLowerCase().includes(gNameStr)
    );

    if (existingRoom) {
      if (navigate) navigate(`/room/${existingRoom.id}`);
      else window.location.href = `/room/${existingRoom.id}`;
      return;
    }

    try {
      const res = await axiosClient.post('/rooms/create', {
        nameroom: `Phòng đàm thoại • ${selectedGroup.name}`,
        nameRoom: `Phòng đàm thoại • ${selectedGroup.name}`,
        roomName: `Phòng đàm thoại • ${selectedGroup.name}`,
        isPrivate: false,
        theme: 'general',
        maxParticipants: 15
      });
      const newRoom = res.data?.data;
      if (newRoom && newRoom.id) {
        toast.success(`Đã mở phòng đàm thoại cho nhóm ${selectedGroup.name}!`);
        if (navigate) navigate(`/room/${newRoom.id}`);
        else window.location.href = `/room/${newRoom.id}`;
      }
    } catch (err) {
      toast.error("Không thể tạo phòng đàm thoại lúc này");
    }
  };

  // Đăng thảo luận vào cộng đồng
  const handleAddGroupPost = async (e) => {
    e.preventDefault();
    if (!selectedGroup) return;

    const isGroupOwner = Boolean(
      selectedGroup.isOwner ||
      selectedGroup.currentUserRole === 'OWNER' ||
      groupDetail?.isOwner ||
      groupDetail?.currentUserRole === 'OWNER' ||
      (currentUserId && (
        String(selectedGroup.ownerId || '') === String(currentUserId) ||
        String(groupDetail?.ownerId || '') === String(currentUserId)
      ))
    );

    const isApproved = isGroupOwner || ['OWNER', 'DEPUTY', 'MEMBER'].includes(selectedGroup.currentUserRole) || ['OWNER', 'DEPUTY', 'MEMBER'].includes(groupDetail?.currentUserRole);
    if (!isApproved) {
      if (selectedGroup.currentUserRole === 'PENDING') {
        toast.error("Yêu cầu tham gia của bạn đang chờ phê duyệt. Chưa thể đăng bài lúc này!");
      } else {
        toast.error("Bạn cần gia nhập cộng đồng trước khi đăng bài thảo luận!");
      }
      return;
    }

    if (!groupPostText.trim() && !groupAttachedImage && !voiceBase64) {
      toast.error("Vui lòng nhập nội dung, đính kèm ảnh hoặc ghi âm 15s!");
      return;
    }
    try {
      setIsPostingGroup(true);
      let mediaUrls = [];
      if (groupAttachedImage) {
        mediaUrls.push({ url: groupAttachedImage, type: 'IMAGE' });
      }

      await axiosClient.post('/posts', {
        content: groupPostText,
        groupId: selectedGroup.id,
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
        audioUrl: voiceBase64 || undefined
      });

      toast.success(selectedGroup.requiresPostApproval
        ? "Bài thảo luận đã được gửi và đang chờ Chủ nhóm/Mod duyệt!"
        : "Đã đăng bài thảo luận thành công!");

      setGroupPostText('');
      setGroupAttachedImage(null);
      setVoiceBase64(null);
      fetchGroupDedicatedPosts(selectedGroup.id);
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi khi đăng bài thảo luận");
    } finally {
      setIsPostingGroup(false);
    }
  };

  const handleDirectChatWithMember = (member) => {
    if (!member) return;
    const fromPath = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/communities';
    if (navigate) navigate(`/messages/${member.userId}?from=${encodeURIComponent(fromPath)}`);
    else window.location.href = `/messages/${member.userId}?from=${encodeURIComponent(fromPath)}`;
  };

  // Lọc bài viết thuộc nhóm
  const groupPosts = groupDedicatedPosts.length > 0
    ? groupDedicatedPosts
    : (posts || []).filter(p => p.groupId === selectedGroup?.id);

  // Kiểm tra xem nhóm có phòng thoại đang mở không
  const activeGroupRoom = selectedGroup ? (rooms || []).find(r =>
    r && String(r.nameroom || '').toLowerCase().includes(String(selectedGroup.name || '').toLowerCase().trim())
  ) : null;

  const isActualOwner = Boolean(
    groupDetail?.isOwner ||
    selectedGroup?.isOwner ||
    groupDetail?.currentUserRole === 'OWNER' ||
    selectedGroup?.currentUserRole === 'OWNER' ||
    (currentUserId && (
      String(groupDetail?.ownerId || '') === String(currentUserId) ||
      String(selectedGroup?.ownerId || '') === String(currentUserId)
    ))
  );

  const effectiveRole = isActualOwner ? 'OWNER' : (groupDetail?.currentUserRole || selectedGroup?.currentUserRole);
  const isOwner = isActualOwner;
  const isDeputy = !isOwner && effectiveRole === 'DEPUTY';
  const isMember = !isOwner && effectiveRole === 'MEMBER';
  const isApprovedMember = isOwner || isDeputy || isMember;
  const isPendingMember = !isOwner && effectiveRole === 'PENDING';
  const isBannedMember = effectiveRole === 'BANNED';
  const isGuest = !isOwner && !effectiveRole;
  const canManage = Boolean(selectedGroup && (isOwner || isDeputy));

  // ==========================================
  // RENDER GIAO DIỆN CHÍNH
  // ==========================================
  return (
    <div className="space-y-6 font-sans text-zinc-100">

      {/* AUDIO PLAYER ẨN ĐỂ PREVIEW GHI ÂM 15S */}
      {voiceBase64 && (
        <audio
          ref={recordedAudioRef}
          src={voiceBase64}
          onEnded={() => setIsPlayingRecordedVoice(false)}
          className="hidden"
        />
      )}

      {/* ============================================================== */}
      {/* 1. MÀN HÌNH CHI TIẾT CỘNG ĐỒNG (/communities/:id)              */}
      {/* ============================================================== */}
      {loadingDetail && !selectedGroup ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-9 w-44 bg-zinc-900/80 rounded-xl" />
          <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800/80 p-5 space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-zinc-800/80" />
              <div className="space-y-2 flex-1">
                <div className="h-5 w-48 bg-zinc-800/80 rounded" />
                <div className="h-3 w-32 bg-zinc-800/50 rounded" />
              </div>
            </div>
            <div className="h-3 w-full bg-zinc-800/40 rounded" />
          </div>
        </div>
      ) : selectedGroup ? (
        <div className="space-y-4 animate-fade-in">

          {/* Thanh breadcrumb quay lại */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleBackToList}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white text-xs font-medium border border-zinc-800 transition-all active:scale-95 shadow-sm"
            >
              <ArrowLeft size={14} />
              <span>Quay lại danh sách cộng đồng</span>
            </button>
          </div>

          {/* CẢNH BÁO NẾU CỘNG ĐỒNG ĐANG CHỜ ADMIN PHÊ DUYỆT */}
          {selectedGroup.status === 'PENDING' && (
            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-300 flex items-start gap-3">
              <AlertTriangle size={18} className="text-zinc-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-zinc-200">Cộng đồng đang chờ Ban Quản Trị phê duyệt</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">Không gian này đang trong hàng đợi kiểm duyệt của Admin. Tính năng đăng bài thảo luận và mở phòng thoại sẽ khả dụng ngay khi cộng đồng được duyệt chính thức.</p>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* HEADER NHÓM GỌN GÀNG (LOẠI BỎ HOÀN TOÀN KHOẢNG ĐEN THỪA)       */}
          {/* ============================================================== */}
          <div className="rounded-2xl bg-zinc-900 border border-zinc-800/90 p-4 sm:p-5 relative shadow-lg">
            {/* Nút icon Báo cáo ở góc phải */}
            <button
              type="button"
              onClick={() => setIsReportModalOpen(true)}
              className="absolute top-3.5 right-3.5 p-2 rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-colors"
              title="Báo cáo vi phạm cộng đồng"
            >
              <Flag size={15} />
            </button>

            {/* Khối thông tin ngang */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-8 sm:pr-10">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-16 h-16 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xl font-bold text-white shrink-0 overflow-hidden shadow-inner">
                  {selectedGroup.avatarUrl ? (
                    <img src={selectedGroup.avatarUrl} alt={selectedGroup.name} className="w-full h-full object-cover" />
                  ) : (
                    <span>{getInitials(selectedGroup.name)}</span>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate">
                      {selectedGroup.name}
                    </h1>
                    {isOwner && (
                      <span className="bg-zinc-800 text-zinc-200 border border-zinc-700 text-[11px] font-medium px-2 py-0.5 rounded-md flex items-center gap-1 font-mono">
                        <Crown size={11} /> Chủ nhóm
                      </span>
                    )}
                    {isDeputy && (
                      <span className="bg-zinc-800 text-zinc-300 border border-zinc-700 text-[11px] font-medium px-2 py-0.5 rounded-md flex items-center gap-1 font-mono">
                        <Shield size={11} /> Phó nhóm
                      </span>
                    )}
                    {isPendingMember && (
                      <span className="bg-zinc-900 text-zinc-400 border border-zinc-800 text-[11px] font-medium px-2 py-0.5 rounded-md flex items-center gap-1 font-mono">
                        <Clock size={11} /> Chờ duyệt
                      </span>
                    )}
                    {selectedGroup.isFeatured && (
                      <span className="bg-zinc-800 text-zinc-300 border border-zinc-700 text-[10px] font-mono px-2 py-0.5 rounded-md flex items-center gap-1">
                        <Star size={10} className="fill-zinc-300 text-zinc-300" /> Nổi bật
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-zinc-400 line-clamp-1 mt-1 font-sans">
                    {selectedGroup.description || 'Không gian thảo luận và kết nối trực tiếp.'}
                  </p>

                  <div className="flex items-center gap-2 mt-1 text-xs text-zinc-500 font-mono tabular-nums">
                    <span>{selectedGroup.membersCount || groupDetail?.members?.length || 1} thành viên</span>
                    {activeGroupRoom && (
                      <>
                        <span>•</span>
                        <span className="text-emerald-400 font-medium flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                          Đang có phòng thoại trực tiếp
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Nút hành động Desktop: ngang bên phải */}
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                {isApprovedMember ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsInviteFriendsOpen(true)}
                      className="h-9 px-3.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-200 text-xs font-medium transition-all active:scale-95 flex items-center gap-1.5"
                    >
                      <UserPlus size={14} />
                      <span>Mời bạn bè</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenGroupVoiceRoom}
                      className="h-9 px-3.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-medium transition-all active:scale-95 flex items-center gap-1.5 shadow-sm"
                    >
                      <Radio size={14} className={activeGroupRoom ? "text-emerald-600 animate-pulse" : ""} />
                      <span>{activeGroupRoom ? "Vào phòng thoại" : "Mở phòng thoại nhóm"}</span>
                    </button>
                  </>
                ) : isPendingMember ? (
                  <div className="h-9 px-3.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs font-medium flex items-center gap-1.5">
                    <Clock size={14} className="text-zinc-500" />
                    <span>Yêu cầu tham gia chờ duyệt</span>
                  </div>
                ) : isGuest ? (
                  <button
                    type="button"
                    onClick={(e) => handleJoinGroup(selectedGroup.id, e)}
                    className="h-9 px-4 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                  >
                    <UserPlus size={14} />
                    <span>{selectedGroup.requiresApproval ? "Gửi yêu cầu tham gia" : "Gia nhập cộng đồng"}</span>
                  </button>
                ) : null}
              </div>
            </div>

            {/* Hàng nút trên Mobile */}
            <div className="w-full mt-3.5 sm:hidden">
              {isApprovedMember ? (
                <div className="grid grid-cols-2 gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => setIsInviteFriendsOpen(true)}
                    className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-200 text-xs font-medium transition-all active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    <UserPlus size={13} />
                    <span>Mời bạn bè</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenGroupVoiceRoom}
                    className="h-9 px-3 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-medium transition-all active:scale-95 flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Radio size={13} className={activeGroupRoom ? "text-emerald-600 animate-pulse" : ""} />
                    <span className="truncate">{activeGroupRoom ? "Vào phòng thoại" : "Mở phòng thoại"}</span>
                  </button>
                </div>
              ) : isPendingMember ? (
                <div className="w-full h-9 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs font-medium flex items-center justify-center gap-1.5">
                  <Clock size={13} className="text-zinc-500" />
                  <span>Yêu cầu tham gia chờ duyệt</span>
                </div>
              ) : isGuest ? (
                <button
                  type="button"
                  onClick={(e) => handleJoinGroup(selectedGroup.id, e)}
                  className="w-full h-9 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all"
                >
                  <UserPlus size={14} />
                  <span>{selectedGroup.requiresApproval ? "Gửi yêu cầu tham gia" : "Gia nhập cộng đồng"}</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* ============================================================== */}
          {/* THANH PHÒNG THOẠI TRỰC TIẾP (LIVE GROUP ROOM BAR)               */}
          {/* ============================================================== */}
          {(activeGroupRoom || selectedGroup.activeVoiceRoomId) && (
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 shadow-sm mt-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <span className="text-xs text-zinc-200 font-medium truncate">
                  Đang có phòng đàm thoại nhóm • <strong className="text-emerald-400 font-mono tabular-nums">{activeGroupRoom?.members?.length || 1}</strong> thành viên đang kết nối
                </span>
              </div>
              <button
                type="button"
                onClick={handleOpenGroupVoiceRoom}
                className="h-8 px-3.5 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold shrink-0 transition-colors active:scale-95 shadow-sm"
              >
                Tham gia ngay
              </button>
            </div>
          )}

          {/* ============================================================== */}
          {/* LƯỚI 4 TAB CHIA ĐỀU CHUẨN MOBILE & LAPTOP (KHÔNG BỊ CẮT CHỮ)    */}
          {/* ============================================================== */}
          <div className={`grid ${canManage ? 'grid-cols-4' : 'grid-cols-3'} gap-1 bg-zinc-900/80 p-1 rounded-xl border border-zinc-800 text-center mt-3.5`}>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('feed')}
              className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 transition-all truncate ${activeWorkspaceTab === 'feed' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-200'
                }`}
            >
              <MessageSquare size={13} className="shrink-0" />
              <span className="truncate">Thảo luận</span>
              <span className="font-mono tabular-nums text-[10px]">({groupPosts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('voice')}
              className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 transition-all truncate ${activeWorkspaceTab === 'voice' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-200'
                }`}
            >
              <Radio size={13} className="shrink-0" />
              <span className="truncate">Phòng thoại</span>
              {activeGroupRoom && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping shrink-0"></span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('members')}
              className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 transition-all truncate ${activeWorkspaceTab === 'members' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-200'
                }`}
            >
              <Users size={13} className="shrink-0" />
              <span className="truncate">Thành viên</span>
              <span className="font-mono tabular-nums text-[10px]">({groupDetail?.members?.length || selectedGroup.membersCount || 1})</span>
            </button>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setActiveWorkspaceTab('settings');
                  fetchPendingMembers(selectedGroup.id);
                  fetchPendingPosts(selectedGroup.id);
                }}
                className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 transition-all truncate ${activeWorkspaceTab === 'settings' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
              >
                <Settings size={13} className="shrink-0" />
                <span className="truncate">Quản trị</span>
                {(pendingMembers.length > 0 || pendingPosts.length > 0) && (
                  <span className="px-1.5 py-0.2 rounded-full bg-zinc-800 text-zinc-200 text-[9px] font-mono border border-zinc-700">
                    {pendingMembers.length + pendingPosts.length}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* ========================================================= */}
          {/* TAB 1: BẢNG TIN THẢO LUẬN (FEED TRONG NHÓM)               */}
          {/* ========================================================= */}
          {activeWorkspaceTab === 'feed' && (
            <div className="space-y-4">

              {/* NỘI QUY CỘNG ĐỒNG GHIM ĐẦU BẢNG TIN */}
              {selectedGroup.rules && (
                <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800/80 flex items-start gap-2.5 text-xs text-zinc-300">
                  <Pin size={14} className="text-zinc-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold text-zinc-200 block mb-0.5 font-mono text-[11px] uppercase tracking-wider">
                      Nội quy cộng đồng
                    </span>
                    <p className="text-zinc-400 line-clamp-2 leading-relaxed whitespace-pre-line text-xs font-sans">
                      {selectedGroup.rules}
                    </p>
                  </div>
                </div>
              )}

              {/* Box soạn thảo bài viết dành riêng cho nhóm (Ảnh & Ghi âm 15s) */}
              {selectedGroup.status === 'PENDING' ? (
                <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-center space-y-1">
                  <p className="text-xs font-semibold text-zinc-300">Cộng đồng đang chờ Admin hệ thống xét duyệt</p>
                  <p className="text-[11px] text-zinc-500">Chức năng đăng thảo luận và tương tác sẽ tự động mở khi cộng đồng được kích hoạt chính thức.</p>
                </div>
              ) : isBannedMember ? (
                <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-center space-y-1">
                  <p className="text-xs font-semibold text-rose-400">Bạn đã bị chặn khỏi cộng đồng này</p>
                  <p className="text-[11px] text-zinc-400">Bạn chỉ có thể xem nội dung lưu trữ và không thể đăng bài thảo luận hoặc bình luận.</p>
                </div>
              ) : isPendingMember ? (
                <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800/90 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-zinc-800 border border-zinc-700/80 flex items-center justify-center mx-auto text-zinc-400">
                    <Clock size={18} />
                  </div>
                  <h4 className="text-sm font-semibold text-zinc-200">Yêu cầu tham gia của bạn đang chờ phê duyệt</h4>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                    Chủ nhóm đang xét duyệt yêu cầu của bạn. Sau khi được duyệt, bạn sẽ có thể đăng bài thảo luận, chia sẻ ảnh, ghi âm giọng nói 15s và tham gia phòng thoại nhóm.
                  </p>
                </div>
              ) : isGuest ? (
                <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800/90 text-center space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-zinc-800 border border-zinc-700/80 flex items-center justify-center mx-auto text-zinc-400">
                    <Lock size={18} />
                  </div>
                  <h4 className="text-sm font-semibold text-zinc-200">
                    {selectedGroup.requiresApproval ? "Cộng đồng yêu cầu phê duyệt thành viên" : "Tham gia cộng đồng để đăng bài thảo luận"}
                  </h4>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                    {selectedGroup.requiresApproval
                      ? "Không gian này yêu cầu xét duyệt từ Ban quản trị nhóm. Hãy gửi yêu cầu tham gia để cùng kết nối và thảo luận."
                      : "Gia nhập cộng đồng để đăng bài viết, chia sẻ bản thu âm giọng nói 15s và kết nối cùng các thành viên."}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => handleJoinGroup(selectedGroup.id, e)}
                    className="h-9 px-4 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-medium text-xs shadow-sm transition-all active:scale-95 inline-flex items-center gap-1.5"
                  >
                    <UserPlus size={14} />
                    <span>{selectedGroup.requiresApproval ? "Gửi yêu cầu tham gia" : "Gia nhập cộng đồng"}</span>
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800/90 shadow-sm">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-zinc-800 overflow-hidden flex-shrink-0 flex items-center justify-center font-bold text-xs text-white border border-zinc-700">
                      {safeAvatar ? (
                        <img src={safeAvatar} alt="Me" className="w-full h-full object-cover" />
                      ) : (
                        (currentUserName || 'U').charAt(0).toUpperCase()
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <textarea
                        rows="3"
                        value={groupPostText}
                        onChange={(e) => setGroupPostText(e.target.value)}
                        placeholder={`Chia sẻ câu chuyện, hỏi đáp hoặc ý tưởng vào cộng đồng ${selectedGroup.name}...`}
                        className="w-full bg-transparent text-xs sm:text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none resize-none leading-relaxed"
                      />

                      {/* Preview Ảnh đính kèm */}
                      {groupAttachedImage && (
                        <div className="relative mt-2 inline-block rounded-xl overflow-hidden border border-zinc-700 max-h-40">
                          <img src={groupAttachedImage} alt="Attached" className="max-h-40 object-cover" />
                          <button
                            type="button"
                            onClick={() => setGroupAttachedImage(null)}
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      )}

                      {/* Trạng thái đang ghi âm 15s */}
                      {isRecordingVoice && (
                        <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-950/30 border border-rose-500/40 mt-2 animate-pulse">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                            <span className="text-xs text-rose-300 font-mono">Đang thu âm giọng nói... {voiceDuration}s / 15s</span>
                          </div>
                          <button
                            type="button"
                            onClick={stopRecordingVoice}
                            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1 active:scale-95"
                          >
                            <Square size={12} /> Dừng thu
                          </button>
                        </div>
                      )}

                      {/* Preview Bản ghi âm 15s */}
                      {voiceBase64 && !isRecordingVoice && (
                        <div className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 mt-2">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={togglePlayRecordedVoice}
                              className="w-7 h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center justify-center transition-colors"
                            >
                              {isPlayingRecordedVoice ? <Pause size={12} /> : <Play size={12} />}
                            </button>
                            <span className="text-xs text-zinc-300 font-mono">Bản thu âm ({voiceDuration || 15}s)</span>
                          </div>
                          <button
                            type="button"
                            onClick={cancelRecordingVoice}
                            className="text-zinc-500 hover:text-rose-400 p-1 transition-colors"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-3 mt-2 border-t border-zinc-800/80">
                        <div className="flex items-center gap-2">
                          {/* Nút Đính kèm ảnh */}
                          <label className="p-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer transition-colors">
                            <ImageIcon size={14} />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files[0];
                                if (file) {
                                  const reader = new FileReader();
                                  reader.onloadend = () => setGroupAttachedImage(reader.result);
                                  reader.readAsDataURL(file);
                                }
                              }}
                            />
                          </label>

                          {/* Nút Ghi âm 15s */}
                          <button
                            type="button"
                            onClick={isRecordingVoice ? stopRecordingVoice : startRecordingVoice}
                            className={`p-2 rounded-xl border text-xs font-medium transition-all active:scale-95 flex items-center gap-1.5 ${isRecordingVoice
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                              : voiceBase64
                                ? 'bg-zinc-800 text-white border-zinc-700'
                                : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-zinc-400 hover:text-white'
                              }`}
                            title="Ghi âm giọng nói 15s"
                          >
                            <Mic size={14} />
                            <span className="hidden sm:inline text-xs">Ghi âm 15s</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleAddGroupPost}
                          disabled={isPostingGroup || (!groupPostText.trim() && !groupAttachedImage && !voiceBase64)}
                          className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-medium text-xs shadow-sm transition-all active:scale-95 disabled:opacity-50"
                        >
                          {isPostingGroup ? "Đang gửi..." : "Đăng thảo luận"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Danh sách bài thảo luận trong nhóm */}
              {groupPosts.length === 0 ? (
                <div className="py-16 text-center rounded-2xl bg-zinc-900/40 border border-zinc-800/80">
                  <MessageSquare size={36} className="mx-auto mb-3 text-zinc-600 opacity-60" />
                  <p className="text-zinc-300 text-sm font-semibold mb-1">Chưa có bài thảo luận nào trong cộng đồng này</p>
                  <p className="text-zinc-500 text-xs">Hãy là thành viên đầu tiên mở bát chủ đề thảo luận hoặc chia sẻ góc nhìn thú vị cùng mọi người!</p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {groupPosts.map(post => {
                    const isSaved = savedPostIds?.some(id => String(id) === String(post.id));
                    const authorId = post.authorId || post.userId;
                    const isMe = String(authorId) === String(currentUserId) || (currentUserName && (post.authorNickname === currentUserName || post.authorAccount === currentUserName));
                    const isGroupCreator = selectedGroup?.creatorId === authorId;
                    const isGroupDeputy = selectedGroup?.deputyId === authorId;
                    const isCurrentUserGroupAdmin = selectedGroup?.creatorId === currentUserId || selectedGroup?.deputyId === currentUserId;
                    const currentReaction = REACTION_EMOJIS.find(r => r.type === post.myReaction);
                    const canShare = !(selectedGroup?.isPrivate || selectedGroup?.allowExternalShare === false || post.allowExternalShare === false);
                    const parsedMedia = parsePostMedia(post.imageUrl || post.mediaUrls?.[0]?.url || post.mediaUrls?.[0], post);

                    return (
                      <article
                        key={post.id}
                        id={`group-post-${post.id}`}
                        className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800/90 hover:border-zinc-700/80 transition-all shadow-sm space-y-3 cursor-pointer hover:bg-zinc-900/60"
                        onClick={(e) => handlePostClickInternal(e, post)}
                      >
                        {/* Header: Avatar, Name, Badges, Time, Actions */}
                        <div className="flex items-start justify-between gap-3">
                          <div
                            className="flex items-center gap-2.5 cursor-pointer min-w-0"
                            onClick={(e) => {
                              e.stopPropagation();
                              const fromPath = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/communities';
                              if (navigate) navigate(`/profile/${authorId}?from=${encodeURIComponent(fromPath)}`);
                              else if (onSelectUser) onSelectUser(authorId);
                            }}
                          >
                            <UserAvatar
                              avatar={post.authorAvatar || post.avatar}
                              name={post.authorNickname || post.authorAccount}
                              size={36}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-zinc-100 hover:underline truncate">
                                  {post.authorNickname || post.authorAccount || 'Thành viên'}
                                </span>

                                {isGroupCreator && (
                                  <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200 border border-zinc-700 shrink-0">
                                    Chủ nhóm
                                  </span>
                                )}
                                {isGroupDeputy && !isGroupCreator && (
                                  <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700 shrink-0">
                                    Phó nhóm
                                  </span>
                                )}

                                <span className="text-zinc-500 font-mono text-[11px] truncate">
                                  @{post.authorAccount || "user"}
                                </span>
                                <span className="text-zinc-600">·</span>
                                <span className="text-[11px] text-zinc-500 font-mono shrink-0">
                                  {post.formattedTime || (post.createdAt ? new Date(post.createdAt).toLocaleDateString('vi-VN') : 'Vừa xong')}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Save & More Options */}
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleToggleSavePostInternal(post.id)}
                              className={`p-1.5 rounded-lg transition-colors ${isSaved
                                ? 'text-white bg-zinc-800'
                                : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60'
                                }`}
                              title={isSaved ? "Bỏ lưu bài viết" : "Lưu bài viết"}
                            >
                              <Bookmark size={15} strokeWidth={1.5} fill={isSaved ? "currentColor" : "none"} />
                            </button>

                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => setPostMenuOpenId(postMenuOpenId === post.id ? null : post.id)}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors"
                                title="Tùy chọn"
                              >
                                <MoreVertical size={15} strokeWidth={1.5} />
                              </button>

                              {postMenuOpenId === post.id && (
                                <div className="absolute right-0 top-full mt-1 w-40 py-1 bg-zinc-950 border border-zinc-800 rounded-xl shadow-xl z-30">
                                  {(isMe || isCurrentUserGroupAdmin) ? (
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePostInternal(post.id)}
                                      className="w-full px-3 py-1.5 text-left text-xs text-rose-400 hover:bg-rose-950/30 flex items-center gap-2 transition-colors"
                                    >
                                      <Trash2 size={13} /> Xóa bài thảo luận
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        toast.success("Đã ghi nhận báo cáo bài viết");
                                        setPostMenuOpenId(null);
                                      }}
                                      className="w-full px-3 py-1.5 text-left text-xs text-zinc-300 hover:bg-zinc-900 flex items-center gap-2 transition-colors"
                                    >
                                      <Flag size={13} /> Báo cáo vi phạm
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Content text */}
                        {post.content && (post.content.trim() !== 'Ghi âm giọng nói' || !parsedMedia.audioUrl) && (
                          <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed whitespace-pre-line font-sans">
                            {post.content}
                          </p>
                        )}

                        {/* Media: Image or Video */}
                        {parsedMedia.mediaUrl && (
                          <div
                            className="rounded-xl overflow-hidden border border-zinc-800 max-h-80 relative cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePostClickInternal(e, post);
                            }}
                          >
                            {parsedMedia.mediaType === 'video' ? (
                              <div className="relative w-full h-full">
                                <video
                                  key={`group-vid-${post.id}-${unmutedGroupVideos[post.id] ? 'unmuted' : 'muted'}`}
                                  src={parsedMedia.mediaUrl}
                                  autoPlay
                                  loop
                                  muted={!unmutedGroupVideos[post.id]}
                                  playsInline
                                  className="w-full h-full object-cover max-h-80"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setUnmutedGroupVideos(prev => ({ ...prev, [post.id]: !prev[post.id] }));
                                  }}
                                  className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-md text-[11px] font-mono text-white/95 flex items-center gap-1.5 shadow-lg border border-white/10 hover:bg-black transition-all z-10"
                                  title={unmutedGroupVideos[post.id] ? "Tắt tiếng" : "Bật âm thanh video gốc"}
                                >
                                  {unmutedGroupVideos[post.id] ? (
                                    <>
                                      <Volume2 size={12} className="text-emerald-400" />
                                      <span>Bật tiếng</span>
                                    </>
                                  ) : (
                                    <>
                                      <VolumeX size={12} className="text-zinc-400" />
                                      <span>Tắt tiếng</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            ) : (
                              <img
                                src={parsedMedia.mediaUrl}
                                alt=""
                                loading="lazy"
                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                className="w-full h-full object-cover max-h-80"
                              />
                            )}
                          </div>
                        )}

                        {/* Voice Note player */}
                        {parsedMedia.audioUrl && (
                          <div
                            className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center gap-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleTogglePlayPostVoice(post.id, parsedMedia.audioUrl)}
                              className="w-7 h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center justify-center transition-colors active:scale-95"
                            >
                              {playingVoicePostId === post.id ? <Pause size={12} /> : <Play size={12} />}
                            </button>
                            <span className="text-xs text-zinc-300 font-mono">
                              {parsedMedia.audioDuration ? `Bản thu âm (${parsedMedia.audioDuration}s)` : 'Bản thu âm giọng nói (15s)'}
                            </span>
                          </div>
                        )}

                        {/* Actions Toolbar: Like, Comment, Share */}
                        <div
                          className="flex items-center justify-between pt-2.5 border-t border-zinc-800/80 text-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-4 sm:gap-6">
                            {/* Like & Reaction Picker */}
                            {/* Reaction Dock */}
                            <PostReactionDock
                              post={post}
                              onReact={handleReactPostInternal}
                              activePickerId={activeReactionPicker}
                              setActivePickerId={setActiveReactionPicker}
                            />

                            {/* Comment */}
                            <button
                              type="button"
                              onClick={(e) => handlePostClickInternal(e, post, true)}
                              className="flex items-center gap-1.5 text-zinc-400 hover:text-sky-400 transition-colors"
                              title="Bình luận & Thảo luận"
                            >
                              <MessageSquare size={15} strokeWidth={1.5} />
                              <span className="font-mono text-xs">{post.commentsCount || 0}</span>
                            </button>

                            {/* Share */}
                            {canShare ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (onSharePost) onSharePost(post);
                                  else {
                                    navigator.clipboard?.writeText(`${window.location.origin}/communities/${selectedGroup?.id}`);
                                    toast.success("Đã sao chép liên kết thảo luận!");
                                  }
                                }}
                                className="flex items-center gap-1.5 text-zinc-400 hover:text-white transition-colors"
                                title="Chia sẻ bài viết"
                              >
                                <Share2 size={15} strokeWidth={1.5} />
                                <span className="text-xs hidden sm:inline">Chia sẻ</span>
                              </button>
                            ) : (
                              <div
                                className="flex items-center gap-1 text-zinc-600 select-none cursor-not-allowed"
                                title="Chủ nhóm đã khóa chia sẻ ra ngoài"
                              >
                                <Lock size={12} strokeWidth={1.5} />
                                <span className="text-[11px] hidden sm:inline">Nội bộ nhóm</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 2: PHÒNG ĐÀM THOẠI (LIVE VOICE ROOMS)                 */}
          {/* ========================================================= */}
          {activeWorkspaceTab === 'voice' && (
            <div className="space-y-4">
              {activeGroupRoom ? (
                <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-lg">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                        <span className="text-emerald-400 font-mono text-xs font-semibold uppercase tracking-wider">
                          Phòng thoại đang trực tiếp
                        </span>
                      </div>
                      <h3 className="text-zinc-100 font-bold text-base mb-1">{activeGroupRoom.nameroom}</h3>
                      <p className="text-zinc-400 text-xs font-mono tabular-nums">
                        {activeGroupRoom.soluong || (activeGroupRoom.userRoomDTOList?.length || 1)} thành viên đang kết nối âm thanh
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (navigate) navigate(`/room/${activeGroupRoom.id}`);
                        else window.location.href = `/room/${activeGroupRoom.id}`;
                      }}
                      className="h-10 px-5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-medium text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-95"
                    >
                      <Radio size={14} />
                      <span>Tham gia đàm thoại ngay</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center rounded-2xl bg-zinc-900/40 border border-zinc-800/80">
                  <Radio size={36} className="mx-auto mb-3 text-zinc-600 opacity-60" />
                  <h4 className="text-zinc-200 font-bold text-sm mb-1">Chưa có phòng đàm thoại nào đang mở</h4>
                  <p className="text-zinc-400 text-xs max-w-md mx-auto mb-4">
                    Bạn có thể khởi tạo một phòng voice call âm thanh độ trễ thấp dành riêng cho các thành viên cộng đồng {selectedGroup.name}.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenGroupVoiceRoom}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-medium text-xs shadow-md transition-all active:scale-95"
                  >
                    <Plus size={14} />
                    <span>Mở phòng đàm thoại nhóm ngay</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 3: THÀNH VIÊN CỘNG ĐỒNG                              */}
          {/* ========================================================= */}
          {activeWorkspaceTab === 'members' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2">
                <span className="text-zinc-400 text-xs font-mono tabular-nums uppercase tracking-wider">
                  Tổng số {groupDetail?.members?.length || selectedGroup.membersCount || 1} thành viên
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(groupDetail?.members || []).map(member => {
                  const isOwner = member.role === 'OWNER';
                  const isDeputy = member.role === 'DEPUTY';
                  const isSelf = member.userId === currentUserId;

                  return (
                    <div
                      key={member.id}
                      className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 transition-all flex items-center justify-between gap-3 shadow-sm"
                    >
                      <div
                        className="flex items-center gap-3 min-w-0 cursor-pointer"
                        onClick={() => {
                          const fromPath = typeof window !== 'undefined' ? (window.location.pathname + window.location.search) : '/communities';
                          if (navigate) navigate(`/profile/${member.userId}?from=${encodeURIComponent(fromPath)}`);
                          else if (onSelectUser) onSelectUser(member.userId);
                        }}
                      >
                        <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center font-bold text-sm text-zinc-200 overflow-hidden border border-zinc-700 flex-shrink-0">
                          {member.avatar ? (
                            <img src={member.avatar} alt={member.nickname} className="w-full h-full object-cover" />
                          ) : (
                            (member.nickname || 'U').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="text-zinc-100 font-semibold text-xs truncate hover:text-white">{member.nickname}</span>
                            {isOwner && (
                              <span className="bg-zinc-800 text-zinc-200 border border-zinc-700 text-[10px] font-medium px-2 py-0.5 rounded-md font-mono">
                                Chủ nhóm
                              </span>
                            )}
                            {isDeputy && (
                              <span className="bg-zinc-800 text-zinc-300 border border-zinc-700 text-[10px] font-medium px-2 py-0.5 rounded-md font-mono">
                                Phó nhóm
                              </span>
                            )}
                          </div>
                          <span className="text-zinc-500 font-mono text-[10px] truncate block">@{member.account}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleDirectChatWithMember(member)}
                            className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-all text-xs flex items-center gap-1"
                            title="Nhắn tin riêng"
                          >
                            <MessageCircle size={13} />
                            <span className="hidden sm:inline">Nhắn tin</span>
                          </button>
                        )}

                        {canManage && !isSelf && !isOwner && (
                          member.status === 'BANNED' ? (
                            <button
                              type="button"
                              onClick={() => handleUnbanMember(member.userId)}
                              className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-all text-xs flex items-center gap-1 font-mono"
                              title="Gỡ chặn thành viên"
                            >
                              <span>Gỡ chặn</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleBanMember(member.userId)}
                              className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-rose-950/40 text-zinc-400 hover:text-rose-400 border border-zinc-800 transition-all text-xs flex items-center gap-1 font-mono"
                              title="Chặn thành viên"
                            >
                              <span>Chặn</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 4: QUẢN TRỊ CỘNG ĐỒNG (GRID 2 CỘT HIỆN ĐẠI & TOGGLES) */}
          {/* ========================================================= */}
          {activeWorkspaceTab === 'settings' && canManage && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fade-in">

              {/* THẺ 1: CẤU HÌNH PHÊ DUYỆT & ĐỀ XUẤT (SWITCH TOGGLES) */}
              <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800/90 space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-zinc-800">
                  <Sliders size={16} className="text-zinc-300" />
                  <h3 className="text-xs font-bold text-zinc-100 uppercase tracking-wider font-mono">
                    Cấu hình Phê duyệt & Đề xuất
                  </h3>
                </div>

                {/* Switch 1: Chế độ phê duyệt thành viên */}
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
                  <div className="pr-3">
                    <span className="text-xs font-semibold text-zinc-200 block">Duyệt thành viên tham gia</span>
                    <span className="text-[11px] text-zinc-400 block mt-0.5">Yêu cầu quản trị viên phê duyệt trước khi vào cộng đồng</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selectedGroup.requiresApproval}
                    onClick={handleToggleApproval}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${selectedGroup.requiresApproval ? 'bg-white' : 'bg-zinc-800'}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow-lg ring-0 transition duration-200 ease-in-out ${selectedGroup.requiresApproval ? 'translate-x-5 bg-zinc-950' : 'translate-x-0 bg-zinc-400'}`}
                    />
                  </button>
                </div>

                {/* Switch 2: Duyệt bài viết trước khi xuất bản */}
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
                  <div className="pr-3">
                    <span className="text-xs font-semibold text-zinc-200 block">Kiểm duyệt bài viết</span>
                    <span className="text-[11px] text-zinc-400 block mt-0.5">Bài thảo luận cần được Chủ nhóm/Mod duyệt trước khi hiển thị</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selectedGroup.requiresPostApproval}
                    onClick={handleTogglePostApproval}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${selectedGroup.requiresPostApproval ? 'bg-white' : 'bg-zinc-800'}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow-lg ring-0 transition duration-200 ease-in-out ${selectedGroup.requiresPostApproval ? 'translate-x-5 bg-zinc-950' : 'translate-x-0 bg-zinc-400'}`}
                    />
                  </button>
                </div>

                {/* Switch 3: Đề xuất ra Feed chung */}
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
                  <div className="pr-3">
                    <span className="text-xs font-semibold text-zinc-200 block">Đề xuất ra Feed chung</span>
                    <span className="text-[11px] text-zinc-400 block mt-0.5">Cho phép bài thảo luận xuất hiện tại Sảnh trực tuyến hệ thống</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selectedGroup.isPublicToFeed !== false}
                    onClick={handleTogglePublicToFeed}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${selectedGroup.isPublicToFeed !== false ? 'bg-white' : 'bg-zinc-800'}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow-lg ring-0 transition duration-200 ease-in-out ${selectedGroup.isPublicToFeed !== false ? 'translate-x-5 bg-zinc-950' : 'translate-x-0 bg-zinc-400'}`}
                    />
                  </button>
                </div>
              </div>

              {/* THẺ 2: CHỈNH SỬA THÔNG TIN & DANH MỤC (CUSTOM DROPDOWN) */}
              <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800/90 space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-zinc-800">
                  <Edit3 size={16} className="text-zinc-300" />
                  <h3 className="text-xs font-bold text-zinc-100 uppercase tracking-wider font-mono">
                    Thông tin & Danh mục
                  </h3>
                </div>
                <form onSubmit={handleUpdateGroupInfo} className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-zinc-400 block mb-1">Tên cộng đồng</label>
                    <input
                      type="text"
                      value={editGroupForm.name}
                      onChange={(e) => setEditGroupForm(prev => ({ ...prev, name: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500"
                      required
                    />
                  </div>

                  {/* CUSTOM DROPDOWN THAY CHO NATIVE SELECT */}
                  <div className="relative">
                    <label className="text-[11px] font-mono text-zinc-400 block mb-1">Danh mục chuyên biệt</label>
                    <button
                      type="button"
                      onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white flex items-center justify-between focus:outline-none focus:border-zinc-700"
                    >
                      <span>
                        {categories.find(c => c.slug === editGroupForm.categoryCode || c.id === editGroupForm.categoryId)?.name || 'Chung • Mọi chủ đề'}
                      </span>
                      <ChevronDown size={14} className="text-zinc-400" />
                    </button>
                    {isCategoryDropdownOpen && (
                      <div className="absolute top-full left-0 right-0 mt-1 z-30 bg-zinc-900 border border-zinc-800 rounded-xl p-1 shadow-2xl space-y-0.5 max-h-48 overflow-y-auto custom-dark-scrollbar">
                        {categories.map(c => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setEditGroupForm(prev => ({ ...prev, categoryCode: c.slug, categoryId: c.id }));
                              setIsCategoryDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between ${editGroupForm.categoryCode === c.slug ? 'bg-zinc-800 text-white font-medium' : 'text-zinc-300 hover:bg-zinc-800/60'
                              }`}
                          >
                            <span>{c.name}</span>
                            {editGroupForm.categoryCode === c.slug && <Check size={12} className="text-white" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-zinc-400 block mb-1">Mô tả cộng đồng</label>
                    <textarea
                      rows="2"
                      value={editGroupForm.description}
                      onChange={(e) => setEditGroupForm(prev => ({ ...prev, description: e.target.value }))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500 resize-none"
                    />
                  </div>
                  <div className="pt-1 flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingGroupInfo}
                      className="h-9 px-4 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-medium text-xs transition-all active:scale-95 disabled:opacity-50"
                    >
                      {isSavingGroupInfo ? "Đang lưu..." : "Lưu cập nhật"}
                    </button>
                  </div>
                </form>
              </div>

              {/* THẺ 3: HÀNG ĐỢI PHÊ DUYỆT (THÀNH VIÊN & BÀI VIẾT) */}
              <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800/90 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                  <div className="flex items-center gap-2">
                    <Shield size={16} className="text-zinc-300" />
                    <h3 className="text-xs font-bold text-zinc-100 uppercase tracking-wider font-mono">
                      Hàng đợi Phê duyệt
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-lg border border-zinc-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setAdminSubTab('members_queue')}
                      className={`px-2 py-0.5 rounded-md transition-all font-mono tabular-nums ${adminSubTab === 'members_queue' ? 'bg-zinc-800 text-white font-semibold' : 'text-zinc-400'}`}
                    >
                      Thành viên ({pendingMembers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminSubTab('posts_queue')}
                      className={`px-2 py-0.5 rounded-md transition-all font-mono tabular-nums ${adminSubTab === 'posts_queue' ? 'bg-zinc-800 text-white font-semibold' : 'text-zinc-400'}`}
                    >
                      Bài viết ({pendingPosts.length})
                    </button>
                  </div>
                </div>

                {adminSubTab === 'members_queue' ? (
                  pendingMembers.length === 0 ? (
                    <div className="py-8 text-center text-zinc-500 text-xs">Không có yêu cầu gia nhập nào đang chờ.</div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto custom-dark-scrollbar pr-1">
                      {pendingMembers.map(req => (
                        <div key={req.id} className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-xs text-white flex-shrink-0 overflow-hidden">
                              {req.avatar ? <img src={req.avatar} alt="" className="w-full h-full object-cover" /> : (req.nickname || 'U').charAt(0).toUpperCase()}
                            </div>
                            <span className="text-xs font-medium text-zinc-200 truncate">{req.nickname || req.account}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleApproveMember(req.userId)}
                              className="px-2.5 py-1 rounded-lg bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 transition-all active:scale-95"
                            >
                              Duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectMember(req.userId)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-xs hover:bg-rose-950/40 hover:text-rose-400 transition-all active:scale-95"
                            >
                              Từ chối
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  pendingPosts.length === 0 ? (
                    <div className="py-8 text-center text-zinc-500 text-xs">Không có bài viết nào đang chờ duyệt.</div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto custom-dark-scrollbar pr-1">
                      {pendingPosts.map(post => (
                        <div key={post.id} className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800/80 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-zinc-200">{post.authorNickname || post.authorAccount}</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleApprovePost(post.id)}
                                className="px-2.5 py-1 rounded-lg bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 transition-all active:scale-95"
                              >
                                Duyệt
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectPostOpen(post)}
                                className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-xs hover:bg-rose-950/40 hover:text-rose-400 transition-all active:scale-95"
                              >
                                Từ chối
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-zinc-400 line-clamp-2 leading-relaxed">{post.content}</p>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>

              {/* THẺ 4: NỘI QUY CỘNG ĐỒNG & VÙNG NGUY HIỂM */}
              <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800/90 space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-zinc-800">
                  <FileText size={16} className="text-zinc-300" />
                  <h3 className="text-xs font-bold text-zinc-100 uppercase tracking-wider font-mono">
                    Nội quy & Vùng nguy hiểm
                  </h3>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-mono text-zinc-400">Nội quy cộng đồng</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditingRules) {
                          handleSaveRules();
                        } else {
                          setEditRulesText(selectedGroup.rules || groupDetail?.rules || '');
                          setIsEditingRules(true);
                        }
                      }}
                      className="text-[11px] text-zinc-400 hover:text-white underline font-mono"
                    >
                      {isEditingRules ? "Lưu quy định" : "Chỉnh sửa"}
                    </button>
                  </div>
                  {isEditingRules ? (
                    <textarea
                      rows="3"
                      value={editRulesText}
                      onChange={(e) => setEditRulesText(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500 resize-none"
                    />
                  ) : (
                    <div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 text-xs text-zinc-300 max-h-24 overflow-y-auto leading-relaxed whitespace-pre-wrap">
                      {selectedGroup.rules || groupDetail?.rules || "Tôn trọng các thành viên, chia sẻ tích cực và xây dựng cộng đồng văn minh."}
                    </div>
                  )}
                </div>

                {selectedGroup.currentUserRole === 'OWNER' && (
                  <div className="pt-3 border-t border-zinc-800/80">
                    <span className="text-[11px] font-mono text-rose-400 block mb-1 uppercase font-bold">Vùng nguy hiểm</span>
                    <p className="text-[11px] text-zinc-500 mb-2">Giải tán cộng đồng sẽ xóa vĩnh viễn toàn bộ bài viết, phòng thoại và dữ liệu nhóm.</p>
                    <button
                      type="button"
                      onClick={handleDeleteGroup}
                      className="w-full py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all active:scale-95 flex items-center justify-center gap-1.5"
                    >
                      <Trash2 size={13} />
                      <span>Giải tán cộng đồng này</span>
                    </button>
                  </div>
                )}
              </div>

            </div>
          )}

        </div>
      ) : (

        /* ============================================================== */
        /* 2. MÀN HÌNH DANH SÁCH CỘNG ĐỒNG (/communities)                 */
        /* ============================================================== */
        <div className="space-y-5 animate-fade-in">

          {/* HEADER & NÚT TẠO CỘNG ĐỒNG ĐỒNG BỘ HỆ THỐNG */}
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-gradient-to-r from-[#171D31] via-[#151A28] to-[#181B2E] border border-indigo-400/20 shadow-[0_8px_28px_-12px_rgba(79,70,229,0.28)]">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300 shrink-0">
                <Users size={17} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">Cộng đồng</h2>
                <p className="hidden sm:block text-slate-400 text-xs truncate">
                  Không gian thảo luận theo gu âm nhạc & sở thích
                </p>
              </div>
            </div>

            {groups && groups.length > 0 && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-xs shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
              >
                <Plus size={14} />
                <span>Tạo cộng đồng</span>
              </button>
            )}
          </div>

          {/* THANH TÌM KIẾM & DẢI LỌC DANH MỤC ĐỘNG (ẨN THANH CUỘN NGANG) */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm kiếm cộng đồng..."
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#151A28] border border-white/[0.08] text-slate-200 text-xs placeholder-slate-500 focus:outline-none focus:border-indigo-400/50 transition-colors"
              />
            </div>

            {/* Dải chip lọc danh mục động (Không có thanh cuộn ngang) */}
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-1">
              {[
                { id: 'all', slug: 'all', name: 'Tất cả cộng đồng', communityCount: groups.length },
                ...categories.filter(c => (c.communityCount || 0) > 0)
              ].map(cat => {
                const isSelected = activeCategory === (cat.slug || cat.id);
                return (
                  <button
                    key={cat.id || cat.slug}
                    type="button"
                    onClick={() => setActiveCategory(cat.slug || cat.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all border shrink-0 flex items-center gap-1.5 ${isSelected
                      ? 'bg-zinc-800 text-white border-zinc-700 shadow-sm'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-700'
                      }`}
                  >
                    <span>{cat.name}</span>
                    <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                      ({cat.communityCount ?? 0})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ============================================================== */}
          {/* LƯỚI THẺ CỘNG ĐỒNG HIỆN ĐẠI (KHÔNG CÒN BANNER ĐEN TRỐNG TRÃI)  */}
          {/* ============================================================== */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 animate-pulse">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800/80 flex items-center justify-between gap-3.5 shadow-sm"
                >
                  <div className="w-14 h-14 rounded-2xl bg-zinc-800/80 shrink-0" />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="h-4 w-32 bg-zinc-800/80 rounded" />
                      <div className="h-3 w-16 bg-zinc-800/50 rounded" />
                    </div>
                    <div className="h-3 w-4/5 bg-zinc-800/50 rounded" />
                    <div className="flex items-center gap-3">
                      <div className="h-2.5 w-16 bg-zinc-800/40 rounded" />
                      <div className="h-2.5 w-16 bg-zinc-800/40 rounded" />
                    </div>
                  </div>
                  <div className="w-20 h-8 rounded-xl bg-zinc-800/60 shrink-0" />
                </div>
              ))}
            </div>
          ) : (!Array.isArray(groups) || groups.length === 0) ? (
            <div className="py-16 px-4 text-center rounded-2xl bg-zinc-900/40 border border-zinc-800/80">
              <Users size={36} className="mx-auto mb-3 text-zinc-600 opacity-60" />
              <p className="text-zinc-300 text-sm font-semibold mb-1">Chưa có cộng đồng nào phù hợp</p>
              <p className="text-zinc-500 text-xs mb-4">Hãy là người đầu tiên sáng lập một cộng đồng mới ngay hôm nay!</p>
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-medium shadow-sm transition-all active:scale-95"
              >
                <Plus size={15} /> Tạo cộng đồng ngay
              </button>
            </div>
          ) : (() => {
            const allList = Array.isArray(groups) ? groups : [];
            const filtered = allList.filter(g => {
              if (activeCategory !== 'all') {
                const catMatch =
                  (g.categoryCode && g.categoryCode.toLowerCase() === activeCategory.toLowerCase()) ||
                  (g.categoryId && String(g.categoryId) === String(activeCategory)) ||
                  (g.categoryName && g.categoryName.toLowerCase() === activeCategory.toLowerCase());
                const tagMatch = Array.isArray(g.tags) && g.tags.some(t => t.toLowerCase() === activeCategory.toLowerCase());
                if (!catMatch && !tagMatch) return false;
              }
              if (searchKeyword && searchKeyword.trim()) {
                const kw = searchKeyword.trim().toLowerCase();
                const nameMatch = (g.name || '').toLowerCase().includes(kw);
                const descMatch = (g.description || '').toLowerCase().includes(kw);
                const catMatch = (g.categoryName || '').toLowerCase().includes(kw);
                const tagMatch = Array.isArray(g.tags) && g.tags.some(t => t.toLowerCase().includes(kw));
                if (!nameMatch && !descMatch && !catMatch && !tagMatch) return false;
              }
              return true;
            });

            const isGroupOwner = (g) => {
              if (g.currentUserRole === 'OWNER' || g.isOwner === true) return true;
              if (currentUserId && String(g.ownerId || '') === String(currentUserId)) return true;
              return false;
            };

            const myJoinedGroups = filtered.filter(g =>
              isGroupOwner(g) || ['OWNER', 'DEPUTY', 'MEMBER', 'PENDING'].includes(g.currentUserRole)
            );
            const suggestedGroups = filtered.filter(g =>
              !isGroupOwner(g) && !['OWNER', 'DEPUTY', 'MEMBER', 'PENDING'].includes(g.currentUserRole)
            );

            // THẺ CỘNG ĐỒNG BỐ CỤC NGANG TINH GỌN (ZERO EMPTY BANNER)
            const renderGroupCard = (group) => {
              const isOwner = isGroupOwner(group);
              const isDeputy = !isOwner && group.currentUserRole === 'DEPUTY';
              const isMember = !isOwner && group.currentUserRole === 'MEMBER';
              const isPending = !isOwner && group.currentUserRole === 'PENDING';

              const gNameStr = String(group?.name || '').toLowerCase().trim();
              const hasVoiceRoom = gNameStr ? (rooms || []).some(r =>
                r && String(r.nameroom || '').toLowerCase().includes(gNameStr)
              ) : false;

              return (
                <div
                  key={group.id}
                  onClick={() => handleOpenGroup(group)}
                  className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800/90 hover:border-zinc-700 transition-all cursor-pointer flex items-center justify-between gap-3.5 shadow-sm group"
                >
                  {/* Bên trái: Avatar nhóm vuông bo góc */}
                  <div className="w-14 h-14 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center font-bold text-lg text-zinc-100 shrink-0 overflow-hidden shadow-inner">
                    {group.avatarUrl ? (
                      <img src={group.avatarUrl} alt={group.name} className="w-full h-full object-cover" />
                    ) : (
                      <span>{getInitials(group.name)}</span>
                    )}
                  </div>

                  {/* Ở giữa: Tên nhóm, badge, mô tả ngắn, số thành viên */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-base font-semibold text-zinc-100 group-hover:text-white truncate">
                        {group.name}
                      </h3>
                      {isOwner && (
                        <span className="bg-zinc-800 text-zinc-200 border border-zinc-700 text-[10px] font-medium px-2 py-0.5 rounded-md flex items-center gap-1 font-mono">
                          <Crown size={10} /> Chủ nhóm
                        </span>
                      )}
                      {isDeputy && (
                        <span className="bg-zinc-800 text-zinc-300 border border-zinc-700 text-[10px] font-medium px-2 py-0.5 rounded-md flex items-center gap-1 font-mono">
                          <Shield size={10} /> Phó nhóm
                        </span>
                      )}
                      {isPending && (
                        <span className="bg-zinc-900 text-zinc-400 border border-zinc-800 text-[10px] font-medium px-2 py-0.5 rounded-md font-mono">
                          Chờ duyệt
                        </span>
                      )}
                      {group.categoryName && (
                        <span className="bg-zinc-800/60 text-zinc-400 border border-zinc-700/60 text-[10px] font-mono px-2 py-0.5 rounded-md">
                          {group.categoryName}
                        </span>
                      )}
                      {hasVoiceRoom && (
                        <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                          Voice
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-zinc-400 line-clamp-1 mt-1 font-sans">
                      {group.description || 'Không gian thảo luận và giao lưu dành cho các thành viên.'}
                    </p>

                    {Array.isArray(group.tags) && group.tags.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                        {group.tags.map((t, idx) => (
                          <span
                            key={idx}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveCategory(t);
                            }}
                            className="font-mono text-[10px] bg-zinc-800/80 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 px-2 py-0.5 rounded-md border border-zinc-700/60 transition-colors"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2 mt-1.5 text-xs text-zinc-500 font-mono tabular-nums">
                      <span className="flex items-center gap-1">
                        <Users size={12} className="text-zinc-500" />
                        <span>{group.membersCount || 1} thành viên</span>
                      </span>
                      {group.postsCount !== undefined && (
                        <>
                          <span>•</span>
                          <span>{group.postsCount || 0} bài thảo luận</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Bên phải: Nút hành động gọn h-9 px-3.5 */}
                  <div className="shrink-0 flex items-center">
                    {isMember || isOwner || isDeputy ? (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleOpenGroup(group); }}
                        className="h-9 px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 text-xs font-medium transition-all active:scale-95 flex items-center gap-1"
                      >
                        <span>Vào trạm</span>
                        <ChevronRight size={14} />
                      </button>
                    ) : isPending ? (
                      <button
                        type="button"
                        disabled
                        className="h-9 px-3.5 rounded-xl bg-zinc-900 text-zinc-500 border border-zinc-800 text-xs font-medium cursor-not-allowed opacity-80"
                      >
                        Chờ duyệt
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleJoinGroup(group.id, e)}
                        className="h-9 px-3.5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-medium shadow-sm transition-all active:scale-95 flex items-center gap-1"
                      >
                        <span>{group.requiresApproval ? "Gửi yêu cầu" : "Tham gia"}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <div className="space-y-6">
                {/* 1. TRẠM CỘNG ĐỒNG CỦA BẠN (ĐÃ THAM GIA) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                      <CheckCircle2 size={14} className="text-zinc-400" />
                      <span>Trạm cộng đồng của bạn (Đã tham gia)</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300 border border-zinc-700 font-mono tabular-nums">
                        {myJoinedGroups.length}
                      </span>
                    </div>
                  </div>

                  {myJoinedGroups.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-zinc-900/40 border border-dashed border-zinc-800 text-center text-zinc-500 text-xs">
                      Bạn chưa tham gia cộng đồng nào. Hãy khám phá và gia nhập bên dưới!
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                      {myJoinedGroups.map(group => renderGroupCard(group))}
                    </div>
                  )}
                </div>

                {/* 2. ĐỀ XUẤT ĐỒNG ĐIỆU */}
                {suggestedGroups.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                        <Sparkles size={14} className="text-zinc-400" />
                        <span>Đề xuất đồng điệu</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300 border border-zinc-700 font-mono tabular-nums">
                          {suggestedGroups.length}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                      {suggestedGroups.map(group => renderGroupCard(group))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL TẠO CỘNG ĐỒNG MỚI                                   */}
      {/* ========================================================= */}
      <AnimatePresence>
        {isCreateOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md" onClick={() => setIsCreateOpen(false)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="relative w-full max-w-lg max-h-[82dvh] rounded-2xl bg-[#13161E] border border-white/10 shadow-2xl flex flex-col overflow-hidden z-50"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/[0.06] shrink-0 bg-[#13161E]">
                <div className="flex items-center gap-2">
                  <Users size={18} className="text-zinc-300" />
                  <h3 className="text-zinc-100 font-bold text-sm tracking-tight">Tạo Không Gian Cộng Đồng Mới</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/[0.06] transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 custom-dark-scrollbar">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-zinc-300 text-xs font-semibold">Tên cộng đồng *</label>
                    <span className="text-[10px] text-zinc-500 font-mono">{createForm.name.length}/80</span>
                  </div>
                  <input
                    type="text"
                    placeholder="VD: Hội Yêu Thích Lo-Fi, Lập Trình Viên..."
                    value={createForm.name}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, name: e.target.value }))}
                    maxLength={80}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 text-xs focus:outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-600 placeholder-zinc-500 transition-colors"
                  />
                </div>

                {/* CHỦ ĐỀ CHÍNH (SEARCHABLE & CREATABLE TOPIC PICKER) */}
                <div className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-zinc-300 text-xs font-semibold">Chủ đề chính *</label>
                    {createForm.categoryName && (
                      <span className="text-[10px] font-mono text-zinc-400">
                        Đang chọn: <span className="text-white font-medium">{createForm.categoryName}</span>
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Tìm chủ đề có sẵn hoặc tự gõ chủ đề mới..."
                      value={topicInput}
                      onFocus={() => setIsTopicDropdownOpen(true)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTopicInput(val);
                        setIsTopicDropdownOpen(true);
                        setCreateForm(prev => ({
                          ...prev,
                          categoryName: val,
                          categoryCode: val.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                          categoryId: null
                        }));
                      }}
                      className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 text-xs focus:outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-600 placeholder-zinc-500 transition-colors"
                    />
                    {topicInput && (
                      <button
                        type="button"
                        onClick={() => {
                          setTopicInput('');
                          setCreateForm(prev => ({ ...prev, categoryName: '', categoryCode: '', categoryId: null }));
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  {/* Dropdown danh sách chủ đề + Tùy chọn tạo mới */}
                  {isTopicDropdownOpen && (
                    <div
                      className="absolute top-full left-0 right-0 mt-1 z-30 bg-zinc-900 border border-zinc-800 rounded-xl p-1.5 shadow-2xl space-y-1 max-h-52 overflow-y-auto custom-dark-scrollbar"
                      onMouseDown={(e) => e.preventDefault()}
                    >
                      {/* Nút Tạo chủ đề mới nếu topicInput có chữ và chưa trùng chính xác */}
                      {topicInput.trim() && !categories.some(c => c.name.toLowerCase() === topicInput.trim().toLowerCase()) && (
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = topicInput.trim();
                            setCreateForm(prev => ({
                              ...prev,
                              categoryName: trimmed,
                              categoryCode: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                              categoryId: null
                            }));
                            setTopicInput(trimmed);
                            setIsTopicDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs bg-zinc-850 hover:bg-zinc-800 text-white font-medium flex items-center gap-2 border border-dashed border-zinc-700 transition-colors"
                        >
                          <Plus size={13} className="text-zinc-300" />
                          <span>Tạo chủ đề mới: <span className="font-semibold text-white">"{topicInput.trim()}"</span></span>
                        </button>
                      )}

                      {/* Danh sách chủ đề từ hệ thống */}
                      {categories
                        .filter(c => !topicInput.trim() || c.name.toLowerCase().includes(topicInput.trim().toLowerCase()))
                        .map(c => {
                          const isSelected = createForm.categoryId === c.id || createForm.categoryName.toLowerCase() === c.name.toLowerCase();
                          return (
                            <button
                              key={c.id || c.slug}
                              type="button"
                              onClick={() => {
                                setCreateForm(prev => ({
                                  ...prev,
                                  categoryName: c.name,
                                  categoryCode: c.slug || c.name.toLowerCase(),
                                  categoryId: c.id
                                }));
                                setTopicInput(c.name);
                                setIsTopicDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${isSelected ? 'bg-zinc-800 text-white font-medium' : 'text-zinc-300 hover:bg-zinc-800/60'
                                }`}
                            >
                              <div className="flex items-center gap-2">
                                <span>{c.name}</span>
                                {c.communityCount !== undefined && (
                                  <span className="text-[10px] text-zinc-500 font-mono">({c.communityCount} nhóm)</span>
                                )}
                              </div>
                              {isSelected && <Check size={12} className="text-white" />}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* THẺ TỪ KHÓA NGÁCH (TAGS) - TỐI ĐA 5 THẺ */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-zinc-300 text-xs font-semibold">Thẻ từ khóa ngách (Tối đa 5 thẻ)</label>
                    <span className="text-[10px] text-zinc-500 font-mono tabular-nums">{createForm.tags.length}/5</span>
                  </div>

                  {/* Khung chứa các tag pill và input */}
                  <div className="min-h-[42px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center flex-wrap gap-1.5 focus-within:border-zinc-600 transition-colors">
                    {createForm.tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 font-mono text-[11px] bg-zinc-800 text-zinc-200 px-2 py-0.5 rounded-lg border border-zinc-700/80"
                      >
                        <span>#{tag}</span>
                        <button
                          type="button"
                          onClick={() => setCreateForm(prev => ({ ...prev, tags: prev.tags.filter((_, i) => i !== idx) }))}
                          className="text-zinc-400 hover:text-white transition-colors ml-0.5"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}

                    {createForm.tags.length < 5 && (
                      <input
                        type="text"
                        placeholder={createForm.tags.length === 0 ? "Nhập từ khóa (VD: lofi, guitar...) rồi gõ Enter" : "Thêm tag..."}
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            const cleanTag = tagInput.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
                            if (cleanTag && !createForm.tags.includes(cleanTag) && createForm.tags.length < 5) {
                              setCreateForm(prev => ({ ...prev, tags: [...prev.tags, cleanTag] }));
                              setTagInput('');
                            }
                          }
                        }}
                        className="flex-1 min-w-[120px] bg-transparent text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none"
                      />
                    )}
                  </div>

                  {/* Gợi ý nhanh các thẻ phổ biến */}
                  <div className="flex items-center gap-1.5 flex-wrap mt-2">
                    <span className="text-[10px] text-zinc-500 font-mono">Gợi ý:</span>
                    {POPULAR_SUGGESTED_TAGS.filter(t => !createForm.tags.includes(t)).slice(0, 6).map(sug => (
                      <button
                        key={sug}
                        type="button"
                        disabled={createForm.tags.length >= 5}
                        onClick={() => {
                          if (createForm.tags.length < 5 && !createForm.tags.includes(sug)) {
                            setCreateForm(prev => ({ ...prev, tags: [...prev.tags, sug] }));
                          }
                        }}
                        className="font-mono text-[10px] bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 px-2 py-0.5 rounded-md border border-zinc-800 transition-colors disabled:opacity-40"
                      >
                        +{sug}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-zinc-300 text-xs font-semibold">Mô tả ngắn</label>
                    <span className="text-[10px] text-zinc-500 font-mono">{createForm.description.length}/500</span>
                  </div>
                  <textarea
                    rows="2"
                    placeholder="Mô tả mục tiêu, định hướng và chủ đề của cộng đồng..."
                    value={createForm.description}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, description: e.target.value }))}
                    maxLength={500}
                    className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 text-xs focus:outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-600 placeholder-zinc-500 resize-none leading-relaxed transition-colors"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-zinc-300 text-xs font-semibold">Nội quy ban đầu</label>
                    <span className="text-[10px] text-zinc-500 font-mono">{createForm.rules.length}/1000</span>
                  </div>
                  <textarea
                    rows="2"
                    placeholder="Nguyên tắc tham gia và chia sẻ..."
                    value={createForm.rules}
                    onChange={(e) => setCreateForm(prev => ({ ...prev, rules: e.target.value }))}
                    maxLength={1000}
                    className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 text-xs focus:outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-600 placeholder-zinc-500 resize-none leading-relaxed transition-colors"
                  />
                </div>

                {/* CHỌN QUYỀN RIÊNG TƯ (2 CỘT TRỰC QUAN: CÔNG KHAI VS RIÊNG TƯ) */}
                <div>
                  <label className="block text-zinc-300 text-xs font-semibold mb-2">Quyền riêng tư & Tham gia</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Thẻ Công khai */}
                    <div
                      onClick={() => setCreateForm(prev => ({ ...prev, isPrivate: false, requiresApproval: false }))}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${!createForm.requiresApproval && !createForm.isPrivate
                        ? 'bg-zinc-950 border-zinc-600 text-white shadow-sm ring-1 ring-zinc-600'
                        : 'bg-zinc-950/70 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-300'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-200">
                          <Globe size={15} />
                        </div>
                        {!createForm.requiresApproval && !createForm.isPrivate && (
                          <div className="w-4 h-4 rounded-full bg-white text-zinc-950 flex items-center justify-center">
                            <Check size={10} strokeWidth={3} />
                          </div>
                        )}
                      </div>
                      <div>
                        <h4 className="text-xs font-semibold text-zinc-100">Công khai</h4>
                        <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                          Mọi người đều có thể tìm thấy, đọc bài và tham gia tự do.
                        </p>
                      </div>
                    </div>

                    {/* Thẻ Riêng tư & Duyệt */}
                    <div
                      onClick={() => setCreateForm(prev => ({ ...prev, isPrivate: true, requiresApproval: true }))}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${createForm.requiresApproval || createForm.isPrivate
                        ? 'bg-zinc-950 border-zinc-600 text-white shadow-sm ring-1 ring-zinc-600'
                        : 'bg-zinc-950/70 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-300'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-200">
                          <Lock size={15} />
                        </div>
                        {(createForm.requiresApproval || createForm.isPrivate) && (
                          <div className="w-4 h-4 rounded-full bg-white text-zinc-950 flex items-center justify-center">
                            <Check size={10} strokeWidth={3} />
                          </div>
                        )}
                      </div>
                      <div>
                        <h4 className="text-xs font-semibold text-zinc-100">Riêng tư & Duyệt</h4>
                        <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                          Cần Ban quản trị phê duyệt trước khi thành viên có thể đăng bài.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="shrink-0 p-4 border-t border-white/[0.06] bg-[#13161E] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(false)}
                    className="h-10 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium transition-all"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-10 px-5 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-xs shadow-sm transition-all active:scale-95 disabled:opacity-50"
                  >
                    {isSubmitting ? "Đang khởi tạo..." : "Xác nhận tạo"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================= */}
      {/* MODAL MỜI BẠN BÈ VÀO CỘNG ĐỒNG                            */}
      {/* ========================================================= */}
      {isInviteFriendsOpen && selectedGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in" onClick={() => setIsInviteFriendsOpen(false)}>
          <div
            className="relative w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-800/90 p-5 shadow-2xl flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800 mb-3">
              <div className="flex items-center gap-2">
                <UserPlus size={18} className="text-zinc-300" />
                <h3 className="text-zinc-100 font-bold text-sm">Mời bạn bè vào {selectedGroup.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsInviteFriendsOpen(false)}
                className="text-zinc-400 hover:text-white p-1"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-dark-scrollbar space-y-2 pr-1">
              {(!friends || friends.length === 0) ? (
                <div className="py-12 text-center text-zinc-500 text-xs">
                  Bạn chưa có bạn bè kết nối nào để mời.
                </div>
              ) : (
                friends.map(fr => {
                  const frId = fr.userId || fr.id;
                  const isInvited = selectedGroup.members?.some(m => m.userId === frId);

                  return (
                    <div key={frId} className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-xs text-white overflow-hidden flex-shrink-0">
                          {fr.avatar ? <img src={fr.avatar} alt="" className="w-full h-full object-cover" /> : (fr.nickname || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-zinc-200 block truncate">{fr.nickname || fr.account}</span>
                          <span className="text-[10px] text-zinc-500 font-mono block truncate">@{fr.account}</span>
                        </div>
                      </div>

                      {isInvited ? (
                        <span className="text-[11px] text-zinc-500 font-mono">Đã tham gia</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleInviteFriend(frId)}
                          disabled={invitingFriendId === frId}
                          className="h-8 px-3 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 font-medium text-xs transition-all active:scale-95 disabled:opacity-50"
                        >
                          {invitingFriendId === frId ? "Đang gửi..." : "Gửi lời mời"}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL TỪ CHỐI BÀI VIẾT KÈM LÝ DO                          */}
      {/* ========================================================= */}
      {rejectModalPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in" onClick={() => setRejectModalPost(null)}>
          <div
            className="relative w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-800/90 p-5 shadow-2xl flex flex-col space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2 text-rose-400">
                <AlertTriangle size={18} />
                <h3 className="text-zinc-100 font-bold text-sm">Từ chối xuất bản bài viết</h3>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalPost(null)}
                className="text-zinc-400 hover:text-white p-1"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed font-sans">
              Vui lòng chọn lý do từ chối để thông báo phản hồi rõ ràng tới tác giả bài viết:
            </p>

            <div className="space-y-2">
              {systemRejectReasons.map(r => (
                <label
                  key={r.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all ${selectedRejectReason === r.id
                    ? 'bg-zinc-800/80 border-zinc-600 text-white'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                >
                  <span className="text-xs">{r.label}</span>
                  <input
                    type="radio"
                    name="rejectReason"
                    value={r.id}
                    checked={selectedRejectReason === r.id}
                    onChange={() => setSelectedRejectReason(r.id)}
                    className="text-white focus:ring-0"
                  />
                </label>
              ))}

              <label
                className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all ${selectedRejectReason === 'CUSTOM'
                  ? 'bg-zinc-800/80 border-zinc-600 text-white'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                  }`}
              >
                <span className="text-xs">Lý do khác (Nhập thủ công)</span>
                <input
                  type="radio"
                  name="rejectReason"
                  value="CUSTOM"
                  checked={selectedRejectReason === 'CUSTOM'}
                  onChange={() => setSelectedRejectReason('CUSTOM')}
                  className="text-white focus:ring-0"
                />
              </label>

              {selectedRejectReason === 'CUSTOM' && (
                <textarea
                  rows="2"
                  value={customRejectReason}
                  onChange={(e) => setCustomRejectReason(e.target.value)}
                  placeholder="Nhập lý do chi tiết..."
                  className="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-600 resize-none"
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setRejectModalPost(null)}
                className="h-9 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium transition-all"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmRejectPost}
                disabled={isRejecting}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition-all active:scale-95 disabled:opacity-50 shadow-sm"
              >
                {isRejecting ? "Đang xử lý..." : "Xác nhận từ chối"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL BÁO CÁO CỘNG ĐỒNG VI PHẠM                           */}
      {/* ========================================================= */}
      {isReportModalOpen && selectedGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in" onClick={() => setIsReportModalOpen(false)}>
          <div
            className="relative w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-800/90 p-5 shadow-2xl flex flex-col space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2 text-rose-400">
                <Flag size={18} />
                <h3 className="text-zinc-100 font-bold text-sm">Báo cáo cộng đồng vi phạm</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="text-zinc-400 hover:text-white p-1"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed font-sans">
              Báo cáo của bạn sẽ được gửi ẩn danh trực tiếp đến Super Admin hệ thống để điều tra và xử lý vi phạm.
            </p>

            <div className="space-y-2">
              <label className="text-[11px] font-mono text-zinc-400 block mb-1">Lý do vi phạm</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-700"
              >
                <option value="SPAM">Phát tán Spam / Lừa đảo / Quảng cáo rác</option>
                <option value="HARASSMENT">Quấy rối / Công kích cá nhân / Thù địch</option>
                <option value="INAPPROPRIATE">Nội dung phản cảm / Độc hại</option>
                <option value="COPYRIGHT">Vi phạm bản quyền sở hữu trí tuệ</option>
                <option value="OTHER">Lý do khác</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-mono text-zinc-400 block mb-1">Mô tả thêm (Tùy chọn)</label>
              <textarea
                rows="3"
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                placeholder="Cung cấp thêm chi tiết hoặc bằng chứng vi phạm..."
                className="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-700 resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="h-9 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium transition-all"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSendCommunityReport}
                disabled={isSubmittingReport}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition-all active:scale-95 disabled:opacity-50 shadow-sm"
              >
                {isSubmittingReport ? "Đang gửi..." : "Gửi báo cáo"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CommunitySection;
