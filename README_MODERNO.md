# VXA-OS v2.1.6 — Cliente Cross-Platform Moderno (Web/PWA, PC Nativo & Mobile)

Substituição completa e **100% compatível em protocolo binário** do cliente legado RGSS3 (RPG Maker VX Ace) do **VXA-OS**, mantendo o servidor oficial autoritativo em Ruby/EventMachine intacto e adicionando suporte nativo multiplataforma com o novo Design System artesanal **Dark Obsidian & Astral Gold**.

---

## 1. Como Iniciar e Testar Agora (1 Clique)

Na raiz do projeto (`d:\VXAOS`), basta dar **duplo-clique** em:

- **`Iniciar_Tudo.bat`** — Inicia automaticamente os 3 serviços em conjunto e abre o navegador em `http://localhost:5173`:
  1. **Servidor Oficial Ruby EventMachine** (`127.0.0.1:5000`)
  2. **Gateway Binário WebSocket <-> TCP (`@vxaos/ws-bridge`)** (`ws://localhost:5001` + `/health`)
  3. **Cliente Moderno React 19 + PixiJS v8 (`@vxaos/client`)** (`http://localhost:5173`)
- **`Parar_Tudo.bat`** — Encerra limpa e imediatamente os serviços nas portas `5000`, `5001` e `5173`.
- **`Sincronizar_Dados.bat`** — Reextrai automaticamente todos os `.rvdata2`, Note-Tags e gráficos/áudios sempre que você editar mapas, itens, classes, inimigos ou missões no editor do RPG Maker VX Ace.

### Contas Prontas no Banco SQLite (`Server/Data/Database.db`)

| Tipo de Conta | Usuário | Senha | Detalhes |
| :--- | :--- | :--- | :--- |
| **Administrador + VIP** | `admin` | `admin` | Grupo `ADMIN` (acesso ao Painel Admin), 30 dias VIP ativos, herói **Admin** Nv.3, Guilda **Fenix** |
| **Jogador Padrão** | `lola` | `123456` | Grupo `STANDARD`, herói **Lola** Nv.1 |

*(Você também pode criar novas contas e novos personagens diretamente pela interface do cliente!)*

---

## 2. Controles (PC & Mobile Touch)

### Teclado & Mouse (PC)
- **Movimento (8 direções)**: `W A S D` ou `Setas Direcionais`
- **Atacar / Falar com NPC / Baús**: `Ctrl` (ou `Z`)
- **Pegar Drop no Chão**: `Espaço` ou clique direto sobre o item no mapa
- **Selecionar Inimigo Próximo**: `Tab` (ou clique sobre inimigos/jogadores)
- **Atalhos Rápidos (Hotbar)**: Teclas `1` a `9` (arraste itens ou skills para os slots; clique direito limpa o slot)
- **Chat Multicanal**: `Enter` para focar/enviar (`/clear` limpa, `/who` lista jogadores online)
- **Emotes (Balões sobre a cabeça)**: `F3` a `F12`
- **Janelas**:
  - `I` — Inventário (30 slots) & Equipamentos (9 Paperdolls ao vivo)
  - `H` — Habilidades (Skills)
  - `C` — Status & Distribuição de Pontos de Atributo
  - `Q` — Diário de Missões (Quests)
  - `F` — Amigos (Online / Offline / Sussurro)
  - `G` — Guilda (Principal, Gerir, Membros & Brasão 8×8)
  - `M` — Menu & Configurações (Áudio, Escala Pixel-Art, Tela Cheia, Controles Touch)
  - `Insert` — Painel de Administração (exclusivo Monitor/Admin; `Shift + Clique` no mapa teleporta Admin instantaneamente)
  - `Esc` — Fecha janelas abertas ou limpa o alvo selecionado

### Mobile / Telas Touch
- **Thumbstick Virtual de 8 Direções** no canto inferior esquerdo.
- **Roda de Ação Ergonômica** no canto inferior direito: Ataque/Interação contínuo, Pegar Drop, Alvo Próximo e Roda de Emotes.
- **Botões Rápidos de Toque** no Inventário (`Usar/Equipar`, `Atalho`, `Largar`, `Vender/Guardar/Ofertar`) sem depender de clique direito ou duplo-clique.

---

## 3. Arquitetura do Monorepo

- `Server/` — Servidor Ruby EventMachine v2.1.6 oficial + SQLite (`Server/Data/Database.db`) + Ruby portátil em `.tools/ruby/`.
- `packages/protocol/` — Serializador/Desserializador binário TypeScript 1:1 com os **87 opcodes** de `Enums::Packet`, MD5 e framing assimétrico VXA-OS.
- `apps/ws-bridge/` — Gateway de baixa latência WebSocket (`:5001`) <-> TCP (`:5000`) com sonda HTTP `/health`.
- `apps/client/` — Motor gráfico PixiJS v8 (autotiles VX Ace A1–A5 + B–E, cascata animada, sombras automáticas, 9 camadas Paperdoll por direção, projéteis, animações `.rvdata2`, popups de dano/cura/EXP/LevelUp, clima, iluminação/tom) + UI React 19 + Zustand + Howler.js + PWA.
- `tools/` — Extrator `.rvdata2` -> JSON (`tools/data-extractor/extract_all.rb`), sincronizador de assets (`tools/sync-data.mjs`), orquestrador (`tools/dev-runner.mjs`) e teste E2E de protocolo (`tools/test-protocol-e2e.mjs`).

---

## 4. Comandos de Build Multiplataforma

```powershell
# Sincronizar dados do RPG Maker VX Ace (.rvdata2 + Graphics + Audio)
npm.cmd run sync-data

# Testar todos os pacotes binários E2E contra o servidor Ruby
npm.cmd run test:protocol

# Gerar build de produção Web / PWA (apps/client/dist)
npm.cmd run build

# PC Nativo (Windows / Linux / macOS via Tauri v2 - requer Rust toolchain)
npm.cmd run desktop:dev
npm.cmd run desktop:build

# Mobile Nativo (Android / iOS via Capacitor)
npm.cmd run mobile:sync
```
