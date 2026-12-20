create extension if not exists pgcrypto;

create table if not exists public.player_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  coins integer not null default 300 check (coins >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.marketplace_cards (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id) on delete cascade,
  card_data jsonb not null,
  image_path text not null unique,
  price integer not null check (price > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.player_inventory (
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id uuid not null references public.marketplace_cards (id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

create table if not exists public.player_decks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  card_keys jsonb not null default '[]'::jsonb check (jsonb_typeof(card_keys) = 'array'),
  updated_at timestamptz not null default now()
);

alter table public.player_profiles enable row level security;
alter table public.marketplace_cards enable row level security;
alter table public.player_inventory enable row level security;
alter table public.player_decks enable row level security;

create policy "Players read their profile"
  on public.player_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Players create their profile"
  on public.player_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Players read active marketplace cards"
  on public.marketplace_cards for select to authenticated
  using (is_active or created_by = (select auth.uid()));
create policy "Players publish their own cards"
  on public.marketplace_cards for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (storage.foldername(image_path))[1] = (select auth.uid())::text
  );
create policy "Players update their own cards"
  on public.marketplace_cards for update to authenticated
  using (created_by = (select auth.uid()))
  with check (
    created_by = (select auth.uid())
    and (storage.foldername(image_path))[1] = (select auth.uid())::text
  );
create policy "Players remove their own cards"
  on public.marketplace_cards for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "Players read their inventory"
  on public.player_inventory for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Players read their deck"
  on public.player_decks for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Players create their deck"
  on public.player_decks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Players update their deck"
  on public.player_decks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marketplace-cards', 'marketplace-cards', true, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Players publish card images to their folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'marketplace-cards'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Players update their card images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'marketplace-cards'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'marketplace-cards'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Players remove their card images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'marketplace-cards'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.purchase_marketplace_card(requested_card_id uuid)
returns table (user_id uuid, coins integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  buyer uuid := auth.uid();
  card_price integer;
  current_coins integer;
begin
  if buyer is null then
    raise exception 'Authentication required';
  end if;

  select profiles.coins into current_coins
  from public.player_profiles as profiles
  where profiles.user_id = buyer
  for update;

  if not found then
    raise exception 'Player profile not found';
  end if;

  select cards.price into card_price
  from public.marketplace_cards as cards
  where cards.id = requested_card_id
    and cards.is_active
    and cards.created_by <> buyer
  for update;

  if not found then
    raise exception 'Card is unavailable';
  end if;
  if exists (
    select 1 from public.player_inventory as inventory
    where inventory.user_id = buyer and inventory.card_id = requested_card_id
  ) then
    raise exception 'Card already owned';
  end if;
  if current_coins < card_price then
    raise exception 'Not enough coins';
  end if;

  update public.player_profiles as profiles
  set coins = profiles.coins - card_price
  where profiles.user_id = buyer
  returning profiles.coins into current_coins;

  insert into public.player_inventory (user_id, card_id)
  values (buyer, requested_card_id);

  return query select buyer, current_coins;
end;
$$;

create or replace function public.award_player_coins(amount_to_award integer)
returns table (user_id uuid, coins integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  player uuid := auth.uid();
  current_coins integer;
begin
  if player is null then
    raise exception 'Authentication required';
  end if;
  if amount_to_award < 1 or amount_to_award > 500 then
    raise exception 'Invalid reward amount';
  end if;

  update public.player_profiles as profiles
  set coins = profiles.coins + amount_to_award
  where profiles.user_id = player
  returning profiles.coins into current_coins;

  if not found then
    raise exception 'Player profile not found';
  end if;

  return query select player, current_coins;
end;
$$;

revoke all on function public.purchase_marketplace_card(uuid) from public, anon;
revoke all on function public.award_player_coins(integer) from public, anon;
grant execute on function public.purchase_marketplace_card(uuid) to authenticated;
grant execute on function public.award_player_coins(integer) to authenticated;

revoke insert on public.player_profiles from authenticated;
grant select on public.player_profiles to authenticated;
grant insert (user_id) on public.player_profiles to authenticated;
grant select, insert, update, delete on public.marketplace_cards to authenticated;
grant select on public.player_inventory to authenticated;
grant select, insert, update on public.player_decks to authenticated;
