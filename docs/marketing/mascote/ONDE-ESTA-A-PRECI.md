# Onde está a Precí (mapa para trocar o desenho em todo lugar)

> Levantamento de 22/12/2026 (master em `08f4c2f`, já com o "Opa, prejuízo!" de `3c0e8bf`).
> Regra do Erick: **mudou o desenho da Precí, muda em TODO lugar.**

## 1. Uma fonte só

```
docs/marketing/mascote/cabaca.py   (formas, cores, pintas, crista, poses: a FONTE)
        │  exporta (script do passo 2 do checklist)
        ▼
docs/marketing/mascote/cabaca-svg/*.svg   (18 SVGs: 9 poses/vistas × claro e escuro)
        │  copiados                         │  portado à mão (mesmos caminhos e coordenadas)
        ▼                                   ▼
precificai-site/assets/preci/*.svg    src/components/preci/PreciSvg.js (app: web, Android, iOS)
```

- Nada se desenha "na mão" fora do `cabaca.py`. Vídeo, landing, post e app partem dele.
- `PreciSvg.js` não é gerado: é uma cópia manual (react-native-svg) das formas do `cabaca.py`
  (corpo, crista de acento, asinhas, 22 pintas da seed 11, olhos, bico, papo). Tem que bater com os SVGs.
  O `__tests__/preci.test.mjs` confere parte disso (poses, pintas, título "Opa, prejuízo!").
- **Reações extras (23/12):** `reacoes.py` (usa as formas do `cabaca.py`) exporta mais 24 reações, 48 SVGs, para `cabaca-svg/`. Guia: `PRECI-REACOES.md`. O `reacoes_mais.py` exporta outras 50 (100 SVGs). Mudou o `cabaca.py`? Rodar também `python3 reacoes.py` e `python3 reacoes_mais.py`.
- Regras de desenho: `PRECI-CABACA.md`. Onde e quando ela aparece no app: `.specs/plans/preci-interacoes.md`.

## 2. Todos os lugares

### No repositório do app (`PrecificaApp`, master)

| # | Onde | Tipo | Desenho hoje | Status | Como atualizar |
|---|---|---|---|---|---|
| 1 | `docs/marketing/mascote/cabaca.py` | fonte do desenho | cabaça, crista de acento | atualizada (cabaça) | editar aqui primeiro |
| 2 | `docs/marketing/mascote/cabaca-svg/` (18 SVGs) | exportação | cabaça | atualizada (cabaça) | rodar o script do checklist (passo 2) |
| 3 | `docs/marketing/mascote/PRECI-CABACA.md` | ficha/regras | cabaça | atualizada (cabaça) | revisar texto |
| 4 | `src/components/preci/PreciSvg.js` | componente do app | cabaça (port manual) | atualizada (cabaça) | portar as mudanças à mão |
| 5 | `src/components/preci/PreciInline.js`, `PreciBalao.js`, `PreciCompanheira.js`, `PreciToFraco.js`, `regras.js`, `src/data/preciFalas.js` | app (usam o PreciSvg / falas) | via PreciSvg | atualizada (cabaça) | automático (só mexer se mudar pose/fala) |
| 6 | `src/components/EmptyState.js` (estados vazios de ~18 telas) | app | via PreciSvg | atualizada (cabaça) | automático |
| 7 | `src/components/trilha/TrilhaCartao.js`, `TrilhaMapa.js` (Home, trilha) | app | via PreciSvg | atualizada (cabaça) | automático |
| 8 | `src/components/ComemoracaoProduto.js`, `PrecosZeradosBanner.js`, `Jornada.js` | app | via PreciSvg | atualizada (cabaça) | automático |
| 9 | `src/screens/ProdutosListScreen.js` (alerta "Opa, prejuízo!"), `src/screens/onboarding/EntradaScreen.js` (companheira) | app | via PreciSvg | atualizada (cabaça) | automático |
| 10 | `__tests__/preci.test.mjs` | teste | confere PreciSvg | atualizada | ajustar se mudar pose/pinta |
| 11 | App publicado (web precificaiapp.com + Play Store) | app no ar | cabaça a partir do build com `8d900a4` | atualizada no código; no ar só após build | rebuild web (Vercel) + novo build Android (versionCode+1) |
| 12 | `docs/marketing/mascote/story-qual-preci.png` (não commitado) | story da enquete (Instagram) | cabaça, acento × 3 bolinhas | atualizada (cabaça) | só refazer se for usar de novo |
| 13 | `.specs/plans/preci-interacoes.md` | spec | cabaça | atualizada (cabaça) | revisar texto |
| 14 | `.specs/plans/trilha-home-mock.html` | mock da trilha | **perfil antigo** (`M76 160…`, crista `M70 62…`) | desenho antigo — precisa trocar (é só mock) | trocar o SVG embutido pelo `preci-frente-*.svg` |
| 15 | `.specs/plans/trilha-home.design.md` (linha 60) | spec | texto | **ainda diz "TÔ FRACO!"** — precisa trocar | trocar por "Opa, prejuízo!" |
| 16 | `.memory-bank/activeContext.md` (linha 17) | memória | texto | **ainda diz "TÔ FRACO!"** (histórico) | atualizar ao registrar a mudança |
| 17 | `video/anuncio-22-preci/` (`preci_svg.py`, `preci_parts.json`, `cena*.js/html`, `hf/index.html`, `assets/*.png`, `hf/assets/extra/*.png`) e entrega `video/entregas/anuncio-22-preci.mp4` | anúncio (vídeo) | **perfil antigo 2D** (`preci_svg.py`, classe `preci2d`) + **PNGs do 3D antigo** (`docs/marketing/mascote/3d`, ver CREDITOS.txt) | desenho antigo — precisa trocar | refazer `preci_svg.py` a partir do `cabaca.py` (`lateral()`/`frente()`), trocar os PNGs, re-renderizar no HyperFrames |
| 18 | `video/anuncio-22-preci/cena.v1.*`, `roteiro.v1.json`, `roteiro.v2.json` | versões antigas do anúncio | perfil antigo | **dizem "TÔ FRACO"** — histórico | não reusar; se reaproveitar, trocar para "Opa, prejuízo!" |
| 19 | `video/preci-01/out/preci-explica-precificai.mp4` (só render + voz, sem fonte) | vídeo | **anterior à cabaça** (21/12) | desenho antigo — precisa trocar | não há fonte no repo: refazer do zero com o `cabaca.py` |
| 20 | `video/preci-teste-2d/` (`teste.html`, `frames.mjs`, `teste-preci-2d.mp4`) | teste de animação | **perfil antigo 2D** | desenho antigo (teste, não publicar) | só se for reaproveitar |

**E-mails** (branch `feat/emails-preci`, 23/12): PNGs das 30 poses em `precificai-site/assets/email/preci/`, gerados por `scripts/email-preci-png.mjs`; medidas em `supabase/functions/email-ciclo-vida/poses.ts`. Mudou a Precí: gerar de novo, publicar o site e conferir a prévia.

Sem Precí (conferido): `public/`, `assets/` (ícones e logos), gráficos da Play Store
(`destaque-1024x500.png` e prints em `feat/native-store-build`; os prints são de antes da Precí), demais vídeos/reels/tutoriais em `video/`.

### Landing (`~/Documents/precificai-site`, commitada, ainda não pushada)

| # | Onde | Desenho hoje | Status | Como atualizar |
|---|---|---|---|---|
| 21 | `index.html` linha ~488 hero, `preci-frente-acena.svg` | cabaça | atualizada (cabaça) | copiar SVGs de novo |
| 22 | `index.html` ~554, erro "só ingredientes", `preci-frente-fraco.svg` + balão "Opa, prejuízo!" | cabaça | atualizada (cabaça) | copiar SVGs de novo |
| 23 | `index.html` ~609, rodapé dos passos, `preci-frente-pensa.svg` | cabaça | atualizada (cabaça) | copiar SVGs de novo |
| 24 | `index.html` ~687, chamada final, `preci-frente-feliz.svg` | cabaça | atualizada (cabaça) | copiar SVGs de novo |
| 25 | `assets/preci/preci-frente-fraco-escuro.svg` | cabaça, mas **plaquinha "TÔ FRACO!"** | **desatualizada** (difere do `cabaca-svg`; as outras 11 cópias batem) — hoje não é usada no `index.html` | copiar de novo de `cabaca-svg/` |

### Em outros branches (só histórico, nada disso vai para o ar)

| Branch | O que tem | Desenho |
|---|---|---|
| `feat/native-store-build` (local e origin) | `docs/marketing/mascote/` antigo: `gen.py` (perfil, esboço 1), `gen_*.py`, `preci3d.py`, `cartoon.py`, `fina.py`, `realista.py`, `heads*.py`, `asa*.py`, boards PNG, pasta `3d/` (9 PNGs + `render.mjs`/`frames.mjs`/`video.html`); `.specs/plans/mascote-preci.design.md` e `preci-no-app.design.md` | perfil antigo / 3D — desenho antigo, só arquivo |
| `claude/interesting-nobel-eb2760` (worktree `.claude/worktrees/dazzling-yonath-4d9506`) | `PreciSvg.js` da fase A | **perfil antigo** — não mergear esse PreciSvg por cima do master |
| `feat/montar-receita`, `primeiro-acesso-v2` | sem Precí | — |

### Fora do repositório (publicados; não mudam sozinhos)

Post, story ou anúncio já publicado **continua com o desenho de quando foi publicado** até ser substituído.

| Onde | O que | Como atualizar |
|---|---|---|
| Instagram @precificai.app (+ Facebook, crosspost) | story da enquete (`story-qual-preci.png`, cabaça); conferir se a foto de perfil ou algum post usa a Precí | manual na plataforma (stories somem em 24 h; destaques ficam) |
| Meta Ads | anúncio 22 (`anuncio-22-preci.mp4`, desenho antigo) se tiver sido subido | conferir pelo MCP meta-ads; trocar o criativo por um re-render (nunca pelo navegador) |
| YouTube / Shorts | vídeos com a Precí, se publicados (anúncio 22, `preci-explica-precificai`) | subir de novo e trocar ID onde o vídeo estiver embutido |
| Play Store (app instalado) | a Precí do build publicado | novo build com versionCode maior |
| Canva / quadros da mascote | "Precí cabaça B — reações e vistas", "3 bolinhas" | refazer a partir do `cabaca.py` |

## 3. Checklist "Quando a Precí mudar"

1. **Editar só o `docs/marketing/mascote/cabaca.py`** (e o `PRECI-CABACA.md`). Conferir o quadro:
   `cd docs/marketing/mascote && python3 cabaca.py > /tmp/quadro.html` (com `bolinhas` como argumento para a crista de 3 bolinhas). Abrir em fundo claro e escuro.
2. **Exportar os 18 SVGs** (gera arquivos idênticos aos atuais quando nada mudou; conferido em 22/12):
   ```bash
   cd docs/marketing/mascote && python3 - <<'EOF'
   import re, cabaca as c
   fix = lambda s: re.sub(r'<svg viewBox="([^"]+)" width="[^"]+" height="[^"]+" (role="img" aria-label="[^"]+") style="[^"]*">',
                          r'<svg xmlns="http://www.w3.org/2000/svg" viewBox="\1" \2>', s, count=1)
   for d in (False, True):
       e = '-escuro' if d else ''
       out = {f'preci-frente-{p}{e}': c.frente(p, d) for p in ['comadre','acena','falando','pensa','feliz','fraco']}
       out.update({f'preci-tres-quartos{e}': c.tresq(d), f'preci-lado{e}': c.lateral(d),
                   f'preci-lado-falando{e}': c.lateral(d, 320, 'falando')})
       for k, v in out.items(): open(f'cabaca-svg/{k}.svg', 'w').write(fix(v))
   EOF
   ```
3. **App:** portar a mudança para `src/components/preci/PreciSvg.js` (constantes `CORPO`, `CRISTA`, `ASA`, `ASA_POS`, `PINTAS`, `OLHOS`, `PRECI_CORES`, `VISUAL`). Rodar `node --import ./__tests__/loader.mjs --test __tests__/preci.test.mjs` (ou `npm test`) e conferir no app web as poses (claro e escuro) ao lado dos SVGs.
4. **Landing:** `cp docs/marketing/mascote/cabaca-svg/preci-frente-*.svg ~/Documents/precificai-site/assets/preci/`, conferir `index.html`, commitar lá (push só com o Erick).
5. **Specs e mocks:** atualizar `.specs/plans/preci-interacoes.md`, `trilha-home.design.md` e o mock `trilha-home-mock.html` se mostrarem o desenho/texto.
6. **Vídeos:** para cada vídeo com a Precí (hoje: anúncio 22; `preci-01` sem fonte), refazer as partes a partir do `cabaca.py`, re-renderizar e substituir a entrega em `video/entregas/`.
7. **Publicar o app:** build web (`expo export --platform web --clear` + Vercel) e novo build Android (versionCode+1) para a Play Store.
8. **Fora do repo (manual):** trocar criativos ativos no Meta (via MCP meta-ads), vídeos no YouTube, foto/destaques do Instagram e quadros do Canva. Publicados antigos ficam como estão até serem substituídos.
9. Atualizar este arquivo e o Memory Bank (`activeContext.md`, `progress.md`).
