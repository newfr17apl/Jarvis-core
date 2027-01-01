-- OmniSocial AI: clearly labelled SAMPLE / PLACEHOLDER seed data.
-- Safe to run on a local/dev Supabase instance after provisioning an owner profile.
-- Replace '<OWNER_PROFILE_UUID>' with your owner's auth.users / public.profiles UUID,
-- or run inside a DO block that picks the first 'owner' profile automatically.

do $$
declare
  v_owner uuid;
  v_acc_x uuid;
  v_acc_yt uuid;
  v_acc_ig uuid;
  v_acc_sc uuid;
  v_acc_fb uuid;
  v_post_id uuid;
  d integer;
begin
  select id into v_owner from public.profiles where role = 'owner' limit 1;
  if v_owner is null then
    raise notice 'No owner profile found in public.profiles; skipping OmniSocial sample seed.';
    return;
  end if;

  -- Connected & placeholder accounts (is_demo = true marks clearly fake/sample records)
  insert into public.connected_accounts (owner_id, platform, handle, display_name, profile_url, status, is_demo, metadata)
  values
    (v_owner, 'x', '@Macromannan7432', 'Macro Mannan', 'https://x.com/Macromannan7432', 'connected', true, '{"niche":"Crypto & Macro","note":"Sample analytics until X API sync runs"}'::jsonb)
  on conflict (owner_id, platform, handle) do update set updated_at = now()
  returning id into v_acc_x;

  insert into public.connected_accounts (owner_id, platform, handle, display_name, profile_url, status, is_demo, metadata)
  values
    (v_owner, 'youtube', '@TwinkleSprinkleRhymes', 'Twinkle Sprinkle Rhymes', 'https://youtube.com/@TwinkleSprinkleRhymes', 'connected', true, '{"niche":"Kids Rhymes & Shorts","note":"Sample analytics until YouTube Data API sync runs"}'::jsonb)
  on conflict (owner_id, platform, handle) do update set updated_at = now()
  returning id into v_acc_yt;

  insert into public.connected_accounts (owner_id, platform, handle, display_name, status, is_demo, metadata)
  values
    (v_owner, 'instagram', '@macromannan.sample', 'Macro Mannan (Sample)', 'disconnected', true, '{"placeholder":true,"note":"Placeholder data - Meta App not linked"}'::jsonb)
  on conflict (owner_id, platform, handle) do update set updated_at = now()
  returning id into v_acc_ig;

  insert into public.connected_accounts (owner_id, platform, handle, display_name, status, is_demo, metadata)
  values
    (v_owner, 'snapchat', 'macromannan.sample', 'Macro Mannan Snap (Sample)', 'disconnected', true, '{"placeholder":true,"note":"Placeholder data - Snap Kit not linked"}'::jsonb)
  on conflict (owner_id, platform, handle) do update set updated_at = now()
  returning id into v_acc_sc;

  insert into public.connected_accounts (owner_id, platform, handle, display_name, status, is_demo, metadata)
  values
    (v_owner, 'facebook', 'MacroMannanSamplePage', 'Macro Mannan Page (Sample)', 'disconnected', true, '{"placeholder":true,"note":"Placeholder data - Meta Page not linked"}'::jsonb)
  on conflict (owner_id, platform, handle) do update set updated_at = now()
  returning id into v_acc_fb;

  -- 14 days of sample analytics snapshots + revenue entries
  for d in 0..13 loop
    insert into public.analytics_snapshots (account_id, platform, snapshot_date, followers, views, impressions, engagement_rate, is_demo)
    values
      (v_acc_x,  'x',         current_date - d, 1280 - d * 12,  18400 - d * 320, 42100 - d * 600, 4.820, true),
      (v_acc_yt, 'youtube',   current_date - d, 6420 - d * 45,  89500 - d * 950, 194000 - d * 1800, 6.140, true),
      (v_acc_ig, 'instagram', current_date - d, 3150 - d * 18,  24200 - d * 410, 51800 - d * 720, 5.290, true),
      (v_acc_sc, 'snapchat',  current_date - d, 1940 - d * 10,  15600 - d * 250, 29400 - d * 400, 3.910, true),
      (v_acc_fb, 'facebook',  current_date - d, 2410 - d * 8,   11800 - d * 190, 26500 - d * 350, 2.740, true)
    on conflict (account_id, snapshot_date) do nothing;

    insert into public.revenue_entries (account_id, platform, entry_date, revenue_source, amount_usd, is_estimated, is_demo, notes)
    values
      (v_acc_x,  'x',         current_date - d, 'x_creator_revenue',             round((14.20 + (d % 4) * 2.15)::numeric, 2), true, true, 'Sample X creator revenue'),
      (v_acc_yt, 'youtube',   current_date - d, 'youtube_adsense',               round((38.50 + (d % 5) * 4.40)::numeric, 2), true, true, 'Sample YouTube AdSense estimate'),
      (v_acc_ig, 'instagram', current_date - d, 'instagram_bonuses',             round((11.00 + (d % 3) * 1.80)::numeric, 2), true, true, 'Placeholder Instagram bonus estimate'),
      (v_acc_sc, 'snapchat',  current_date - d, 'snapchat_creator_monetization', round((7.60 + (d % 4) * 1.25)::numeric, 2),  true, true, 'Placeholder Snapchat creator estimate'),
      (v_acc_fb, 'facebook',  current_date - d, 'facebook_in_stream',            round((5.40 + (d % 3) * 0.95)::numeric, 2),  true, true, 'Placeholder Facebook monetization estimate');
  end loop;

  -- Sample cross-post waiting for approval
  insert into public.posts (created_by, title, base_caption, target_platforms, tone, status, is_demo)
  values (
    v_owner,
    'Liquidity vs Headlines: 2027 Macro Check',
    'Central bank liquidity cycles matter more than daily noise. After 3 bull and 3 bear markets since 2015, the only chart that never lies is global M2 vs real yields. Track the plumbing, not the panic.',
    array['x', 'youtube', 'instagram']::public.social_platform[],
    'strategic',
    'pending_approval',
    true
  )
  returning id into v_post_id;

  insert into public.post_variants (post_id, account_id, platform, caption, hashtags, tone, status)
  values
    (v_post_id, v_acc_x, 'x', 'Bought BTC at $250. 3 bulls, 3 bears later: daily headlines are noise. Watch global M2 vs real yields — track the liquidity plumbing, not the panic.', array['#Bitcoin', '#Macro'], 'punchy', 'pending_approval'),
    (v_post_id, v_acc_yt, 'youtube', 'Liquidity vs Headlines (2027 Macro Framework) — Why global M2 and real yields beat every short-term news cycle. Watch the 3 signals I check every morning before touching a position.', array['#Bitcoin', '#MacroEconomics', '#CryptoStrategy'], 'educational', 'pending_approval'),
    (v_post_id, v_acc_ig, 'instagram', '3 bull markets. 3 bear markets. One rule that keeps paying off:

Watch liquidity plumbing, not headlines.

Save this framework before the next volatility spike.', array['#Bitcoin', '#CryptoMacro', '#InvestingFramework', '#Markets'], 'visual-story', 'pending_approval');
end $$;
