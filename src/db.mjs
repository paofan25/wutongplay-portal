import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, "..", "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, "portal.db"));

export const BADGE_CATALOG = [
  { id: "newbie", name: "初入社团", icon: "🐾", color: "#38bdf8", desc: "加入梧桐游研社" },
  { id: "checkin_1", name: "晨光打卡", icon: "☀️", color: "#f59e0b", desc: "完成每日签到" },
  { id: "footprint_1", name: "留下印迹", icon: "🪶", color: "#ec4899", desc: "发布第一条印迹动态" },
  { id: "poster_1", name: "笔耕不辍", icon: "✍️", color: "#8b5cf6", desc: "在论坛发表主题帖" },
  { id: "detective", name: "脑洞达人", icon: "🔍", color: "#6366f1", desc: "参与脑洞与解谜讨论" },
  { id: "vrc_traveler", name: "VRC 跑图旅人", icon: "🌐", color: "#0ea5e9", desc: "访问 VRChat 地图馆或360°全景" },
  { id: "explorer_3d", name: "3D 空间漫游者", icon: "🧊", color: "#14b8a6", desc: "体验 3D 展厅作品" },
  { id: "arcade_ace", name: "游乐场达人", icon: "🏆", color: "#10b981", desc: "在游乐场留下战绩" },
  { id: "reviewer", name: "细心鉴赏家", icon: "⭐", color: "#f97316", desc: "为自研作品撰写评价" },
  { id: "founder", name: "创世馆长", icon: "👑", color: "#eab308", desc: "社区创始人印记" },
];

export const FRAME_CATALOG = [
  { id: "starlight", name: "星光微芒", css: "frame-starlight" },
  { id: "sakura", name: "樱花甜心", css: "frame-sakura" },
  { id: "detective_gold", name: "金徽侦探", css: "frame-detective_gold" },
  { id: "neon_cyber", name: "霓虹都市", css: "frame-neon_cyber" },
  { id: "midnight_rose", name: "午夜蔷薇", css: "frame-midnight_rose" },
];

export const THEME_CATALOG = [
  { id: "twilight_city", name: "暮色之城", css: "theme-twilight_city" },
  { id: "sakura_cafe", name: "樱花甜品屋", css: "theme-sakura_cafe" },
  { id: "starlight_sea", name: "深海星光", css: "theme-starlight_sea" },
  { id: "golden_clock", name: "余烬金钟", css: "theme-golden_clock" },
];

export const CHIBI_ROLES = [
  { id: "role_1", name: "戚风 · 猫耳侦探", role: "侦探", url: "/assets/kawaii/roles/role_1.png" },
  { id: "role_2", name: "夏菲 · 巡逻警官", role: "警察", url: "/assets/kawaii/roles/role_2.png" },
  { id: "role_3", name: "伊莉丝 · 星象记录员", role: "占星师", url: "/assets/kawaii/roles/role_3.png" },
  { id: "role_4", name: "桔梗 · 谜案档案官", role: "档案官", url: "/assets/kawaii/roles/role_4.png" },
  { id: "role_5", name: "斯诺 · 极夜密码师", role: "密码师", url: "/assets/kawaii/roles/role_5.png" },
  { id: "role_6", name: "青柠 · 甜点情报员", role: "情报员", url: "/assets/kawaii/roles/role_6.png" },
  { id: "role_7", name: "玛莉西亚 · 钟楼歌姬", role: "歌姬", url: "/assets/kawaii/roles/role_7.png" },
  { id: "role_8", name: "佐梅 · 暗巷游侠", role: "游侠", url: "/assets/kawaii/roles/role_8.png" },
];

export const TITLE_CATALOG = [
  "见习社员",
  "VRC 地图建筑师",
  "跑图摄影师",
  "改模魔法师",
  "镜前贴贴王",
  "全追挂机党",
  "游乐场冠军",
  "创世馆长",
];

export const POINTS_CAP_FREE = 5000;
export const POINTS_CAP_VIP = 25000;

export const GIFT_CATALOG = [
  { id: "flower", name: "小红花", cost: 0, charm: 10, backPoints: 2, cooldownSec: 3600, desc: "免费心意，每小时限送1次" },
  { id: "milk_tea", name: "珍珠奶茶", cost: 30, charm: 35, backPoints: 5, cooldownSec: 0, desc: "暖心奶茶，对方获+5点" },
  { id: "vrc_camera", name: "拍立得相机", cost: 80, charm: 100, backPoints: 15, cooldownSec: 0, desc: "记录VRC合照，对方获+15点" },
  { id: "cat_ears", name: "猫耳发箍", cost: 180, charm: 240, backPoints: 30, cooldownSec: 0, desc: "萌系礼赠，对方获+30点" },
  { id: "star_crown", name: "星光皇冠", cost: 500, charm: 700, backPoints: 80, cooldownSec: 0, desc: "尊贵礼赠，对方获+80点" },
];

export const RECHARGE_PACKS = [
  { key: "p300", title: "300 社员点数", amount_cny: 6, points: 300, bonus: "" },
  { key: "p1100", title: "1100 社员点数", amount_cny: 18, points: 1100, bonus: "加赠 10%" },
  { key: "p3400", title: "3400 社员点数", amount_cny: 48, points: 3400, bonus: "加赠 15%" },
  { key: "p8200", title: "8200 社员点数", amount_cny: 98, points: 8200, bonus: "加赠 25%" },
];

export const VIP_PLANS = [
  { key: "vip_30", title: "月度 VIP 会员 (30天)", amount_cny: 15, vip_days: 30, bonus_points: 800, desc: "点数上限提至 25,000 + 双倍签到 + 邀请加成" },
  { key: "vip_90", title: "季度 VIP 会员 (90天)", amount_cny: 39, vip_days: 90, bonus_points: 2500, desc: "点数上限提至 25,000 + 专属金色徽章" },
  { key: "vip_forever", title: "永久荣誉 VIP 会员", amount_cny: 98, vip_days: 9999, bonus_points: 6000, desc: "终身 25,000 点数上限 + 全站最高礼遇" },
];

export const INVITE_MILESTONES = [
  { count: 1, points: 100, vipDays: 0, label: "邀请 1 位好友" },
  { count: 3, points: 350, vipDays: 0, label: "邀请 3 位好友" },
  { count: 5, points: 700, vipDays: 7, label: "邀请 5 位好友 (赠7天VIP)" },
  { count: 10, points: 1800, vipDays: 30, label: "邀请 10 位好友 (赠30天VIP)" },
];

export const TASK_CATALOG = [
  { key: "first_profile", group: "newbie", period: "once", title: "完善头像/头图或 VRC 名片", desc: "自定义头像、Banner 或绑定 VRC 名片", reward: 30, action_label: "去装扮", action_route: "/profile?onboarding=1" },
  { key: "first_post", group: "newbie", period: "once", title: "发表第 1 篇论坛主题帖", desc: "分享 VRC 跑图、游戏心得或日常（叠加发帖 +10 点）", reward: 40, action_label: "去发帖", action_route: "compose" },
  { key: "first_footprint", group: "newbie", period: "once", title: "留下一条社员印迹", desc: "在首页侧栏或印迹广场发布动态", reward: 25, action_label: "写印迹", action_route: "footprint" },
  { key: "first_play", group: "newbie", period: "once", title: "免费试玩 1 款网页/3D 游戏", desc: "前往免费试玩展厅体验任意自研游戏", reward: 30, action_label: "去试玩", action_route: "/arcade" },
  { key: "daily_checkin", group: "daily", period: "daily", title: "每日打卡签到", desc: "每天签到领社员点数（VIP 双倍）", reward: 15, action_label: "去签到", action_route: "checkin" },
  { key: "daily_post", group: "daily", period: "daily", title: "今日发帖活跃奖励", desc: "今日在任意板块发布 1 篇帖子额外再领", reward: 20, action_label: "去发帖", action_route: "compose" },
  { key: "daily_reply", group: "daily", period: "daily", title: "今日评论互动", desc: "给任意帖子回复或印迹留言 1 次", reward: 15, action_label: "去逛帖", action_route: "/forum" },
];

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS user_task_claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    task_key TEXT NOT NULL,
    period_key TEXT NOT NULL DEFAULT 'once',
    reward_points INTEGER NOT NULL,
    claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, task_key, period_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    actor_id INTEGER DEFAULT 0,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT DEFAULT '',
    link TEXT DEFAULT '/',
    is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    dimension TEXT DEFAULT '2D',
    summary TEXT DEFAULT '',
    tags TEXT DEFAULT '',
    cover_url TEXT DEFAULT '',
    play_url TEXT DEFAULT '',
    download_url TEXT DEFAULT '',
    file_size_mb REAL DEFAULT 0,
    is_html_sandbox INTEGER DEFAULT 0,
    price_cny REAL DEFAULT 0,
    pay_url TEXT DEFAULT '',
    pay_qr_url TEXT DEFAULT '',
    pay_note TEXT DEFAULT '',
    plays_count INTEGER DEFAULT 0,
    likes_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'published',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_game_likes (
    game_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (game_id, user_id),
    FOREIGN KEY (game_id) REFERENCES user_games(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_swipes (
    user_id INTEGER NOT NULL,
    target_id INTEGER NOT NULL,
    action TEXT NOT NULL DEFAULT 'pass',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, target_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (target_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS xiangqi_games (
    id TEXT PRIMARY KEY,
    red_key TEXT DEFAULT '',
    black_key TEXT DEFAULT '',
    status TEXT DEFAULT 'playing',
    state_json TEXT NOT NULL,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS site_secrets (
    k TEXT PRIMARY KEY,
    v TEXT NOT NULL,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    nickname TEXT NOT NULL,
    avatar_emoji TEXT DEFAULT '🕵️',
    avatar_bg TEXT DEFAULT '#4f46e5',
    role TEXT DEFAULT 'member',
    bio TEXT DEFAULT '热爱推理与独立游戏的探索者',
    points INTEGER DEFAULT 100,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS forum_boards (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    icon TEXT DEFAULT '💬',
    sort_order INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS forum_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    board_slug TEXT NOT NULL,
    author_id INTEGER NOT NULL,
    game_slug TEXT DEFAULT '',
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    tags TEXT DEFAULT '',
    is_pinned INTEGER DEFAULT 0,
    views INTEGER DEFAULT 0,
    likes_count INTEGER DEFAULT 0,
    replies_count INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (board_slug) REFERENCES forum_boards(slug),
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS forum_replies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    author_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (post_id) REFERENCES forum_posts(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS post_likes (
    user_id INTEGER NOT NULL,
    post_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, post_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (post_id) REFERENCES forum_posts(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS game_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    user_id INTEGER,
    player_name TEXT NOT NULL,
    score INTEGER NOT NULL,
    detail_text TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS game_downloads (
    game_slug TEXT PRIMARY KEY,
    count INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS support_tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    category TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS game_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_slug TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS game_overrides (
    game_slug TEXT PRIMARY KEY,
    price_cny REAL,
    price_usd REAL,
    external_download_url TEXT DEFAULT '',
    checkout_url TEXT DEFAULT '',
    featured INTEGER
  );

  CREATE TABLE IF NOT EXISTS footprints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    mood TEXT DEFAULT '☕ 摸鱼',
    content TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    location_tag TEXT DEFAULT '',
    likes_count INTEGER DEFAULT 0,
    replies_count INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS footprint_likes (
    user_id INTEGER NOT NULL,
    footprint_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, footprint_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (footprint_id) REFERENCES footprints(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS footprint_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    footprint_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (footprint_id) REFERENCES footprints(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_checkins (
    user_id INTEGER NOT NULL,
    checkin_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, checkin_date),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS daily_poll_votes (
    poll_date TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    option_idx INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (poll_date, user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS daily_fortune_draws (
    draw_date TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    fortune_title TEXT NOT NULL,
    reward_points INTEGER DEFAULT 0,
    reward_text TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (draw_date, user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS newcomer_welcomes (
    newcomer_id INTEGER NOT NULL,
    welcomer_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (newcomer_id, welcomer_id)
  );

  CREATE TABLE IF NOT EXISTS site_daily_visits (
    visit_date TEXT NOT NULL,
    visitor_key TEXT NOT NULL,
    user_id INTEGER DEFAULT 0,
    last_path TEXT DEFAULT '/',
    hits INTEGER DEFAULT 1,
    PRIMARY KEY (visit_date, visitor_key)
  );

  CREATE TABLE IF NOT EXISTS community_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    host_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    category TEXT DEFAULT 'VRC跑图',
    event_time TEXT NOT NULL,
    location TEXT DEFAULT '',
    vrc_world_url TEXT DEFAULT '',
    description TEXT DEFAULT '',
    reward_points INTEGER DEFAULT 10,
    max_attendees INTEGER DEFAULT 0,
    status TEXT DEFAULT 'open',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (host_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS event_rsvps (
    event_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (event_id, user_id),
    FOREIGN KEY (event_id) REFERENCES community_events(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS event_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES community_events(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_blocks (
    blocker_id INTEGER NOT NULL,
    blocked_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker_id, blocked_id),
    FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS vrc_worlds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    subtitle TEXT DEFAULT '',
    world_url TEXT NOT NULL,
    world_id TEXT DEFAULT '',
    category TEXT DEFAULT '温馨居所',
    cover_url TEXT DEFAULT '',
    panorama_url TEXT DEFAULT '',
    description TEXT DEFAULT '',
    tags TEXT DEFAULT '',
    visits_count INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS game_play_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    game_id TEXT NOT NULL,
    game_title TEXT NOT NULL,
    duration_sec INTEGER DEFAULT 0,
    score INTEGER DEFAULT 0,
    result TEXT DEFAULT 'completed',
    detail_text TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS profile_guestbook (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_user_id INTEGER NOT NULL,
    author_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    gift_type TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (profile_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS profile_visitors (
    profile_user_id INTEGER NOT NULL,
    visitor_id INTEGER NOT NULL,
    visited_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (profile_user_id, visitor_id),
    FOREIGN KEY (profile_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (visitor_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_gifts_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL,
    target_id INTEGER NOT NULL,
    gift_type TEXT DEFAULT 'flower',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (target_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_follows (
    follower_id INTEGER NOT NULL,
    following_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (follower_id, following_id),
    FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS direct_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL,
    receiver_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS post_favorites (
    user_id INTEGER NOT NULL,
    post_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, post_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (post_id) REFERENCES forum_posts(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS footprint_favorites (
    user_id INTEGER NOT NULL,
    footprint_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, footprint_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (footprint_id) REFERENCES footprints(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS password_reset_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    used INTEGER DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS friend_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_user_id INTEGER NOT NULL,
    to_user_id INTEGER NOT NULL,
    message TEXT DEFAULT '',
    vrc_id_snapshot TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chat_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    avatar_url TEXT DEFAULT '',
    owner_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chat_group_members (
    group_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT DEFAULT 'member',
    joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (group_id, user_id),
    FOREIGN KEY (group_id) REFERENCES chat_groups(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chat_group_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    msg_type TEXT DEFAULT 'text',
    reply_to_id INTEGER DEFAULT 0,
    reply_preview TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (group_id) REFERENCES chat_groups(id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_owned_games (
    user_id INTEGER NOT NULL,
    game_slug TEXT NOT NULL,
    cost_points INTEGER DEFAULT 0,
    redeemed_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, game_slug),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS gift_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL,
    target_id INTEGER NOT NULL,
    gift_id TEXT NOT NULL,
    gift_name TEXT NOT NULL,
    cost_points INTEGER DEFAULT 0,
    charm_gain INTEGER DEFAULT 0,
    note TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (target_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS recharge_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    user_id INTEGER NOT NULL,
    item_type TEXT NOT NULL,
    item_key TEXT NOT NULL,
    title TEXT NOT NULL,
    amount_cny REAL NOT NULL,
    points_amount INTEGER DEFAULT 0,
    vip_days INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    pay_note TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    paid_at TEXT DEFAULT '',
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS redeem_codes (
    code TEXT PRIMARY KEY,
    points_amount INTEGER DEFAULT 0,
    vip_days INTEGER DEFAULT 0,
    max_uses INTEGER DEFAULT 1,
    used_count INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS redeem_code_claims (
    code TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (code, user_id),
    FOREIGN KEY (code) REFERENCES redeem_codes(code) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS invite_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inviter_id INTEGER NOT NULL,
    invitee_id INTEGER UNIQUE NOT NULL,
    reward_points INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (inviter_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (invitee_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS invite_milestone_claims (
    user_id INTEGER NOT NULL,
    milestone_count INTEGER NOT NULL,
    reward_points INTEGER DEFAULT 0,
    claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, milestone_count),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS live_streams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    platform TEXT DEFAULT 'bilibili',
    stream_url TEXT NOT NULL,
    embed_url TEXT DEFAULT '',
    vrc_world_url TEXT DEFAULT '',
    cover_url TEXT DEFAULT '',
    status TEXT DEFAULT 'live',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

export function grantBadge(userId, badgeId) {
  const row = db.prepare("SELECT badges_json FROM users WHERE id = ?").get(userId);
  if (!row) return false;
  let arr = [];
  try { arr = JSON.parse(row.badges_json || "[]"); } catch {}
  if (arr.includes(badgeId)) return false;
  arr.push(badgeId);
  db.prepare("UPDATE users SET badges_json = ? WHERE id = ?").run(JSON.stringify(arr), userId);
  return true;
}

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// Idempotent migrations
ensureColumn("users", "status", "TEXT DEFAULT 'active'");
ensureColumn("users", "avatar_url", "TEXT DEFAULT ''");
ensureColumn("users", "avatar_frame", "TEXT DEFAULT 'starlight'");
ensureColumn("users", "profile_theme", "TEXT DEFAULT 'twilight_city'");
ensureColumn("users", "signature", "TEXT DEFAULT ''");
ensureColumn("users", "favorite_tags", "TEXT DEFAULT '推理派对,独立游戏'");
ensureColumn("users", "social_link", "TEXT DEFAULT ''");
ensureColumn("users", "badges_json", "TEXT DEFAULT '[\"newbie\"]'");
ensureColumn("users", "equipped_title", "TEXT DEFAULT '见习小侦探'");
ensureColumn("users", "last_login_at", "TEXT DEFAULT ''");
ensureColumn("users", "charm", "INTEGER DEFAULT 0");
ensureColumn("users", "profile_views", "INTEGER DEFAULT 0");
ensureColumn("users", "gender", "TEXT DEFAULT '保密'");
ensureColumn("users", "birthday", "TEXT DEFAULT ''");
ensureColumn("users", "guild_name", "TEXT DEFAULT '贝克街推理社'");
ensureColumn("users", "partner_name", "TEXT DEFAULT ''");
ensureColumn("users", "playtime_seconds", "INTEGER DEFAULT 0");
ensureColumn("users", "wins_count", "INTEGER DEFAULT 0");
ensureColumn("users", "matches_count", "INTEGER DEFAULT 0");
ensureColumn("users", "vrc_name", "TEXT DEFAULT ''");
ensureColumn("users", "vrc_rank", "TEXT DEFAULT 'User'");
ensureColumn("users", "vrc_status", "TEXT DEFAULT 'Join Me'");
ensureColumn("users", "vrc_device", "TEXT DEFAULT 'PCVR'");
ensureColumn("users", "banner_url", "TEXT DEFAULT ''");
ensureColumn("users", "vrc_profile_url", "TEXT DEFAULT ''");
ensureColumn("direct_messages", "msg_type", "TEXT DEFAULT 'text'");
ensureColumn("direct_messages", "reply_to_id", "INTEGER DEFAULT 0");
ensureColumn("direct_messages", "reply_preview", "TEXT DEFAULT ''");
ensureColumn("users", "vip_until", "TEXT DEFAULT ''");
ensureColumn("users", "invite_code", "TEXT DEFAULT ''");
ensureColumn("user_games", "price_cny", "REAL DEFAULT 0");
ensureColumn("user_games", "pay_url", "TEXT DEFAULT ''");
ensureColumn("user_games", "pay_qr_url", "TEXT DEFAULT ''");
ensureColumn("user_games", "pay_note", "TEXT DEFAULT ''");
ensureColumn("footprints", "visibility", "TEXT DEFAULT 'public'");
ensureColumn("users", "xiangqi_elo", "INTEGER DEFAULT 1200");
ensureColumn("users", "swipe_enabled", "INTEGER DEFAULT 1");
ensureColumn("users", "swipe_cover_url", "TEXT DEFAULT ''");
ensureColumn("users", "swipe_headline", "TEXT DEFAULT ''");
ensureColumn("users", "swipe_looking_for", "TEXT DEFAULT ''");
ensureColumn("users", "swipe_active_time", "TEXT DEFAULT ''");
ensureColumn("users", "swipe_mbti", "TEXT DEFAULT ''");
ensureColumn("users", "invited_by", "INTEGER DEFAULT 0");

ensureColumn("forum_posts", "images_json", "TEXT DEFAULT '[]'");
ensureColumn("forum_posts", "is_featured", "INTEGER DEFAULT 0");
ensureColumn("forum_posts", "content_format", "TEXT DEFAULT 'text'");
ensureColumn("forum_posts", "favorites_count", "INTEGER DEFAULT 0");
ensureColumn("forum_replies", "image_url", "TEXT DEFAULT ''");
ensureColumn("forum_replies", "parent_id", "INTEGER DEFAULT 0");
ensureColumn("forum_replies", "reply_to_user_id", "INTEGER DEFAULT 0");
ensureColumn("forum_replies", "reply_to_name", "TEXT DEFAULT ''");
ensureColumn("footprints", "images_json", "TEXT DEFAULT '[]'");
ensureColumn("footprints", "favorites_count", "INTEGER DEFAULT 0");
ensureColumn("footprint_comments", "image_url", "TEXT DEFAULT ''");
ensureColumn("footprint_comments", "parent_id", "INTEGER DEFAULT 0");
ensureColumn("footprint_comments", "reply_to_user_id", "INTEGER DEFAULT 0");
ensureColumn("footprint_comments", "reply_to_name", "TEXT DEFAULT ''");
ensureColumn("game_reviews", "image_url", "TEXT DEFAULT ''");
ensureColumn("game_reviews", "images_json", "TEXT DEFAULT '[]'");
ensureColumn("game_reviews", "video_url", "TEXT DEFAULT ''");

ensureColumn("support_tickets", "status", "TEXT DEFAULT 'open'");
ensureColumn("support_tickets", "admin_note", "TEXT DEFAULT ''");
ensureColumn("recharge_orders", "afdian_trade_no", "TEXT DEFAULT ''");
ensureColumn("users", "nudge_emoji", "TEXT DEFAULT '🐾'");
ensureColumn("users", "nudge_action", "TEXT DEFAULT '戳了戳'");
ensureColumn("users", "vrc_status_desc", "TEXT DEFAULT ''");
ensureColumn("users", "vrc_current_world", "TEXT DEFAULT ''");
ensureColumn("users", "email_notify_enabled", "INTEGER DEFAULT 1");
ensureColumn("users", "last_recall_email_at", "INTEGER DEFAULT 0");

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(hash, "hex");
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

export function seedDatabase() {
  const envAdminPw = (process.env.ADMIN_PASSWORD || "").trim();
  const userCount = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
  if (userCount === 0) {
    const initAdminPw = envAdminPw.length >= 6 ? envAdminPw : crypto.randomBytes(12).toString("base64url");
    if (!envAdminPw) {
      console.log(`[SECURITY] Generated one-time admin password: ${initAdminPw}`);
    }
    const insertUser = db.prepare(`
      INSERT INTO users (username, email, password_hash, nickname, avatar_emoji, avatar_bg, avatar_url, avatar_frame, profile_theme, equipped_title, badges_json, role, bio, signature, points)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const adminId = insertUser.run(
      "admin",
      "admin@wutongstudio.local",
      hashPassword(initAdminPw),
      "馆长·梧桐",
      "🦊",
      "#f97316",
      "/assets/kawaii/roles/role_3.png",
      "detective_gold",
      "twilight_city",
      "创世馆长",
      JSON.stringify(["founder", "detective", "vip"]),
      "admin",
      "梧桐推理游研社创始人 / 独立游戏制作人，专注推理派对与 2D/3D 独立游戏创作。",
      "真相永远藏在细节里，欢迎来到聪明人的游戏厅！",
      1280
    ).lastInsertRowid;

    const linId = insertUser.run(
      "detective_lin",
      "lin@wutongstudio.local",
      hashPassword(crypto.randomBytes(16).toString("hex")),
      "林侦探",
      "🕵️",
      "#4f46e5",
      "/assets/kawaii/roles/role_1.png",
      "sakura",
      "sakura_cafe",
      "王牌推理官",
      JSON.stringify(["detective", "reviewer"]),
      "member",
      "专攻《午夜庄园》与长篇悬疑剧情全结局收集",
      "今天也在钟楼寻找不在场证明的破绽~",
      640
    ).lastInsertRowid;

    const momoId = insertUser.run(
      "arcade_momo",
      "momo@wutongstudio.local",
      hashPassword(crypto.randomBytes(16).toString("hex")),
      "墨墨子",
      "🎮",
      "#10b981",
      "/assets/kawaii/roles/role_2.png",
      "neon_cyber",
      "starlight_sea",
      "游乐场冠军",
      JSON.stringify(["arcade_ace", "newbie"]),
      "member",
      "60分钟幸存者刷榜爱好者",
      "60秒不掉血通关就是我的目标！",
      420
    ).lastInsertRowid;

    const insertBoard = db.prepare(`
      INSERT OR IGNORE INTO forum_boards (slug, name, description, icon, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);
    const boards = [
      ["announcements", "官方公告", "版本更新、活动日历与平台合规说明", "📢", 1],
      ["deduction", "推理谜案馆", "《午夜庄园》复盘、逻辑谜题与玩家出题", "🔍", 2],
      ["guides", "攻略与评测", "全作品通关路线、隐藏结局与机制解析", "📖", 3],
      ["showcase", "作品晒图与同人", "游戏截图、同人二创与高分战绩展示", "🎨", 4],
      ["feedback", "Bug反馈与建议", "下载问题、网页试玩反馈与新功能许愿", "🛠️", 5],
    ];
    for (const b of boards) insertBoard.run(...b);

    const insertPost = db.prepare(`
      INSERT INTO forum_posts (board_slug, author_id, game_slug, title, content, tags, is_pinned, is_featured, views, likes_count, replies_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const posts = [
      ["announcements", adminId, "", "【置顶】欢迎来到梧桐推理游研社！全系列 39 款自研游戏上线分发", "各位玩家好！这里是我们工作室的官方游戏分发与推理交流社区。\n\n1. 所有自研独立游戏均已整理入库，支持高速下载与部分 WebGL 网页试玩。\n2. 游乐场内置 4 款即点即玩网页游戏。\n3. 支持个人主页装扮、头像框、徽章墙与帖子晒图功能。", "公告,首发,导航", 1, 1, 512, 36, 2],
      ["deduction", linId, "", "【推理挑战】午夜庄园第 2 案：书房钟表停在 11:40，谁在说谎？", "刚打通《午夜庄园》第二案，整理一下关键时间线：\n- 管家声称 11:30 在酒窖清点红酒，但他的袖口沾了壁炉灰。\n- 大小姐说 11:35 听到走廊有高跟鞋声，可当时女仆穿的是软底布鞋。\n大家第一轮投票通常投谁？欢迎在楼下讨论！", "午夜庄园,推理,时间线", 1, 0, 284, 19, 2],
      ["guides", momoId, "ember-clock-survivor", "《余烬钟表匠：60分钟幸存者》前15分钟稳过流派推荐", "实测 3 局总结：开局优先拿【发条飞刃】+【余烬扩散】，把移速升到 2 级后绕着地图边缘的铜钟走位。", "攻略,余烬钟表匠,幸存者", 0, 1, 196, 14, 1],
      ["guides", linId, "01_cathedraloffallingstars", "《坠星圣堂：最后的守夜编年》4 大结局触发条件速查（无剧透）", "第 4 幕观星台对话时，记得先去钟楼温室拿齐 3 枚星核碎片再做选择。", "坠星圣堂,多结局,攻略", 0, 0, 165, 11, 0],
      ["showcase", adminId, "ember_crucible", "《炽炉星界》24 条元素炼金规则实机演示：火+油+雷电连锁", "纯离线 3D 涌现沙盒《炽炉星界》现已开放 Win64 完整版下载。", "炽炉星界,涌现沙盒,晒图", 0, 1, 210, 17, 0],
      ["feedback", momoId, "", "网页版游戏音效很带感！希望能加上键盘快捷键提示", "试玩了《余烬钟表：极速幸存》和《推理终端》，Web Audio 合成音效挺清脆的。", "建议,网页游戏,体验", 0, 0, 98, 8, 1],
    ];
    const postIds = posts.map((p) => insertPost.run(...p).lastInsertRowid);

    const insertReply = db.prepare("INSERT INTO forum_replies (post_id, author_id, content) VALUES (?, ?, ?)");
    insertReply.run(postIds[0], linId, "界面很清爽，期待后续上线更多推理剧本！");
    insertReply.run(postIds[0], momoId, "WebGL 网页版直接能玩太方便了，不用每次都解压。");
    insertReply.run(postIds[1], adminId, "提示：注意检查书房窗台上的雨渍方向，可以排除一位不在场人员。");
    insertReply.run(postIds[1], momoId, "我第一轮投了管家，结果发现他其实是在帮大小姐打掩护……");
    insertReply.run(postIds[2], adminId, "很实用的技巧，已加精！");
    insertReply.run(postIds[5], adminId, "收到！已经把快捷键提示条加进游乐场底部了。");

    const insertScore = db.prepare("INSERT INTO game_scores (game_id, user_id, player_name, score, detail_text) VALUES (?, ?, ?, ?, ?)");
    insertScore.run("ember-clock-arcade", momoId, "墨墨子", 2480, "坚持 60s · 击破 142 个发条哨兵");
    insertScore.run("ember-clock-arcade", linId, "林侦探", 1850, "坚持 54s · Lv.6");
    insertScore.run("nightfall-deduction", linId, "林侦探", 980, "3案全破 · 零失误指认");
    insertScore.run("tidelantern-duel", adminId, "馆长·梧桐", 1420, "3连胜 · 剩余生命 28");
    insertScore.run("cipher-breaker", momoId, "墨墨子", 860, "困难模式 4 步破译");
  } else {
    if (process.env.FORCE_RESET_ADMIN_PASSWORD === "1" && envAdminPw.length >= 6) {
      db.prepare("UPDATE users SET password_hash = ? WHERE username = 'admin'").run(hashPassword(envAdminPw));
    }
    db.prepare("UPDATE users SET avatar_url = '/assets/kawaii/roles/role_3.png', avatar_frame = 'detective_gold', equipped_title = '创世馆长', badges_json = '[\"founder\",\"detective\",\"vip\"]' WHERE username = 'admin' AND (avatar_url IS NULL OR avatar_url = '')").run();
    db.prepare("UPDATE users SET avatar_url = '/assets/kawaii/roles/role_1.png', avatar_frame = 'sakura', equipped_title = '王牌推理官', badges_json = '[\"detective\",\"reviewer\"]' WHERE username = 'detective_lin' AND (avatar_url IS NULL OR avatar_url = '')").run();
    db.prepare("UPDATE users SET avatar_url = '/assets/kawaii/roles/role_2.png', avatar_frame = 'neon_cyber', equipped_title = '游乐场冠军', badges_json = '[\"arcade_ace\",\"newbie\"]' WHERE username = 'arcade_momo' AND (avatar_url IS NULL OR avatar_url = '')").run();
  }
  db.prepare("UPDATE users SET avatar_url = REPLACE(avatar_url, '.svg', '.png') WHERE avatar_url LIKE '/assets/kawaii/roles/%.svg'").run();

  // Seed game_reviews if empty
  const revCount = db.prepare("SELECT COUNT(*) AS c FROM game_reviews").get().c;
  if (revCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const lin = db.prepare("SELECT id FROM users WHERE username = 'detective_lin'").get();
    const momo = db.prepare("SELECT id FROM users WHERE username = 'arcade_momo'").get();
    if (admin && lin && momo) {
      const ins = db.prepare("INSERT INTO game_reviews (game_slug, user_id, rating, content) VALUES (?, ?, ?, ?)");
      ins.run("ember-clock-survivor", momo.id, 5, "节奏非常爽快！60分钟一局刚刚好，WebGL 版打开就能玩。");
      ins.run("ember-clock-survivor", lin.id, 5, "美术和打击感都很在线，发条飞刃进化后清屏超解压。");
      ins.run("01_cathedraloffallingstars", lin.id, 5, "8幕长篇剧情信息量很足，4个结局伏笔回收得不错！");
      ins.run("ember_crucible", admin.id, 5, "24条炼金元素连锁反应非常上头，纯离线无内购好评。");
      ins.run("tidelantern-deckrun", momo.id, 4, "牌组构筑很有策略深度，希望后续多加几张遗物卡。");
      ins.run("sunstone-vault-dash", lin.id, 5, "3D低多边形光影很舒服，速通手感一流。");
    }
  }
}

seedDatabase();


// v4 Hobbyist Forum, 印迹, 印记 & VRChat Seeds
(function seedV4() {
  db.prepare("INSERT OR IGNORE INTO forum_boards (slug, name, description, icon, sort_order) VALUES (?, ?, ?, ?, ?)").run(
    "lounge", "茶话闲聊", "贝克街茶话会：日常摸鱼、签到打卡与同好闲聊", "☕", 3
  );
  db.prepare("INSERT OR IGNORE INTO forum_boards (slug, name, description, icon, sort_order) VALUES (?, ?, ?, ?, ?)").run(
    "vrc", "VRChat 地图馆", "VRC 地图打卡、聚会合影与世界制作心得", "🌐", 4
  );
  db.prepare("UPDATE forum_boards SET name = '游戏交流与攻略' WHERE slug = 'guides'").run();

  const fpCount = db.prepare("SELECT COUNT(*) AS c FROM footprints").get().c;
  if (fpCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const lin = db.prepare("SELECT id FROM users WHERE username = 'detective_lin'").get();
    const momo = db.prepare("SELECT id FROM users WHERE username = 'arcade_momo'").get();
    if (admin && lin && momo) {
      const insFp = db.prepare("INSERT INTO footprints (user_id, mood, content, location_tag, likes_count, replies_count) VALUES (?, ?, ?, ?, ?, ?)");
      const f1 = insFp.run(admin.id, "摸鱼", "把主页改成了以论坛和印迹为主的同好小站！大家有好玩的推理脑洞或者 VRC 地图都欢迎发上来~", "贝克街茶话会", 12, 1).lastInsertRowid;
      insFp.run(lin.id, "推理中", "刚把《午夜庄园》第二案的时间线盘顺了，原来女仆的证词里藏了一个小彩蛋。", "午夜庄园", 8, 0);
      insFp.run(momo.id, "VRC打卡", "昨晚在宿舍重建世界里挂机听雨声，氛围太治愈了！", "Dorm Reconstruction", 9, 0);
      insFp.run(admin.id, "3D漫游", "把 4 款 3D WebGL 作品直接嵌进了站内 3D 展厅，打开浏览器就能逛，不用再跳转了。", "3D 展厅", 7, 0);
      db.prepare("INSERT INTO footprint_comments (footprint_id, user_id, content) VALUES (?, ?, ?)").run(f1, lin.id, "太喜欢这种氛围了！印迹功能很像以前逛推理学院的感觉。");
    }
  }

  const vrcCount = db.prepare("SELECT COUNT(*) AS c FROM vrc_worlds").get().c;
  if (vrcCount === 0) {
    const insV = db.prepare("INSERT INTO vrc_worlds (title, subtitle, world_url, world_id, category, cover_url, panorama_url, description, tags, visits_count, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    insV.run("温馨宿舍重建", "Dorm Reconstruction", "https://vrchat.com/home/worlds", "", "温馨居所", "/assets/vrc/dorm_cover.jpg", "/assets/vrc/dorm_360.jpg", "1:1 写实氛围宿舍空间重建，支持 360° 全景网页预览与 VRChat 联机挂机。", "写实,挂机,360全景", 42, 1);
    insV.run("琥珀湖畔暖锅小屋", "Amberlake Fondue", "https://vrchat.com/home/worlds", "", "休闲聚会", "/assets/vrc/amberlake.svg", "", "湖畔木屋与暖冬火锅聚会世界，适合朋友连麦聊天。", "聚会,暖冬,木屋", 28, 2);
    insV.run("猫爬架树屋世界", "ModelWorldCatTree", "https://vrchat.com/home/worlds", "", "奇幻探索", "/assets/vrc/cattree.svg", "", "围绕巨型猫爬架与树屋搭建的童话立体空间。", "萌系,树屋,拍照", 35, 3);
    insV.run("阈限空间回廊", "Liminal Space Room", "https://vrchat.com/home/worlds", "", "阈限空间", "/assets/vrc/liminal.svg", "", "微光长廊与梦核空间探索地图，适合拍氛围感照片。", "梦核,阈限,探索", 19, 4);
    insV.run("2025 同好小屋", "2025 Bilibili House", "https://vrchat.com/home/worlds", "", "温馨居所", "/assets/vrc/bilibilihouse.svg", "", "带有音乐播放器与投影幕布的二次元同好聚会客厅。", "客厅,影音,同好", 24, 5);
    insV.run("ROKO 王国", "ROKO Kingdom", "https://vrchat.com/home/worlds", "", "奇幻探索", "/assets/vrc/roko.svg", "", "奇幻风格生态聚落与史莱姆主题探索地图。", "奇幻,冒险,打卡", 31, 6);
  }
  db.prepare("UPDATE users SET bio = '梧桐游研社创始人 / 独立游戏制作人，专注 VRChat 世界与 2D/3D 独立游戏创作。' WHERE username = 'admin' AND bio LIKE '%独立游戏与 2D/3D%'").run();

  const grpCount = db.prepare("SELECT COUNT(*) AS c FROM chat_groups").get().c;
  if (grpCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const lin = db.prepare("SELECT id FROM users WHERE username = 'detective_lin'").get();
    const momo = db.prepare("SELECT id FROM users WHERE username = 'arcade_momo'").get();
    if (admin && lin && momo) {
      const gId = db.prepare("INSERT INTO chat_groups (name, description, owner_id) VALUES (?, ?, ?)").run(
        "梧桐 VRC 跑图大厅",
        "日常约跑图、分享世界链接与改模互助",
        admin.id
      ).lastInsertRowid;
      const insM = db.prepare("INSERT OR IGNORE INTO chat_group_members (group_id, user_id, role) VALUES (?, ?, ?)");
      insM.run(gId, admin.id, "owner");
      insM.run(gId, lin.id, "member");
      insM.run(gId, momo.id, "member");
      const insGm = db.prepare("INSERT INTO chat_group_messages (group_id, sender_id, content, msg_type) VALUES (?, ?, ?, 'text')");
      insGm.run(gId, admin.id, "欢迎来到梧桐 VRC 跑图大厅！大家可以在这里约跑图、发图或者戳一戳~");
      insGm.run(gId, lin.id, "今晚有人一起去温馨宿舍重建挂机听雨吗？");
    }
  }

  const frCount = db.prepare("SELECT COUNT(*) AS c FROM friend_requests").get().c;
  if (frCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const lin = db.prepare("SELECT id FROM users WHERE username = 'detective_lin'").get();
    if (admin && lin) {
      db.prepare("INSERT INTO friend_requests (from_user_id, to_user_id, message, vrc_id_snapshot, status) VALUES (?, ?, ?, ?, 'accepted')").run(
        lin.id, admin.id, "一起跑图加个 VRC 好友~", "Lin_Baker"
      );
    }
  }

  for (const u of db.prepare("SELECT id, invite_code FROM users").all()) {
    if (!u.invite_code) {
      const code = `WT${crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 4)}${u.id}`;
      db.prepare("UPDATE users SET invite_code = ? WHERE id = ?").run(code, u.id);
    }
  }
  db.prepare("UPDATE users SET vip_until = '2099-12-31' WHERE username = 'admin' AND (vip_until IS NULL OR vip_until = '')").run();
  db.prepare("INSERT OR IGNORE INTO redeem_codes (code, points_amount, vip_days, max_uses) VALUES ('WUTONG2026', 100, 0, 999)").run();

  const liveCount = db.prepare("SELECT COUNT(*) AS c FROM live_streams").get().c;
  if (liveCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    if (admin) {
      db.prepare(
        "INSERT INTO live_streams (user_id, title, platform, stream_url, embed_url, vrc_world_url, cover_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'live')"
      ).run(
        admin.id,
        "梧桐 VRC 跑图实况间 · 温馨宿舍重建挂机听雨",
        "bilibili",
        "https://live.bilibili.com/",
        "",
        "https://vrchat.com/home/worlds",
        "/assets/vrc/dorm_cover.jpg"
      );
    }
  }
})();

(function migrateDeAiCopy() {
  db.prepare("UPDATE forum_posts SET title = '【置顶】欢迎来玩，自研小游戏和 VRC 地图都放这了', content = '平时做的一些 2D/3D 小游戏、VRC 跑图日常和改模坑都整理在这个小站里了。\n\n想直接玩的可以点上面「3D与小游戏」里的免费试玩，不用下包；有好玩的 VRC 地图也欢迎发帖甩个链接。' WHERE title LIKE '%欢迎来到梧桐%' OR title LIKE '%上线分发%'").run();
  db.prepare("UPDATE forum_posts SET title = '午夜庄园第 2 案：书房钟表停在 11:40，谁在说谎？', content = '刚把《午夜庄园》第二案打通，几个时间点对不上：\n- 管家说 11:30 在酒窖清点红酒，但袖口沾了壁炉灰。\n- 大小姐说 11:35 听到走廊有高跟鞋声，可女仆当时穿的是软底布鞋。\n你们第一轮一般投谁？' WHERE title LIKE '%午夜庄园第 2 案%'").run();
  db.prepare("UPDATE forum_posts SET title = '《余烬钟表匠》前 15 分钟顺手一点的拿法', content = '打了几局觉得开局先拿发条飞刃配余烬扩散比较稳，移速点到 2 级后绕着边上的铜钟转圈基本不会漏怪。' WHERE title LIKE '%余烬钟表匠%前15分钟%'").run();
  db.prepare("UPDATE forum_posts SET title = '《坠星圣堂》4 个结局的触发点记一下', content = '第 4 幕上观星台之前，记得先去钟楼温室把 3 枚星核碎片拿齐，不然进不去隐藏线。' WHERE title LIKE '%坠星圣堂%触发条件%'").run();
  db.prepare("UPDATE forum_posts SET title = '《炽炉星界》火+油+雷电连锁实机截图', content = '纯单机 3D 沙盒《炽炉星界》的 Win64 包也放上来了，没事可以试试把油泼到雷电柱旁边点着。' WHERE title LIKE '%炽炉星界%炼金规则%'").run();
  db.prepare("UPDATE forum_posts SET title = '网页版音效挺清脆的，能不能加个按键提示', content = '试玩了《余烬钟表》和《密码终端》，按键反馈还挺顺手的，就是刚开始不知道哪个键放技能。' WHERE title LIKE '%网页版游戏音效%'").run();
  db.prepare("UPDATE forum_posts SET title = '【VRC 跑图】温馨宿舍重建 360° 全景传上来了，欢迎晒镜前合照', content = 'VRC 地图馆里传了《温馨宿舍重建》的 360° 全景图，平时在 VRC 里拍到的镜前合照、改模日常或者想安利的氛围图都可以发这。' WHERE title LIKE '%温馨宿舍重建 360%'").run();

  db.prepare("UPDATE footprints SET mood = '摸鱼', content = '把首页改成了同好小站，平时跑 VRC 拍的照或者想聊的游戏都可以直接发动态~' WHERE content LIKE '%以论坛和印迹为主%'").run();
  db.prepare("UPDATE footprints SET mood = '过关了', content = '终于把《午夜庄园》第二案的时间线盘顺了，女仆那句证词差点把我绕进去。' WHERE content LIKE '%时间线盘顺了%'").run();
  db.prepare("UPDATE footprints SET mood = 'VRC挂机', content = '昨晚在宿舍重建世界里挂机听雨声，顺便改了半小时衣服穿模。' WHERE content LIKE '%氛围太治愈了%'").run();
  db.prepare("UPDATE footprints SET mood = '更新', content = '把几款 WebGL 小游戏直接嵌进站里了，浏览器点开就能试玩。' WHERE content LIKE '%4 款 3D WebGL 作品%'").run();
  db.prepare("UPDATE footprint_comments SET content = '有以前逛老论坛那味了，没事来刷刷动态挺舒服。' WHERE content LIKE '%太喜欢这种氛围了%'").run();
})();

(function seedProfileAndRankings() {
  const admin = db.prepare("SELECT id, playtime_seconds, charm FROM users WHERE username = 'admin'").get();
  const lin = db.prepare("SELECT id, playtime_seconds, charm FROM users WHERE username = 'detective_lin'").get();
  const momo = db.prepare("SELECT id, playtime_seconds, charm FROM users WHERE username = 'arcade_momo'").get();
  if (!admin || !lin || !momo) return;

  const sessCount = db.prepare("SELECT COUNT(*) AS c FROM game_play_sessions").get().c;
  if (sessCount === 0) {
    const insS = db.prepare(
      "INSERT INTO game_play_sessions (user_id, game_id, game_title, duration_sec, score, result, detail_text) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    insS.run(admin.id, "tidelantern-duel", "潮灯牌律：深海速局", 1440, 1420, "win", "3连胜 · 剩余生命 28");
    insS.run(admin.id, "sunstone-vault-dash", "日石圣殿速通 3D", 1080, 960, "win", "3D速通通关");
    insS.run(admin.id, "nightfall-deduction", "午夜庄园：谁是卧底", 840, 880, "win", "2案全破");
    insS.run(lin.id, "nightfall-deduction", "午夜庄园：谁是卧底", 1320, 980, "win", "3案全破 · 零失误指认");
    insS.run(lin.id, "ember-clock-arcade", "余烬钟表：60秒极速幸存", 780, 1850, "completed", "坚持 54s · Lv.6");
    insS.run(lin.id, "cipher-breaker", "推理终端：密匙破译", 420, 740, "win", "5步破译成功");
    insS.run(momo.id, "ember-clock-arcade", "余烬钟表：60秒极速幸存", 1620, 2480, "win", "坚持 60s · 击破 142 个发条哨兵");
    insS.run(momo.id, "cipher-breaker", "推理终端：密匙破译", 660, 860, "win", "困难模式 4 步破译");
    insS.run(momo.id, "tidelantern-duel", "潮灯牌律：深海速局", 360, 620, "loss", "第3关惜败");
  }

  for (const u of [admin, lin, momo]) {
    if (!u.playtime_seconds) {
      const agg = db.prepare(
        "SELECT COALESCE(SUM(duration_sec), 0) AS sec, COUNT(*) AS m, COALESCE(SUM(CASE WHEN result='win' THEN 1 ELSE 0 END), 0) AS w FROM game_play_sessions WHERE user_id = ?"
      ).get(u.id);
      db.prepare("UPDATE users SET playtime_seconds = ?, matches_count = ?, wins_count = ? WHERE id = ?").run(
        agg.sec, agg.m, agg.w, u.id
      );
    }
  }

  if (!admin.charm) {
    db.prepare("UPDATE users SET charm = 320, profile_views = 158, guild_name = '贝克街推理社', birthday = '05-18', partner_name = '戚风' WHERE id = ?").run(admin.id);
    db.prepare("UPDATE users SET charm = 245, profile_views = 112, guild_name = '贝克街推理社', birthday = '11-03', partner_name = '墨墨子' WHERE id = ?").run(lin.id);
    db.prepare("UPDATE users SET charm = 190, profile_views = 89, guild_name = '余烬游乐场', birthday = '08-22', partner_name = '林侦探' WHERE id = ?").run(momo.id);
  }

  const gbCount = db.prepare("SELECT COUNT(*) AS c FROM profile_guestbook").get().c;
  if (gbCount === 0) {
    const insG = db.prepare("INSERT INTO profile_guestbook (profile_user_id, author_id, content, gift_type) VALUES (?, ?, ?, ?)");
    insG.run(admin.id, lin.id, "馆长的新版社区太舒服了！送一朵小红花~", "flower");
    insG.run(admin.id, momo.id, "3D 展厅的速通手感很棒，继续加油！", "");
    insG.run(lin.id, momo.id, "午夜庄园第三案求带飞！", "tea");
  }

  const visCount = db.prepare("SELECT COUNT(*) AS c FROM profile_visitors").get().c;
  if (visCount === 0) {
    const insVis = db.prepare("INSERT OR IGNORE INTO profile_visitors (profile_user_id, visitor_id) VALUES (?, ?)");
    insVis.run(admin.id, lin.id);
    insVis.run(admin.id, momo.id);
    insVis.run(lin.id, admin.id);
    insVis.run(lin.id, momo.id);
    insVis.run(momo.id, lin.id);
  }

  const folCount = db.prepare("SELECT COUNT(*) AS c FROM user_follows").get().c;
  if (folCount === 0) {
    const insF = db.prepare("INSERT OR IGNORE INTO user_follows (follower_id, following_id) VALUES (?, ?)");
    insF.run(lin.id, admin.id);
    insF.run(admin.id, lin.id);
    insF.run(momo.id, admin.id);
    insF.run(momo.id, lin.id);
  }

  const favCount = db.prepare("SELECT COUNT(*) AS c FROM post_favorites").get().c;
  if (favCount === 0) {
    const firstPosts = db.prepare("SELECT id FROM forum_posts ORDER BY id ASC LIMIT 2").all();
    const insFav = db.prepare("INSERT OR IGNORE INTO post_favorites (user_id, post_id) VALUES (?, ?)");
    for (const p of firstPosts) {
      insFav.run(lin.id, p.id);
      insFav.run(momo.id, p.id);
      db.prepare("UPDATE forum_posts SET favorites_count = (SELECT COUNT(*) FROM post_favorites WHERE post_id = ?) WHERE id = ?").run(p.id, p.id);
    }
  }

  const dmCount = db.prepare("SELECT COUNT(*) AS c FROM direct_messages").get().c;
  if (dmCount === 0) {
    const insDm = db.prepare("INSERT INTO direct_messages (sender_id, receiver_id, content, is_read) VALUES (?, ?, ?, ?)");
    insDm.run(lin.id, admin.id, "馆长好！新版个人主页和排行榜上线后超有同好社区那味了~", 0);
    insDm.run(admin.id, lin.id, "谢谢支持！有新的 VRC 跑图和游戏思路随时发私信或者发帖交流~", 1);
  }
  db.prepare("UPDATE users SET bio = '梧桐游研社创始人 / 独立游戏制作人，专注 VRChat 世界与 2D/3D 独立游戏创作。' WHERE username = 'admin' AND bio LIKE '%独立游戏与 2D/3D%'").run();

  const grpCount = db.prepare("SELECT COUNT(*) AS c FROM chat_groups").get().c;
  if (grpCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const lin = db.prepare("SELECT id FROM users WHERE username = 'detective_lin'").get();
    const momo = db.prepare("SELECT id FROM users WHERE username = 'arcade_momo'").get();
    if (admin && lin && momo) {
      const gId = db.prepare("INSERT INTO chat_groups (name, description, owner_id) VALUES (?, ?, ?)").run(
        "梧桐 VRC 跑图大厅",
        "日常约跑图、分享世界链接与改模互助",
        admin.id
      ).lastInsertRowid;
      const insM = db.prepare("INSERT OR IGNORE INTO chat_group_members (group_id, user_id, role) VALUES (?, ?, ?)");
      insM.run(gId, admin.id, "owner");
      insM.run(gId, lin.id, "member");
      insM.run(gId, momo.id, "member");
      const insGm = db.prepare("INSERT INTO chat_group_messages (group_id, sender_id, content, msg_type) VALUES (?, ?, ?, 'text')");
      insGm.run(gId, admin.id, "欢迎来到梧桐 VRC 跑图大厅！大家可以在这里约跑图、发图或者戳一戳~");
      insGm.run(gId, lin.id, "今晚有人一起去温馨宿舍重建挂机听雨吗？");
    }
  }

  const frCount = db.prepare("SELECT COUNT(*) AS c FROM friend_requests").get().c;
  if (frCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const lin = db.prepare("SELECT id FROM users WHERE username = 'detective_lin'").get();
    if (admin && lin) {
      db.prepare("INSERT INTO friend_requests (from_user_id, to_user_id, message, vrc_id_snapshot, status) VALUES (?, ?, ?, ?, 'accepted')").run(
        lin.id, admin.id, "一起跑图加个 VRC 好友~", "Lin_Baker"
      );
    }
  }

  for (const u of db.prepare("SELECT id, invite_code FROM users").all()) {
    if (!u.invite_code) {
      const code = `WT${crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 4)}${u.id}`;
      db.prepare("UPDATE users SET invite_code = ? WHERE id = ?").run(code, u.id);
    }
  }
  db.prepare("UPDATE users SET vip_until = '2099-12-31' WHERE username = 'admin' AND (vip_until IS NULL OR vip_until = '')").run();
  db.prepare("INSERT OR IGNORE INTO redeem_codes (code, points_amount, vip_days, max_uses) VALUES ('WUTONG2026', 100, 0, 999)").run();

  const liveCount = db.prepare("SELECT COUNT(*) AS c FROM live_streams").get().c;
  if (liveCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    if (admin) {
      db.prepare(
        "INSERT INTO live_streams (user_id, title, platform, stream_url, embed_url, vrc_world_url, cover_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'live')"
      ).run(
        admin.id,
        "梧桐 VRC 跑图实况间 · 温馨宿舍重建挂机听雨",
        "bilibili",
        "https://live.bilibili.com/",
        "",
        "https://vrchat.com/home/worlds",
        "/assets/vrc/dorm_cover.jpg"
      );
    }
  }
})();

(function migrateDeAiCopy() {
  db.prepare("UPDATE forum_posts SET title = '【置顶】欢迎来玩，自研小游戏和 VRC 地图都放这了', content = '平时做的一些 2D/3D 小游戏、VRC 跑图日常和改模坑都整理在这个小站里了。\n\n想直接玩的可以点上面「3D与小游戏」里的免费试玩，不用下包；有好玩的 VRC 地图也欢迎发帖甩个链接。' WHERE title LIKE '%欢迎来到梧桐%' OR title LIKE '%上线分发%'").run();
  db.prepare("UPDATE forum_posts SET title = '午夜庄园第 2 案：书房钟表停在 11:40，谁在说谎？', content = '刚把《午夜庄园》第二案打通，几个时间点对不上：\n- 管家说 11:30 在酒窖清点红酒，但袖口沾了壁炉灰。\n- 大小姐说 11:35 听到走廊有高跟鞋声，可女仆当时穿的是软底布鞋。\n你们第一轮一般投谁？' WHERE title LIKE '%午夜庄园第 2 案%'").run();
  db.prepare("UPDATE forum_posts SET title = '《余烬钟表匠》前 15 分钟顺手一点的拿法', content = '打了几局觉得开局先拿发条飞刃配余烬扩散比较稳，移速点到 2 级后绕着边上的铜钟转圈基本不会漏怪。' WHERE title LIKE '%余烬钟表匠%前15分钟%'").run();
  db.prepare("UPDATE forum_posts SET title = '《坠星圣堂》4 个结局的触发点记一下', content = '第 4 幕上观星台之前，记得先去钟楼温室把 3 枚星核碎片拿齐，不然进不去隐藏线。' WHERE title LIKE '%坠星圣堂%触发条件%'").run();
  db.prepare("UPDATE forum_posts SET title = '《炽炉星界》火+油+雷电连锁实机截图', content = '纯单机 3D 沙盒《炽炉星界》的 Win64 包也放上来了，没事可以试试把油泼到雷电柱旁边点着。' WHERE title LIKE '%炽炉星界%炼金规则%'").run();
  db.prepare("UPDATE forum_posts SET title = '网页版音效挺清脆的，能不能加个按键提示', content = '试玩了《余烬钟表》和《密码终端》，按键反馈还挺顺手的，就是刚开始不知道哪个键放技能。' WHERE title LIKE '%网页版游戏音效%'").run();
  db.prepare("UPDATE forum_posts SET title = '【VRC 跑图】温馨宿舍重建 360° 全景传上来了，欢迎晒镜前合照', content = 'VRC 地图馆里传了《温馨宿舍重建》的 360° 全景图，平时在 VRC 里拍到的镜前合照、改模日常或者想安利的氛围图都可以发这。' WHERE title LIKE '%温馨宿舍重建 360%'").run();

  db.prepare("UPDATE footprints SET mood = '摸鱼', content = '把首页改成了同好小站，平时跑 VRC 拍的照或者想聊的游戏都可以直接发动态~' WHERE content LIKE '%以论坛和印迹为主%'").run();
  db.prepare("UPDATE footprints SET mood = '过关了', content = '终于把《午夜庄园》第二案的时间线盘顺了，女仆那句证词差点把我绕进去。' WHERE content LIKE '%时间线盘顺了%'").run();
  db.prepare("UPDATE footprints SET mood = 'VRC挂机', content = '昨晚在宿舍重建世界里挂机听雨声，顺便改了半小时衣服穿模。' WHERE content LIKE '%氛围太治愈了%'").run();
  db.prepare("UPDATE footprints SET mood = '更新', content = '把几款 WebGL 小游戏直接嵌进站里了，浏览器点开就能试玩。' WHERE content LIKE '%4 款 3D WebGL 作品%'").run();
  db.prepare("UPDATE footprint_comments SET content = '有以前逛老论坛那味了，没事来刷刷动态挺舒服。' WHERE content LIKE '%太喜欢这种氛围了%'").run();
})();

(function migrateVrcAndCleanCopy() {
  db.prepare("INSERT OR IGNORE INTO forum_boards (slug, name, description, icon, sort_order) VALUES (?, ?, ?, ?, ?)").run(
    "vrc_avatar", "VRC 改模与拍照", "Avatar 改模、镜前合照、Unity/Blender 心得与晒图", "📷", 3
  );
  db.prepare("UPDATE forum_boards SET name = '站内公告' WHERE slug = 'announcements'").run();
  db.prepare("UPDATE forum_boards SET name = 'VRC 地图与跑图', sort_order = 2 WHERE slug = 'vrc'").run();
  db.prepare("UPDATE forum_boards SET name = '脑洞与解谜', description = '剧情复盘、逻辑谜题与玩家出题', sort_order = 6 WHERE slug = 'deduction'").run();

  db.prepare("UPDATE users SET guild_name = '梧桐游研社' WHERE guild_name = '贝克街推理社'").run();
  db.prepare("UPDATE users SET equipped_title = '跑图摄影师' WHERE equipped_title = '王牌推理官'").run();
  db.prepare("UPDATE users SET favorite_tags = REPLACE(favorite_tags, '推理派对', 'VRChat跑图') WHERE favorite_tags LIKE '%推理派对%'").run();
  db.prepare("UPDATE users SET bio = REPLACE(REPLACE(bio, '梧桐推理游研社', '梧桐游研社'), '推理派对', 'VRChat 世界与独立游戏') WHERE bio LIKE '%推理%'").run();

  db.prepare("UPDATE users SET vrc_name = 'Wutong_Chiffon', vrc_rank = 'Trusted User', vrc_status = 'Join Me', vrc_device = 'PCVR · 全追' WHERE username = 'admin' AND (vrc_name IS NULL OR vrc_name = '')").run();
  db.prepare("UPDATE users SET vrc_name = 'Lin_Baker', vrc_rank = 'Known User', vrc_status = 'Active', vrc_device = 'PCVR' WHERE username = 'detective_lin' AND (vrc_name IS NULL OR vrc_name = '')").run();
  db.prepare("UPDATE users SET vrc_name = 'Momo_VRC', vrc_rank = 'User', vrc_status = 'Join Me', vrc_device = 'Quest / PC' WHERE username = 'arcade_momo' AND (vrc_name IS NULL OR vrc_name = '')").run();

  db.prepare("UPDATE forum_posts SET title = REPLACE(REPLACE(title, '梧桐推理游研社', '梧桐游研社'), '【推理挑战】', '【谜案挑战】'), content = REPLACE(REPLACE(content, '推理交流社区', 'VRC 与独立游戏同好社区'), '《推理终端》', '《密码终端》') WHERE title LIKE '%推理%' OR content LIKE '%推理%'").run();
  db.prepare("UPDATE footprints SET mood = 'VRC跑图' WHERE mood LIKE '%推理%'").run();
  db.prepare("UPDATE footprints SET content = REPLACE(content, '推理脑洞', 'VRC 打卡和游戏脑洞') WHERE content LIKE '%推理%'").run();
  db.prepare("UPDATE footprint_comments SET content = REPLACE(content, '以前逛推理学院的感觉', '老同好社区的温暖氛围') WHERE content LIKE '%推理学院%'").run();
  db.prepare("UPDATE direct_messages SET content = REPLACE(REPLACE(content, '超有推理学院那味了', '超有同好社区那味了'), '推理谜案思路', 'VRC 跑图和游戏思路') WHERE content LIKE '%推理%'").run();
  db.prepare("UPDATE game_play_sessions SET game_title = '密码终端：密匙破译' WHERE game_title = '推理终端：密匙破译'").run();

  const vrcAvatarPosts = db.prepare("SELECT COUNT(*) AS c FROM forum_posts WHERE board_slug = 'vrc_avatar'").get().c;
  if (vrcAvatarPosts === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    if (admin) {
      db.prepare(
        "INSERT INTO forum_posts (board_slug, author_id, title, content, tags, is_pinned, views, likes_count, replies_count) VALUES (?, ?, ?, ?, ?, 0, 86, 12, 0)"
      ).run(
        "vrc_avatar",
        admin.id,
        "【VRC 跑图打卡】温馨宿舍重建 360° 全景上线！欢迎来晒你的镜前合照",
        "VRC 地图馆已经上线了《温馨宿舍重建》的 360° 全景预览，大家在 VRChat 里拍到的镜前合照、改模日常或者推荐的氛围地图都欢迎发在这个板块~",
        "VRChat,跑图,镜前合照"
      );
    }
  }
  db.prepare("UPDATE users SET bio = '梧桐游研社创始人 / 独立游戏制作人，专注 VRChat 世界与 2D/3D 独立游戏创作。' WHERE username = 'admin' AND bio LIKE '%独立游戏与 2D/3D%'").run();

  const grpCount = db.prepare("SELECT COUNT(*) AS c FROM chat_groups").get().c;
  if (grpCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const lin = db.prepare("SELECT id FROM users WHERE username = 'detective_lin'").get();
    const momo = db.prepare("SELECT id FROM users WHERE username = 'arcade_momo'").get();
    if (admin && lin && momo) {
      const gId = db.prepare("INSERT INTO chat_groups (name, description, owner_id) VALUES (?, ?, ?)").run(
        "梧桐 VRC 跑图大厅",
        "日常约跑图、分享世界链接与改模互助",
        admin.id
      ).lastInsertRowid;
      const insM = db.prepare("INSERT OR IGNORE INTO chat_group_members (group_id, user_id, role) VALUES (?, ?, ?)");
      insM.run(gId, admin.id, "owner");
      insM.run(gId, lin.id, "member");
      insM.run(gId, momo.id, "member");
      const insGm = db.prepare("INSERT INTO chat_group_messages (group_id, sender_id, content, msg_type) VALUES (?, ?, ?, 'text')");
      insGm.run(gId, admin.id, "欢迎来到梧桐 VRC 跑图大厅！大家可以在这里约跑图、发图或者戳一戳~");
      insGm.run(gId, lin.id, "今晚有人一起去温馨宿舍重建挂机听雨吗？");
    }
  }

  const frCount = db.prepare("SELECT COUNT(*) AS c FROM friend_requests").get().c;
  if (frCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    const lin = db.prepare("SELECT id FROM users WHERE username = 'detective_lin'").get();
    if (admin && lin) {
      db.prepare("INSERT INTO friend_requests (from_user_id, to_user_id, message, vrc_id_snapshot, status) VALUES (?, ?, ?, ?, 'accepted')").run(
        lin.id, admin.id, "一起跑图加个 VRC 好友~", "Lin_Baker"
      );
    }
  }

  for (const u of db.prepare("SELECT id, invite_code FROM users").all()) {
    if (!u.invite_code) {
      const code = `WT${crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 4)}${u.id}`;
      db.prepare("UPDATE users SET invite_code = ? WHERE id = ?").run(code, u.id);
    }
  }
  db.prepare("UPDATE users SET vip_until = '2099-12-31' WHERE username = 'admin' AND (vip_until IS NULL OR vip_until = '')").run();
  db.prepare("INSERT OR IGNORE INTO redeem_codes (code, points_amount, vip_days, max_uses) VALUES ('WUTONG2026', 100, 0, 999)").run();

  const liveCount = db.prepare("SELECT COUNT(*) AS c FROM live_streams").get().c;
  if (liveCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
    if (admin) {
      db.prepare(
        "INSERT INTO live_streams (user_id, title, platform, stream_url, embed_url, vrc_world_url, cover_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'live')"
      ).run(
        admin.id,
        "梧桐 VRC 跑图实况间 · 温馨宿舍重建挂机听雨",
        "bilibili",
        "https://live.bilibili.com/",
        "",
        "https://vrchat.com/home/worlds",
        "/assets/vrc/dorm_cover.jpg"
      );
    }
  }
})();

(function migrateDeAiCopy() {
  db.prepare("UPDATE forum_posts SET title = '【置顶】欢迎来玩，自研小游戏和 VRC 地图都放这了', content = '平时做的一些 2D/3D 小游戏、VRC 跑图日常和改模坑都整理在这个小站里了。\n\n想直接玩的可以点上面「3D与小游戏」里的免费试玩，不用下包；有好玩的 VRC 地图也欢迎发帖甩个链接。' WHERE title LIKE '%欢迎来到梧桐%' OR title LIKE '%上线分发%'").run();
  db.prepare("UPDATE forum_posts SET title = '午夜庄园第 2 案：书房钟表停在 11:40，谁在说谎？', content = '刚把《午夜庄园》第二案打通，几个时间点对不上：\n- 管家说 11:30 在酒窖清点红酒，但袖口沾了壁炉灰。\n- 大小姐说 11:35 听到走廊有高跟鞋声，可女仆当时穿的是软底布鞋。\n你们第一轮一般投谁？' WHERE title LIKE '%午夜庄园第 2 案%'").run();
  db.prepare("UPDATE forum_posts SET title = '《余烬钟表匠》前 15 分钟顺手一点的拿法', content = '打了几局觉得开局先拿发条飞刃配余烬扩散比较稳，移速点到 2 级后绕着边上的铜钟转圈基本不会漏怪。' WHERE title LIKE '%余烬钟表匠%前15分钟%'").run();
  db.prepare("UPDATE forum_posts SET title = '《坠星圣堂》4 个结局的触发点记一下', content = '第 4 幕上观星台之前，记得先去钟楼温室把 3 枚星核碎片拿齐，不然进不去隐藏线。' WHERE title LIKE '%坠星圣堂%触发条件%'").run();
  db.prepare("UPDATE forum_posts SET title = '《炽炉星界》火+油+雷电连锁实机截图', content = '纯单机 3D 沙盒《炽炉星界》的 Win64 包也放上来了，没事可以试试把油泼到雷电柱旁边点着。' WHERE title LIKE '%炽炉星界%炼金规则%'").run();
  db.prepare("UPDATE forum_posts SET title = '网页版音效挺清脆的，能不能加个按键提示', content = '试玩了《余烬钟表》和《密码终端》，按键反馈还挺顺手的，就是刚开始不知道哪个键放技能。' WHERE title LIKE '%网页版游戏音效%'").run();
  db.prepare("UPDATE forum_posts SET title = '【VRC 跑图】温馨宿舍重建 360° 全景传上来了，欢迎晒镜前合照', content = 'VRC 地图馆里传了《温馨宿舍重建》的 360° 全景图，平时在 VRC 里拍到的镜前合照、改模日常或者想安利的氛围图都可以发这。' WHERE title LIKE '%温馨宿舍重建 360%'").run();

  db.prepare("UPDATE footprints SET mood = '摸鱼', content = '把首页改成了同好小站，平时跑 VRC 拍的照或者想聊的游戏都可以直接发动态~' WHERE content LIKE '%以论坛和印迹为主%'").run();
  db.prepare("UPDATE footprints SET mood = '过关了', content = '终于把《午夜庄园》第二案的时间线盘顺了，女仆那句证词差点把我绕进去。' WHERE content LIKE '%时间线盘顺了%'").run();
  db.prepare("UPDATE footprints SET mood = 'VRC挂机', content = '昨晚在宿舍重建世界里挂机听雨声，顺便改了半小时衣服穿模。' WHERE content LIKE '%氛围太治愈了%'").run();
  db.prepare("UPDATE footprints SET mood = '更新', content = '把几款 WebGL 小游戏直接嵌进站里了，浏览器点开就能试玩。' WHERE content LIKE '%4 款 3D WebGL 作品%'").run();
  db.prepare("UPDATE footprint_comments SET content = '有以前逛老论坛那味了，没事来刷刷动态挺舒服。' WHERE content LIKE '%太喜欢这种氛围了%'").run();
})();


// v51 Seed starter community events if empty
(function seedEvents() {
  const cnt = db.prepare("SELECT COUNT(*) AS c FROM community_events").get().c;
  if (cnt > 0) return;
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").get()
    || db.prepare("SELECT id FROM users ORDER BY id ASC LIMIT 1").get();
  if (!admin) return;
  const ins = db.prepare(
    "INSERT INTO community_events (host_id, title, category, event_time, location, description, reward_points) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );
  ins.run(admin.id, "周末 VRChat 夜间跑图 & 镜前合影", "VRC跑图", "本周六 21:00", "VRChat 社团房 (Friends+)", "一起逛最新高分风景与解密世界，结尾统一镜前大合影！新手、Desktop、PCVR 全部欢迎，报名后可在下方留言留 VRC ID 方便拉人。", 15);
  ins.run(admin.id, "相弈象棋 · 社员周末水友赛", "象棋比赛", "本周日 20:00", "站内 /xiangqi 象棋大厅", "10分钟快棋瑞士制切磋，无论萌新还是棋王都能来玩！报名参与即送积分，赛后可在复盘区交流棋路。", 15);
  ins.run(admin.id, "《数阵对决》& 网页小游戏联机夜", "游戏派对", "每周五 20:30", "站内 /games & 语音群", "集中试玩玩家自研作品《数阵对决》和站内 15 款免费小游戏，晒高分截图、写评价还能领双倍社区存在感~", 10);
  ins.run(admin.id, "新人破冰茶话会 · 扩列交友专场", "新人茶话", "每天 19:30 - 23:00", "印迹广场 & 偶遇划卡", "刚入社不知道找谁玩？来这里报名报个到，互相关注加好友、交换 VRC 名片，老社员在线带飞！", 10);
})();
