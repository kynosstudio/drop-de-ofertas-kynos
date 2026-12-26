-- Drop de Ofertas — contas de clientes (polimento111)
-- Rode no SQL Editor do Supabase. Permite o proprio usuario apagar a
-- conta (auth.users) sem service_role no cliente. Dados sincronizados
-- vivem em user_metadata.drop e somem junto; perfil cai por cascade.
create or replace function public.apagar_minha_conta()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'sem sessao'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.apagar_minha_conta() from public, anon;
grant execute on function public.apagar_minha_conta() to authenticated;
