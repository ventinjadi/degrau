# Degrau

Hábitos e metas, um degrau por dia. App web em português que roda no navegador, pode ser instalado na tela inicial do celular e tem login.

**Abrir:** https://ventinjadi.github.io/degrau/

## O que faz
- **Hoje**: marca os hábitos do dia (feito/não feito ou quantidade, como copos de água), com sequência de dias e dias completos seguidos. Dá para voltar e marcar dias anteriores.
- **Semana**: grade dos 7 dias para marcar rápido e ver a constância.
- **Metas**: metas com prazo (ex.: ler 12 livros, treinar 150 vezes). Podem andar sozinhas ligadas a um hábito ou ser registradas à mão. Mostra quanto falta por semana e se você está no ritmo.
- **Progresso**: sequência atual, recorde, porcentagem dos últimos 30 dias e calendário do mês por hábito.
- **Hábitos**: criar, editar, reordenar, arquivar (mantém o histórico) e fazer backup em arquivo.

Frequências: todo dia, dias específicos da semana ou X vezes por semana.

## Técnica
- HTML, CSS e JS puros, sem build. PWA com `manifest.webmanifest` e `sw.js` (network-first).
- Login e dados no Supabase (projeto compartilhado dos apps), tabela `degrau_state` com uma linha por usuário e RLS por `user_id`.
- Controle de concorrência: se os dados mudarem em outro aparelho, o app pede para recarregar em vez de sobrescrever.
- Publicado pelo GitHub Pages a partir da branch `main`.

## Configuração
1. GitHub → Settings → Pages → Source: `main` / raiz.
2. Supabase → Authentication → URL Configuration → Redirect URLs: adicionar `https://ventinjadi.github.io/degrau/` (necessário para o login com Google e a confirmação de e-mail).

Nenhum dado pessoal fica neste repositório.
