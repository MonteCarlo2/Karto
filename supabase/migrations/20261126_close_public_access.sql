-- Правила «для service role» были выданы роли public: кто угодно с открытым ключом сайта мог читать,
-- менять и удалять эти таблицы. Серверу они не нужны: service role обходит RLS.
drop policy if exists "Allow all operations for service role" on public.free_generation_feed;
drop policy if exists "Allow all operations for service role" on public.understanding_data;
drop policy if exists "Allow all operations for service role" on public.description_data;
drop policy if exists "Allow all operations for service role" on public.visual_data;
drop policy if exists "Allow all operations for service role" on public.price_data;

-- Свои данные Потока пользователь может только читать: пишет их сервер (здесь же лежит учёт генераций).
drop policy if exists "Users can view their own visual data" on public.visual_data;
create policy "Users can view their own visual data" on public.visual_data for select
  using (exists (select 1 from public.product_sessions s where s.id = visual_data.session_id and s.user_id = auth.uid()));
drop policy if exists "Users can view their own price data" on public.price_data;
create policy "Users can view their own price data" on public.price_data for select
  using (exists (select 1 from public.product_sessions s where s.id = price_data.session_id and s.user_id = auth.uid()));
