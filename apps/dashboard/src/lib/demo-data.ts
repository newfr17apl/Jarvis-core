import type {
  AnalyticsPoint,
  ApprovalTask,
  DashboardData,
  RevenueEntry,
  SocialAccount,
  SocialPlatform,
} from "./types";

function dateDaysAgo(daysAgo: number): string {
  const base = new Date("2027-01-01T00:00:00Z");
  base.setUTCDate(base.getUTCDate() - daysAgo);
  return base.toISOString().slice(0, 10);
}

function buildHistory(
  latestFollowers: number,
  dailyGrowth: number,
  baseViews: number,
  baseEng: number,
): AnalyticsPoint[] {
  const pts: AnalyticsPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const wave = ((29 - i) % 5) - 2;
    const followers = Math.max(0, Math.round(latestFollowers - i * dailyGrowth));
    const views = Math.max(100, Math.round(baseViews + wave * (baseViews * 0.08)));
    pts.push({
      date: dateDaysAgo(i),
      followers,
      views,
      impressions: Math.round(views * 2.15),
      engagementRate: Number((baseEng + wave * 0.14).toFixed(2)),
    });
  }
  return pts;
}

export function buildDemoDashboardData(): DashboardData {
  const accounts: SocialAccount[] = [
    {
      id: "demo-acc-x",
      platform: "x",
      handle: "@Macromannan7432",
      displayName: "Macro Mannan",
      niche: "Crypto & Global Macro (since 2015)",
      status: "connected",
      isPlaceholder: false,
      profileUrl: "https://x.com/Macromannan7432",
      followers: 1280,
      followerDelta30d: 340,
      views30d: 184200,
      engagementRate: 4.82,
      monthlyRevenueUsd: 426.5,
      revenueSourceLabel: "X Creator Revenue",
      credentialNote: "Worker ready for X API v2 (configure X_OAUTH2_ACCESS_TOKEN or OAuth 1.0a keys).",
      history: buildHistory(1280, 11, 6100, 4.82),
      topPosts: [
        {
          id: "x-p1",
          title: "Bought BTC at $250. 3 bulls, 3 bears — liquidity plumbing > headlines.",
          excerpt: "Every cycle people stare at the news ticker while global M2 and real yields quietly decide the trend.",
          views: 42800,
          likes: 1420,
          comments: 184,
          engagementRate: 5.9,
          publishedAt: "2026-12-29",
          url: "https://x.com/Macromannan7432",
        },
        {
          id: "x-p2",
          title: "India crypto tax vs global liquidity: what retail misses.",
          excerpt: "Position sizing matters more than chasing 5-minute candles.",
          views: 27400,
          likes: 890,
          comments: 112,
          engagementRate: 4.7,
          publishedAt: "2026-12-26",
        },
      ],
      trending: [
        { topic: "Global M2 vs BTC", momentum: "+68% mentions", note: "Macro accounts comparing 2027 liquidity impulse." },
        { topic: "RBI & India Crypto Framework", momentum: "+41% mentions", note: "Strong engagement from Indian finance audience." },
      ],
    },
    {
      id: "demo-acc-yt",
      platform: "youtube",
      handle: "@TwinkleSprinkleRhymes",
      displayName: "Twinkle Sprinkle Rhymes",
      niche: "Kids Rhymes, Full Videos & Shorts",
      status: "connected",
      isPlaceholder: false,
      profileUrl: "https://youtube.com/@TwinkleSprinkleRhymes",
      followers: 6420,
      followerDelta30d: 1290,
      views30d: 895400,
      engagementRate: 6.14,
      monthlyRevenueUsd: 1184.2,
      revenueSourceLabel: "YouTube Ad Revenue",
      credentialNote: "Worker ready for YouTube Data API v3 (configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN).",
      history: buildHistory(6420, 43, 29800, 6.14),
      topPosts: [
        {
          id: "yt-p1",
          title: "Twinkle Little Star — Bedtime Lullaby (Full HD)",
          excerpt: "Top evergreen full-length upload driving 62% of watch hours.",
          views: 248000,
          likes: 9400,
          comments: 0,
          engagementRate: 6.8,
          publishedAt: "2026-12-24",
        },
        {
          id: "yt-p2",
          title: "Counting 1 to 10 with Dancing Stars (Short)",
          excerpt: "High completion rate (91%) in YouTube Shorts shelf.",
          views: 162000,
          likes: 7120,
          comments: 0,
          engagementRate: 6.3,
          publishedAt: "2026-12-30",
        },
      ],
      trending: [
        { topic: "Bedtime Lullaby Compilations", momentum: "+54% watch time", note: "7:30 AM & 5:30 PM IST uploads perform best." },
        { topic: "Phonics Shorts (30s)", momentum: "+39% swipe-stay", note: "Strong parent replay rate." },
      ],
    },
    {
      id: "demo-acc-ig",
      platform: "instagram",
      handle: "@macromannan.sample",
      displayName: "Macro Mannan IG",
      niche: "Placeholder — Not Connected",
      status: "disconnected",
      isPlaceholder: true,
      followers: 3150,
      followerDelta30d: 410,
      views30d: 142600,
      engagementRate: 5.29,
      monthlyRevenueUsd: 330.0,
      revenueSourceLabel: "Instagram Bonuses (Placeholder)",
      credentialNote: "Not connected. Requires Meta Developer App + Instagram Graph API Professional account.",
      history: buildHistory(3150, 14, 4750, 5.29),
      topPosts: [
        {
          id: "ig-p1",
          title: "[Sample] 3 Bull Markets in 30 Seconds (Reel)",
          excerpt: "Placeholder Reel entry until Instagram Graph API is linked.",
          views: 38400,
          likes: 2140,
          comments: 95,
          engagementRate: 5.8,
          publishedAt: "2026-12-28",
        },
      ],
      trending: [
        { topic: "Carousel Macro Cheat-Sheets", momentum: "Sample", note: "Connect Instagram to pull live Reels & saves metrics." },
      ],
    },
    {
      id: "demo-acc-sc",
      platform: "snapchat",
      handle: "macromannan.sample",
      displayName: "Macro Mannan Snap",
      niche: "Placeholder — Not Connected",
      status: "disconnected",
      isPlaceholder: true,
      followers: 1940,
      followerDelta30d: 260,
      views30d: 96400,
      engagementRate: 3.91,
      monthlyRevenueUsd: 228.4,
      revenueSourceLabel: "Snapchat Creator Monetization (Placeholder)",
      credentialNote: "Not connected. Requires Snap Kit / Snapchat Public Profile API credentials.",
      history: buildHistory(1940, 9, 3200, 3.91),
      topPosts: [
        {
          id: "sc-p1",
          title: "[Sample] Daily 30s Market Pulse Spotlight",
          excerpt: "Placeholder Spotlight entry until Snapchat is linked.",
          views: 21900,
          likes: 880,
          comments: 42,
          engagementRate: 4.1,
          publishedAt: "2026-12-27",
        },
      ],
      trending: [
        { topic: "Vertical 30s Market Snaps", momentum: "Sample", note: "Connect Snapchat to sync Spotlight & Story revenue." },
      ],
    },
    {
      id: "demo-acc-fb",
      platform: "facebook",
      handle: "MacroMannanSamplePage",
      displayName: "Macro Mannan Page",
      niche: "Placeholder — Not Connected",
      status: "disconnected",
      isPlaceholder: true,
      followers: 2410,
      followerDelta30d: 190,
      views30d: 74800,
      engagementRate: 2.74,
      monthlyRevenueUsd: 162.8,
      revenueSourceLabel: "Facebook In-Stream & Stars (Placeholder)",
      credentialNote: "Not connected. Requires Meta Developer App + Facebook Pages API token.",
      history: buildHistory(2410, 6, 2500, 2.74),
      topPosts: [
        {
          id: "fb-p1",
          title: "[Sample] Weekly Macro Discussion Thread",
          excerpt: "Placeholder Page post until Facebook Pages API is linked.",
          views: 14200,
          likes: 410,
          comments: 68,
          engagementRate: 3.1,
          publishedAt: "2026-12-25",
        },
      ],
      trending: [
        { topic: "Community Market Polls", momentum: "Sample", note: "Connect Facebook Page to sync reach & monetization." },
      ],
    },
  ];

  const revenue: RevenueEntry[] = [];
  const dailyBases: Record<SocialPlatform, { base: number; source: string; placeholder: boolean }> = {
    x: { base: 14.2, source: "X Creator Revenue", placeholder: false },
    youtube: { base: 39.5, source: "YouTube Ad Revenue", placeholder: false },
    instagram: { base: 11.0, source: "Instagram Bonuses", placeholder: true },
    snapchat: { base: 7.6, source: "Snapchat Creator Monetization", placeholder: true },
    facebook: { base: 5.4, source: "Facebook In-Stream & Stars", placeholder: true },
  };

  for (let i = 29; i >= 0; i--) {
    const date = dateDaysAgo(i);
    (Object.keys(dailyBases) as SocialPlatform[]).forEach((platform, idx) => {
      const cfg = dailyBases[platform];
      const jitter = ((i + idx * 3) % 5) * 0.12 - 0.18;
      const amount = Number(Math.max(1, cfg.base * (1 + jitter)).toFixed(2));
      revenue.push({
        id: `rev-${platform}-${date}`,
        platform,
        date,
        source: cfg.source,
        amountUsd: amount,
        isEstimated: true,
        isPlaceholder: cfg.placeholder,
      });
    });
  }

  const approvals: ApprovalTask[] = [
    {
      id: "task-demo-001",
      action: "social.publish_post",
      platform: "x",
      riskLevel: "high",
      status: "pending_approval",
      summary: "[X] Bought BTC at $250. 3 bulls, 3 bears later: watch global M2 vs real yields, not daily headlines.",
      caption:
        "Bought BTC at $250. 3 bulls, 3 bears later: daily headlines are noise. Watch global M2 vs real yields — track the liquidity plumbing, not the panic. #Bitcoin #Macro",
      hashtags: ["#Bitcoin", "#Macro"],
      requestedBy: "Owner (Composer)",
      createdAt: "2027-01-01T02:45:00Z",
      isDemo: true,
    },
    {
      id: "task-demo-002",
      action: "social.publish_post",
      platform: "youtube",
      riskLevel: "high",
      status: "pending_approval",
      summary: "[YOUTUBE] Liquidity vs Headlines (2027 Macro Framework) — 45s Strategic Short",
      caption:
        "Liquidity vs Headlines (2027 Macro Framework)\n\nWhy global M2 and real yields beat every short-term news cycle. Three signals to check before sizing any crypto position.\n\n#Bitcoin #MacroEconomics #CryptoStrategy",
      hashtags: ["#Bitcoin", "#MacroEconomics", "#CryptoStrategy"],
      mediaUrls: ["C:\\jarvis\\renders\\macro-short-20270101.mp4"],
      requestedBy: "Owner (Composer)",
      createdAt: "2027-01-01T02:46:00Z",
      isDemo: true,
    },
    {
      id: "task-demo-003",
      action: "social.delete_post",
      platform: "x",
      riskLevel: "critical",
      status: "pending_approval",
      summary: "[X] Delete outdated test post 1894012299100 (Critical — owner approval required)",
      externalPostId: "1894012299100",
      requestedBy: "Owner",
      createdAt: "2027-01-01T01:20:00Z",
      isDemo: true,
    },
    {
      id: "task-demo-004",
      action: "social.publish_post",
      platform: "x",
      riskLevel: "high",
      status: "succeeded",
      summary: "[X] Intro post: Crypto since 2015. 3 bulls, 3 bears, still here.",
      caption: "Crypto since 2015. 3 bulls, 3 bears, still here. Posting what charts won't tell you. Opinions, not advice.",
      hashtags: ["#Bitcoin"],
      requestedBy: "Owner",
      createdAt: "2027-01-01T02:03:00Z",
      decidedAt: "2027-01-01T02:04:00Z",
      isDemo: true,
    },
  ];

  return {
    mode: "demo",
    accounts,
    approvals,
    revenue,
  };
}
