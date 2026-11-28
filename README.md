# Serviço de notificações — Ports and Adapters

Projeto refatorado de uma implementação “single file” para arquitetura hexagonal. O contrato HTTP e os canais fake, SMS e e-mail foram preservados; o canal `push` foi acrescentado como demonstração de extensibilidade.

## Como executar

```bash
cp .env.example .env
npm install
npm run prisma:migrate
npm run dev
```

Interface visual em `http://localhost:3008` (ou na porta definida por `PORT`). A tela permite cadastrar contatos, enviar e acompanhar notificações, reenviar falhas e consultar a caixa fake. A API também pode ser chamada diretamente; exemplos em `test.http`.

## Testar com Postman ou Insomnia

Importe `postman/Notificacoes.postman_collection.json` e, se necessário, `postman/Local.postman_environment.json`. No Insomnia, use a opção de importar uma coleção Postman. Inicie o servidor antes dos testes; a coleção usa `http://localhost:3008` por padrão. Execute primeiro “Criar contato para os testes”; o ID será guardado automaticamente. Para testar retry, execute “Criar notificação falha para testar retry” antes de “Reenviar notificação falha”.

```bash
npm run build
npm test
npm run cli -- 1 fake "Mensagem pelo CLI"
npm run cli -- 1 push "Mensagem pelo CLI"
```

## Arquitetura

```mermaid
flowchart LR
  HTTP[Adaptador HTTP/Express] --> UC[Casos de uso]
  CLI[Adaptador CLI] --> UC
  UC --> DOMAIN[Domínio e políticas de canal]
  UC --> CR[ContactRepository]
  UC --> NR[NotificationRepository]
  UC --> DP[DeliveryPort]
  UC --> FI[FakeInboxRepository]
  CR --> PRISMA[Adaptadores Prisma]
  NR --> PRISMA
  FI --> MEMI[Inbox em memória]
  DP --> FAKE[Fake]
  DP --> SMS[SMS]
  DP --> EMAIL[Console/SMTP]
  DP --> PUSH[Push]
  PRISMA --> DB[(SQLite)]
  COMPOSITION[Composition root] -. instancia .-> UC
  COMPOSITION -. instancia .-> PRISMA
  COMPOSITION -. instancia .-> DP
```

### Responsabilidades

- `src/domain`: entidades simples, estados/canais tipados, validações de contato e políticas específicas dos canais.
- `src/usecases`: operações independentes de HTTP/Prisma e orquestração dos repositórios e da entrega.
- `src/ports`: interfaces de persistência, entrega, caixa fake, relógio e geração de IDs.
- `src/adapters/primary`: tradutores Express e CLI.
- `src/adapters/secondary`: Prisma, repositórios em memória, fake/SMS/e-mail/push.
- `src/composition.ts`: único ponto que lê configuração e instancia/acopla dependências.
- `src/index.ts`: apenas inicialização da porta HTTP.

### Decisões das portas

As portas de persistência são separadas por agregado (`ContactRepository` e `NotificationRepository`) porque os casos de uso normalmente não precisam de operações dos dois. A entrega é uma porta única com uma implementação composta por canal: novos canais só precisam de uma política no domínio e de um adaptador secundário registrado no composition root. Assim, um canal novo não muda domínio nem casos de uso. Repositórios, relógio e IDs têm portas pequenas para permitir testes determinísticos sem framework, banco ou tempo real.

## Regras e divergências registradas

- Nome do contato com mínimo de 2 caracteres; email/telefone válidos quando informados; pelo menos email ou telefone.
- `optOut` aceita `fake`, `sms`, `email` e o novo `push`.
- Limite: no máximo 5 notificações por contato nos últimos 60 segundos, contando registros já existentes e todos os canais solicitados.
- Canais duplicados na mesma requisição são enviados uma única vez, mas continuam contando pelo array original no limite.
- SMS: exige telefone e máximo de 160 caracteres no POST.
- E-mail: exige email e `subject` no POST.
- Retry exige no máximo 3 tentativas; notificação enviada retorna conflito.
- Divergência encontrada no código original: o POST validava tamanho do SMS e subject do e-mail, mas o retry não fazia essas validações. Para preservar o comportamento, as políticas distinguem a validação de criação e a de retry.
- Nenhum erro interno expõe stack trace ou mensagem de Prisma ao cliente; respostas internas usam `500` com mensagem genérica.

## Adaptadores secundários

- `ConsoleEmailDeliveryAdapter`: preserva o provedor simulado anterior.
- `SmtpEmailDeliveryAdapter`: envia e-mail real via Nodemailer quando `EMAIL_PROVIDER=smtp` e as variáveis SMTP estão configuradas.
- `PushDeliveryAdapter`: canal simulado novo.
- `InMemory*`: repositórios e inbox para testes e execução sem Prisma.

## Extensibilidade demonstrada

O canal `push` foi incluído por meio da política de domínio e de um adaptador composto, sem alterar os casos de uso. O CLI reutiliza `SendNotificationsUseCase` e repositórios em memória. `createMemoryApplication()` cria uma aplicação completa sem Prisma.

## Checklist

- [x] Todas as rotas existentes têm os mesmos status principais e formatos JSON.
- [x] Domínio e casos de uso não importam Express ou Prisma.
- [x] Regras centralizadas em domínio/políticas, sem cópia entre enviar e reenviar.
- [x] Um único composition root (`src/composition.ts`) instancia dependências e lê `process.env`.
- [x] Casos de uso testáveis com repositórios em memória, clock e random configuráveis.
- [x] Canal `push` demonstrado sem alterar domínio ou casos de uso.
- [x] CLI demonstra segundo adaptador primário.
- [x] Aplicação em memória demonstrada sem Prisma.
- [x] Diagrama hexagonal incluído.
