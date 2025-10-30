-- Allow users to insert only their own trips
create policy "Users can insert their own trips" on public.trips
  for insert using (auth.uid() = user_id);

-- Allow users to select only their own trips
create policy "Users can select their own trips" on public.trips
  for select using (auth.uid() = user_id);
