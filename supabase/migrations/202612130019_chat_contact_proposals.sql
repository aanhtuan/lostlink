-- Only proposal metadata is published to Realtime. Contact values are served
-- through a participant-only RPC and removed when sharing ends.
create table public.claim_contact_proposals (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims on delete cascade,
  proposer_id uuid not null references public.profiles,
  kind text not null check (kind in ('phone', 'email')),
  status text not null default 'proposed'
    check (status in ('proposed', 'accepted', 'declined', 'revoked')),
  request_id uuid not null,
  created_at timestamptz not null default now(),
  unique (claim_id, proposer_id, request_id)
);
create unique index one_active_contact_per_proposer
  on public.claim_contact_proposals (claim_id, proposer_id)
  where status in ('proposed', 'accepted');

create table public.claim_contact_details (
  proposal_id uuid primary key references public.claim_contact_proposals on delete cascade,
  value text not null
);

alter table public.claim_contact_proposals enable row level security;
alter table public.claim_contact_details enable row level security;
create policy party_reads_contact_proposals on public.claim_contact_proposals
  for select to authenticated using (public.is_party(claim_id));
revoke all on public.claim_contact_proposals, public.claim_contact_details from public, anon, authenticated;
grant select on public.claim_contact_proposals to authenticated;
alter publication supabase_realtime add table public.claim_contact_proposals;

create function public.list_claim_contacts(p_claim_id uuid)
returns table (id uuid, proposer_id uuid, kind text, status text, created_at timestamptz, value text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.proposer_id, p.kind, p.status, p.created_at,
         case when (p.proposer_id = auth.uid() or p.status = 'accepted')
                   and public.can_chat(p_claim_id) then d.value end
  from public.claim_contact_proposals p
  left join public.claim_contact_details d on d.proposal_id = p.id
  where p.claim_id = p_claim_id and public.is_party(p_claim_id)
  order by p.created_at, p.id;
$$;

create function public.propose_claim_contact(p_claim_id uuid, p_kind text, p_value text, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.require_active();
  c public.claims;
  v_id uuid;
  v_value text := trim(p_value);
  peer uuid;
begin
  c := public.lock_claim(p_claim_id);
  if not public.can_chat(c.id) then
    raise exception 'Chỉ có thể đề xuất liên lạc trong cuộc trò chuyện đang mở' using errcode = '42501';
  end if;

  select p.id into v_id from public.claim_contact_proposals p
    where p.claim_id = c.id and p.proposer_id = u and p.request_id = p_request_id;
  if found then return v_id; end if;

  if p_kind = 'phone' and v_value ~ '^[+0-9(). -]{8,32}$' then
    v_value := regexp_replace(v_value, '[(). -]', '', 'g');
    if v_value !~ '^[+]?[0-9]{8,15}$' then
      raise exception 'Số điện thoại chưa hợp lệ' using errcode = '22023';
    end if;
  elsif p_kind = 'email' and char_length(v_value) <= 254
      and v_value ~ '^[^[:space:]@]+@[^[:space:]@.]+([.][^[:space:]@.]+)+$' then
    null;
  else
    raise exception 'Thông tin liên lạc chưa hợp lệ' using errcode = '22023';
  end if;

  if exists (select 1 from public.claim_contact_proposals p
      where p.claim_id = c.id and p.proposer_id = u and p.status in ('proposed', 'accepted')) then
    raise exception 'Hãy thu hồi đề xuất hiện tại trước khi gửi đề xuất mới';
  end if;

  insert into public.claim_contact_proposals (claim_id, proposer_id, kind, request_id)
    values (c.id, u, p_kind, p_request_id) returning id into v_id;
  insert into public.claim_contact_details (proposal_id, value) values (v_id, v_value);
  select case when u = c.claimant_id then owner_id else c.claimant_id end into peer
    from public.reports where id = c.report_id;
  perform public.notify(peer, 'Có đề xuất chia sẻ liên lạc mới', c.id, c.report_id);
  return v_id;
end $$;

create function public.answer_claim_contact(p_proposal_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public.require_active();
  c public.claims;
  p public.claim_contact_proposals;
  next_status text;
  peer uuid;
begin
  c := public.lock_claim((select claim_id from public.claim_contact_proposals where id = p_proposal_id));
  if not public.is_party(c.id) then
    raise exception 'Không có quyền cập nhật đề xuất này' using errcode = '42501';
  end if;

  select * into p from public.claim_contact_proposals where id = p_proposal_id;
  if p_action = 'revoke' and p.proposer_id = u then
    next_status := 'revoked';
  elsif p_action in ('accept', 'decline') and p.proposer_id <> u and public.can_chat(c.id) then
    next_status := case p_action when 'accept' then 'accepted' else 'declined' end;
  else
    raise exception 'Bạn không thể thực hiện thao tác này' using errcode = '42501';
  end if;

  if p.status = next_status then return; end if;
  if p.status <> 'proposed' and not (p.status = 'accepted' and next_status = 'revoked') then
    raise exception 'Đề xuất đã được xử lý. Hãy làm mới cuộc trò chuyện';
  end if;

  update public.claim_contact_proposals set status = next_status where id = p.id;
  if next_status <> 'accepted' then
    delete from public.claim_contact_details where proposal_id = p.id;
  end if;

  select case when u = c.claimant_id then owner_id else c.claimant_id end into peer
    from public.reports where id = c.report_id;
  perform public.notify(peer, case next_status
    when 'accepted' then 'Đề xuất chia sẻ liên lạc đã được đồng ý'
    when 'declined' then 'Đề xuất chia sẻ liên lạc đã bị từ chối'
    else 'Thông tin liên lạc đã được thu hồi' end, c.id, c.report_id);
end $$;

create function public.close_claim_contact_sharing()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  with closed as (
    update public.claim_contact_proposals set status = 'revoked'
    where claim_id = new.id and status in ('proposed', 'accepted') returning id
  )
  delete from public.claim_contact_details d using closed where d.proposal_id = closed.id;
  return new;
end $$;

create trigger close_contact_sharing_on_claim_exit
  after update of status on public.claims for each row
  when (old.status = 'approved' and new.status <> 'approved')
  execute function public.close_claim_contact_sharing();

revoke execute on function public.list_claim_contacts(uuid),
  public.propose_claim_contact(uuid, text, text, uuid), public.answer_claim_contact(uuid, text),
  public.close_claim_contact_sharing() from public, anon, authenticated;
grant execute on function public.list_claim_contacts(uuid),
  public.propose_claim_contact(uuid, text, text, uuid), public.answer_claim_contact(uuid, text) to authenticated;
