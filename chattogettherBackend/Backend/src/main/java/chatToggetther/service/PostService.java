package chatToggetther.service;

import chatToggetther.Customize.AppException;
import chatToggetther.Customize.ResponseData;
import chatToggetther.Customize.SecurityUtils;
import chatToggetther.DTO.CommentDTO;
import chatToggetther.DTO.PostDTO;
import chatToggetther.DTO.ReactionCountDTO;
import chatToggetther.DTO.ReactionSummaryDTO;
import chatToggetther.DataRequest.CreateCommentRequest;
import chatToggetther.DataRequest.CreatePostRequest;
import chatToggetther.ENUMS.ErrorCode;
import chatToggetther.modelEntity.CommentEntity;
import chatToggetther.modelEntity.CommunityGroupEntity;
import chatToggetther.modelEntity.CommunityMemberEntity;
import chatToggetther.modelEntity.FriendshipEntity;
import chatToggetther.modelEntity.CommentLikeEntity;
import chatToggetther.modelEntity.PostEntity;
import chatToggetther.modelEntity.PostLikeEntity;
import chatToggetther.modelEntity.PostReportEntity;
import chatToggetther.modelEntity.PostRepostEntity;
import chatToggetther.modelEntity.SearchTermEntity;
import chatToggetther.modelEntity.UserEntity;
import chatToggetther.repository.CommentLikeRepository;
import chatToggetther.repository.CommentRepository;
import chatToggetther.repository.CommunityGroupRepository;
import chatToggetther.repository.CommunityMemberRepository;
import chatToggetther.repository.FriendshipRepository;
import chatToggetther.repository.PostLikeRepository;
import chatToggetther.repository.PostReportRepository;
import chatToggetther.repository.PostRepostRepository;
import chatToggetther.repository.PostRepository;
import chatToggetther.repository.SearchTermRepository;
import chatToggetther.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
public class PostService {
    private final PostRepository postRepository;
    private final PostLikeRepository postLikeRepository;
    private final CommentRepository commentRepository;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final CommunityGroupRepository groupRepository;
    private final CommunityMemberRepository memberRepository;
    private final FriendshipRepository friendshipRepository;
    private final PostReportRepository postReportRepository;
    private final CommentLikeRepository commentLikeRepository;
    private final PostRepostRepository postRepostRepository;
    private final SearchTermRepository searchTermRepository;
    private final ReactionService reactionService;
    private final NotificationService notificationService;

    // Cache danh sách tìm kiếm thịnh hành trong RAM để truy xuất siêu tốc <1ms
    private final List<java.util.Map<String, Object>> hotSearchesCache = new java.util.concurrent.CopyOnWriteArrayList<>();
    private volatile long lastHotSearchesCacheTime = 0;
    private static final long HOT_SEARCHES_CACHE_TTL = 60_000; // 1 phút

    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("HH:mm dd/MM");

    public PostService(
            PostRepository postRepository,
            PostLikeRepository postLikeRepository,
            CommentRepository commentRepository,
            UserRepository userRepository,
            SimpMessagingTemplate messagingTemplate,
            CommunityGroupRepository groupRepository,
            CommunityMemberRepository memberRepository,
            FriendshipRepository friendshipRepository,
            PostReportRepository postReportRepository,
            CommentLikeRepository commentLikeRepository,
            PostRepostRepository postRepostRepository,
            SearchTermRepository searchTermRepository,
            ReactionService reactionService,
            NotificationService notificationService
    ) {
        this.postRepository = postRepository;
        this.postLikeRepository = postLikeRepository;
        this.commentRepository = commentRepository;
        this.userRepository = userRepository;
        this.messagingTemplate = messagingTemplate;
        this.groupRepository = groupRepository;
        this.memberRepository = memberRepository;
        this.friendshipRepository = friendshipRepository;
        this.postReportRepository = postReportRepository;
        this.commentLikeRepository = commentLikeRepository;
        this.postRepostRepository = postRepostRepository;
        this.searchTermRepository = searchTermRepository;
        this.reactionService = reactionService;
        this.notificationService = notificationService;
    }

    private PostDTO mapToPostDTO(PostEntity post, UserEntity currentUser) {
        PostDTO dto = new PostDTO();
        dto.setId(post.getId());
        dto.setContent(post.getContent());
        dto.setImageUrl(post.getImageUrl());
        dto.setVibe(post.getVibe());
        dto.setCreatedAt(post.getCreatedAt());
        dto.setFormattedTime(post.getCreatedAt() != null ? post.getCreatedAt().format(TIME_FORMATTER) : "");

        UserEntity author = post.getUser();
        if (author != null) {
            dto.setAuthorId(author.getId());
            dto.setAuthorNickname(author.getNickname() != null && !author.getNickname().isEmpty() ? author.getNickname() : author.getAccount());
            dto.setAuthorAccount(author.getAccount());
            dto.setAuthorAvatar(author.getAvatar());
            dto.setAuthorLocation(author.getLocation());
            dto.setAuthorRoles(author.getRoles());

            // Đặc quyền / Danh hiệu
            boolean isAdmin = author.getRoles() != null && (author.getRoles().contains("ROLE_AMDIN") || author.getRoles().contains("ROLE_ADMIN"));
            dto.setAuthorIsVerified(isAdmin);
            dto.setAuthorVipTier(isAdmin ? "ADMIN" : "MEMBER");
            dto.setAuthorBadge(isAdmin ? "ADMIN" : null);
        }

        int likesCount = this.postLikeRepository.countByPost(post);
        int commentsCount = this.commentRepository.countByPost(post);
        long repostsCount = this.postRepostRepository.countByPost(post);
        long hits = post.getSearchHits() != null ? post.getSearchHits() : 0L;

        ReactionSummaryDTO reactionSummary = this.reactionService.getReactionSummary(post.getId(), currentUser, post);
        dto.setReactionStats(reactionSummary);
        dto.setTopReactions(reactionSummary.getTopReactions());
        dto.setLikesCount((int) reactionSummary.getTotalCount());
        dto.setCommentsCount(commentsCount);
        dto.setRepostsCount((int) repostsCount);
        dto.setSearchHits(hits);

        dto.setGroupId(post.getGroupId());
        dto.setGroupName(post.getGroupName());
        dto.setStatus(post.getStatus() != null ? post.getStatus() : "APPROVED");
        dto.setRejectionReason(post.getRejectionReason());
        dto.setIsDeleted(Boolean.TRUE.equals(post.getIsDeleted()));
        dto.setDeletedAt(post.getDeletedAt());
        dto.setDeletedReason(post.getDeletedReason());

        if (post.getGroupId() != null) {
            CommunityGroupEntity grp = this.groupRepository.findById(post.getGroupId()).orElse(null);
            if (grp != null) {
                dto.setIsGroupPublic(!Boolean.TRUE.equals(grp.getIsPrivate()));
                dto.setAllowExternalShare(Boolean.TRUE.equals(grp.getIsPublicToFeed()) && !Boolean.TRUE.equals(grp.getIsPrivate()));
                dto.setAllowPublicFeed(Boolean.TRUE.equals(grp.getIsPublicToFeed()));
            } else {
                dto.setIsGroupPublic(true);
                dto.setAllowExternalShare(true);
                dto.setAllowPublicFeed(true);
            }
        } else {
            dto.setIsGroupPublic(true);
            dto.setAllowExternalShare(true);
            dto.setAllowPublicFeed(true);
        }

        // Thuật toán AI Tính điểm Thịnh hành (Search Frequency Dominance Algorithm):
        // Ưu tiên cao nhất các bài viết được cộng đồng tìm kiếm nhiều nhất (Search Hits * 10),
        // kết hợp tần suất tương tác bình luận (Comments * 3) và cảm xúc (Likes * 1),
        // phân rã thời gian tự nhiên theo giờ để luôn làm mới xu hướng tìm kiếm nóng.
        long hoursOld = post.getCreatedAt() != null ? Math.max(0, java.time.Duration.between(post.getCreatedAt(), LocalDateTime.now()).toHours()) : 0;
        double trendingScore = ((hits * 10.0) + (commentsCount * 3.0) + (likesCount * 1.0)) / Math.pow(hoursOld + 2.0, 1.2);
        dto.setTrendingScore(trendingScore);

        if (currentUser != null) {
            Optional<PostLikeEntity> userLike = this.postLikeRepository.findByPostAndUser(post, currentUser);
            if (userLike.isPresent()) {
                dto.setIsLikedByMe(true);
                dto.setMyReaction(userLike.get().getReactionType() != null ? userLike.get().getReactionType() : "HEART");
            } else {
                dto.setIsLikedByMe(false);
                dto.setMyReaction(null);
            }
            dto.setIsRepostedByMe(this.postRepostRepository.existsByPostAndUser(post, currentUser));
        } else {
            dto.setIsLikedByMe(false);
            dto.setMyReaction(null);
            dto.setIsRepostedByMe(false);
        }

        return dto;
    }

    private CommentDTO mapToCommentDTO(CommentEntity comment) {
        return mapToCommentDTO(comment, null);
    }

    private CommentDTO mapToCommentDTO(CommentEntity comment, UserEntity currentUser) {
        CommentDTO dto = new CommentDTO();
        dto.setId(comment.getId());
        dto.setContent(comment.getContent());
        dto.setCreatedAt(comment.getCreatedAt());
        dto.setFormattedTime(comment.getCreatedAt() != null ? comment.getCreatedAt().format(TIME_FORMATTER) : "");

        dto.setParentId(comment.getParentId());
        dto.setReplyToUser(comment.getReplyToUser());

        UserEntity author = comment.getUser();
        if (author != null) {
            dto.setAuthorId(author.getId());
            dto.setAuthorNickname(author.getNickname() != null && !author.getNickname().isEmpty() ? author.getNickname() : author.getAccount());
            dto.setAuthorAccount(author.getAccount());
            dto.setAuthorAvatar(author.getAvatar());
        }

        long count = this.commentLikeRepository.countByComment(comment);
        dto.setLikesCount(count);
        if (currentUser != null) {
            dto.setIsLiked(this.commentLikeRepository.existsByCommentAndUser(comment, currentUser));
        } else {
            dto.setIsLiked(false);
        }

        return dto;
    }

    @Transactional(readOnly = true)
    public ResponseData<List<PostDTO>> getAllPosts(JwtAuthenticationToken token) {
        return getAllPosts(token, 0, 25);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<PostDTO>> getAllPosts(JwtAuthenticationToken token, Integer page, Integer size) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);

        int pageNum = (page != null && page >= 0) ? page : 0;
        int pageSize = (size != null && size > 0 && size <= 50) ? size : 25;

        List<PostEntity> posts = this.postRepository.findAllPostsWithDetails(org.springframework.data.domain.PageRequest.of(pageNum, pageSize));
        if (posts.isEmpty()) {
            return new ResponseData<>(200, "Danh sách bài viết trống", List.of());
        }

        List<Long> postIds = posts.stream().map(PostEntity::getId).toList();

        // Nạp thông tin các Nhóm cộng đồng (nếu có bài viết trong group)
        Set<Long> groupIds = posts.stream().map(PostEntity::getGroupId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, CommunityGroupEntity> groupMap = new HashMap<>();
        if (!groupIds.isEmpty()) {
            this.groupRepository.findAllById(groupIds).forEach(g -> groupMap.put(g.getId(), g));
        }

        // Kiểm tra xem currentUser đã tham gia những group nào
        Set<Long> userMemberGroupIds = new HashSet<>();
        if (currentUser != null) {
            List<CommunityMemberEntity> memberships = this.memberRepository.findByUserAndStatus(currentUser, "ACTIVE");
            for (CommunityMemberEntity m : memberships) {
                if (m.getGroup() != null) {
                    userMemberGroupIds.add(m.getGroup().getId());
                }
            }
        }

        // Lấy danh sách ID bạn bè của currentUser (để tính Social Graph Discovery)
        Set<Long> friendUserIds = new HashSet<>();
        if (currentUser != null) {
            List<FriendshipEntity> friends = this.friendshipRepository.findAllAcceptedFriends(currentUser);
            for (FriendshipEntity f : friends) {
                if (f.getUser().getId().equals(currentUser.getId())) {
                    friendUserIds.add(f.getFriend().getId());
                } else {
                    friendUserIds.add(f.getUser().getId());
                }
            }
        }

        // 1. Tối ưu: Batch count lượt thích gom nhóm trong 1 truy vấn duy nhất (Không chạy vòng lặp)
        Map<Long, Integer> likeCountMap = new HashMap<>();
        List<Object[]> likeCounts = this.postLikeRepository.countLikesByPostIds(postIds);
        for (Object[] row : likeCounts) {
            Long pId = (Long) row[0];
            Long count = (Long) row[1];
            likeCountMap.put(pId, count != null ? count.intValue() : 0);
        }

        // 2. Tối ưu: Batch count bình luận gom nhóm trong 1 truy vấn duy nhất
        Map<Long, Integer> commentCountMap = new HashMap<>();
        List<Object[]> commentCounts = this.commentRepository.countCommentsByPostIds(postIds);
        for (Object[] row : commentCounts) {
            Long pId = (Long) row[0];
            Long count = (Long) row[1];
            commentCountMap.put(pId, count != null ? count.intValue() : 0);
        }

        // 3. Tối ưu: Batch lấy cảm xúc của user hiện tại
        Map<Long, PostLikeEntity> userLikeMap = new HashMap<>();
        if (currentUser != null) {
            List<PostLikeEntity> userLikes = this.postLikeRepository.findByUserAndPostIds(currentUser, postIds);
            for (PostLikeEntity pl : userLikes) {
                userLikeMap.put(pl.getPost().getId(), pl);
            }
        }

        // 3.1. Tín hiệu xã hội thông minh (Smart Social Graph Signals): Tìm bạn bè đã tương tác (Comment/Like) trên danh sách bài viết
        Map<Long, String> friendCommentSignalMap = new HashMap<>();
        Map<Long, String> friendLikeSignalMap = new HashMap<>();
        if (currentUser != null && !friendUserIds.isEmpty()) {
            try {
                List<Object[]> friendComments = this.commentRepository.findFriendCommentsOnPosts(postIds, friendUserIds);
                for (Object[] row : friendComments) {
                    Long pId = (Long) row[0];
                    String acc = (String) row[2];
                    String nick = (String) row[3];
                    String display = (nick != null && !nick.isBlank()) ? nick : ("@" + acc);
                    friendCommentSignalMap.putIfAbsent(pId, display);
                }

                List<Object[]> friendLikes = this.postLikeRepository.findFriendLikesOnPosts(postIds, friendUserIds);
                for (Object[] row : friendLikes) {
                    Long pId = (Long) row[0];
                    String acc = (String) row[2];
                    String nick = (String) row[3];
                    String display = (nick != null && !nick.isBlank()) ? nick : ("@" + acc);
                    friendLikeSignalMap.putIfAbsent(pId, display);
                }
            } catch (Exception ex) {
                log.warn("Không thể tải friend signals: {}", ex.getMessage());
            }
        }

        // 3.2. Tính toán tốc độ tương tác trong 60 phút gần nhất (Viral Velocity Engine)
        LocalDateTime oneHourAgo = LocalDateTime.now().minusMinutes(60);
        Map<Long, Integer> recentVelocityMap = new HashMap<>();
        try {
            List<Object[]> recentLikes = this.postLikeRepository.countRecentLikesByPostIds(postIds, oneHourAgo);
            for (Object[] r : recentLikes) {
                Long pId = (Long) r[0];
                Long cnt = (Long) r[1];
                recentVelocityMap.merge(pId, cnt != null ? cnt.intValue() : 0, Integer::sum);
            }
            List<Object[]> recentCmts = this.commentRepository.countRecentCommentsByPostIds(postIds, oneHourAgo);
            for (Object[] r : recentCmts) {
                Long pId = (Long) r[0];
                Long cnt = (Long) r[1];
                recentVelocityMap.merge(pId, cnt != null ? cnt.intValue() : 0, Integer::sum);
            }
        } catch (Exception ex) {
            log.warn("Không thể tính recent velocity: {}", ex.getMessage());
        }

        // 3.3. Nạp danh mục top cảm xúc của từng bài viết (Top Reactions Map)
        Map<Long, List<ReactionCountDTO>> postTopReactionsMap = new HashMap<>();
        try {
            List<Object[]> reactionCounts = this.postLikeRepository.findReactionCountsByPostIds(postIds);
            Map<Long, List<ReactionCountDTO>> tempMap = new HashMap<>();
            for (Object[] row : reactionCounts) {
                Long pId = (Long) row[0];
                String rType = String.valueOf(row[1]).toUpperCase();
                long rCount = ((Number) row[2]).longValue();
                tempMap.computeIfAbsent(pId, k -> new ArrayList<>()).add(ReactionCountDTO.builder()
                        .type(rType)
                        .emoji(this.reactionService.getEmojiForType(rType))
                        .label(this.reactionService.getLabelForType(rType))
                        .count(rCount)
                        .build());
            }
            for (Map.Entry<Long, List<ReactionCountDTO>> entry : tempMap.entrySet()) {
                entry.getValue().sort((a, b) -> Long.compare(b.getCount(), a.getCount()));
                postTopReactionsMap.put(entry.getKey(), entry.getValue().stream().limit(5).collect(Collectors.toList()));
            }
        } catch (Exception ex) {
            log.warn("Lỗi load reaction counts: {}", ex.getMessage());
        }

        // 3.4. Hồ sơ sở thích cá nhân hóa (Personal Vibe & Author Affinity Engine)
        Map<String, Integer> userVibeAffinity = new HashMap<>();
        Map<Long, Integer> userAuthorAffinity = new HashMap<>();
        if (currentUser != null) {
            try {
                List<Object[]> interestSignals = this.postLikeRepository.findUserInterestSignals(currentUser);
                for (Object[] row : interestSignals) {
                    String likedVibe = row[0] != null ? String.valueOf(row[0]).trim() : null;
                    Long likedAuthorId = row[1] != null ? ((Number) row[1]).longValue() : null;
                    if (likedVibe != null && !likedVibe.isEmpty()) {
                        for (String vibeToken : likedVibe.split("[,\\s]+")) {
                            String clean = unaccent(vibeToken.replace("#", "").trim());
                            if (clean.length() >= 2) {
                                userVibeAffinity.merge(clean, 1, Integer::sum);
                            }
                        }
                    }
                    if (likedAuthorId != null && !likedAuthorId.equals(currentUser.getId())) {
                        userAuthorAffinity.merge(likedAuthorId, 1, Integer::sum);
                    }
                }
            } catch (Exception ex) {
                log.warn("Không thể tải hồ sơ sở thích cá nhân: {}", ex.getMessage());
            }
        }

        // 4. Ánh xạ trực tiếp trên bộ nhớ RAM siêu tốc & Thuật toán Đề xuất Sảnh Trực Tuyến Thông Minh (Smart Feed Ranking)
        // Tìm các nhóm mà user đang bị BANNED để tuyệt đối không đề xuất bài
        Set<Long> bannedGroupIds = new HashSet<>();
        if (currentUser != null) {
            List<CommunityMemberEntity> bannedList = this.memberRepository.findByUserAndStatus(currentUser, "BANNED");
            for (CommunityMemberEntity b : bannedList) {
                if (b.getGroup() != null) {
                    bannedGroupIds.add(b.getGroup().getId());
                }
            }
        }

        List<PostDTO> dtos = new ArrayList<>();
        for (PostEntity p : posts) {
            // Loại trừ bài từ nhóm user bị BANNED
            if (p.getGroupId() != null && bannedGroupIds.contains(p.getGroupId())) {
                continue;
            }

            CommunityGroupEntity grp = p.getGroupId() != null ? groupMap.get(p.getGroupId()) : null;
            boolean isMemberOfThisGroup = p.getGroupId() != null && userMemberGroupIds.contains(p.getGroupId());

            // 1. LỌC NGUỒN DỮ LIỆU HỢP LỆ:
            // - Bài viết công khai trên Sảnh chung (groupId == null)
            // - Bài viết thuộc Cộng đồng: phải là nhóm ACTIVE, allowFeedPromotion == true, và user đã tham gia nhóm (hoặc nhóm công khai)
            if (grp != null) {
                if ("SUSPENDED".equalsIgnoreCase(grp.getStatus())) {
                    continue; // Nhóm bị đình chỉ
                }
                if (Boolean.TRUE.equals(grp.getIsPrivate()) && !isMemberOfThisGroup) {
                    continue; // Nhóm riêng tư chỉ thành viên mới được xem
                }
                if (Boolean.FALSE.equals(grp.getIsPublicToFeed()) && !isMemberOfThisGroup) {
                    continue; // Nhóm không muốn đề xuất ra Feed chung nếu không phải thành viên
                }
            }

            PostDTO dto = new PostDTO();
            dto.setId(p.getId());
            dto.setContent(p.getContent());
            dto.setImageUrl(p.getImageUrl());
            dto.setVibe(p.getVibe());
            dto.setCreatedAt(p.getCreatedAt());
            dto.setFormattedTime(p.getCreatedAt() != null ? p.getCreatedAt().format(TIME_FORMATTER) : "");

            dto.setGroupId(p.getGroupId());
            dto.setGroupName(p.getGroupName() != null ? p.getGroupName() : (grp != null ? grp.getName() : null));
            dto.setStatus(p.getStatus() != null ? p.getStatus() : "APPROVED");
            dto.setRejectionReason(p.getRejectionReason());
            dto.setIsGroupPublic(grp != null ? !Boolean.TRUE.equals(grp.getIsPrivate()) : true);
            dto.setIsMemberOfGroup(isMemberOfThisGroup);

            UserEntity author = p.getUser();
            if (author != null) {
                dto.setAuthorId(author.getId());
                dto.setAuthorNickname(author.getNickname() != null && !author.getNickname().isEmpty() ? author.getNickname() : author.getAccount());
                dto.setAuthorAccount(author.getAccount());
                dto.setAuthorAvatar(author.getAvatar());
                dto.setAuthorLocation(author.getLocation());
                dto.setAuthorRoles(author.getRoles());

                boolean isAdmin = author.getRoles() != null && (author.getRoles().contains("ROLE_AMDIN") || author.getRoles().contains("ROLE_ADMIN"));
                dto.setAuthorIsVerified(isAdmin);
                dto.setAuthorVipTier(isAdmin ? "ADMIN" : "MEMBER");
                dto.setAuthorBadge(isAdmin ? "ADMIN" : null);
            }

            int likesCount = likeCountMap.getOrDefault(p.getId(), 0);
            int commentsCount = commentCountMap.getOrDefault(p.getId(), 0);
            long hits = p.getSearchHits() != null ? p.getSearchHits() : 0L;

            dto.setLikesCount(likesCount);
            dto.setCommentsCount(commentsCount);
            dto.setSearchHits(hits);

            // 2. CÔNG THỨC CHẤM ĐIỂM XẾP HẠNG & LAN TỎA VIRAL (Viral & Social Graph Ranking)
            // Score = (Likes * 1.5 + Comments * 3.0 + Shares * 4.5 + FriendBoost + VelocityBoost) / (AgeInHours + 2)^1.35
            int sharesCount = (int) Math.min(hits, 50);
            double engagementScore = (likesCount * 1.5) + (commentsCount * 3.0) + (sharesCount * 4.5);

            // FriendBoost (+12.0)
            double friendBoost = 0.0;
            String recoReason = null;
            String socialCtx = null;
            boolean isFriendInteracted = false;

            boolean isFriendAuthor = author != null && friendUserIds.contains(author.getId());
            boolean hasFriendInteraction = friendCommentSignalMap.containsKey(p.getId()) || friendLikeSignalMap.containsKey(p.getId());

            if (isFriendAuthor) {
                friendBoost = 12.0;
                recoReason = "Bài viết từ bạn bè @" + (dto.getAuthorAccount() != null ? dto.getAuthorAccount() : dto.getAuthorNickname());
                socialCtx = recoReason;
            } else if (hasFriendInteraction) {
                friendBoost = 12.0;
                isFriendInteracted = true;
                String friendName = friendCommentSignalMap.getOrDefault(p.getId(), friendLikeSignalMap.get(p.getId()));
                recoReason = "Bạn bè (" + friendName + ") đã tương tác";
                socialCtx = recoReason;
            }

            if (isMemberOfThisGroup && recoReason == null) {
                recoReason = "Từ cộng đồng " + (grp != null ? grp.getName() : "bạn đã tham gia");
            }

            // VelocityBoost (+8 đến +25 điểm khi tương tác tăng đột biến trong 60 phút gần nhất)
            int recentSpeed = recentVelocityMap.getOrDefault(p.getId(), 0);
            double velocityBoost = 0.0;
            if (recentSpeed >= 5) {
                velocityBoost = 25.0;
            } else if (recentSpeed >= 2) {
                velocityBoost = 15.0;
            } else if (recentSpeed >= 1) {
                velocityBoost = 8.0;
            }

            // PersonalInterestBoost: Ưu tiên bài viết khớp chủ đề/vibe hoặc tác giả người dùng hay tương tác
            double interestBoost = 0.0;
            if (p.getVibe() != null && !userVibeAffinity.isEmpty()) {
                for (String vibeToken : p.getVibe().split("[,\\s]+")) {
                    String clean = unaccent(vibeToken.replace("#", "").trim());
                    int affinityHits = userVibeAffinity.getOrDefault(clean, 0);
                    if (affinityHits > 0) {
                        interestBoost += Math.min(12.0, affinityHits * 3.0);
                        if (recoReason == null) {
                            recoReason = "Phù hợp với chủ đề #" + vibeToken.replace("#", "").trim() + " bạn quan tâm";
                        }
                    }
                }
            }
            if (author != null && userAuthorAffinity.containsKey(author.getId())) {
                interestBoost += Math.min(8.0, userAuthorAffinity.get(author.getId()) * 2.0);
            }

            // Quality & Richness Signal: Thưởng bài có ảnh/video/voice/nội dung sâu, giảm điểm bài spam 1-3 ký tự
            double qualitySignal = 0.0;
            String rawContent = p.getContent() != null ? p.getContent().trim() : "";
            boolean hasRichMedia = (p.getImageUrl() != null && !p.getImageUrl().isBlank())
                    || rawContent.contains("[VOICE:")
                    || rawContent.contains("[MEDIA:");
            if (hasRichMedia) {
                qualitySignal += 6.0;
            }
            if (rawContent.length() >= 35) {
                qualitySignal += 3.5;
            } else if (!hasRichMedia && rawContent.length() <= 4) {
                qualitySignal -= 4.5;
            }

            long minutesOld = p.getCreatedAt() != null
                    ? Math.max(0, java.time.Duration.between(p.getCreatedAt(), LocalDateTime.now()).toMinutes())
                    : 0;
            double fractionalHoursOld = minutesOld / 60.0;
            // TimeDecay mượt theo từng phút: (Hours + 1.5)^1.35
            double timeDecay = Math.pow(fractionalHoursOld + 1.5, 1.35);
            double finalScore = (engagementScore + friendBoost + velocityBoost + interestBoost + qualitySignal) / timeDecay;

            // Ultra-Freshness Boost: Bài mới đăng trong 30 phút đầu & 6 giờ đầu luôn được ưu tiên tiếp cận
            if (minutesOld <= 30) {
                finalScore += (30.0 - minutesOld) * 0.45;
            } else if (fractionalHoursOld < 6.0) {
                finalScore += (6.0 - fractionalHoursOld) * 1.4;
            }

            dto.setTrendingScore(finalScore);
            dto.setRecommendationReason(recoReason);
            dto.setSocialContext(socialCtx);
            dto.setIsFriendInteraction(isFriendInteracted);

            // Quyền chia sẻ & đề xuất ra sảnh ngoài
            boolean allowShare = (grp == null) || (Boolean.TRUE.equals(grp.getIsPublicToFeed()) && !Boolean.TRUE.equals(grp.getIsPrivate()));
            dto.setAllowExternalShare(allowShare);
            dto.setAllowPublicFeed(grp == null || Boolean.TRUE.equals(grp.getIsPublicToFeed()));

            PostLikeEntity myLike = userLikeMap.get(p.getId());
            if (myLike != null) {
                dto.setIsLikedByMe(true);
                dto.setMyReaction(myLike.getReactionType() != null ? myLike.getReactionType() : "HEART");
            } else {
                dto.setIsLikedByMe(false);
                dto.setMyReaction(null);
            }

            List<ReactionCountDTO> topReactions = postTopReactionsMap.getOrDefault(p.getId(), Collections.emptyList());
            dto.setTopReactions(topReactions);
            ReactionSummaryDTO summary = ReactionSummaryDTO.builder()
                    .totalCount(likesCount)
                    .topReactions(topReactions)
                    .userReaction(dto.getMyReaction())
                    .build();
            dto.setReactionStats(summary);
            dto.setLikesCount(likesCount);

            dtos.add(dto);
        }

        // Sắp xếp bài viết sơ bộ theo điểm FinalScore giảm dần
        dtos.sort((a, b) -> Double.compare(b.getTrendingScore(), a.getTrendingScore()));

        // 3. QUY TẮC CHỐNG NGẬP SẢNH (Diversity Cap):
        // Không xếp quá 2 bài liên tiếp từ cùng một Cộng đồng hoặc cùng một tác giả trên bảng tin
        List<PostDTO> diversified = new ArrayList<>();
        List<PostDTO> pool = new ArrayList<>(dtos);

        while (!pool.isEmpty()) {
            int selectedIdx = -1;
            int sz = diversified.size();
            Long last1Group = sz >= 1 ? diversified.get(sz - 1).getGroupId() : null;
            Long last2Group = sz >= 2 ? diversified.get(sz - 2).getGroupId() : null;
            Long last1Author = sz >= 1 ? diversified.get(sz - 1).getAuthorId() : null;
            Long last2Author = sz >= 2 ? diversified.get(sz - 2).getAuthorId() : null;

            for (int i = 0; i < pool.size(); i++) {
                PostDTO cand = pool.get(i);
                boolean wouldViolateGroup = cand.getGroupId() != null 
                        && last1Group != null 
                        && last2Group != null 
                        && cand.getGroupId().equals(last1Group) 
                        && cand.getGroupId().equals(last2Group);

                boolean wouldViolateAuthor = cand.getAuthorId() != null 
                        && last1Author != null 
                        && last2Author != null 
                        && cand.getAuthorId().equals(last1Author) 
                        && cand.getAuthorId().equals(last2Author);

                if (!wouldViolateGroup && !wouldViolateAuthor) {
                    selectedIdx = i;
                    break;
                }
            }

            if (selectedIdx == -1) {
                selectedIdx = 0; // Nếu tất cả ứng viên còn lại đều từ cùng group/author thì lấy phần tử tiếp theo
            }
            diversified.add(pool.remove(selectedIdx));
        }

        return new ResponseData<>(200, "Lấy danh sách bài viết thành công", diversified);
    }

    @Transactional
    public ResponseData<PostDTO> createPost(JwtAuthenticationToken token, CreatePostRequest request) {
        if (request.getContent() == null || request.getContent().trim().isEmpty()) {
            throw new AppException(400, "Nội dung bài viết không được để trống", 400);
        }

        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại!", 401);
        }

        PostEntity post = new PostEntity();
        post.setUser(currentUser);
        post.setContent(request.getContent().trim());
        if (request.getImageUrl() != null && !request.getImageUrl().trim().isEmpty()) {
            post.setImageUrl(request.getImageUrl().trim());
        }
        if (request.getVibe() != null && !request.getVibe().trim().isEmpty()) {
            post.setVibe(request.getVibe().trim());
        }

        // Kiểm tra nếu đăng vào một Cộng đồng (Community Group)
        if (request.getGroupId() != null) {
            CommunityGroupEntity grp = this.groupRepository.findById(request.getGroupId()).orElseThrow(() ->
                new AppException(404, "Cộng đồng không tồn tại", 404)
            );

            boolean isOwner = grp.getOwner() != null && grp.getOwner().getId().equals(currentUser.getId());
            boolean isAdmin = currentUser.getRoles() != null && (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN"));

            if ("PENDING".equalsIgnoreCase(grp.getStatus())) {
                if (!isAdmin && !isOwner) {
                    throw new AppException(403, "Cộng đồng đang chờ phê duyệt. Chưa thể đăng bài lúc này!", 403);
                }
            }

            // Kiểm tra tư cách thành viên
            Optional<CommunityMemberEntity> memberOpt = this.memberRepository.findByGroupAndUser(grp, currentUser);
            boolean isMember = memberOpt.isPresent() && "ACTIVE".equalsIgnoreCase(memberOpt.get().getStatus());
            if (!isOwner && !isMember && !isAdmin) {
                if (memberOpt.isPresent() && "PENDING".equalsIgnoreCase(memberOpt.get().getStatus())) {
                    throw new AppException(403, "Yêu cầu gia nhập cộng đồng của bạn đang chờ phê duyệt. Bạn chỉ có thể đăng bài sau khi được duyệt!", 403);
                }
                throw new AppException(403, "Bạn cần gia nhập cộng đồng này trước khi đăng bài thảo luận!", 403);
            }

            post.setGroupId(grp.getId());
            post.setGroupName(grp.getName());

            // Phê duyệt bài viết: Nếu nhóm bật chế độ duyệt bài trước khi đăng
            if (Boolean.TRUE.equals(grp.getRequiresPostApproval())) {
                String role = isOwner ? "OWNER" : memberOpt.map(CommunityMemberEntity::getRole).orElse("MEMBER");
                if ("OWNER".equals(role) || "DEPUTY".equals(role) || isAdmin) {
                    post.setStatus("APPROVED");
                } else {
                    post.setStatus("PENDING");
                }
            } else {
                post.setStatus("APPROVED");
            }
        } else {
            post.setStatus("APPROVED");
        }

        post.setCreatedAt(LocalDateTime.now());
        this.postRepository.save(post);

        PostDTO dto = mapToPostDTO(post, currentUser);

        // Thông báo realtime bài đăng mới qua WebSocket
        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "NEW_POST");
        } catch (Exception ignored) {}

        String msg = "PENDING".equals(post.getStatus())
                ? "Bài viết đã được gửi vào cộng đồng và đang chờ Ban quản trị phê duyệt."
                : "Đăng bài viết thành công";

        return new ResponseData<>(200, msg, dto);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<PostDTO>> getGroupPosts(JwtAuthenticationToken token, Long groupId, String status) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        CommunityGroupEntity group = this.groupRepository.findById(groupId).orElseThrow(() ->
            new AppException(404, "Cộng đồng không tồn tại", 404)
        );

        Optional<CommunityMemberEntity> memberOpt = (currentUser != null) 
            ? this.memberRepository.findByGroupAndUser(group, currentUser) 
            : Optional.empty();
        String role = memberOpt.map(CommunityMemberEntity::getRole).orElse(null);
        boolean isPrivileged = "OWNER".equals(role) || "DEPUTY".equals(role) 
            || (currentUser != null && currentUser.getRoles() != null && (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN")));

        List<PostEntity> posts;
        if ("PENDING".equalsIgnoreCase(status)) {
            if (!isPrivileged) {
                throw new AppException(403, "Chỉ Ban quản trị cộng đồng mới có quyền xem danh sách chờ duyệt!", 403);
            }
            posts = this.postRepository.findByGroupIdAndStatusOrderByCreatedAtDesc(groupId, "PENDING");
        } else if ("REJECTED".equalsIgnoreCase(status)) {
            if (!isPrivileged) {
                throw new AppException(403, "Chỉ Ban quản trị cộng đồng mới có quyền xem danh sách bị từ chối!", 403);
            }
            posts = this.postRepository.findByGroupIdAndStatusOrderByCreatedAtDesc(groupId, "REJECTED");
        } else {
            posts = this.postRepository.findByGroupIdAndStatusOrderByCreatedAtDesc(groupId, "APPROVED");
        }

        List<PostDTO> dtos = posts.stream().map(p -> {
            PostDTO dto = mapToPostDTO(p, currentUser);
            dto.setGroupId(group.getId());
            dto.setGroupName(group.getName());
            dto.setIsGroupPublic(!Boolean.TRUE.equals(group.getIsPrivate()));
            dto.setIsMemberOfGroup(memberOpt.isPresent() && "ACTIVE".equals(memberOpt.get().getStatus()));
            boolean allowShare = Boolean.TRUE.equals(group.getIsPublicToFeed()) && !Boolean.TRUE.equals(group.getIsPrivate());
            dto.setAllowExternalShare(allowShare);
            dto.setAllowPublicFeed(Boolean.TRUE.equals(group.getIsPublicToFeed()));
            return dto;
        }).collect(Collectors.toList());

        return new ResponseData<>(200, "Lấy danh sách bài viết cộng đồng thành công", dtos);
    }

    @Transactional
    public ResponseData<PostDTO> approvePost(JwtAuthenticationToken token, Long postId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(401, "Yêu cầu đăng nhập", 401);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        if (post.getGroupId() == null) {
            throw new AppException(400, "Bài viết này không thuộc cộng đồng", 400);
        }

        CommunityGroupEntity group = this.groupRepository.findById(post.getGroupId()).orElseThrow(() ->
            new AppException(404, "Cộng đồng không tồn tại", 404)
        );

        CommunityMemberEntity member = this.memberRepository.findByGroupAndUser(group, currentUser).orElseThrow(() ->
            new AppException(403, "Bạn không có quyền quản trị trong cộng đồng này!", 403)
        );

        boolean isPrivileged = "OWNER".equals(member.getRole()) || "DEPUTY".equals(member.getRole())
                || (currentUser.getRoles() != null && (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN")));
        if (!isPrivileged) {
            throw new AppException(403, "Chỉ Chủ nhóm hoặc Phó nhóm mới có quyền phê duyệt bài viết!", 403);
        }

        post.setStatus("APPROVED");
        post.setRejectionReason(null);
        this.postRepository.save(post);

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_APPROVED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Đã phê duyệt bài viết thành công!", mapToPostDTO(post, currentUser));
    }

    @Transactional
    public ResponseData<PostDTO> rejectPost(JwtAuthenticationToken token, Long postId, String reason) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(401, "Yêu cầu đăng nhập", 401);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        if (post.getGroupId() == null) {
            throw new AppException(400, "Bài viết này không thuộc cộng đồng", 400);
        }

        CommunityGroupEntity group = this.groupRepository.findById(post.getGroupId()).orElseThrow(() ->
            new AppException(404, "Cộng đồng không tồn tại", 404)
        );

        CommunityMemberEntity member = this.memberRepository.findByGroupAndUser(group, currentUser).orElseThrow(() ->
            new AppException(403, "Bạn không có quyền quản trị trong cộng đồng này!", 403)
        );

        boolean isPrivileged = "OWNER".equals(member.getRole()) || "DEPUTY".equals(member.getRole())
                || (currentUser.getRoles() != null && (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN")));
        if (!isPrivileged) {
            throw new AppException(403, "Chỉ Chủ nhóm hoặc Phó nhóm mới có quyền từ chối bài viết!", 403);
        }

        post.setStatus("REJECTED");
        post.setRejectionReason(reason != null && !reason.trim().isEmpty() ? reason.trim() : "Không phù hợp với định hướng cộng đồng");
        this.postRepository.save(post);

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_REJECTED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Đã từ chối bài viết!", mapToPostDTO(post, currentUser));
    }

    @Transactional
    public ResponseData<ReactionSummaryDTO> reactToPost(JwtAuthenticationToken token, Long postId, String reactionType) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        String desiredReaction = (reactionType != null && !reactionType.trim().isEmpty()) 
                ? reactionType.trim().toUpperCase() 
                : "HEART";

        boolean isExplicitUnlike = "UNLIKE".equalsIgnoreCase(desiredReaction);
        String finalUserReaction = null;
        List<PostLikeEntity> existingLikes = this.postLikeRepository.findAllByPostAndUser(post, currentUser);
        if (!existingLikes.isEmpty()) {
            PostLikeEntity like = existingLikes.get(0);
            if (existingLikes.size() > 1) {
                for (int i = 1; i < existingLikes.size(); i++) {
                    this.postLikeRepository.delete(existingLikes.get(i));
                }
            }
            String currentType = like.getReactionType() != null ? like.getReactionType() : "HEART";
            if (isExplicitUnlike || desiredReaction.equalsIgnoreCase(currentType)) {
                this.postLikeRepository.delete(like);
                finalUserReaction = null;
            } else {
                like.setReactionType(desiredReaction);
                like.setCreatedAt(LocalDateTime.now());
                this.postLikeRepository.save(like);
                finalUserReaction = desiredReaction;
            }
        } else if (!isExplicitUnlike) {
            PostLikeEntity like = new PostLikeEntity();
            like.setPost(post);
            like.setUser(currentUser);
            like.setReactionType(desiredReaction);
            like.setCreatedAt(LocalDateTime.now());
            this.postLikeRepository.save(like);
            finalUserReaction = desiredReaction;
        }

        this.postLikeRepository.flush();

        ReactionSummaryDTO summary = this.reactionService.getReactionSummary(postId, currentUser, post);
        summary.setUserReaction(finalUserReaction);

        try {
            long totalLikes = this.postLikeRepository.countByPost(post);
            java.util.Map<String, Object> wsMsg = new java.util.HashMap<>();
            wsMsg.put("type", "POST_REACTION_UPDATED");
            wsMsg.put("postId", postId);
            wsMsg.put("likesCount", totalLikes);
            wsMsg.put("summary", summary);
            this.messagingTemplate.convertAndSend("/topic/posts", wsMsg);
            this.messagingTemplate.convertAndSend("/topic/post/" + postId, wsMsg);

            // Chỉ gửi thông báo khi thả cảm xúc (finalUserReaction != null), không gửi khi tháo
            if (finalUserReaction != null && post.getUser() != null) {
                if (!post.getUser().getId().equals(currentUser.getId())) {
                    String senderDisplayName = currentUser.getNickname() != null && !currentUser.getNickname().isEmpty() ? currentUser.getNickname() : currentUser.getAccount();
                    String content = senderDisplayName + " đã bày tỏ cảm xúc với bài viết của bạn.";
                    notificationService.createAndSendNotification(
                            post.getUser().getId(),
                            currentUser.getId(),
                            currentUser.getAccount(),
                            senderDisplayName,
                            currentUser.getAvatar(),
                            "POST_REACT",
                            postId,
                            content,
                            "COMPLETED"
                    );
                } else {
                    log.info(">>> [POST_REACT] Chủ bài viết tự thả cảm xúc bài của mình (userId={}), không tạo thông báo tự thân.", currentUser.getId());
                }
            }
        } catch (Exception e) {
            log.error(">>> [POST_REACT] Lỗi xử lý gửi thông báo cảm xúc: {}", e.getMessage(), e);
        }

        return new ResponseData<>(200, "Thao tác thả cảm xúc thành công", summary);
    }

    @Transactional
    public ResponseData<PostDTO> toggleLikePost(JwtAuthenticationToken token, Long postId, String reactionType) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        String desiredReaction = (reactionType != null && !reactionType.trim().isEmpty()) 
                ? reactionType.trim().toUpperCase() 
                : "HEART";

        boolean isExplicitUnlike = "UNLIKE".equalsIgnoreCase(desiredReaction);
        boolean isLikedNow = false;
        List<PostLikeEntity> existingLikes = this.postLikeRepository.findAllByPostAndUser(post, currentUser);
        if (!existingLikes.isEmpty()) {
            PostLikeEntity like = existingLikes.get(0);
            if (existingLikes.size() > 1) {
                for (int i = 1; i < existingLikes.size(); i++) {
                    this.postLikeRepository.delete(existingLikes.get(i));
                }
            }
            String currentType = like.getReactionType() != null ? like.getReactionType() : "HEART";
            if (isExplicitUnlike || desiredReaction.equalsIgnoreCase(currentType)) {
                this.postLikeRepository.delete(like);
                isLikedNow = false; // Đã tháo tim
            } else {
                like.setReactionType(desiredReaction);
                like.setCreatedAt(LocalDateTime.now());
                this.postLikeRepository.save(like);
                isLikedNow = true;
            }
        } else if (!isExplicitUnlike) {
            PostLikeEntity like = new PostLikeEntity();
            like.setPost(post);
            like.setUser(currentUser);
            like.setReactionType(desiredReaction);
            like.setCreatedAt(LocalDateTime.now());
            this.postLikeRepository.save(like);
            isLikedNow = true;
        }

        this.postLikeRepository.flush();

        PostDTO dto = mapToPostDTO(post, currentUser);

        try {
            long totalLikes = this.postLikeRepository.countByPost(post);
            java.util.Map<String, Object> wsMsg = new java.util.HashMap<>();
            wsMsg.put("type", "POST_REACTION_UPDATED");
            wsMsg.put("postId", postId);
            wsMsg.put("likesCount", dto.getLikesCount() != null ? dto.getLikesCount() : totalLikes);
            wsMsg.put("reactionStats", dto.getReactionStats());
            this.messagingTemplate.convertAndSend("/topic/posts", wsMsg);
            this.messagingTemplate.convertAndSend("/topic/post/" + postId, wsMsg);

            // Chỉ gửi thông báo khi thả tim mới (isLikedNow == true), TUYỆT ĐỐI không gửi khi tháo tim
            if (isLikedNow && post.getUser() != null) {
                if (!post.getUser().getId().equals(currentUser.getId())) {
                    String senderDisplayName = currentUser.getNickname() != null && !currentUser.getNickname().isEmpty() ? currentUser.getNickname() : currentUser.getAccount();
                    String content = senderDisplayName + " đã bày tỏ cảm xúc với bài viết của bạn.";
                    notificationService.createAndSendNotification(
                            post.getUser().getId(),
                            currentUser.getId(),
                            currentUser.getAccount(),
                            senderDisplayName,
                            currentUser.getAvatar(),
                            "POST_REACT",
                            postId,
                            content,
                            "COMPLETED"
                    );
                } else {
                    log.info(">>> [POST_LIKE] Chủ bài viết tự thích bài của mình (userId={}), không tạo thông báo tự thân.", currentUser.getId());
                }
            }
        } catch (Exception e) {
            log.error(">>> [POST_LIKE] Lỗi xử lý gửi thông báo thích bài viết: {}", e.getMessage(), e);
        }

        return new ResponseData<>(200, "Thao tác thả cảm xúc thành công", dto);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<CommentDTO>> getPostComments(Long postId) {
        return getPostComments(null, postId);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<CommentDTO>> getPostComments(JwtAuthenticationToken token, Long postId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        List<CommentEntity> comments = this.commentRepository.findCommentsByPost(post);
        List<CommentDTO> dtos = comments.stream().map(c -> this.mapToCommentDTO(c, currentUser)).collect(Collectors.toList());
        return new ResponseData<>(200, "Lấy danh sách bình luận thành công", dtos);
    }

    @Transactional
    public ResponseData<CommentDTO> addComment(JwtAuthenticationToken token, Long postId, CreateCommentRequest request) {
        if (request.getContent() == null || request.getContent().trim().isEmpty()) {
            throw new AppException(400, "Nội dung bình luận không được để trống", 400);
        }

        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        // Chống spam bình luận liên tục (Anti-spam / Debounce 2 giây)
        LocalDateTime twoSecsAgo = LocalDateTime.now().minusSeconds(2);
        List<CommentEntity> recentCmts = this.commentRepository.findRecentUserComments(post, currentUser, request.getContent().trim(), twoSecsAgo);
        if (!recentCmts.isEmpty()) {
            return new ResponseData<>(200, "Bình luận thành công", this.mapToCommentDTO(recentCmts.get(0), currentUser));
        }

        CommentEntity comment = new CommentEntity();
        comment.setPost(post);
        comment.setUser(currentUser);
        comment.setContent(request.getContent().trim());
        comment.setParentId(request.getParentId());
        comment.setReplyToUser(request.getReplyToUser() != null && !request.getReplyToUser().trim().isEmpty() ? request.getReplyToUser().trim() : null);
        comment.setCreatedAt(LocalDateTime.now());
        CommentEntity savedComment = this.commentRepository.save(comment);
        CommentDTO commentDTO = this.mapToCommentDTO(savedComment, currentUser);

        try {
            long totalComments = this.commentRepository.countByPost(post);
            java.util.Map<String, Object> wsMsg = new java.util.HashMap<>();
            wsMsg.put("type", "POST_COMMENT_ADDED");
            wsMsg.put("postId", postId);
            wsMsg.put("commentsCount", totalComments);
            wsMsg.put("comment", commentDTO);
            this.messagingTemplate.convertAndSend("/topic/posts", wsMsg);
            this.messagingTemplate.convertAndSend("/topic/post/" + postId + "/comments", wsMsg);

            String senderDisplayName = currentUser.getNickname() != null && !currentUser.getNickname().isEmpty() ? currentUser.getNickname() : currentUser.getAccount();

            // Nếu trả lời bình luận của ai đó -> Gửi thông báo đến tác giả bình luận cha
            if (request.getParentId() != null) {
                this.commentRepository.findById(request.getParentId()).ifPresent(parentCmt -> {
                    if (parentCmt.getUser() != null && !parentCmt.getUser().getId().equals(currentUser.getId())) {
                        String content = senderDisplayName + " đã trả lời bình luận của bạn.";
                        notificationService.createAndSendNotification(
                                parentCmt.getUser().getId(),
                                currentUser.getId(),
                                currentUser.getAccount(),
                                senderDisplayName,
                                currentUser.getAvatar(),
                                "COMMENT_REPLY",
                                postId,
                                content,
                                "COMPLETED"
                        );
                    }
                });
            }

            // Gửi thông báo cho tác giả bài viết nếu người bình luận khác tác giả bài
            if (post.getUser() != null) {
                if (!post.getUser().getId().equals(currentUser.getId())) {
                    String content = senderDisplayName + " đã bình luận về bài viết của bạn.";
                    notificationService.createAndSendNotification(
                            post.getUser().getId(),
                            currentUser.getId(),
                            currentUser.getAccount(),
                            senderDisplayName,
                            currentUser.getAvatar(),
                            "POST_COMMENT",
                            postId,
                            content,
                            "COMPLETED"
                    );
                } else {
                    log.info(">>> [POST_COMMENT] Chủ bài viết tự bình luận bài của mình (userId={}), không tạo thông báo tự thân.", currentUser.getId());
                }
            }
        } catch (Exception e) {
            log.error(">>> [POST_COMMENT] Lỗi xử lý gửi thông báo bình luận: {}", e.getMessage(), e);
        }

        return new ResponseData<>(200, "Bình luận thành công", mapToCommentDTO(comment));
    }

    private static class ScoredPost {
        final PostEntity post;
        final double score;
        final boolean isRecommendation;
        final String recommendReason;

        ScoredPost(PostEntity post, double score, boolean isRecommendation, String recommendReason) {
            this.post = post;
            this.score = score;
            this.isRecommendation = isRecommendation;
            this.recommendReason = recommendReason;
        }
    }

    private String unaccent(String s) {
        if (s == null) return "";
        String temp = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD);
        java.util.regex.Pattern pattern = java.util.regex.Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
        return pattern.matcher(temp).replaceAll("").replace('đ', 'd').replace('Đ', 'D').toLowerCase();
    }

    private int levenshtein(String a, String b) {
        if (a == null || b == null) return Integer.MAX_VALUE;
        int n = a.length(), m = b.length();
        if (Math.abs(n - m) > 2) return 3;
        int[] prev = new int[m + 1];
        int[] curr = new int[m + 1];
        for (int j = 0; j <= m; j++) prev[j] = j;
        for (int i = 1; i <= n; i++) {
            curr[0] = i;
            for (int j = 1; j <= m; j++) {
                int cost = (a.charAt(i - 1) == b.charAt(j - 1)) ? 0 : 1;
                curr[j] = Math.min(Math.min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }
            int[] tmp = prev; prev = curr; curr = tmp;
        }
        return prev[m];
    }

    @Transactional
    public ResponseData<List<PostDTO>> searchPosts(JwtAuthenticationToken token, String keyword) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);

        String kw = keyword != null ? keyword.trim() : "";
        if (kw.isEmpty()) {
            return new ResponseData<>(200, "Vui lòng nhập từ khóa tìm kiếm", Collections.emptyList());
        }

        // Tự động học & ghi nhận từ khóa tìm kiếm
        trackSearch(kw);

        // Lấy danh sách bài viết hợp lệ để tính điểm phân tích ngữ nghĩa (Elastic-like relevance ranking)
        List<PostEntity> allPosts = this.postRepository.findAllPostsWithDetails();
        String kwLower = kw.toLowerCase();
        String cleanKw = kwLower.replaceAll("^@+", "").trim();
        String kwUnaccent = unaccent(cleanKw);
        boolean isUsernameQuery = kwLower.startsWith("@");
        String[] tokens = kwLower.split("\\s+");

        // 0. Tìm tất cả người dùng khớp với từ khóa (tên hiển thị / @username / không dấu)
        // Giúp tìm tên người nào -> ra bài CỦA người đó + bài NGƯỜI KHÁC nhắc đến người đó!
        Set<Long> matchedUserIds = new HashSet<>();
        Map<Long, String> matchedUserNames = new HashMap<>();
        List<String[]> matchedUserAliases = new ArrayList<>(); // [displayName, cleanAcc, cleanNickUnaccent]
        if (!cleanKw.isEmpty()) {
            try {
                for (UserEntity u : this.userRepository.findAll()) {
                    if (u.getActive() != null && !u.getActive()) continue;
                    String uAcc = u.getAccount() != null ? u.getAccount().toLowerCase().trim() : "";
                    String uNick = u.getNickname() != null ? u.getNickname().toLowerCase().trim() : "";
                    String uAccUn = unaccent(uAcc);
                    String uNickUn = unaccent(uNick);
                    boolean userMatched = (!uAcc.isEmpty() && (uAcc.contains(cleanKw) || uAccUn.contains(kwUnaccent)))
                            || (!uNick.isEmpty() && (uNick.contains(cleanKw) || uNickUn.contains(kwUnaccent)));
                    if (!userMatched && tokens.length > 1) {
                        int tokenHits = 0;
                        for (String t : tokens) {
                            String ct = unaccent(t.replaceAll("^@+", "").trim());
                            if (ct.length() >= 2 && (uAccUn.contains(ct) || uNickUn.contains(ct))) {
                                tokenHits++;
                            }
                        }
                        if (tokenHits >= tokens.length) {
                            userMatched = true;
                        }
                    }
                    if (userMatched) {
                        matchedUserIds.add(u.getId());
                        String display = (u.getNickname() != null && !u.getNickname().isBlank()) ? u.getNickname() : ("@" + u.getAccount());
                        matchedUserNames.put(u.getId(), display);
                        matchedUserAliases.add(new String[]{display, uAcc, uNickUn});
                    }
                }
            } catch (Exception ex) {
                log.warn("Lỗi tra cứu người dùng khi tìm kiếm bài viết: {}", ex.getMessage());
            }
        }

        List<ScoredPost> scoredList = new ArrayList<>();
        List<PostEntity> potentialRecommendations = new ArrayList<>();

        for (PostEntity post : allPosts) {
            String content = post.getContent() != null ? post.getContent().toLowerCase() : "";
            String contentUnaccent = unaccent(content);
            String vibe = post.getVibe() != null ? post.getVibe().toLowerCase() : "";
            String vibeUnaccent = unaccent(vibe);
            Long authorId = post.getUser() != null ? post.getUser().getId() : null;
            String authorNick = post.getUser() != null && post.getUser().getNickname() != null ? post.getUser().getNickname().toLowerCase() : "";
            String authorNickUnaccent = unaccent(authorNick);
            String authorAccount = post.getUser() != null && post.getUser().getAccount() != null ? post.getUser().getAccount().toLowerCase() : "";
            String authorAccountUnaccent = unaccent(authorAccount);
            String groupName = post.getGroupName() != null ? post.getGroupName().toLowerCase() : "";
            String groupNameUnaccent = unaccent(groupName);

            double score = 0.0;
            String matchReason = null;

            String cleanAuthorAcc = authorAccount.replaceAll("^@+", "").trim();
            String cleanAuthorNick = authorNick.replaceAll("^@+", "").trim();

            // 1. Khớp theo tác giả bài viết (Bài viết CỦA người được tìm)
            boolean isAuthorMatch = false;
            if (authorId != null && matchedUserIds.contains(authorId)) {
                isAuthorMatch = true;
                boolean exactMatch = cleanAuthorAcc.equalsIgnoreCase(cleanKw)
                        || cleanAuthorAcc.equalsIgnoreCase(kwUnaccent)
                        || cleanAuthorNick.equalsIgnoreCase(cleanKw)
                        || authorNickUnaccent.equalsIgnoreCase(kwUnaccent);
                score += exactMatch ? 420.0 : 240.0;
                matchReason = "Bài viết của " + matchedUserNames.getOrDefault(authorId, "@" + cleanAuthorAcc);
            } else if (!cleanKw.isEmpty()) {
                if (cleanAuthorAcc.equalsIgnoreCase(cleanKw) || cleanAuthorAcc.equalsIgnoreCase(kwUnaccent)) {
                    isAuthorMatch = true;
                    score += 380.0;
                    matchReason = "Bài viết của @" + cleanAuthorAcc;
                } else if (cleanAuthorAcc.contains(cleanKw) || cleanAuthorAcc.contains(kwUnaccent)) {
                    isAuthorMatch = true;
                    score += 200.0;
                    matchReason = "Bài viết của @" + cleanAuthorAcc;
                }

                if (cleanAuthorNick.equalsIgnoreCase(cleanKw) || authorNickUnaccent.equalsIgnoreCase(kwUnaccent)) {
                    isAuthorMatch = true;
                    score += 320.0;
                    matchReason = "Bài viết của " + (post.getUser().getNickname() != null ? post.getUser().getNickname() : "@" + cleanAuthorAcc);
                } else if (cleanAuthorNick.contains(cleanKw) || authorNickUnaccent.contains(kwUnaccent)) {
                    isAuthorMatch = true;
                    score += 170.0;
                    matchReason = "Bài viết của " + (post.getUser().getNickname() != null ? post.getUser().getNickname() : "@" + cleanAuthorAcc);
                }
            }

            // 2. Bài viết của NGƯỜI KHÁC có nhắc tên / @mention / liên quan đến người được tìm
            if (!isAuthorMatch && !matchedUserAliases.isEmpty()) {
                for (String[] alias : matchedUserAliases) {
                    String display = alias[0];
                    String acc = alias[1];
                    String nickUn = alias[2];
                    boolean mentionedAcc = !acc.isEmpty() && (content.contains("@" + acc) || contentUnaccent.matches(".*\\b" + java.util.regex.Pattern.quote(acc) + "\\b.*"));
                    boolean mentionedNick = !nickUn.isEmpty() && nickUn.length() >= 2 && contentUnaccent.contains(nickUn);
                    if (mentionedAcc || mentionedNick) {
                        score += mentionedAcc ? 210.0 : 165.0;
                        if (matchReason == null) {
                            matchReason = "Nhắc đến " + display;
                        }
                        break;
                    }
                }
            }

            // 3. Khớp theo nội dung, nhắc tên (@mention), hashtag
            if (content.contains(kwLower) || (!cleanKw.isEmpty() && content.contains("@" + cleanKw)) || contentUnaccent.contains(kwUnaccent)) {
                score += 90.0;
                if (content.startsWith(kwLower) || (!cleanKw.isEmpty() && content.startsWith("@" + cleanKw)) || contentUnaccent.startsWith(kwUnaccent)) {
                    score += 30.0;
                }
                if (matchReason == null && !isAuthorMatch) {
                    matchReason = content.contains("@" + cleanKw) ? ("Nhắc đến @" + cleanKw) : "Khớp nội dung tìm kiếm";
                }
            } else if (!cleanKw.isEmpty() && (content.contains(cleanKw) || contentUnaccent.contains(kwUnaccent))) {
                score += 45.0;
            }

            if (vibe.contains(kwLower) || (!cleanKw.isEmpty() && vibe.contains(cleanKw)) || vibeUnaccent.contains(kwUnaccent)) {
                score += 55.0;
                if (matchReason == null) matchReason = "Chủ đề #" + (post.getVibe() != null ? post.getVibe() : cleanKw);
            }
            if (groupName.contains(kwLower) || (!cleanKw.isEmpty() && groupName.contains(cleanKw)) || groupNameUnaccent.contains(kwUnaccent)) {
                score += 30.0;
            }

            // 4. Khớp từng từ đơn / token + Chịu lỗi chính tả nhẹ (Fuzzy matching)
            String[] contentWords = contentUnaccent.split("[^a-z0-9]+");
            for (String t : tokens) {
                if (t.length() < 2) continue;
                String cleanT = t.replaceAll("^@+", "").trim();
                String cleanTUnaccent = unaccent(cleanT);
                if (content.contains(t) || (!cleanT.isEmpty() && (content.contains(cleanT) || contentUnaccent.contains(cleanTUnaccent)))) {
                    score += 18.0;
                } else if (cleanTUnaccent.length() >= 4) {
                    for (String cw : contentWords) {
                        if (cw.length() >= 4 && Math.abs(cw.length() - cleanTUnaccent.length()) <= 1 && levenshtein(cw, cleanTUnaccent) <= 1) {
                            score += 12.0;
                            break;
                        }
                    }
                }
                if (vibe.contains(t) || (!cleanT.isEmpty() && (vibe.contains(cleanT) || vibeUnaccent.contains(cleanTUnaccent)))) score += 18.0;
                if (!cleanT.isEmpty() && (authorNick.contains(cleanT) || authorAccount.contains(cleanT) || authorNickUnaccent.contains(cleanTUnaccent) || authorAccountUnaccent.contains(cleanTUnaccent))) score += 35.0;
                if (groupName.contains(t) || (!cleanT.isEmpty() && (groupName.contains(cleanT) || groupNameUnaccent.contains(cleanTUnaccent)))) score += 12.0;
            }

            // 5. Tăng điểm dựa trên mức độ tương tác cộng đồng (Engagement Signals)
            int likes = post.getLikes() != null ? post.getLikes().size() : 0;
            int comments = post.getComments() != null ? post.getComments().size() : 0;
            long searchHits = post.getSearchHits() != null ? post.getSearchHits() : 0L;
            score += (likes * 1.5) + (comments * 2.5) + (searchHits * 0.5);

            if (score > 0.0) {
                scoredList.add(new ScoredPost(post, score, matchReason != null, matchReason));
            } else if (!isUsernameQuery) {
                potentialRecommendations.add(post);
            }
        }

        // Sắp xếp bài viết khớp trực tiếp theo điểm liên quan giảm dần
        scoredList.sort((a, b) -> Double.compare(b.score, a.score));

        // Tăng searchHits cho các bài viết khớp hàng đầu
        if (!scoredList.isEmpty()) {
            List<PostEntity> toUpdateHits = new ArrayList<>();
            for (int i = 0; i < Math.min(scoredList.size(), 10); i++) {
                PostEntity p = scoredList.get(i).post;
                p.setSearchHits((p.getSearchHits() != null ? p.getSearchHits() : 0L) + 1);
                toUpdateHits.add(p);
            }
            this.postRepository.saveAll(toUpdateHits);
        }

        // 5. Thuật toán mở rộng đề xuất chủ đề liên quan (Deep Semantic & Related Topic Expansion)
        // Nếu kết quả ít hơn 6 bài hoặc không tìm thấy bài trực tiếp, bổ sung các bài viết sôi nổi
        if (scoredList.size() < 6 && !potentialRecommendations.isEmpty()) {
            Set<String> matchedVibes = scoredList.stream()
                    .map(sp -> sp.post.getVibe())
                    .filter(v -> v != null && !v.trim().isEmpty())
                    .collect(Collectors.toSet());

            List<ScoredPost> recommendedList = new ArrayList<>();
            for (PostEntity recPost : potentialRecommendations) {
                boolean hasSameVibe = recPost.getVibe() != null && matchedVibes.contains(recPost.getVibe());
                int likes = recPost.getLikes() != null ? recPost.getLikes().size() : 0;
                int comments = recPost.getComments() != null ? recPost.getComments().size() : 0;
                double engagementScore = (likes * 2.0) + (comments * 3.0);

                if (hasSameVibe) {
                    recommendedList.add(new ScoredPost(recPost, engagementScore + 100.0, true, "Gợi ý chủ đề liên quan: #" + recPost.getVibe()));
                } else if (engagementScore > 0) {
                    recommendedList.add(new ScoredPost(recPost, engagementScore, true, isUsernameQuery ? "Gợi ý bài viết sôi nổi sảnh chính" : "Đề xuất sôi nổi trong sảnh"));
                } else {
                    recommendedList.add(new ScoredPost(recPost, 1.0, true, "Gợi ý khám phá cộng đồng"));
                }
            }

            recommendedList.sort((a, b) -> Double.compare(b.score, a.score));

            int needed = Math.max(0, 8 - scoredList.size());
            for (int i = 0; i < Math.min(needed, recommendedList.size()); i++) {
                scoredList.add(recommendedList.get(i));
            }
        }

        List<PostDTO> dtos = scoredList.stream().map(sp -> {
            PostDTO dto = mapToPostDTO(sp.post, currentUser);
            if (sp.isRecommendation && sp.recommendReason != null) {
                dto.setRecommendationReason(sp.recommendReason);
            }
            return dto;
        }).collect(Collectors.toList());

        return new ResponseData<>(200, "Tìm kiếm bài viết thành công", dtos);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<PostDTO>> getTrendingPosts(JwtAuthenticationToken token) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        List<PostEntity> posts = this.postRepository.findAllPostsWithDetails();
        List<PostDTO> dtos = posts.stream()
                .map(p -> mapToPostDTO(p, currentUser))
                .sorted((a, b) -> Double.compare(
                        b.getTrendingScore() != null ? b.getTrendingScore() : 0.0,
                        a.getTrendingScore() != null ? a.getTrendingScore() : 0.0
                ))
                .collect(Collectors.toList());
        return new ResponseData<>(200, "Lấy danh sách bài viết thịnh hành theo thuật toán tìm kiếm thành công", dtos);
    }

    @Transactional
    @org.springframework.scheduling.annotation.Async("taskExecutor")
    public void trackSearch(String keyword) {
        if (keyword == null || keyword.trim().length() < 2) return;
        String termClean = keyword.trim().toLowerCase();
        if (termClean.length() > 80) termClean = termClean.substring(0, 80);

        try {
            Optional<SearchTermEntity> opt = this.searchTermRepository.findByTermIgnoreCase(termClean);
            if (opt.isPresent()) {
                SearchTermEntity entity = opt.get();
                entity.setSearchCount(entity.getSearchCount() + 1);
                entity.setLastSearchedAt(LocalDateTime.now());
                this.searchTermRepository.save(entity);
            } else {
                SearchTermEntity entity = SearchTermEntity.builder()
                        .term(termClean)
                        .searchCount(1L)
                        .lastSearchedAt(LocalDateTime.now())
                        .build();
                this.searchTermRepository.save(entity);
            }
            // Invalidate cache để cập nhật ngay từ khóa hot
            this.lastHotSearchesCacheTime = 0;
        } catch (Exception ignored) {}
    }

    public ResponseData<List<java.util.Map<String, Object>>> getHotSearches() {
        long now = System.currentTimeMillis();
        if (!hotSearchesCache.isEmpty() && (now - lastHotSearchesCacheTime < HOT_SEARCHES_CACHE_TTL)) {
            return new ResponseData<>(200, "Lấy danh sách tìm kiếm hot từ cache thành công", hotSearchesCache);
        }

        List<SearchTermEntity> terms = this.searchTermRepository.findTopHotSearches();
        List<java.util.Map<String, Object>> result = new ArrayList<>();

        if (terms.isEmpty()) {
            String[] defaultHot = {"Thư giãn", "Âm nhạc", "Tâm sự", "Công nghệ", "Tìm bạn", "Đời sống"};
            for (String kw : defaultHot) {
                java.util.Map<String, Object> map = new java.util.HashMap<>();
                map.put("term", kw);
                map.put("count", 1L);
                result.add(map);
            }
        } else {
            for (SearchTermEntity st : terms) {
                java.util.Map<String, Object> map = new java.util.HashMap<>();
                map.put("term", st.getTerm());
                map.put("count", st.getSearchCount());
                result.add(map);
            }
        }

        hotSearchesCache.clear();
        hotSearchesCache.addAll(result);
        lastHotSearchesCacheTime = now;

        return new ResponseData<>(200, "Lấy danh sách tìm kiếm hot thành công", result);
    }

    @Transactional
    public ResponseData<Boolean> deletePost(JwtAuthenticationToken token, Long postId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        boolean isAdmin = currentUser.getRoles() != null && 
                (currentUser.getRoles().contains("ROLE_AMDIN") || currentUser.getRoles().contains("ROLE_ADMIN"));

        if (!post.getUser().getId().equals(currentUser.getId()) && !isAdmin) {
            throw new AppException(403, "Bạn không có quyền xóa bài viết này!", 403);
        }

        this.postRepostRepository.deleteAllByPost(post);
        this.postRepository.delete(post);

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_DELETED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Xóa bài viết thành công", true);
    }

    @Transactional
    public ResponseData<PostDTO> updatePost(JwtAuthenticationToken token, Long postId, CreatePostRequest request) {
        if (request.getContent() == null || request.getContent().trim().isEmpty()) {
            throw new AppException(400, "Nội dung bài viết không được để trống", 400);
        }

        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        if (!post.getUser().getId().equals(currentUser.getId())) {
            throw new AppException(403, "Bạn không có quyền chỉnh sửa bài viết này!", 403);
        }

        post.setContent(request.getContent().trim());
        post.setImageUrl(request.getImageUrl() != null && !request.getImageUrl().trim().isEmpty() ? request.getImageUrl().trim() : null);
        post.setVibe(request.getVibe() != null && !request.getVibe().trim().isEmpty() ? request.getVibe().trim() : null);
        this.postRepository.save(post);

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_UPDATED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Cập nhật bài viết thành công", mapToPostDTO(post, currentUser));
    }

    @Transactional
    public ResponseData<Boolean> deleteComment(JwtAuthenticationToken token, Long postId, Long commentId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        CommentEntity comment = this.commentRepository.findById(commentId).orElseThrow(() ->
            new AppException(404, "Bình luận không tồn tại", 404)
        );

        boolean isCommentAuthor = comment.getUser().getId().equals(currentUser.getId());
        boolean isPostAuthor = comment.getPost().getUser().getId().equals(currentUser.getId());
        boolean isAdmin = currentUser.getRoles() != null && 
                (currentUser.getRoles().contains("ROLE_AMDIN") || currentUser.getRoles().contains("ROLE_ADMIN"));

        if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
            throw new AppException(403, "Bạn không có quyền xóa bình luận này!", 403);
        }

        this.commentLikeRepository.deleteAllByComment(comment);
        PostEntity post = comment.getPost();
        this.commentRepository.delete(comment);

        try {
            long totalComments = this.commentRepository.countByPost(post);
            java.util.Map<String, Object> wsMsg = new java.util.HashMap<>();
            wsMsg.put("type", "POST_COMMENT_DELETED");
            wsMsg.put("postId", postId);
            wsMsg.put("commentId", commentId);
            wsMsg.put("commentsCount", totalComments);
            this.messagingTemplate.convertAndSend("/topic/posts", wsMsg);
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Xóa bình luận thành công", true);
    }

    @Transactional
    public ResponseData<CommentDTO> updateComment(JwtAuthenticationToken token, Long postId, Long commentId, CreateCommentRequest request) {
        if (request.getContent() == null || request.getContent().trim().isEmpty()) {
            throw new AppException(400, "Nội dung bình luận không được để trống", 400);
        }

        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        CommentEntity comment = this.commentRepository.findById(commentId).orElseThrow(() ->
            new AppException(404, "Bình luận không tồn tại", 404)
        );

        if (!comment.getUser().getId().equals(currentUser.getId())) {
            throw new AppException(403, "Bạn chỉ có thể chỉnh sửa bình luận của chính mình!", 403);
        }

        comment.setContent(request.getContent().trim());
        this.commentRepository.save(comment);

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_COMMENT_UPDATED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Cập nhật bình luận thành công", mapToCommentDTO(comment, currentUser));
    }

    @Transactional
    public ResponseData<CommentDTO> toggleLikeComment(JwtAuthenticationToken token, Long commentId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        CommentEntity comment = this.commentRepository.findById(commentId).orElseThrow(() ->
            new AppException(404, "Bình luận không tồn tại", 404)
        );

        Optional<CommentLikeEntity> existing = this.commentLikeRepository.findByCommentAndUser(comment, currentUser);
        if (existing.isPresent()) {
            this.commentLikeRepository.delete(existing.get());
        } else {
            CommentLikeEntity like = CommentLikeEntity.builder()
                    .comment(comment)
                    .user(currentUser)
                    .createdAt(LocalDateTime.now())
                    .build();
            this.commentLikeRepository.save(like);

            // Gửi realtime notification nếu người thả tim không phải tác giả bình luận
            if (comment.getUser() != null && !comment.getUser().getId().equals(currentUser.getId())) {
                try {
                    String senderDisplayName = currentUser.getNickname() != null ? currentUser.getNickname() : currentUser.getAccount();
                    String preview = comment.getContent().length() > 25 ? comment.getContent().substring(0, 25) + "..." : comment.getContent();
                    String content = senderDisplayName + " đã thích phản hồi của bạn: \"" + preview + "\"";
                    Long targetPostId = comment.getPost() != null ? comment.getPost().getId() : null;
                    notificationService.createAndSendNotification(
                            comment.getUser().getId(),
                            currentUser.getId(),
                            currentUser.getAccount(),
                            senderDisplayName,
                            currentUser.getAvatar(),
                            "COMMENT_LIKE",
                            targetPostId,
                            content,
                            "COMPLETED"
                    );
                } catch (Exception ignored) {}
            }
        }

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "COMMENT_LIKED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Thao tác thành công", mapToCommentDTO(comment, currentUser));
    }

    @Transactional
    public ResponseData<Boolean> reportPost(JwtAuthenticationToken token, Long postId, Map<String, String> request) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Yêu cầu đăng nhập", 401);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        String reason = request != null && request.containsKey("reason") ? request.get("reason") : "OTHER";
        String details = request != null && request.containsKey("details") ? request.get("details") : "";

        PostReportEntity report = PostReportEntity.builder()
                .postId(post.getId())
                .postContent(post.getContent())
                .postAuthorId(post.getUser() != null ? post.getUser().getId() : null)
                .postAuthorName(post.getUser() != null ? (post.getUser().getNickname() != null ? post.getUser().getNickname() : post.getUser().getAccount()) : "Người dùng")
                .reporterId(currentUser.getId())
                .reporterName(currentUser.getNickname() != null ? currentUser.getNickname() : currentUser.getAccount())
                .reason(reason)
                .details(details)
                .status("PENDING")
                .createdAt(LocalDateTime.now())
                .build();

        this.postReportRepository.save(report);

        try {
            this.messagingTemplate.convertAndSend("/topic/admin/reports", "NEW_POST_REPORT");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Báo cáo bài viết thành công. Ban quản trị sẽ sớm xem xét xử lý!", true);
    }

    @Transactional
    public ResponseData<PostDTO> toggleRepost(JwtAuthenticationToken token, Long postId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (currentUser == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED.getCode(), "Vui lòng đăng nhập lại", 401);
        }
        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        Optional<PostRepostEntity> existingOpt = this.postRepostRepository.findByPostAndUser(post, currentUser);
        boolean reposted;
        if (existingOpt.isPresent()) {
            this.postRepostRepository.delete(existingOpt.get());
            reposted = false;
        } else {
            PostRepostEntity newRepost = PostRepostEntity.builder()
                    .post(post)
                    .user(currentUser)
                    .createdAt(LocalDateTime.now())
                    .build();
            this.postRepostRepository.save(newRepost);
            reposted = true;

            // Gửi realtime notification cho tác giả bài viết nếu không phải chính mình
            if (!post.getUser().getId().equals(currentUser.getId())) {
                try {
                    String reposterDisplayName = currentUser.getNickname() != null && !currentUser.getNickname().trim().isEmpty()
                            ? currentUser.getNickname() : currentUser.getAccount();
                    String content = reposterDisplayName + " đã chia sẻ bài viết của bạn.";
                    notificationService.createAndSendNotification(
                            post.getUser().getId(),
                            currentUser.getId(),
                            currentUser.getAccount(),
                            reposterDisplayName,
                            currentUser.getAvatar(),
                            "POST_SHARE",
                            post.getId(),
                            content,
                            "COMPLETED"
                    );
                } catch (Exception ignored) {}
            }
        }

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_REPOST_UPDATED");
        } catch (Exception ignored) {}

        PostDTO dto = mapToPostDTO(post, currentUser);
        dto.setIsRepostedByMe(reposted);
        return new ResponseData<>(200, reposted ? "Đã đăng lại bài viết lên trang cá nhân!" : "Đã hủy đăng lại bài viết", dto);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<PostDTO>> getUserPosts(JwtAuthenticationToken token, Long targetUserId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (targetUserId == null) {
            return new ResponseData<>(200, "Danh sách bài viết trống", List.of());
        }

        UserEntity targetUser = this.userRepository.findById(targetUserId).orElse(null);
        if (targetUser == null) {
            // Không ném 404 để tránh lỗi giao diện profile khi user mới hoặc id không khớp
            return new ResponseData<>(200, "Không tìm thấy người dùng", List.of());
        }

        List<PostEntity> posts = this.postRepository.findAllPostsWithDetails().stream()
                .filter(p -> p.getUser() != null && p.getUser().getId().equals(targetUserId))
                .sorted((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()))
                .collect(Collectors.toList());

        List<PostDTO> dtos = posts.stream().map(p -> mapToPostDTO(p, currentUser)).collect(Collectors.toList());
        return new ResponseData<>(200, "Lấy danh sách bài viết của người dùng thành công", dtos);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<PostDTO>> getUserReposts(JwtAuthenticationToken token, Long targetUserId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        if (targetUserId == null) {
            return new ResponseData<>(200, "Danh sách bài đăng lại trống", List.of());
        }

        UserEntity targetUser = this.userRepository.findById(targetUserId).orElse(null);
        if (targetUser == null) {
            return new ResponseData<>(200, "Không tìm thấy người dùng", List.of());
        }

        List<PostRepostEntity> reposts = this.postRepostRepository.findByUserOrderByCreatedAtDesc(targetUser);
        List<PostDTO> dtos = reposts.stream().map(r -> {
            PostDTO dto = mapToPostDTO(r.getPost(), currentUser);
            dto.setRepostedByUsername(targetUser.getAccount());
            dto.setRepostedByNickname(targetUser.getNickname() != null ? targetUser.getNickname() : targetUser.getAccount());
            dto.setRepostedAt(r.getCreatedAt() != null ? r.getCreatedAt().format(TIME_FORMATTER) : "");
            return dto;
        }).collect(Collectors.toList());

        return new ResponseData<>(200, "Lấy danh sách bài đăng lại thành công", dtos);
    }

    @Transactional
    public ResponseData<PostDTO> adminSoftDeletePost(JwtAuthenticationToken token, Long postId, String reason) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        boolean isAdmin = currentUser != null && currentUser.getRoles() != null &&
                (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN"));
        if (!isAdmin) {
            throw new AppException(403, "Bạn không có quyền quản trị để thực hiện gỡ bài viết!", 403);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        String effectiveReason = (reason != null && !reason.trim().isEmpty()) ? reason.trim() : "Vi phạm tiêu chuẩn cộng đồng Talovin";
        post.setIsDeleted(true);
        post.setDeletedReason(effectiveReason);
        post.setDeletedAt(LocalDateTime.now());
        this.postRepository.save(post);

        // Gửi realtime notification tới tác giả bài viết
        if (post.getUser() != null) {
            try {
                Map<String, Object> notif = new HashMap<>();
                notif.put("id", UUID.randomUUID().toString());
                notif.put("type", "POST_TAKEDOWN");
                notif.put("text", "Bài viết của bạn đã bị Ban Quản Trị gỡ xuống. Lý do: " + effectiveReason);
                notif.put("time", LocalDateTime.now().format(TIME_FORMATTER));
                notif.put("postId", post.getId());
                notif.put("unread", true);
                this.messagingTemplate.convertAndSend("/topic/user/" + post.getUser().getId() + "/notifications", notif);
            } catch (Exception ignored) {}
        }

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_DELETED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Đã gỡ bài viết (xóa mềm) thành công!", mapToPostDTO(post, currentUser));
    }

    @Transactional
    public ResponseData<PostDTO> adminRestorePost(JwtAuthenticationToken token, Long postId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        boolean isAdmin = currentUser != null && currentUser.getRoles() != null &&
                (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN"));
        if (!isAdmin) {
            throw new AppException(403, "Bạn không có quyền quản trị!", 403);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        post.setIsDeleted(false);
        post.setDeletedReason(null);
        post.setDeletedAt(null);
        this.postRepository.save(post);

        // Gửi realtime notification tới tác giả bài viết
        if (post.getUser() != null) {
            try {
                Map<String, Object> notif = new HashMap<>();
                notif.put("id", UUID.randomUUID().toString());
                notif.put("type", "POST_RESTORED");
                notif.put("text", "Bài viết của bạn đã được Ban Quản Trị khôi phục hiển thị.");
                notif.put("time", LocalDateTime.now().format(TIME_FORMATTER));
                notif.put("postId", post.getId());
                notif.put("unread", true);
                this.messagingTemplate.convertAndSend("/topic/user/" + post.getUser().getId() + "/notifications", notif);
            } catch (Exception ignored) {}
        }

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_RESTORED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Đã khôi phục bài viết thành công!", mapToPostDTO(post, currentUser));
    }

    @Transactional
    public ResponseData<Boolean> adminHardDeletePost(JwtAuthenticationToken token, Long postId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        boolean isAdmin = currentUser != null && currentUser.getRoles() != null &&
                (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN"));
        if (!isAdmin) {
            throw new AppException(403, "Bạn không có quyền quản trị!", 403);
        }

        PostEntity post = this.postRepository.findById(postId).orElseThrow(() ->
            new AppException(404, "Bài viết không tồn tại", 404)
        );

        this.postRepostRepository.deleteAllByPost(post);
        this.postRepository.delete(post);

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_DELETED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Đã xóa vĩnh viễn bài viết khỏi hệ thống!", true);
    }

    @Transactional
    public ResponseData<Boolean> adminDeleteRepost(JwtAuthenticationToken token, Long repostId) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        boolean isAdmin = currentUser != null && currentUser.getRoles() != null &&
                (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN"));
        if (!isAdmin) {
            throw new AppException(403, "Bạn không có quyền quản trị!", 403);
        }

        PostRepostEntity repost = this.postRepostRepository.findById(repostId).orElseThrow(() ->
            new AppException(404, "Bản ghi đăng lại không tồn tại", 404)
        );

        this.postRepostRepository.delete(repost);

        try {
            this.messagingTemplate.convertAndSend("/topic/posts", "POST_REPOST_UPDATED");
        } catch (Exception ignored) {}

        return new ResponseData<>(200, "Đã gỡ bài đăng lại của thành viên thành công!", true);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<PostDTO>> getAdminPosts(JwtAuthenticationToken token, String filter) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        boolean isAdmin = currentUser != null && currentUser.getRoles() != null &&
                (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN"));
        if (!isAdmin) {
            throw new AppException(403, "Yêu cầu quyền quản trị viên!", 403);
        }

        List<PostEntity> posts;
        if ("DELETED".equalsIgnoreCase(filter)) {
            posts = this.postRepository.findDeletedPosts();
        } else if ("ACTIVE".equalsIgnoreCase(filter)) {
            posts = this.postRepository.findAllPostsWithDetails();
        } else {
            posts = this.postRepository.findAllPostsForAdmin();
        }

        List<PostDTO> dtos = posts.stream().map(p -> mapToPostDTO(p, currentUser)).collect(Collectors.toList());
        return new ResponseData<>(200, "Lấy danh sách bài viết quản trị thành công", dtos);
    }

    @Transactional(readOnly = true)
    public ResponseData<List<Map<String, Object>>> getAdminReposts(JwtAuthenticationToken token) {
        UserEntity currentUser = SecurityUtils.getAuthenticatedUser(token, this.userRepository);
        boolean isAdmin = currentUser != null && currentUser.getRoles() != null &&
                (currentUser.getRoles().contains("ROLE_ADMIN") || currentUser.getRoles().contains("ROLE_AMDIN"));
        if (!isAdmin) {
            throw new AppException(403, "Yêu cầu quyền quản trị viên!", 403);
        }

        List<PostRepostEntity> reposts = this.postRepostRepository.findAllRepostsForAdmin();
        List<Map<String, Object>> result = reposts.stream().map(r -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", r.getId());
            map.put("createdAt", r.getCreatedAt() != null ? r.getCreatedAt().format(TIME_FORMATTER) : "");
            map.put("reposterId", r.getUser().getId());
            map.put("reposterAccount", r.getUser().getAccount());
            map.put("reposterNickname", r.getUser().getNickname() != null ? r.getUser().getNickname() : r.getUser().getAccount());
            map.put("reposterAvatar", r.getUser().getAvatar());

            PostEntity post = r.getPost();
            map.put("postId", post.getId());
            map.put("postContent", post.getContent());
            map.put("postIsDeleted", Boolean.TRUE.equals(post.getIsDeleted()));
            if (post.getUser() != null) {
                map.put("authorId", post.getUser().getId());
                map.put("authorAccount", post.getUser().getAccount());
                map.put("authorNickname", post.getUser().getNickname() != null ? post.getUser().getNickname() : post.getUser().getAccount());
            }
            return map;
        }).collect(Collectors.toList());

        return new ResponseData<>(200, "Lấy danh sách đăng lại của người dùng thành công", result);
    }
}
