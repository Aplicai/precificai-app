# Comentários do Erick no artefato "Tour v6 do Precificaí" (23/12/2026)
Artefato: https://claude.ai/artifact/2hodJUU52eiEaDkxjJoc8a (galeria antiga, com lightbox; os comentários ficaram presos à imagem ampliada)
Prints: /private/tmp/claude-501/s/124618717735/scratchpad/galeria6/m/NNN.jpg (cópia em /Users/erick/dev/precificai-builds/tour-v6/final-mobile)

1. **Login (m001, abertura splash → login):** "Acho que podemos tirar todos esses desenhos, talvez trocar a Precí e a logomarca de lugar."
   → tirar as ilustrações decorativas do login; inverter posição Precí × logo.
2. **Seu negócio / perfil (m021, primeira tela após login):** "Acho que podemos pedir o WhatsApp como obrigatório, para remarketing, o que acha? Acho que podemos deixar tudo obrigatório na verdade."
   → decisão de produto: pede opinião. (LGPD: WhatsApp obrigatório precisa de finalidade clara + consentimento separado para marketing.)
3. **Entrada, receita sugerida 12 fatias (m033):** "Aqui o texto ficou esquisito."
   → reescrever o texto dessa tela.

## Decisão (23/12, chat)
- Item 2 (final): primeira tela mantém Nome do negócio, Seu nome, WhatsApp e Cidade; NENHUM campo com rótulo "(opcional)"/"(obrigatório)"; só o nome do negócio é exigido para continuar. Feito em src/screens/PerfilScreen.js.
