// 4-Language Internationalization (zh / en / ja / ko)
export const LANG_OPTIONS = [
  { code: "zh", label: "中文", full: "简体中文" },
  { code: "en", label: "EN", full: "English" },
  { code: "ja", label: "日本語", full: "日本語" },
  { code: "ko", label: "한국어", full: "한국어" },
];

const SUPPORTED = new Set(["zh", "en", "ja", "ko"]);

export function getLang() {
  const saved = localStorage.getItem("wt_lang") || "zh";
  return SUPPORTED.has(saved) ? saved : "zh";
}

const DICT = {
  "梧桐游研社": { en: "Wutong Play Club", ja: "梧桐ゲーム研", ko: "오동 게임 연구소" },
  "VRC · 同好社区": { en: "VRC · Community", ja: "VRC・同好コミュニティ", ko: "VRC · 동호 커뮤니티" },
  "社区主页": { en: "Home", ja: "ホーム", ko: "홈" },
  "印迹广场": { en: "Moments", ja: "タイムライン", ko: "모멘트" },
  "偶遇划卡": { en: "Discover", ja: "スワイプ", ko: "매칭" },
  "象棋": { en: "Xiangqi", ja: "シャンチー", ko: "중국장기" },
  "象棋对弈": { en: "Xiangqi", ja: "シャンチー対戦", ko: "중국장기" },
  "论坛板块": { en: "Forum", ja: "掲示板", ko: "포럼" },
  "排行榜": { en: "Rankings", ja: "ランキング", ko: "랭킹" },
  "VRC 地图": { en: "VRC Worlds", ja: "VRCワールド", ko: "VRC 월드" },
  "VRC 地图馆": { en: "VRC Worlds", ja: "VRCワールド館", ko: "VRC 월드관" },
  "视频直播": { en: "Live & Video", ja: "動画・配信", ko: "영상/라이브" },
  "3D与小游戏": { en: "3D & Arcade", ja: "3D・ミニゲーム", ko: "3D & 아케이드" },
  "点数与邀请": { en: "Store & Invites", ja: "ポイント・招待", ko: "포인트 & 초대" },
  "全部作品": { en: "Games", ja: "ゲーム一覧", ko: "전체 게임" },
  "全部作品库": { en: "All Games", ja: "全ゲームライブラリ", ko: "전체 게임 라이브러리" },
  "后台": { en: "Admin", ja: "管理", ko: "관리자" },
  "站长后台": { en: "Admin Console", ja: "管理コンソール", ko: "관리자 콘솔" },
  "消息": { en: "Messages", ja: "メッセージ", ko: "메시지" },
  "登录": { en: "Log In", ja: "ログイン", ko: "로그인" },
  "加入社团": { en: "Join Club", ja: "参加する", ko: "가입하기" },
  "主页": { en: "Home", ja: "ホーム", ko: "홈" },
  "印迹": { en: "Moments", ja: "モーメント", ko: "모멘트" },
  "偶遇": { en: "Match", ja: "出会い", ko: "매칭" },
  "我的": { en: "Me", ja: "マイページ", ko: "내 정보" },

  // Home & Banner
  "发新帖 (+10点)": { en: "New Post (+10)", ja: "新規投稿 (+10)", ko: "새 글 (+10)" },
  "免费试玩游戏": { en: "Free Play", ja: "無料プレイ", ko: "무료 플레이" },
  "先试玩免费游戏": { en: "Try Free Games", ja: "無料ゲームを試す", ko: "무료 게임 체험" },
  "下载安卓 App": { en: "Android App", ja: "Androidアプリ", ko: "Android 앱" },
  "划卡 / 随机对话": { en: "Swipe / Random Chat", ja: "スワイプ / ランダム", ko: "스와이프 / 랜덤챗" },
  "相弈象棋": { en: "Xiangqi Arena", ja: "シャンチー対局", ko: "장기 대전" },
  "写一条印迹": { en: "Post Moment", ja: "つぶやく", ko: "모멘트 작성" },
  "最新": { en: "Latest", ja: "新着", ko: "최신" },
  "热门": { en: "Hot", ja: "人気", ko: "인기" },
  "置顶": { en: "Pinned", ja: "固定", ko: "고정" },
  "刚刚": { en: "Just now", ja: "たった今", ko: "방금" },
  "免费试玩 · 点开就能玩": { en: "Free to Play · Instant Launch", ja: "無料プレイ・すぐ遊べる", ko: "무료 플레이 · 즉시 실행" },
  "立即试玩": { en: "Play Now", ja: "今すぐ遊ぶ", ko: "지금 플레이" },
  "在线试玩": { en: "Play Online", ja: "オンライン試遊", ko: "온라인 플레이" },
  "详情 / 评论": { en: "Details & Reviews", ja: "詳細・レビュー", ko: "상세 / 리뷰" },
  "新手引导与每日任务": { en: "Starter Guide & Daily Tasks", ja: "初心者ガイド＆デイリー", ko: "초보자 가이드 & 일일 퀘스트" },

  // Retention
  "实时动态": { en: "Live Pulse", ja: "ライブ速報", ko: "실시간 소식" },
  "每日一问 · 一键投票 (+10点)": { en: "Daily Poll · 1-Click Vote (+10)", ja: "今日のアンケート (+10)", ko: "오늘의 투표 (+10)" },
  "点击投票": { en: "Vote", ja: "投票する", ko: "투표하기" },
  "立即签到领积分": { en: "Check In Now", ja: "チェックインする", ko: "출석 체크하기" },
  "今日已签到 ✓": { en: "Checked In ✓", ja: "チェックイン済 ✓", ko: "출석 완료 ✓" },
  "🎋 每日抽签": { en: "🎋 Daily Fortune", ja: "🎋 おみくじ", ko: "🎋 오늘의 운세" },
  "补签昨日 (-30点)": { en: "Makeup (-30)", ja: "補填 (-30)", ko: "보충 출석 (-30)" },
  "🌱 新人报到 · 一键欢迎": { en: "🌱 Newcomers · Welcome", ja: "🌱 新メンバー歓迎", ko: "🌱 신규 회원 환영" },
  "双方各 +5点": { en: "+5 pts each", ja: "双方 +5pt", ko: "서로 +5점" },
  "欢迎 +5点": { en: "Welcome +5", ja: "歓迎 +5", ko: "환영 +5" },
  "已欢迎 ✓": { en: "Welcomed ✓", ja: "歓迎済 ✓", ko: "환영 완료 ✓" },
  "我自己": { en: "Me", ja: "自分", ko: "나" },
  "立即领取": { en: "Claim Now", ja: "今すぐ受取", ko: "지금 받기" },
  "安装": { en: "Install", ja: "インストール", ko: "설치" },
  "关闭": { en: "Close", ja: "閉じる", ko: "닫기" },

  // Profile & Mini-Card
  "个人主页": { en: "Profile", ja: "プロフィール", ko: "내 프로필" },
  "展示名片卡": { en: "Show Card", ja: "名刺カード", ko: "프로필 카드" },
  "复制主页": { en: "Copy Link", ja: "リンクコピー", ko: "링크 복사" },
  "退出登录": { en: "Log Out", ja: "ログアウト", ko: "로그아웃" },
  "进入主页": { en: "View Profile", ja: "プロフィールへ", ko: "프로필 보기" },
  "私信": { en: "Message", ja: "DM", ko: "메시지" },
  "发私信": { en: "Send DM", ja: "DMを送る", ko: "메시지 보내기" },
  "关注": { en: "Follow", ja: "フォロー", ko: "팔로우" },
  "已关注": { en: "Following", ja: "フォロー中", ko: "팔로잉" },
  "互相关注": { en: "Mutual", ja: "相互フォロー", ko: "맞팔로우" },
  "粉丝": { en: "Followers", ja: "フォロワー", ko: "팔로워" },
  "好友": { en: "Friends", ja: "フレンド", ko: "친구" },
  "积分": { en: "Points", ja: "ポイント", ko: "포인트" },
  "魅力": { en: "Charm", ja: "魅力", ko: "매력" },
  "时长": { en: "Playtime", ja: "プレイ時間", ko: "플레이 시간" },
  "战绩与游玩时长": { en: "Stats & Playtime", ja: "戦績・プレイ時間", ko: "전적 & 플레이 시간" },
  "印记与荣誉": { en: "Badges & Honors", ja: "バッジ・実績", ko: "배지 & 명예" },
  "装扮与设置": { en: "Style & Settings", ja: "着せ替え・設定", ko: "꾸미기 & 설정" },
  "立即编辑领积分": { en: "Edit for Points", ja: "編集して受取", ko: "수정하고 포인트 받기" },
  "编辑资料": { en: "Edit Profile", ja: "プロフィール編集", ko: "프로필 수정" },
  "🖼 保存名片图": { en: "🖼 Save PNG", ja: "🖼 画像保存", ko: "🖼 이미지 저장" },
  "🔗 复制链接": { en: "🔗 Copy Link", ja: "🔗 リンクコピー", ko: "🔗 링크 복사" },
  "📋 复制名片文案": { en: "📋 Copy Bio Text", ja: "📋 紹介文コピー", ko: "📋 소개글 복사" },
  "📱 扫码分享": { en: "📱 QR Code", ja: "📱 QR共有", ko: "📱 QR 공유" },
  "🧩 嵌入代码": { en: "🧩 Embed HTML", ja: "🧩 埋め込み", ko: "🧩 HTML 임베드" },
  "📤 系统分享": { en: "📤 Share", ja: "📤 シェア", ko: "📤 공유" },
  "多种分享形式：": { en: "Share Options:", ja: "シェア方法：", ko: "공유 방법:" },

  // Forum, Footprints, TapTap Hub, Rankings, Store
  "← 返回论坛": { en: "← Back to Forum", ja: "← 掲示板に戻る", ko: "← 포럼으로" },
  "← 返回作品库": { en: "← Back to Games", ja: "← ゲーム一覧へ", ko: "← 게임 목록으로" },
  "回复": { en: "Reply", ja: "返信", ko: "답글" },
  "取消": { en: "Cancel", ja: "キャンセル", ko: "취소" },
  "取消回复": { en: "Cancel Reply", ja: "返信取消", ko: "답글 취소" },
  "删除": { en: "Delete", ja: "削除", ko: "삭제" },
  "发表你的看法...": { en: "Write your reply...", ja: "コメントを入力...", ko: "댓글을 입력하세요..." },
  "作品详情与截图": { en: "Details & Screenshots", ja: "詳細・スクリーンショット", ko: "상세 & 스크린샷" },
  "▶ 网页内嵌试玩": { en: "▶ Play Embedded", ja: "▶ ブラウザで遊ぶ", ko: "▶ 웹에서 바로 플레이" },
  "收起内嵌试玩": { en: "Hide Player", ja: "プレイヤーを閉じる", ko: "플레이어 닫기" },
  "↗ 新窗口打开": { en: "↗ Open New Tab", ja: "↗ 新しいタブで開く", ko: "↗ 새 창에서 열기" },
  "发布评价 (+5积分)": { en: "Post Review (+5)", ja: "レビュー投稿 (+5)", ko: "리뷰 등록 (+5)" },
  "发布讨论帖 (+10积分)": { en: "Post Topic (+10)", ja: "スレッド作成 (+10)", ko: "토론글 등록 (+10)" },
  "免费": { en: "Free", ja: "無料", ko: "무료" },
  "玩家自研": { en: "Indie", ja: "自主制作", ko: "유저 제작" },
  "积分总榜": { en: "Points", ja: "ポイント", ko: "포인트" },
  "游玩时长榜": { en: "Playtime", ja: "プレイ時間", ko: "플레이 시간" },
  "魅力人气榜": { en: "Charm", ja: "魅力", ko: "매력" },
  "印记活跃榜": { en: "Activity", ja: "アクティブ", ko: "활동" },
  "象棋排位榜": { en: "Xiangqi ELO", ja: "シャンチー", ko: "장기 랭킹" },
  "游戏高分榜": { en: "High Scores", ja: "ハイスコア", ko: "최고 점수" },
  "看名片": { en: "Card", ja: "名刺", ko: "카드" },
  "点数兑换游戏": { en: "Redeem Games", ja: "ゲーム交換", ko: "게임 교환" },
  "邀请有礼": { en: "Invites", ja: "招待特典", ko: "친구 초대" },
  "点数充值": { en: "Top Up", ja: "チャージ", ko: "충전" },
  "VIP 会员特权": { en: "VIP Perks", ja: "VIP特典", ko: "VIP 혜택" },
  "补填好友邀请码": { en: "Bind Friend's Invite Code", ja: "招待コードを後付け入力", ko: "초대 코드 추가 입력" },
  "补填并领 +80 点": { en: "Bind & Claim +80", ja: "登録して +80pt", ko: "등록하고 +80점" },
  "补填": { en: "Bind", ja: "登録", ko: "등록" },
  "反馈 / 报错": { en: "Feedback / Bug", ja: "不具合報告", ko: "피드백 / 버그" },
};

const PATTERNS = [
  [/^全部 \((\d+)\)$/, { en: "All ($1)", ja: "すべて ($1)", ko: "전체 ($1)" }],
  [/^玩家自研 \((\d+)\)$/, { en: "Indie ($1)", ja: "自主制作 ($1)", ko: "유저 제작 ($1)" }],
  [/^玩家评价 \((\d+)\)$/, { en: "Reviews ($1)", ja: "レビュー ($1)", ko: "리뷰 ($1)" }],
  [/^发帖讨论 \((\d+)\)$/, { en: "Discussions ($1)", ja: "掲示板 ($1)", ko: "토론 ($1)" }],
  [/^回复 \((\d+)\)$/, { en: "Replies ($1)", ja: "返信 ($1)", ko: "답글 ($1)" }],
  [/^点赞 \((\d+)\)$/, { en: "Like ($1)", ja: "いいね ($1)", ko: "좋아요 ($1)" }],
  [/^收藏 \((\d+)\)$/, { en: "Save ($1)", ja: "お気に入り ($1)", ko: "북마크 ($1)" }],
  [/^已收藏 \((\d+)\)$/, { en: "Saved ($1)", ja: "お気に入り済 ($1)", ko: "저장됨 ($1)" }],
  [/^(\d+) 人已参与$/, { en: "$1 votes", ja: "$1人参加", ko: "$1명 참여" }],
  [/^(\d+) 人评价$/, { en: "$1 reviews", ja: "$1件", ko: "$1명 평가" }],
  [/^共 (\d+) 条评价$/, { en: "$1 reviews", ja: "計 $1件", ko: "총 $1개 리뷰" }],
  [/^正在回复 @(.+)$/, { en: "Replying to @$1", ja: "@$1 に返信中", ko: "@$1님에게 답글 중" }],
  [/^回复 @(.+)\.\.\.$/, { en: "Reply to @$1...", ja: "@$1 へ返信...", ko: "@$1님에게 답글..." }],
  [/^#(\d+)楼$/, { en: "#$1", ja: "#$1", ko: "#$1층" }],
  [/^立即领取 \+(\d+) 积分$/, { en: "Claim +$1 pts", ja: "+$1pt 受取", ko: "+$1점 받기" }],
  [/^补填好友邀请码 \(\+80点\)$/, { en: "Friend's invite code (+80)", ja: "招待コード (+80pt)", ko: "초대 코드 (+80점)" }],
];

const origTextMap = new WeakMap();
const origAttrMap = new WeakMap();
let isApplying = false;
let observerStarted = false;
let rafPending = false;

function translateString(raw, lang) {
  if (!raw || lang === "zh") return raw;
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  const lead = raw.slice(0, raw.indexOf(trimmed));
  const trail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
  if (DICT[trimmed] && DICT[trimmed][lang]) {
    return lead + DICT[trimmed][lang] + trail;
  }
  for (const [re, map] of PATTERNS) {
    const m = trimmed.match(re);
    if (m && map[lang]) {
      let out = map[lang];
      for (let i = 1; i < m.length; i++) out = out.replace(`$${i}`, m[i]);
      return lead + out + trail;
    }
  }
  return raw;
}

export function applyDomI18n(root = document.body) {
  if (!root || isApplying) return;
  const lang = getLang();
  isApplying = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "CODE" || tag === "PRE" || tag === "NOSCRIPT" || tag === "TEXTAREA") {
          return NodeFilter.FILTER_REJECT;
        }
        if (p.closest("[data-no-i18n]")) return NodeFilter.FILTER_REJECT;
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let tn;
    while ((tn = walker.nextNode())) {
      if (!origTextMap.has(tn)) origTextMap.set(tn, tn.nodeValue);
      const orig = origTextMap.get(tn);
      const next = lang === "zh" ? orig : translateString(orig, lang);
      if (tn.nodeValue !== next) tn.nodeValue = next;
    }
    root.querySelectorAll("input[placeholder], textarea[placeholder], [title]").forEach((el) => {
      if (el.closest("[data-no-i18n]")) return;
      let saved = origAttrMap.get(el);
      if (!saved) {
        saved = {
          placeholder: el.getAttribute("placeholder"),
          title: el.getAttribute("title"),
        };
        origAttrMap.set(el, saved);
      }
      if (saved.placeholder !== null) {
        const np = lang === "zh" ? saved.placeholder : translateString(saved.placeholder, lang);
        if (el.getAttribute("placeholder") !== np) el.setAttribute("placeholder", np);
      }
      if (saved.title !== null) {
        const nt = lang === "zh" ? saved.title : translateString(saved.title, lang);
        if (el.getAttribute("title") !== nt) el.setAttribute("title", nt);
      }
    });
  } finally {
    isApplying = false;
  }
}

export function setLang(lang) {
  const next = SUPPORTED.has(lang) ? lang : "zh";
  localStorage.setItem("wt_lang", next);
  document.documentElement.lang = next === "zh" ? "zh-CN" : next;
  applyDomI18n(document.body);
  window.dispatchEvent(new CustomEvent("wt:langchange", { detail: { lang: next } }));
}

export function renderLangSwitcherHtml() {
  const cur = getLang();
  return `
    <div class="lang-switch-wrap" data-no-i18n>
      <select class="lang-select" id="wt-lang-select" aria-label="Language">
        ${LANG_OPTIONS.map((o) => `<option value="${o.code}" ${cur === o.code ? "selected" : ""}>🌐 ${o.label}</option>`).join("")}
      </select>
    </div>
  `;
}

export function bindLangSwitcher(container = document) {
  const sel = container.querySelector("#wt-lang-select");
  if (sel) {
    sel.value = getLang();
    sel.onchange = () => setLang(sel.value);
  }
  container.querySelectorAll("[data-set-lang]").forEach((btn) => {
    btn.onclick = () => setLang(btn.dataset.setLang);
  });
}

export function initI18n() {
  const cur = getLang();
  document.documentElement.lang = cur === "zh" ? "zh-CN" : cur;
  if (cur !== "zh") applyDomI18n(document.body);
  if (observerStarted) return;
  observerStarted = true;
  const obs = new MutationObserver(() => {
    if (isApplying || getLang() === "zh" || rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      applyDomI18n(document.body);
    });
  });
  obs.observe(document.body, { childList: true, subtree: true });
  window.wtI18n = { getLang, setLang, applyDomI18n };
}
