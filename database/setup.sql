-- SplitZy database setup. Run once in the SQL Editor of a new Supabase project.

create table public.profiles (id uuid not null, email text not null, full_name text, created_at timestamp with time zone default now());

create table public.groups (id uuid default gen_random_uuid() not null, name text not null, description text, created_by uuid not null, created_at timestamp with time zone default now());

create table public.group_members (id uuid default gen_random_uuid() not null, group_id uuid not null, user_id uuid not null, role text default 'member'::text not null, joined_at timestamp with time zone default now());

create table public.group_invitations (id uuid default gen_random_uuid() not null, group_id uuid not null, email text not null, invited_by uuid not null, status text default 'pending'::text not null, created_at timestamp with time zone default now());

create table public.expenses (id uuid default gen_random_uuid() not null, group_id uuid not null, description text not null, amount numeric(12,2) not null, paid_by uuid not null, created_by uuid not null, split_type text not null, expense_date date default CURRENT_DATE, created_at timestamp with time zone default now());

create table public.expense_splits (id uuid default gen_random_uuid() not null, expense_id uuid not null, user_id uuid not null, share_amount numeric(12,2) not null, share_percentage numeric(7,4), created_at timestamp with time zone default now());

create table public.settlements (id uuid default gen_random_uuid() not null, group_id uuid not null, from_user uuid not null, to_user uuid not null, amount numeric(12,2) not null, status text default 'pending'::text not null, created_by uuid not null, created_at timestamp with time zone default now(), completed_at timestamp with time zone);

alter table public.profiles add constraint profiles_email_key UNIQUE (email);

alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);

alter table public.groups add constraint groups_pkey PRIMARY KEY (id);

alter table public.group_members add constraint group_members_group_id_user_id_key UNIQUE (group_id, user_id);

alter table public.group_members add constraint group_members_pkey PRIMARY KEY (id);

alter table public.group_members add constraint group_members_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'member'::text])));

alter table public.group_invitations add constraint group_invitations_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'declined'::text])));

alter table public.group_invitations add constraint group_invitations_pkey PRIMARY KEY (id);

alter table public.expenses add constraint expenses_split_type_check CHECK ((split_type = ANY (ARRAY['equal'::text, 'exact'::text, 'percentage'::text])));

alter table public.expenses add constraint expenses_amount_check CHECK ((amount > (0)::numeric));

alter table public.expenses add constraint expenses_pkey PRIMARY KEY (id);

alter table public.expense_splits add constraint expense_splits_share_amount_check CHECK ((share_amount >= (0)::numeric));

alter table public.expense_splits add constraint expense_splits_expense_id_user_id_key UNIQUE (expense_id, user_id);

alter table public.expense_splits add constraint expense_splits_pkey PRIMARY KEY (id);

alter table public.settlements add constraint settlements_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'completed'::text])));

alter table public.settlements add constraint settlements_pkey PRIMARY KEY (id);

alter table public.settlements add constraint settlements_check CHECK ((from_user <> to_user));

alter table public.settlements add constraint settlements_amount_check CHECK ((amount > (0)::numeric));

alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.groups add constraint groups_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id);

alter table public.group_members add constraint group_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

alter table public.group_members add constraint group_members_group_id_fkey FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE;

alter table public.group_invitations add constraint group_invitations_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES profiles(id);

alter table public.group_invitations add constraint group_invitations_group_id_fkey FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE;

alter table public.expenses add constraint expenses_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id);

alter table public.expenses add constraint expenses_group_id_fkey FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE;

alter table public.expenses add constraint expenses_paid_by_fkey FOREIGN KEY (paid_by) REFERENCES profiles(id);

alter table public.expense_splits add constraint expense_splits_expense_id_fkey FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE;

alter table public.expense_splits add constraint expense_splits_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id);

alter table public.settlements add constraint settlements_group_id_fkey FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE;

alter table public.settlements add constraint settlements_to_user_fkey FOREIGN KEY (to_user) REFERENCES profiles(id);

alter table public.settlements add constraint settlements_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id);

alter table public.settlements add constraint settlements_from_user_fkey FOREIGN KEY (from_user) REFERENCES profiles(id);

CREATE INDEX idx_group_members_user ON public.group_members USING btree (user_id);

CREATE UNIQUE INDEX group_invitations_one_pending ON public.group_invitations USING btree (group_id, lower(email)) WHERE (status = 'pending'::text);

CREATE INDEX idx_expenses_group ON public.expenses USING btree (group_id);

CREATE INDEX idx_expense_splits_user ON public.expense_splits USING btree (user_id);

CREATE INDEX idx_settlements_group ON public.settlements USING btree (group_id);

CREATE OR REPLACE FUNCTION public.is_group_admin(p_group_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id = (SELECT auth.uid())
      AND gm.role = 'admin'
  );
$function$
;

CREATE OR REPLACE FUNCTION public.accept_group_invitation(p_invitation_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id uuid;
    v_user_email text;
    v_group_id uuid;
    v_invitation_email text;
BEGIN
    -- Identify authenticated user
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'You must be logged in.';
    END IF;

    -- Get authenticated user's email
    v_user_email := (
        SELECT lower(u.email)
        FROM auth.users u
        WHERE u.id = v_user_id
    );

    -- Lock and retrieve the invitation
    SELECT gi.group_id, lower(gi.email)
    INTO v_group_id, v_invitation_email
    FROM public.group_invitations gi
    WHERE gi.id = p_invitation_id
      AND gi.status = 'pending'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invitation not found or no longer pending.';
    END IF;

    -- Verify invitation belongs to logged-in user
    IF v_user_email IS NULL
       OR v_user_email <> v_invitation_email THEN
        RAISE EXCEPTION 'This invitation belongs to another email address.';
    END IF;

    -- Prevent duplicate membership
    IF EXISTS (
        SELECT 1
        FROM public.group_members gm
        WHERE gm.group_id = v_group_id
          AND gm.user_id = v_user_id
    ) THEN
        UPDATE public.group_invitations
        SET status = 'accepted'
        WHERE id = p_invitation_id;

        RETURN v_group_id;
    END IF;

    -- Add actual group membership
    INSERT INTO public.group_members (
        group_id,
        user_id,
        role
    )
    VALUES (
        v_group_id,
        v_user_id,
        'member'
    );

    -- Mark invitation as accepted
    UPDATE public.group_invitations
    SET status = 'accepted'
    WHERE id = p_invitation_id;

    RETURN v_group_id;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.cancel_settlement(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.settlements
  where id = p_id and status = 'pending'
    and auth.uid() in (from_user, to_user)
    and public.is_group_member(group_id);
  if not found then raise exception 'Pending payment not found.'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.complete_settlement(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.settlements set status = 'completed', completed_at = now()
  where id = p_id and status = 'pending' and to_user = auth.uid()
    and public.is_group_member(group_id);
  if not found then raise exception 'Payment not found.'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.create_expense(p_group_id uuid, p_description text, p_amount numeric, p_paid_by uuid, p_split_type text, p_splits jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := gen_random_uuid();
  v_count int;
  v_sum numeric;
  v_left int;
begin
  if not public.is_group_member(p_group_id) then
    raise exception 'You are not a member of this group.';
  end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'Description is required.'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'Enter a positive amount with at most 2 decimals.';
  end if;
  if p_split_type is null or p_split_type not in ('equal', 'exact', 'percentage') then
    raise exception 'Invalid split type.';
  end if;
  if not exists (select 1 from public.group_members
                 where group_id = p_group_id and user_id = p_paid_by) then
    raise exception 'The payer must be a group member.';
  end if;

  select count(*), sum((s ->> 'value')::numeric) into v_count, v_sum
  from jsonb_array_elements(p_splits) s;

  if v_count = 0 then raise exception 'Choose at least one person.'; end if;
  if exists (select 1 from jsonb_array_elements(p_splits) s
             where (s ->> 'value') is null
                or (s ->> 'value')::numeric < 0
                or not exists (select 1 from public.group_members gm
                               where gm.group_id = p_group_id
                                 and gm.user_id = (s ->> 'user_id')::uuid)) then
    raise exception 'Invalid split entry.';
  end if;
  if p_split_type = 'exact' and v_sum <> p_amount then
    raise exception 'Exact amounts must add up to the total.';
  end if;
  if p_split_type = 'percentage' and v_sum <> 100 then
    raise exception 'Percentages must add up to 100.';
  end if;

  insert into public.expenses
    (id, group_id, description, amount, paid_by, created_by, split_type, expense_date, created_at)
  values
    (v_id, p_group_id, trim(p_description), p_amount, p_paid_by, auth.uid(), p_split_type,
     (now() at time zone 'Asia/Kolkata')::date, now());

  insert into public.expense_splits
    (id, expense_id, user_id, share_amount, share_percentage, created_at)
  select gen_random_uuid(), v_id, (s ->> 'user_id')::uuid,
    case p_split_type
      when 'equal' then trunc(p_amount / v_count, 2)
      when 'exact' then round((s ->> 'value')::numeric, 2)
      else trunc(p_amount * (s ->> 'value')::numeric / 100, 2)
    end,
    case when p_split_type = 'percentage' then (s ->> 'value')::numeric end,
    now()
  from jsonb_array_elements(p_splits) s;

  -- Hand out leftover paise so the shares add up exactly
  select round((p_amount - sum(share_amount)) * 100)::int into v_left
  from public.expense_splits where expense_id = v_id;

  update public.expense_splits set share_amount = share_amount + 0.01
  where id in (select id from public.expense_splits
               where expense_id = v_id order by user_id limit v_left);

  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.create_group(p_name text, p_description text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_group_id uuid;
begin
  if auth.uid() is null then raise exception 'You must be logged in.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Group name is required.'; end if;

  insert into public.groups (name, description, created_by)
  values (trim(p_name), trim(coalesce(p_description, '')), auth.uid())
  returning id into v_group_id;

  insert into public.group_members (group_id, user_id, role)
  values (v_group_id, auth.uid(), 'admin');

  return v_group_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.create_group_invitation(p_group_id uuid, p_email text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_email text := lower(trim(p_email));
  v_user_id uuid;
  v_id uuid;
begin
  if not public.is_group_admin(p_group_id) then
    raise exception 'Only a group admin can invite people.';
  end if;

  select p.id into v_user_id from public.profiles p where lower(p.email) = v_email;
  if v_user_id is null then raise exception 'No SplitZy account uses that email.'; end if;

  if exists (select 1 from public.group_members gm
             where gm.group_id = p_group_id and gm.user_id = v_user_id) then
    raise exception 'That person is already a member.';
  end if;

  if exists (select 1 from public.group_invitations gi
             where gi.group_id = p_group_id and lower(gi.email) = v_email
               and gi.status = 'pending') then
    raise exception 'An invitation is already pending.';
  end if;

  insert into public.group_invitations (group_id, email, invited_by, status)
  values (p_group_id, v_email, auth.uid(), 'pending')
  returning id into v_id;

  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.create_settlement(p_group_id uuid, p_from uuid, p_to uuid, p_amount numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid := gen_random_uuid();
begin
  if auth.uid() is null or not public.is_group_member(p_group_id)
     or auth.uid() not in (p_from, p_to) then
    raise exception 'You can only record your own payments.';
  end if;
  if (select count(*) from public.group_members
      where group_id = p_group_id and user_id in (p_from, p_to)) <> 2 then
    raise exception 'Both people must be different group members.';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'Invalid amount.';
  end if;

  -- Lock the group so two clicks cannot create two payments
  perform 1 from public.groups where id = p_group_id for update;
  if exists (select 1 from public.settlements
             where group_id = p_group_id and from_user = p_from
               and to_user = p_to and status = 'pending') then
    raise exception 'A payment is already waiting for confirmation.';
  end if;

  insert into public.settlements
    (id, group_id, from_user, to_user, amount, status, created_by, created_at)
  values (v_id, p_group_id, p_from, p_to, p_amount, 'pending', auth.uid(), now());
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.decline_group_invitation(p_invitation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.group_invitations gi
  set status = 'declined'
  where gi.id = p_invitation_id
    and gi.status = 'pending'
    and lower(gi.email) = (select lower(u.email) from auth.users u where u.id = auth.uid());

  if not found then raise exception 'Invitation not found.'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.delete_expense(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_group uuid; v_creator uuid; v_payer uuid;
begin
  select group_id, created_by, paid_by into v_group, v_creator, v_payer
  from public.expenses where id = p_id;

  if v_group is null or not public.is_group_member(v_group)
     or (v_creator <> auth.uid() and not public.is_group_admin(v_group)) then
    raise exception 'Only the person who added it or a group admin can delete this.';
  end if;

  perform 1 from public.groups where id = v_group for update;

  if exists (
    select 1 from (
      select v_payer as user_id
      union select user_id from public.expense_splits where expense_id = p_id
    ) x
    where not exists (select 1 from public.group_members gm
                      where gm.group_id = v_group and gm.user_id = x.user_id)
  ) then
    raise exception 'Someone in this expense has left the group, so it cannot be deleted.';
  end if;

  delete from public.expenses where id = p_id;  -- its splits are deleted too
end $function$
;

CREATE OR REPLACE FUNCTION public.get_my_invitations()
 RETURNS TABLE(id uuid, group_id uuid, group_name text, invited_by_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select gi.id, gi.group_id, g.name, p.full_name
  from public.group_invitations gi
  join public.groups g on g.id = gi.group_id
  join public.profiles p on p.id = gi.invited_by
  where gi.status = 'pending'
    and lower(gi.email) = (select lower(u.email) from auth.users u where u.id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    full_name
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      split_part(NEW.email, '@', 1)
    )
  );

  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id = (SELECT auth.uid())
  );
$function$
;

CREATE OR REPLACE FUNCTION public.leave_group(p_group_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := auth.uid(); v_balance numeric;
begin
  perform 1 from public.groups where id = p_group_id for update;
  if not public.is_group_member(p_group_id) then
    raise exception 'You are not a member of this group.';
  end if;

  -- The only member leaving removes the whole group
  if (select count(*) from public.group_members where group_id = p_group_id) = 1 then
    delete from public.groups where id = p_group_id;
    return;
  end if;

  select
    coalesce((select sum(amount) from public.expenses
              where group_id = p_group_id and paid_by = v_me), 0)
    - coalesce((select sum(s.share_amount) from public.expense_splits s
                join public.expenses e on e.id = s.expense_id
                where e.group_id = p_group_id and s.user_id = v_me), 0)
    + coalesce((select sum(amount) from public.settlements
                where group_id = p_group_id and status = 'completed' and from_user = v_me), 0)
    - coalesce((select sum(amount) from public.settlements
                where group_id = p_group_id and status = 'completed' and to_user = v_me), 0)
  into v_balance;

  if v_balance <> 0 then raise exception 'Settle your balance before leaving.'; end if;

  if exists (select 1 from public.settlements
             where group_id = p_group_id and status = 'pending'
               and v_me in (from_user, to_user)) then
    raise exception 'Confirm or delete your pending payments first.';
  end if;

  delete from public.group_members where group_id = p_group_id and user_id = v_me;

  -- If no admin remains, promote the longest-standing member
  if not exists (select 1 from public.group_members
                 where group_id = p_group_id and role = 'admin') then
    update public.group_members set role = 'admin'
    where id = (select id from public.group_members
                where group_id = p_group_id order by joined_at limit 1);
  end if;
end $function$
;

alter table public.profiles enable row level security;

alter table public.groups enable row level security;

alter table public.group_members enable row level security;

alter table public.group_invitations enable row level security;

alter table public.expenses enable row level security;

alter table public.expense_splits enable row level security;

alter table public.settlements enable row level security;

create policy "Users can create their own profile" on public.profiles for INSERT to authenticated with check ((id = ( SELECT auth.uid() AS uid)));

create policy "Users can update their own profile" on public.profiles for UPDATE to authenticated using ((id = ( SELECT auth.uid() AS uid))) with check ((id = ( SELECT auth.uid() AS uid)));

create policy "Users can view relevant profiles" on public.profiles for SELECT to authenticated using (((id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM (group_members mine
     JOIN group_members other ON ((mine.group_id = other.group_id)))
  WHERE ((mine.user_id = ( SELECT auth.uid() AS uid)) AND (other.user_id = profiles.id))))));

create policy "Admins can delete groups" on public.groups for DELETE to authenticated using (is_group_admin(id));

create policy "Admins can update groups" on public.groups for UPDATE to authenticated using (is_group_admin(id)) with check (is_group_admin(id));

create policy "Members can view their groups" on public.groups for SELECT to authenticated using (is_group_member(id));

create policy "Users can create groups" on public.groups for INSERT to authenticated with check ((created_by = ( SELECT auth.uid() AS uid)));

create policy "Admins can update memberships" on public.group_members for UPDATE to authenticated using (is_group_admin(group_id)) with check (is_group_admin(group_id));

create policy "Admins or members can remove memberships" on public.group_members for DELETE to authenticated using ((is_group_admin(group_id) OR (user_id = ( SELECT auth.uid() AS uid))));

create policy "Members can view group membership" on public.group_members for SELECT to authenticated using (is_group_member(group_id));

create policy "Admins can create invitations" on public.group_invitations for INSERT to authenticated with check (((invited_by = ( SELECT auth.uid() AS uid)) AND is_group_admin(group_id)));

create policy "Admins can delete invitations" on public.group_invitations for DELETE to authenticated using (is_group_admin(group_id));

create policy "Invitees and admins can view invitations" on public.group_invitations for SELECT to authenticated using (((lower(email) = lower(( SELECT (auth.jwt() ->> 'email'::text)))) OR is_group_admin(group_id)));

create policy "Creators and admins can delete expenses" on public.expenses for DELETE to authenticated using (((created_by = ( SELECT auth.uid() AS uid)) OR is_group_admin(group_id)));

create policy "Creators and admins can update expenses" on public.expenses for UPDATE to authenticated using (((created_by = ( SELECT auth.uid() AS uid)) OR is_group_admin(group_id))) with check (((created_by = ( SELECT auth.uid() AS uid)) OR is_group_admin(group_id)));

create policy "Group members can view expenses" on public.expenses for SELECT to authenticated using (is_group_member(group_id));

create policy "Members can add expenses" on public.expenses for INSERT to authenticated with check (((created_by = ( SELECT auth.uid() AS uid)) AND is_group_member(group_id) AND (EXISTS ( SELECT 1
   FROM group_members gm
  WHERE ((gm.group_id = expenses.group_id) AND (gm.user_id = expenses.paid_by))))));

create policy "Authorized users can add expense splits" on public.expense_splits for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM (expenses e
     JOIN group_members gm ON ((gm.group_id = e.group_id)))
  WHERE ((e.id = expense_splits.expense_id) AND ((e.created_by = ( SELECT auth.uid() AS uid)) OR is_group_admin(e.group_id)) AND (gm.user_id = expense_splits.user_id)))));

create policy "Creators and admins can delete splits" on public.expense_splits for DELETE to authenticated using ((EXISTS ( SELECT 1
   FROM expenses e
  WHERE ((e.id = expense_splits.expense_id) AND ((e.created_by = ( SELECT auth.uid() AS uid)) OR is_group_admin(e.group_id))))));

create policy "Creators and admins can update splits" on public.expense_splits for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM expenses e
  WHERE ((e.id = expense_splits.expense_id) AND ((e.created_by = ( SELECT auth.uid() AS uid)) OR is_group_admin(e.group_id)))))) with check ((EXISTS ( SELECT 1
   FROM (expenses e
     JOIN group_members gm ON ((gm.group_id = e.group_id)))
  WHERE ((e.id = expense_splits.expense_id) AND ((e.created_by = ( SELECT auth.uid() AS uid)) OR is_group_admin(e.group_id)) AND (gm.user_id = expense_splits.user_id)))));

create policy "Members can view expense splits" on public.expense_splits for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM expenses e
  WHERE ((e.id = expense_splits.expense_id) AND is_group_member(e.group_id)))));

create policy "Admins can delete settlements" on public.settlements for DELETE to authenticated using (is_group_admin(group_id));

create policy "Members can create settlements" on public.settlements for INSERT to authenticated with check (((created_by = ( SELECT auth.uid() AS uid)) AND is_group_member(group_id) AND (EXISTS ( SELECT 1
   FROM group_members gm
  WHERE ((gm.group_id = settlements.group_id) AND (gm.user_id = settlements.from_user)))) AND (EXISTS ( SELECT 1
   FROM group_members gm
  WHERE ((gm.group_id = settlements.group_id) AND (gm.user_id = settlements.to_user))))));

create policy "Members can view settlements" on public.settlements for SELECT to authenticated using (is_group_member(group_id));

create policy "Settlement participants and admins can update" on public.settlements for UPDATE to authenticated using ((is_group_admin(group_id) OR ((( SELECT auth.uid() AS uid) = from_user) OR (( SELECT auth.uid() AS uid) = to_user)))) with check ((is_group_member(group_id) AND (is_group_admin(group_id) OR ((( SELECT auth.uid() AS uid) = from_user) OR (( SELECT auth.uid() AS uid) = to_user)))));

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();

revoke all on public.profiles from anon, authenticated; grant select on public.profiles to authenticated;

revoke all on public.groups from anon, authenticated; grant select on public.groups to authenticated;

revoke all on public.group_members from anon, authenticated; grant select on public.group_members to authenticated;

revoke all on public.group_invitations from anon, authenticated; grant select on public.group_invitations to authenticated;

revoke all on public.expenses from anon, authenticated; grant select on public.expenses to authenticated;

revoke all on public.expense_splits from anon, authenticated; grant select on public.expense_splits to authenticated;

revoke all on public.settlements from anon, authenticated; grant select on public.settlements to authenticated;

revoke execute on function accept_group_invitation(uuid) from public, anon; grant execute on function accept_group_invitation(uuid) to authenticated;

revoke execute on function cancel_settlement(uuid) from public, anon; grant execute on function cancel_settlement(uuid) to authenticated;

revoke execute on function complete_settlement(uuid) from public, anon; grant execute on function complete_settlement(uuid) to authenticated;

revoke execute on function create_expense(uuid,text,numeric,uuid,text,jsonb) from public, anon; grant execute on function create_expense(uuid,text,numeric,uuid,text,jsonb) to authenticated;

revoke execute on function create_group(text,text) from public, anon; grant execute on function create_group(text,text) to authenticated;

revoke execute on function create_group_invitation(uuid,text) from public, anon; grant execute on function create_group_invitation(uuid,text) to authenticated;

revoke execute on function create_settlement(uuid,uuid,uuid,numeric) from public, anon; grant execute on function create_settlement(uuid,uuid,uuid,numeric) to authenticated;

revoke execute on function decline_group_invitation(uuid) from public, anon; grant execute on function decline_group_invitation(uuid) to authenticated;

revoke execute on function delete_expense(uuid) from public, anon; grant execute on function delete_expense(uuid) to authenticated;

revoke execute on function get_my_invitations() from public, anon; grant execute on function get_my_invitations() to authenticated;

revoke execute on function is_group_admin(uuid) from public, anon; grant execute on function is_group_admin(uuid) to authenticated;

revoke execute on function is_group_member(uuid) from public, anon; grant execute on function is_group_member(uuid) to authenticated;

revoke execute on function leave_group(uuid) from public, anon; grant execute on function leave_group(uuid) to authenticated;
