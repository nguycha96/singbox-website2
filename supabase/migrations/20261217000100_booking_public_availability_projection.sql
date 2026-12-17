create schema if not exists singbox_internal;
revoke all on schema singbox_internal from public, anon, authenticated;
create table public.booking_availability (
 booking_id bigint primary key references public.bookings(id) on delete cascade,
 room_id bigint not null,
 booking_date date not null,
 start_time time not null,
 end_time time not null,
 is_test boolean not null
);
alter table public.booking_availability enable row level security;
revoke all on public.booking_availability from public, anon, authenticated;
grant select (room_id, booking_date, start_time, end_time, is_test) on public.booking_availability to anon, authenticated;
create policy booking_availability_upcoming on public.booking_availability for select to anon, authenticated using (booking_date >= (now() at time zone 'Europe/Helsinki')::date and booking_date <= (now() at time zone 'Europe/Helsinki')::date + 365);
create index booking_availability_date_idx on public.booking_availability (booking_date, room_id);
create function singbox_internal.sync_booking_availability() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.status = 'confirmed' and new.room_id is not null and new.booking_date is not null and new.start_time is not null and new.end_time is not null then
  insert into public.booking_availability (booking_id, room_id, booking_date, start_time, end_time, is_test)
  values (new.id, new.room_id, new.booking_date, new.start_time, new.end_time, coalesce(new.is_test,false))
  on conflict (booking_id) do update set room_id=excluded.room_id, booking_date=excluded.booking_date, start_time=excluded.start_time, end_time=excluded.end_time, is_test=excluded.is_test;
 else
  delete from public.booking_availability where booking_id=new.id;
 end if;
 return new;
end; $$;
revoke all on function singbox_internal.sync_booking_availability() from public, anon, authenticated;
create trigger sync_booking_availability after insert or update on public.bookings for each row execute function singbox_internal.sync_booking_availability();
insert into public.booking_availability (booking_id,room_id,booking_date,start_time,end_time,is_test)
select id,room_id,booking_date,start_time,end_time,coalesce(is_test,false) from public.bookings
where status='confirmed' and room_id is not null and booking_date is not null and start_time is not null and end_time is not null
on conflict (booking_id) do nothing;