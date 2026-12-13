-- 003: Boshlang'ich 2 ta filialni qo'shish (idempotent)
insert into public.branches (name, address, phone)
values
  ('1-filial (Markaziy)', 'Toshkent sh., Chilonzor tumani', '+998 90 000 00 01'),
  ('2-filial (Yunusobod)', 'Toshkent sh., Yunusobod tumani', '+998 90 000 00 02')
on conflict (name) do nothing;
