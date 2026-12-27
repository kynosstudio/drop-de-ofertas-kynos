-- Link rastreável /r/<slug> do Drop de Ofertas Kynos.
-- RODAR UMA VEZ no SQL Editor do Supabase (projeto do Drop), antes do push
-- da rota. Sem esta tabela, o bot não publica o mapa e posta link direto.
-- Leitura pública (a rota resolve no navegador), escrita só admin (bot com
-- login do site), clique anônimo só via RPC que incrementa o contador.

create table if not exists public.links_rastreaveis (
  slug text primary key,
  destino text not null,
  oferta_id text,
  titulo text,
  cliques integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.links_rastreaveis enable row level security;

drop policy if exists "links leitura publica" on public.links_rastreaveis;
create policy "links leitura publica" on public.links_rastreaveis
  for select to anon, authenticated using (true);

drop policy if exists "admin gerencia links" on public.links_rastreaveis;
create policy "admin gerencia links" on public.links_rastreaveis
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

create or replace function public.registrar_clique_link(p_slug text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.links_rastreaveis
     set cliques = cliques + 1, atualizado_em = now()
   where slug = p_slug;
$$;

revoke all on function public.registrar_clique_link(text) from public;
grant execute on function public.registrar_clique_link(text) to anon, authenticated;
