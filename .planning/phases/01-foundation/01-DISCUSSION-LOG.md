# Phase 1: Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-03-27
**Phase:** 01-foundation
**Areas discussed:** Session lifecycle, Working dir selection, File watcher scope, Permission model

---

## Session Lifecycle

### Q1: Quando a sessao Claude Code deve morrer?

| Option | Description | Selected |
|--------|-------------|----------|
| Tab close only | Sessao vive enquanto a tab existir. Sem timeout. Heartbeat detecta tab fechada. | |
| Inactivity timeout | Morre apos X minutos sem mensagem. Reabre automaticamente. | |
| You decide | Claude escolhe a melhor abordagem tecnica | ✓ |

**User's choice:** You decide
**Notes:** Claude has discretion on timeout strategy.

### Q2: Uma sessao por tab, ou global?

| Option | Description | Selected |
|--------|-------------|----------|
| Uma por tab | Cada tab = sessao independente. Pode trabalhar em livros diferentes. | ✓ |
| Global unica | Uma sessao so compartilhada entre tabs. | |

**User's choice:** Uma por tab

### Q3: Quando spawnar a sessao?

| Option | Description | Selected |
|--------|-------------|----------|
| Ao abrir o app | Spawna assim que abre. Pronto quando digitar. | ✓ |
| Na primeira msg | So spawna na primeira mensagem. Mostra spinner. | |
| Ao escolher livro | Spawna quando selecionar pasta/livro. | |

**User's choice:** Ao abrir o app

### Q4: Hot reload behavior?

| Option | Description | Selected |
|--------|-------------|----------|
| Kill + restart | Mata processo, perde contexto. Simples e seguro. | |
| Survive reload | Tenta manter vivo. Mais complexo. | |
| You decide | Claude escolhe a abordagem mais robusta | ✓ |

**User's choice:** You decide

---

## Working Dir Selection

### Q1: Como escolher a pasta do livro?

| Option | Description | Selected |
|--------|-------------|----------|
| Dropdown known | Scanneia BOOKS_DIR e mostra dropdown | ✓ |
| Free path input | Campo de texto pra qualquer path | |
| Both | Dropdown + opcao de path custom | |

**User's choice:** Dropdown known

### Q2: Trocar de livro no sidebar?

| Option | Description | Selected |
|--------|-------------|----------|
| Mantem sessao | Mesma sessao, so muda o reader | ✓ |
| Nova sessao | Mata sessao, spawna nova | |
| Pergunta user | Modal de confirmacao | |

**User's choice:** Mantem sessao

---

## File Watcher Scope

### Q1: O que monitorar?

| Option | Description | Selected |
|--------|-------------|----------|
| Livro ativo | So a pasta do livro selecionado | ✓ |
| Capitulo aberto | So o arquivo .md visivel | |
| BOOKS_DIR inteiro | Monitora tudo | |

**User's choice:** Livro ativo

### Q2: Tipos de mudanca?

| Option | Description | Selected |
|--------|-------------|----------|
| File content changed | Quando conteudo .md muda | ✓ |
| File created | Quando novo capitulo aparece | ✓ |
| File deleted | Quando capitulo e deletado | ✓ |

**User's choice:** All three selected

---

## Permission Model

### Q1: Como lidar com permissoes?

| Option | Description | Selected |
|--------|-------------|----------|
| Auto-accept tudo | acceptEdits + dangerouslySkipPermissions | ✓ |
| Mostrar no chat | Pedir OK do usuario antes de aplicar | |
| Accept edits only | Auto-aceita edits, mostra tool calls perigosos | |

**User's choice:** Auto-accept tudo

---

## Claude's Discretion

- Session timeout strategy
- Hot reload survival strategy
- EventBus implementation pattern
- chokidar Windows configuration

## Deferred Ideas

None
