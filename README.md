# Caderno Digital

Caderno de anotações leve, em 3 colunas (cadernos | notas | nota aberta),
a partir do planejamento feito no DeepSeek (estrutura estilo UpNote).

## Rota (leve, sem Flutter)
- **Web primeiro**: HTML/CSS/JS puros, sem dependências. Abrir `index.html`
  ou servir a pasta. Dados no aparelho (IndexedDB, reserva em localStorage).
- **Windows**: Tauri (`src-tauri/`) — instalador NSIS leve, só NSIS, no
  padrão do dono (Arquivos de Programas, destino visível com opção de trocar,
  caixinha de ícone na área de trabalho).
- **Android**: Capacitor (`capacitor.config.json`), mesma página embutida.
- **Sincronização**: Firebase (decisão do dono em 30/12/2026, no lugar do
  Supabase), código pronto em `sync.js` e desligado até preencher
  `firebase-config.js` — passo a passo em `docs/CONFIGURAR_FIREBASE.md`.
- **Bloqueio**: PIN neste aparelho (web/Windows/Android) e digital onde o
  aparelho suporta, em `security.js`. Botões na coluna dos cadernos.

## O que já funciona
- Cadernos da estrutura planejada (Caixa de Entrada, Diário 2026/2027,
  Projetos, Estudos e Leituras, Ideias, Arquivo) + criar caderno novo
- Criar, editar, duplicar, fixar, favoritar, mover de caderno e apagar notas
- Lixeira com restaurar e excluir definitivamente
- Tags com filtro, busca (Ctrl+K), ordenação
- 4 modelos: Nota Diária, Ata de Reunião, Nota de Leitura, Ideia Rápida
- Prévia Markdown (títulos, tarefas, tabelas, citações, [[links]])
- Backup/restauração em JSON

## Visual (30/12/2026)
- Ícone escolhido pelo dono em 30/12/2026: **Pedras preciosas** (leque
  ametista/rubi/safira com moldura dourada) em `icon.png`, `icons/`
  (512/192/180/64), `assets-b64/` e `icon.svg` no mesmo espírito
- Cabeçalho com brilho índigo/ciano, botões unidos em bloco único com hover
- Cor própria por caderno e por tag; cartões de nota com sombra e respiro
- Temas Índigo (escuro), Claro e Preto premium, com escolha guardada
- Editor com tipografia serifada confortável e título grande
- Tema **Papel** (identidade principal, padrão ao abrir): papel quente com
  textura, folha pautada com margem vermelha, capa verde de caderno com
  etiqueta de nome que vira ao abrir (clique pula), títulos manuscritos
  (fonte Caveat local em `fonts/`, OFL, funciona offline), espiral entre
  notas e editor, costura entre cadernos e notas, marcador de fita na cor
  do caderno. Índigo/Claro/Preto continuam no seletor, escolha guardada.
## Temas e ícone (prévia aguardando aprovação)

Seletor de temas em menu em cascata com amostras visuais e prévia ao passar o mouse: Papel, Índigo, Claro, Preto premium, Lousa de Giz, Jornal Antigo, Céu Noturno, Floresta, Aquário, Máquina de Escrever, Neon Cyberpunk, Aquarela, Biblioteca e Café. Ícone final escolhido: Pedras preciosas (refinamento 3), aplicado em todos os tamanhos.
