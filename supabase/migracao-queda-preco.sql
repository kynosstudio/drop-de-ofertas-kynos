-- Drop de Ofertas — selo "Baixou de preço" (2026-12-28)
-- Rode este arquivo inteiro no SQL Editor do Supabase. É idempotente:
-- rodar de novo não quebra nem apaga nada.
--
-- O site já funciona SEM esta migração (só não mostra o selo nas ofertas
-- do banco). Com ela, qualquer atualização de preço na ofertas_site —
-- bot, dashboard ou sync — alimenta o selo sozinha, pelo trigger:
--   preço caiu  -> guarda o preço anterior conhecido + quando caiu
--   preço subiu -> limpa os dois (selo some na hora)
-- O selo também some sozinho no site depois de 7 dias (queda-preco.js).
-- `preco_antigo` (preço riscado da loja) NÃO é usado pelo selo.

alter table public.ofertas_site
  add column if not exists preco_anterior_conhecido numeric,
  add column if not exists preco_baixou_em timestamptz,
  add column if not exists historico_preco jsonb not null default '[]'::jsonb;

create or replace function public.registrar_queda_preco()
returns trigger language plpgsql as $$
begin
  if new.preco is not null and old.preco is not null
     and abs(new.preco - old.preco) >= 0.01 then
    -- histórico: preço que tinha antes + quando a mudança foi vista
    new.historico_preco := coalesce(old.historico_preco, '[]'::jsonb)
      || jsonb_build_object('preco', old.preco, 'em', now());
    if new.preco < old.preco then
      new.preco_anterior_conhecido := old.preco;
      new.preco_baixou_em := now();
    else
      new.preco_anterior_conhecido := null;
      new.preco_baixou_em := null;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists ofertas_site_queda_preco on public.ofertas_site;
create trigger ofertas_site_queda_preco
  before update of preco on public.ofertas_site
  for each row execute function public.registrar_queda_preco();

-- Conferência rápida (opcional, depois de alguma queda real):
-- select id, preco, preco_anterior_conhecido, preco_baixou_em
-- from public.ofertas_site where preco_baixou_em is not null;
