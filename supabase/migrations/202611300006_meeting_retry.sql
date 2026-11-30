alter table public.meetings add column request_id uuid not null default gen_random_uuid();
create unique index meeting_request on public.meetings(proposer_id,request_id);
drop function public.propose_meeting(uuid,text,timestamptz);
create function public.propose_meeting(p_claim_id uuid,p_place text,p_scheduled_at timestamptz,p_request_id uuid default gen_random_uuid()) returns uuid language plpgsql security definer set search_path=public as $$
declare c claims; u uuid:=public.require_active(); v_id uuid; other uuid;
begin
 c:=public.lock_claim(p_claim_id);
 if not public.can_chat(c.id) then raise exception 'Không thể hẹn gặp' using errcode='42501'; end if;
 select id into v_id from meetings where proposer_id=u and request_id=p_request_id and claim_id=c.id;
 if found then return v_id; end if;
 if p_scheduled_at<=now() then raise exception 'Lịch hẹn phải ở tương lai'; end if;
 update meetings set status='cancelled' where claim_id=c.id and status<>'cancelled';
 delete from return_confirmations where claim_id=c.id;
 insert into meetings(claim_id,proposer_id,place,scheduled_at,request_id) values(c.id,u,trim(p_place),p_scheduled_at,p_request_id) returning id into v_id;
 select case when u=c.claimant_id then owner_id else c.claimant_id end into other from reports where id=c.report_id;
 perform public.notify(other,'Có đề xuất lịch hẹn mới',c.id,c.report_id);
 return v_id;
end $$;
revoke execute on function public.propose_meeting(uuid,text,timestamptz,uuid) from public,anon;
grant execute on function public.propose_meeting(uuid,text,timestamptz,uuid) to authenticated,service_role;
