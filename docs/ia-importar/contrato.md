# Contrato: subir cardápio e nota fiscal com IA (3 frentes em paralelo)
Plano aprovado: /Users/erick/.claude/plans/magical-greeting-harp.md
Copy: PT-BR, "você", frases curtas, SEM travessão (—), sem jargão. Nada de dependência nova sem OK.

## Edge functions (frente A) — POST, header Authorization: Bearer <JWT do usuário>, CORS igual montar-receita
### ler-cardapio
Entrada: `{ arquivo: '<base64 sem prefixo data:>', mime: 'image/jpeg'|'image/png'|'image/webp'|'application/pdf' }` (≤ ~4 MB de base64)
Saída OK: `{ ok: true, itens: [{ nome: string, tamanho: string|null, preco: number|null, categoria: string|null }], nicho: string|null }`
 - `nicho` = chave de NICHOS do montar-receita (confeitaria, salgados, marmitas, hamburgueria, pizzaria, padaria, acai_sorvete, bebidas, petiscos) ou null.
 - Máx. 80 itens. Ignora endereço, telefone, redes sociais, nomes de pessoas.
Erro: `{ ok: false, error: 'unauthorized'|'arquivo'|'limite'|'ia'|'erro' }` (status 401/400/429/502/500)
### ler-nota
Entrada: `{ arquivo: '<base64>', mime: 'image/jpeg'|'image/png'|'image/webp'|'application/pdf'|'application/xml'|'text/xml' }`
Saída OK: `{ ok: true, origem: 'xml'|'ia', itens: [{ descricao: string, quantidade: number, unidade: string, valor_total: number, valor_unitario: number }], fornecedor: string|null, data: 'YYYY-MM-DD'|null }`
 - NUNCA devolve CPF/CNPJ do comprador, endereço, nome de pessoa física. `fornecedor` = razão social/nome fantasia do emitente (empresa) apenas.
 - Máx. 150 itens. Nada é gravado no servidor além do contador de uso.
Erro: igual ler-cardapio.
### Limites (tabela ia_uso + RPC ia_uso_reservar(p_user_id uuid, p_tipo text, p_limite_conta int, p_limite_projeto int) → boolean, só service role — migration 20261211130000)
cardapio: 5/conta/dia, 200/projeto/dia. nota: 15/conta/dia, 500/projeto/dia. Dia = America/Sao_Paulo.

## App
### src/services/arquivoIA.js (frente B escreve; frente C importa)
- `escolherArquivo({ aceitar: ['imagem','pdf','xml'], fonte?: 'camera'|'galeria'|'arquivo' })` → `Promise<{ base64, mime, nome } | null>` (null = cancelou).
  Web: `<input type=file>` (accept conforme `aceitar`); imagens comprimidas via canvas para lado máx. 2000 px, JPEG ~0.8. Nativo: expo-image-picker (camera/galeria, quality 0.7, base64: true); PDF/XML no nativo só se expo-document-picker existir (hoje NÃO existe → não oferecer no nativo).
- `chamarFuncaoIA(nome, { arquivo, mime })` → resposta JSON da função (usa supabase.functions.invoke com o JWT; timeout 45 s; erros de rede → `{ ok:false, error:'rede' }`).
### Cardápio (frente B)
- `src/utils/cardapio.js` (puro): `normalizarItensCardapio(itens)` → `[{ id, nome, tamanho, preco, categoria, pedido }]` (`pedido` = texto para `entenderPedido`, ex. "Brigadeiro 25 g"; dedup; descarta lixo).
- Fila na jornada (frente B edita src/services/jornada.js, só adicionando): `salvarFilaCardapio(itens)`, `lerFilaCardapio()` → `{ itens, feitos: Set<id> }`, `marcarItemCardapioFeito(id)` — linha `missao='cardapio'`, `dados = { itens, feitos: [] }`.
- Entrada: param `{ modo:'proximo', itemCardapio: { id, pedido, preco } }` abre já com o pedido; o resultado compara com `preco` (preço atual).
### Nota fiscal (frente C)
- `src/utils/notaFiscal.js` (puro): `interpretarItemNota(descricao, quantidade, unidade, valor_total)` → `{ nomeLimpo, qtdCompra, unidadeCompra: 'g'|'kg'|'ml'|'L'|'un', valorPago, tipoSugerido: 'ingrediente'|'embalagem' }`; `sugerirCorrespondencia(item, materias, embalagens)` → `{ alvo: { tabela, id, nome } | null, confianca: 0..1 }`; `variacaoPreco(antigo, novo)`.
- Tela `src/screens/ImportarNotaScreen.js` (rota raiz `ImportarNota`), entradas em MateriasPrimas (menu do +), Embalagens, Jornada (missão conferir_precos, link secundário).
