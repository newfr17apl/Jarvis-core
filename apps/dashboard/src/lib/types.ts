export type SocialPlatform = "x" | "youtube" | "instagram" | "snapchat" | "facebook";

export type AccountStatus = "connected" | "disconnected" | "pending" | "error";

export type TaskStatus =
  | "pending_approval"
  | "approved"
  | "rejected"
  | "queued"
  | "running"
  | "succeeded"
  | "failed";

export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface TopPost {
  id: string;
  title: string;
  excerpt: string;
  views: number;
  likes: number;
  comments: number;
  engagementRate: number;
  publishedAt: string;
  url?: string;
}

export interface TrendingItem {
  topic: string;
  momentum: string;
  note: string;
}

export interface AnalyticsPoint {
  date: string;
  followers: number;
  views: number;
  impressions: number;
  engagementRate: number;
}

export interface SocialAccount {
  id: string;
  platform: SocialPlatform;
  handle: string;
  displayName: string;
  niche: string;
  status: AccountStatus;
  isPlaceholder: boolean;
  profileUrl?: string;
  followers: number;
  followerDelta30d: number;
  views30d: number;
  engagementRate: number;
  monthlyRevenueUsd: number;
  revenueSourceLabel: string;
  credentialNote: string;
  history: AnalyticsPoint[];
  topPosts: TopPost[];
  trending: TrendingItem[];
}

export interface PlatformVariant {
  platform: SocialPlatform;
  caption: string;
  hashtags: string[];
  tone: string;
  maxChars: number;
  generator: "llm" | "fallback";
}

export interface ApprovalTask {
  id: string;
  action: "social.publish_post" | "social.delete_post" | "social.update_account";
  platform: SocialPlatform;
  riskLevel: RiskLevel;
  status: TaskStatus;
  summary: string;
  caption?: string;
  hashtags?: string[];
  mediaUrls?: string[];
  externalPostId?: string;
  requestedBy: string;
  createdAt: string;
  decidedAt?: string;
  rejectionReason?: string;
  isDemo: boolean;
}

export interface RevenueEntry {
  id: string;
  platform: SocialPlatform;
  date: string;
  source: string;
  amountUsd: number;
  isEstimated: boolean;
  isPlaceholder: boolean;
}

export interface DashboardData {
  mode: "demo" | "supabase";
  accounts: SocialAccount[];
  approvals: ApprovalTask[];
  revenue: RevenueEntry[];
}

export const PLATFORM_META: Record<
  SocialPlatform,
  { name: string; short: string; color: string; badgeBg: string; maxChars: number }
> = {
  x: {
    name: "X (Twitter)",
    short: "X",
    color: "#e2e8f0",
    badgeBg: "bg-slate-800 text-slate-100 border-slate-600",
    maxChars: 280,
  },
  youtube: {
    name: "YouTube",
    short: "YT",
    color: "#ef4444",
    badgeBg: "bg-red-950/80 text-red-300 border-red-700/60",
    maxChars: 5000,
  },
  instagram: {
    name: "Instagram",
    short: "IG",
    color: "#ec4899",
    badgeBg: "bg-pink-950/80 text-pink-300 border-pink-700/60",
    maxChars: 2200,
  },
  snapchat: {
    name: "Snapchat",
    short: "SC",
    color: "#facc15",
    badgeBg: "bg-yellow-950/80 text-yellow-300 border-yellow-700/60",
    maxChars: 250,
  },
  facebook: {
    name: "Facebook",
    short: "FB",
    color: "#3b82f6",
    badgeBg: "bg-blue-950/80 text-blue-300 border-blue-700/60",
    maxChars: 2000,
  },
};
