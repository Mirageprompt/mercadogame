# MercadoGame — Instruções para Claude Code

## ⚠️ REGRA ABSOLUTA: Segurança em primeiro lugar

Todo código gerado neste projeto deve seguir os padrões abaixo **sem exceção**,
mesmo que o contexto pareça simples ou interno. Não existe "vou corrigir depois".

---

## 1. Backend — API Server (Express + TypeScript)

### 1.1 Sanitização de inputs (SEMPRE)
Todo campo recebido via `req.body` ou `req.query` deve ser sanitizado antes de usar:

```typescript
// String de texto livre (nome, descrição)
const cleanName = String(input).trim().slice(0, 120);
if (cleanName.length < 2) { res.status(400)... return; }

// Telefone — apenas dígitos
const cleanPhone = String(input).replace(/\D/g, "").slice(0, 11);

// CPF — apenas dígitos
const cleanCpf = String(input).replace(/\D/g, "").slice(0, 11);

// URL — obrigatório https://, máximo 500 chars
const cleanUrl = String(input).trim().slice(0, 500);
if (cleanUrl && !cleanUrl.startsWith("https://")) { res.status(400)... return; }

// Número inteiro com range
const num = Number(input);
if (!Number.isInteger(num) || num < MIN || num > MAX) { res.status(400)... return; }

// Comentário de usuário
const cleanComment = comment ? String(comment).trim().slice(0, 500) : null;
```

**Nunca** usar `req.body.campo` direto sem sanitizar.

### 1.2 Logger estruturado (NUNCA console.error)
```typescript
// ERRADO — nunca fazer isso
console.error(err);
console.log("algo");

// CORRETO — sempre
import { logger } from "../lib/logger.js";
logger.error({ err }, "Descrição curta do contexto");
logger.info({ userId }, "Ação executada");
```

O logger usa Pino estruturado. Em produção não expõe stack traces para o usuário.

### 1.3 Respostas de erro (nunca vazar detalhes internos)
```typescript
// ERRADO — vaza mensagem interna
res.status(500).json({ error: "InternalError", message: err.message });

// CORRETO — mensagem genérica para o usuário
logger.error({ err }, "contexto");
res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
```

Exceção: mensagens de validação de input (400) podem ser descritivas.

### 1.4 Autenticação e autorização
- Todas as rotas privadas usam `requireAuth` middleware
- Todas as rotas admin usam `requireAdmin` middleware
- Verificar sempre se o usuário tem permissão sobre o recurso (não só se está autenticado):
```typescript
if (resource.ownerId !== req.user!.id && req.user!.role !== "admin") {
  res.status(403).json({ error: "Forbidden", message: "Acesso negado" });
  return;
}
```

### 1.5 Rate limiting — usar os limiters corretos
```typescript
// Em routes/index.ts:
router.use("/auth", authLimiter, authRouter);        // autenticação: 10/15min
router.use("/listings", createLimiter, listingsRouter); // criação: 30/h
// Demais rotas herdam o globalLimiter do app.ts (120/15min)
```

### 1.6 Queries no banco — sempre com limite
```typescript
// Sempre .limit() em queries que podem retornar muitos registros
.limit(Math.min(50, Number(req.query["limit"]) || 20))

// Nunca fazer SELECT * sem WHERE em tabelas grandes
// Sempre usar .limit(1) quando esperando um único registro
```

### 1.7 Parâmetros de rota
```typescript
// Usar stringParam para evitar undefined implícito
import { stringParam } from "../lib/params.js";
const userId = stringParam(req, "userId");
```

---

## 2. Frontend — React Native / Expo

### 2.1 Mensagens de erro ao usuário
```typescript
// ERRADO — expõe detalhe interno
} catch (err: unknown) {
  Alert.alert("Erro", err instanceof Error ? err.message : "Erro");
}

// CORRETO — mensagem genérica + log silencioso
} catch {
  Alert.alert("Erro", "Não foi possível completar a ação. Tente novamente.");
}
```

### 2.2 Validação de URL no frontend (espelhar backend)
```typescript
const cleanUrl = url.trim();
if (cleanUrl && !cleanUrl.startsWith("https://")) {
  Alert.alert("URL inválida", "A URL deve começar com https://");
  return;
}
```

### 2.3 Token de autenticação
```typescript
// Sempre pegar o token do AuthContext, nunca hardcodar
const { token } = useAuth();

// Sempre incluir no header das chamadas autenticadas
headers: { Authorization: `Bearer ${token}` }
```

### 2.4 Dados sensíveis nunca no estado visível
- Não exibir CPF completo — usar máscara: `***.***.${cpf.slice(6,9)}-**`
- Não exibir senha em nenhum momento
- Não logar tokens, senhas ou CPF no console

### 2.5 Inputs com limite de caracteres
```typescript
// Sempre definir maxLength em TextInput
<TextInput maxLength={120} ... />  // nome
<TextInput maxLength={500} ... />  // descrição
<TextInput maxLength={200} ... />  // token/url
```

---

## 3. Variáveis de ambiente e segredos

- **Nunca** commitar `.env`, `.env.local`, `.env.production` ou similares
- **Nunca** hardcodar API keys, tokens ou senhas no código
- **Nunca** commitar `service-account.json`, `credentials.json` ou equivalentes
- Manter `.env.example` com valores placeholder para documentar o que é necessário
- O `.gitignore` já cobre esses arquivos — verificar antes de qualquer commit

---

## 4. Commits e Git

- O repositório é **privado** no GitHub (`Mirageprompt/mercadogame`)
- Verificar `git status` antes de commitar — nunca incluir arquivos sensíveis
- Não commitar arquivos da pasta `.local/`, `.agents/`, `attached_assets/`
- Não commitar `replit.md`, `deploy-*.ps1`, `deploy-*.sh`

---

## 5. Checklist rápido antes de finalizar qualquer código novo

Antes de dar como pronto qualquer rota de API ou tela nova, verificar:

**Backend:**
- [ ] Todos os inputs de `req.body` estão sanitizados (tipo, trim, slice, range)?
- [ ] Erros usam `logger.error({ err }, "contexto")` e não `console.error`?
- [ ] Respostas 500 têm mensagem genérica (não `err.message`)?
- [ ] Rotas privadas têm `requireAuth` ou `requireAdmin`?
- [ ] Queries têm `.limit()`?
- [ ] Autorização verifica `ownerId === req.user!.id` onde necessário?

**Frontend:**
- [ ] Erros para o usuário são mensagens genéricas?
- [ ] URLs validadas com `https://` antes de enviar?
- [ ] Dados sensíveis (CPF) com máscara?
- [ ] Inputs com `maxLength`?
- [ ] Token do AuthContext no header das chamadas?

---

## 6. Stack do projeto (referência)

| Camada | Tecnologia |
|--------|-----------|
| App mobile | React Native + Expo Router |
| API | Express + TypeScript + Drizzle ORM |
| Banco | PostgreSQL (Neon serverless) |
| Auth | JWT (HS256, 7d, mínimo 32 chars) |
| Upload | Cloudinary |
| Push | Expo Push Notifications |
| Logger | Pino (estruturado) |
| Deploy mobile | EAS Build |
| Deploy API | Railway |
| Landing | Next.js → Vercel |
