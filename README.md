# Fast BC (Fast Business Case) · V7.4.3

App de decisão (abrir um negócio, make or buy, importar vs local, ROI) com motor financeiro determinístico, entrevistador de IA real e Briefing Narrado.

## Princípio da IA

- A IA **só extrai e valida dados** e escreve a narração do briefing. Quem calcula VPL, payback e veredito é sempre o motor (`public/engine.js`).
- Não existe simulação de IA: nada de palavras-chave, regex ou respostas prontas. Sem uma IA real conectada, o app mostra "A IA não está disponível aqui" e oferece o passo a passo.
- A chave de API **nunca** vai para o front-end. Ela fica só na Netlify Function.
- A narração do briefing passa por uma trava: se a IA escrever um número que o motor não produziu, aquele slide volta para o texto automático.

## Estrutura

```
public/                 site estático (o que é publicado)
  index.html            telas e estilos (tokens --brand-*)
  app.js                interface, entrevistador, briefing
  onepage.js            one page vetorial da ideia (SVG e PDF), com QR code (qrcode-generator, MIT)
  engine.js             motor determinístico (VPL, payback, veredito)
  i18n.js               textos PT e EN
  services.js           gerado pelo build a partir de src/
src/services/
  aiAgent.ts            adapter da IA: mode 'artifact' | 'netlify'
  agentPrompts.ts       prompts, schema e saneamento (compartilhado)
  ttsService.ts         voz: mode 'artifact' | 'browser' | 'api'
  sttService.ts         microfone: mode 'artifact' | 'browser' | 'api'
  authService.ts        conta: mode 'local' | 'supabase' (confirmação, recuperação, sessão renovada)
  cloudSync.ts          casos na nuvem: juntar, enviar, apagar entre aparelhos
  billing.ts            planos no navegador (só segue endereços da Stripe)
src/engine/
  crossRules.ts         regras cruzadas determinísticas (custo zero)
src/browser.ts          expõe FBCAgent, FBCTTS, FBCSTT, FBCAuth e FBCRules
netlify/functions/
  agent.ts              chama o Claude com a sua chave
  tts.ts                voz por API (opcional)
  stt.ts                transcrição do microfone por API (opcional)
  account.ts            apagar conta e dados (LGPD)
  billing.ts            planos: assinar, gerenciar, plano atual
  stripe-webhook.ts     avisos assinados da Stripe que ligam e desligam o plano
src/server/             login do responsável, conta Supabase, limite diário
supabase/schema.sql     tabela de casos com Row Level Security
scripts/config.mjs      escreve public/config.js no build (só valores públicos)
public/privacidade.html, termos.html, legal.js
netlify.toml            cabeçalhos de segurança (CSP, HSTS)
```

## Uma mensagem por vez, rótulo da bolinha e campos de valor (V8.7)

- Na conversa guiada, tudo o que o personagem diz antes da resposta (o alerta da etapa que acabou, a abertura da próxima etapa e a pergunta) vem num balão só. Quando a pergunta é uma lista de itens, o botão "Abrir a etapa" fica na mesma linha de "Pular" e "Seguir".
- A bolinha flutuante tem um texto embaixo: "Falar com o consultor" (ou o gerente de projetos, ou a diretoria) antes da conversa e "Voltar ao …" depois.
- Os campos de valor escondem as setinhas do campo numérico e as linhas de itens dão pelo menos 150 px ao valor, para o número digitado aparecer inteiro.
- Ao voltar para editar um caso que já tem resultado, o rodapé divide o espaço do "Avançar" com "Resultados".
- O cálculo não mudou.

## Apresentações, bolinha flutuante, conversa guiada e gráfico no topo (V8.6)

- **Apresentação:** ao abrir um caso novo pela primeira vez, cada personagem aparece sozinho numa tela limpa, com o desenho da cadeira, o nome e uma frase do que faz. Na diretoria são VP, Engenharia, Operações, Financeiro, Marketing e Diretor de Risco; nos casos de troca, o Gerente de Projetos e o Gerente de Risco; em "Abrir um negócio", o Consultor de Negócios e o Pessimista. O de risco vem por último e pergunta se pode fazer perguntas que desafiem o projeto. "Pular apresentação" vai direto. Depois que a pessoa viu uma vez, a apresentação não volta sozinha (dá para rever na tela de escolha).
- **Sem mesa fixa no topo:** no passo a passo as cadeiras saíram do topo. Na conversa da diretoria, a mesa grande virou uma linha fina com os seis rostinhos, que rola junto com o chat.
- **Bolinha flutuante:** nas etapas e no resultado de cada caso há um botão redondo fixo à direita. Nos casos de troca e de negócio ele abre a conversa com o Gerente de Projetos ou o Consultor. Na diretoria é o ícone da mesa: abre a conversa já gerada com a IA ou, sem IA, as perguntas da diretoria uma por uma. Dentro do chat a bolinha não aparece.
- **Conversa guiada:** o personagem pede um briefing curto e depois pergunta na ordem das etapas da metodologia, preenchendo os mesmos campos do passo a passo. Com a IA ligada, o briefing e as respostas em palavras passam pela IA (regra 23 do prompt, com a etapa atual), que só devolve campos; o cálculo continua no motor. Sem a IA, o app não lê o texto: guarda o briefing e pergunta item por item, e diz isso na tela. Itens com lista (impostos, embalagem, etc.) levam para a etapa certa.
- **Gráfico primeiro:** no resultado, logo abaixo dos números, vem o gráfico com os controles de volume e preço.
- Testes: `run48` no jsdom cobre apresentação, pular, escolha do risco, bolinha, conversa guiada com e sem IA, make or buy com o Gerente de Projetos, gráfico no topo e a linha da diretoria.

## Três portas e painel de ideias no Fast Redução de Custo (V8.5)

- Os elmos da V8.4 saíram. A aba Redução de Custo tem três portas para a mesma ideia, com o mesmo cálculo e o mesmo Kanban:
  1. Passo a passo: as 5 fases curtas com campinhos (A ideia, O tamanho, A mudança, O dinheiro, O resultado). Cada fase mostra uma barra fina e "x de y respondidas".
  2. Fale com o Engenheiro: a conversa, com IA quando há chave, ou guiada sem IA. O que a pessoa conta preenche as fases.
  3. Formulário completo: para quem já tem os números, com o one page em PDF.
- Painel na mesma aba:
  - Meta de todos: uma barra com a economia por ano das ideias implantadas neste ano, contra a meta que a empresa define. Sem meta, mostra só o total.
  - Ideias do mês: as ideias recebidas no mês, da maior economia por ano para a menor, no máximo 10. Mostra ideias, não pessoas; o primeiro nome aparece só se a empresa deixar.
  - Caminho da ideia: recebida, em análise, em teste e implantada, na tela de protocolo e em "Acompanhar minha ideia".
- Área do Responsável, aba Ajustes: liga ou desliga cada porta (pelo menos uma fica ligada), a meta (valor e moeda) e as ideias do mês, com ou sem o primeiro nome. No modo local fica neste navegador; no Netlify fica no Blobs (chave cfg-v1) e só o administrador salva.
- Função de ideias no Netlify: novas operações abertas getcfg e board (sem contato, sem nome completo, sem conversa) e setcfg só para o administrador.
- O motor financeiro e os PDFs não mudaram.

## Botão "Gerar business case" (V8.3)

A barra de "já dá para rodar" saiu. O próprio botão mostra o progresso:

- **Sala da Diretoria e consultor:** o botão "Gerar business case" fica sempre ao lado da caixa de texto. Começa opaco e ganha cor conforme o caso recebe preço, custo e volume (os mesmos três números do motor). Quando o motor já roda, fica todo laranja e abre o resultado.
- **Clique antes da hora:** o botão não abre nada e mostra "Ainda não é possível ver os resultados: dados incompletos", com o que falta. A mensagem some na próxima resposta.
- **Fale com o Engenheiro:** o mesmo botão, "Revisar e enviar", fica laranja assim que a ideia foi contada. Antes disso, avisa que falta contar a ideia.

O progresso vem dos números do caso, nunca das palavras da conversa.

## Domínio próprio: fastbusinesscase.com.br e fastbusinesscase.com

O `.com.br` fica como endereço principal, e o `.com` leva a ele. O Netlify faz esse redirecionamento sozinho quando um domínio é o principal e o outro é um apelido (alias).

1. **Comprar:** o `.com.br` só se registra no Registro.br, com CPF ou CNPJ. O `.com` se compra em qualquer registrador, ou no próprio Netlify em Domain management > Add a domain.
2. **Ligar no Netlify:** em Domain management, adicione `fastbusinesscase.com.br` e marque como domínio principal (Primary domain). Adicione `fastbusinesscase.com` e `www.fastbusinesscase.com.br` como apelidos.
3. **Apontar o DNS:** o jeito mais simples é usar os servidores DNS do Netlify. No Registro.br, em DNS, troque os servidores pelos 4 endereços que o Netlify mostrar. No registrador do `.com`, faça o mesmo. A troca leva de algumas horas a um dia.
4. **HTTPS:** em Domain management > HTTPS, o Netlify cria o certificado de graça quando o DNS já aponta para ele. Clique em Verify DNS configuration se demorar.
5. **Variáveis no Netlify:** `FBC_SITE_URL=https://fastbusinesscase.com.br` (volta do pagamento) e `FBC_ALLOWED_ORIGIN=https://fastbusinesscase.com.br` (só o seu site usa a IA). Faça um novo deploy.
6. **Supabase:** em Authentication > URL Configuration, ponha `https://fastbusinesscase.com.br` em Site URL e, em Redirect URLs, `https://fastbusinesscase.com.br/**`. Deixe também o endereço `.netlify.app` enquanto ele for usado.
7. **Stripe:** troque o endereço do webhook para `https://fastbusinesscase.com.br/.netlify/functions/stripe-webhook`. O segredo `whsec_` muda quando você cria um novo endpoint, então atualize `STRIPE_WEBHOOK_SECRET` também.
8. **E-mail de contato:** com o domínio, dá para criar um endereço como contato@fastbusinesscase.com.br e usar em `FBC_CONTACT_EMAIL` e `FBC_DPO_EMAIL`.

## Barra de dados e volta à conversa (V8.2)

- Sala da Diretoria e assistente: uma barra acima da caixa de texto mostra quanto do cálculo o app já tem. A marca "Já dá para rodar" fica onde o motor já tem preço, custo e volume (ou os dois custos e o volume, nos casos industriais). Daí para frente o botão "Rodar o business case" fica destacado e as perguntas só deixam o número mais preciso. A barra vem dos números do caso, nunca das palavras da conversa.
- Do resultado e das etapas, o botão "Falar com a diretoria" (ou "Voltar à conversa") reabre a conversa. A pessoa conta o que mudou, por exemplo outro modelo de negócio, e a IA troca os valores antigos pelos novos.
- Engenheiro do Fast Cost Reduction: uma barra de 4 partes (a ideia, frequência, o que muda, custo). Só a ideia já basta para enviar, e o botão "Revisar e enviar agora" aparece; o resumo lista o que falta conferir.

## Planos e pagamento (V8.1, fase 2)

Sem as variáveis abaixo, a tela "Planos" só mostra o que cada plano inclui, sem botão de compra. Com elas, a pessoa assina o Pro dentro do app e a cobrança é feita pela Stripe.

**O que entrou**
- Três planos: Grátis, Pro e Empresa. Os limites de casos na nuvem e de pedidos à IA por dia ficam na tabela `plan_limits` do Supabase e podem ser mudados lá, sem novo deploy.
- Assinar: mensal ou anual, cartão ou Pix Automático (só no mensal), teste grátis uma vez por conta, cupom de desconto e CPF ou CNPJ pedidos na página da Stripe.
- Gerenciar sozinho: trocar cartão, ver as faturas e cancelar na página da Stripe, aberta por "Gerenciar assinatura".
- Segurança: só o servidor grava a assinatura, a partir dos avisos assinados da Stripe (webhook). A pessoa só lê a própria. Os dados do cartão nunca passam pelo app. Ao apagar a conta, a cobrança é cancelada antes.
- IA por plano: cada conta tem seu limite diário. Quem paga usa a IA sem o código de acesso.
- Empresa: o botão abre um e-mail para `FBC_CONTACT_EMAIL`. Equipes e login corporativo ficam para a fase 3.

**Passo a passo (uma vez)**
1. Rode de novo `supabase/schema.sql` no SQL Editor. Ele só acrescenta as tabelas novas.
2. Crie a conta na Stripe (stripe.com) com o CNPJ ou CPF e a conta bancária, e ative a conta. Teste primeiro no modo de teste.
3. Em Catálogo de produtos, crie o produto "Fast BC Pro" com um preço mensal em BRL e, se quiser, um anual. Copie os IDs `price_...`.
4. Em Configurações > Pagamentos > Formas de pagamento, ligue Cartão e, se quiser, Pix.
5. Em Configurações > Faturamento > Portal do cliente, permita trocar a forma de pagamento, ver faturas e cancelar.
6. Em Desenvolvedores > Webhooks, adicione `https://SEU-SITE/.netlify/functions/stripe-webhook` com os eventos `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` e `invoice.payment_failed`. Copie o segredo `whsec_...`.
7. No Netlify, cadastre `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO_MONTH`, e se quiser `STRIPE_PRICE_PRO_YEAR`, `STRIPE_PIX=on` e `FBC_TRIAL_DAYS` (padrão 7, 0 desliga). Faça um novo deploy.

A Stripe não emite nota fiscal de serviço (NFS-e) no Brasil. Para isso, use um emissor de NFS-e ligado à Stripe ou o seu contador.

Testes: `npm test` roda 15 verificações do pagamento contra uma Stripe e um Supabase falsos. A cobrança de verdade só é testada depois do deploy, primeiro com as chaves de teste da Stripe.

## Contas na nuvem, privacidade e segurança (V8.0, fase 1)

Sem configurar nada, o app continua igual: tudo no aparelho e a conta em modo de teste. Com as variáveis abaixo, cada pessoa cria uma conta de verdade e os casos ficam salvos no Supabase, sincronizados entre celular e computador.

**O que entrou**
- Login completo: criar conta com aceite dos termos, confirmação por e-mail, "Esqueci minha senha", senha nova pelo link, sessão que se renova sozinha, Google (ligado no painel do Supabase).
- Casos na nuvem: cada caso vira uma linha da tabela `cases`; a mudança mais nova ganha; caso apagado some nos outros aparelhos. Ao sair, os casos da conta saem do aparelho (ficam na nuvem).
- Banco protegido: Row Level Security, cada conta só lê e grava os próprios casos; limite de 500 casos por conta; a data de cada mudança vem do relógio do servidor.
- LGPD: páginas `privacidade.html` e `termos.html` (modelo para revisar com advogado), aceite gravado na conta com a versão, "Meus dados" com baixar tudo em JSON e apagar a conta.
- Segurança do site (`netlify.toml`): CSP, HSTS, X-Frame-Options, Permissions-Policy, COOP.
- Limite diário de IA e voz por visitante (`FBC_AI_PER_DAY`, padrão 400; o endereço fica só como resumo embaralhado).

**Passo a passo (uma vez)**
1. Crie a conta grátis em supabase.com e um projeto (região São Paulo).
2. No projeto: SQL Editor > New query > cole `supabase/schema.sql` > Run.
3. Em Project Settings > API copie a Project URL, a chave anon (ou publishable) e a service_role (ou secret).
4. Authentication > URL Configuration: Site URL = endereço do app no Netlify; em Redirect URLs adicione o mesmo endereço.
5. No Netlify, Site configuration > Environment variables:
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY` (públicas, vão para `config.js`)
   - `SUPABASE_SERVICE_ROLE_KEY` (secreta, só a função `account` usa para apagar a conta)
   - `FBC_COMPANY`, `FBC_CNPJ`, `FBC_CONTACT_EMAIL`, `FBC_DPO_NAME`, `FBC_DPO_EMAIL`, `FBC_CITY` (aparecem nas páginas de privacidade e termos)
   - opcional `FBC_AI_PER_DAY`
6. Faça um novo deploy. O build escreve `public/config.js`; ele se recusa a rodar se a chave secreta for colocada no lugar da anon.
7. Google (opcional): Authentication > Providers > Google, com o ID do cliente criado no Google Cloud.

Testes: `npm test` roda 13 verificações da nuvem contra um servidor falso que imita o Supabase. A ligação com um projeto real só é testada depois do deploy.

## "Mil" é mil (V7.4.3)

- Todas as IAs que leem números da pessoa (entrevista, Consultor e Engenheiro) recebem a regra do português: "mil" é mil (35 mil = 35.000), "milhão"/"mi" é milhão, "bilhão"/"bi" é bilhão, vírgula é decimal e ponto separa milhar.

## Estudo de mercado sempre visível na conta (V7.4.2)

- A conta do estudo de mercado é pessoas × % que vira cliente × compras por mês. Com 35.000 pessoas, 1,5% e 8 compras dá 4.200 vendas por mês, e o app mostra isso na própria etapa.
- Se o caso estiver usando um volume digitado no lugar do estudo de mercado, a etapa e o resultado mostram os dois números e o botão "Usar meu estudo de mercado" volta para a conta.
- A IA não desliga mais o estudo de mercado que a pessoa preencheu quando a conversa traz um volume solto.
- O aviso de volume alto passa a mostrar os três números da conta.

## Consultor e volume do caso (V7.4.1)

- **Perguntar não muda de etapa:** no celular, o teclado fechava ao tocar em Perguntar e o toque caía em Próximo. Agora a barra de navegação some enquanto se escreve no Consultor, o campo não reabre o teclado depois do ditado, e Próximo e Concluir ignoram toques logo depois de usar o Consultor.
- **Número dito vai para a caixinha:** quando a pessoa diz um valor dela ("aluguel de 2.000"), a IA marca a sugestão como `stated` e o app preenche o campo sozinho, com um aviso na conversa. Estimativas do Consultor continuam como sugestões para tocar. Quem decide o que é número da pessoa é a IA, não uma busca de palavras.
- **Conferência do volume e da margem (abrir negócio):** a etapa de mercado mostra as vendas por dia e avisa quando passam de 1.000 por dia ou quando "Pessoas na região" passa de 300 mil (provável população da cidade inteira). O resultado também avisa quando cada venda custa mais do que traz (provável custo do mês digitado como custo por unidade), com botões para revisar.
- **Equilíbrio:** quando o caso não se paga em nenhum volume, o painel diz "não chega ao equilíbrio" em vez de repetir o volume atual.
- O motor financeiro e o memorando de 4 páginas não mudaram.

## One page da ideia em 4 faixas, vetorial (V7.4)

O one page do **Fast Redução de Custo** agora é uma página A4 paisagem em 4 faixas: topo (protocolo, status, título e o saving por ano), os 4 pilares (Ideia, Validação, Custo, Implementação), o gráfico de fluxo de caixa anual com os KPIs numa linha (VPL, ROI, Payback, Custo total) e o rodapé com a nota de método, o link **Abrir no Fast BC** e um QR code.

- **Vetorial, sem imagem:** a página é desenhada em SVG (prévia e impressão) e, dentro do Claude, em PDF vetorial com jsPDF. O texto é selecionável, o gráfico é nítido e o link é clicável. Não há mais captura em canvas.
- **Baixar PDF / Imprimir:** no site, abre a janela de impressão já em A4 paisagem (escolha "Salvar como PDF"). Dentro do Claude, onde a impressão é bloqueada, entrega o arquivo PDF.
- **Link e QR code:** cada impressão grava uma cópia congelada (Rev. 0, 1, 2…) e o link abre `?modo=ideia&id=CR-XXX&rev=N&s=chave` em modo somente leitura, com **Enviar feedback** (Aprovado, Ajustar premissa, Dúvida), que nunca muda os números, e **Duplicar para simular**. A chave aleatória impede adivinhar o link de outra ideia.
- **Onde a cópia fica:** com a função `ideas` do Netlify e o Blobs configurados, a cópia fica no servidor e abre em qualquer aparelho. Sem servidor (modo local), fica só no aparelho que gerou, e a tela avisa isso.
- **Dentro do Claude** não existe endereço público, então o app pede o endereço do seu site para montar o link e o QR code. Sem ele, o rodapé mostra um aviso no lugar do link.
- **Campos novos no formulário:** Origem da estimativa (Cotação, Histórico, Estimativa informal) e Volume confirmado, usados no pilar Validação.
- O motor financeiro e o memorando executivo de 4 páginas não mudaram.

## Baixar o PDF (V7.3.1)

- Dentro do Claude, o PDF só é entregue pela permissão de downloads da página. O app espera essa permissão ficar pronta, em vez de tentar um link de download que a página bloqueia sem aviso.
- Cada passo aparece num aviso fixo embaixo da tela (gerando, confirme na janela do Claude, pronto, não salvo), mesmo com a página rolada.
- Depois de gerar, o aviso oferece **Ver o PDF aqui** (as mesmas páginas do arquivo, dentro do app) e **Salvar PDF** de novo. Isso vale para o memorando executivo e para o one page do Fast Redução de Custo.
- Se o app do celular não salvar arquivos, o aviso diz isso e sugere abrir o Fast BC no navegador ou no computador.
- O botão Imprimir só aparece fora do Claude, porque lá a impressão é bloqueada.

## Ajustes do teste gravado (V7.3)

- **Microfone no Fale com o Engenheiro:** ao Enviar (ou Enter), a gravação é encerrada, o texto guardado da sessão é limpo e qualquer resultado que chegue depois é ignorado (cada gravação tem um número de sessão). Para gravar de novo, é preciso tocar no microfone.
- **Ouvir respostas:** chave no cabeçalho do Engenheiro, desligada por padrão, e botão Ouvir em cada balão. Usa a voz do navegador (pt-BR) ou a do app do Claude; sem voz disponível, fica em silêncio. Começar a gravar cancela a fala.
- **Textos:** boas-vindas da Sala da Diretoria reescritas; prévia do Fast Redução de Custo mostra o saving por unidade em moeda (R$ 5,00) e a nota "Prévia simplificada: não inclui impostos, prazo de pagamento nem custo de capital (WACC)."; botões do bloco de ações quebram linha em vez de cortar.
- **Já tenho os números:** racional estratégico, imagem, outros custos únicos e metas/WACC ficam em "Detalhes avançados / Engenharia", fechado por padrão (abre sozinho se já tiver dados).
- **Kanban:** cada card mostra "Abrir e avaliar →"; o aviso de armazenamento diz modo local quando não há servidor, e só fala do servidor quando ele existe.
- **Make or Buy:** o botão "Comparar lado a lado" na barra fixa ganhou cor de destaque.
- Motor financeiro e memorando PDF de 4 páginas não mudaram.

## Portaria das ideias, Fale com o Engenheiro, Kanban e Estatísticas (V7.2)

Duas portas no mesmo site:

- **Operador (sem senha):** `https://SEU-SITE.netlify.app/ideias` (também vale `/?modo=ideias`). Abre só o Fast Redução de Custo, pensado para o celular: o card **Fale com o Engenheiro**, o botão **Já tenho os números (preencher direto)** e **Acompanhar minha ideia** pelo protocolo. A identificação (nome opcional, setor/linha, contato opcional) só é pedida na hora de protocolar. Use esta URL no QR Code da fábrica.
- **Responsável:** `https://SEU-SITE.netlify.app/` → **Área do Responsável** → e-mail e senha. Libera o Fast BC completo, o **Kanban de Ideias** e as **Estatísticas**, com botão **Sair**.

**Fale com o Engenheiro** faz quatro perguntas, uma por vez (ideia/desperdício, frequência/volume, adaptação/investimento, referência de custo), aceita texto ou microfone, nunca recusa uma ideia, mostra o resumo (o que vai mudar, faixa preliminar, o que validar) e gera o protocolo `CR-AAAA-NNN` com status Recebida.

- Com IA (dentro do Claude, ou no Netlify com `ANTHROPIC_API_KEY`): o Claude lê o que a pessoa escreve e preenche os campos. O prompt fica em `src/services/agentPrompts.ts` (`buildEngineerPrompt`), a chamada em `services/aiAgent.ts` (`engineer`), e a resposta é conferida por `sanitizeEngineerTurn`.
- Sem IA: **modo guiado**, com perguntas fixas, botões e respostas guardadas como a pessoa escreveu. A tela avisa "Modo guiado: perguntas fixas, sem IA". Não há leitura de texto por palavra-chave: a origem do número vem do botão que a pessoa toca (chute/não sei → Estimativa informal; etiqueta/sistema → Referência de sistema; cotação; histórico).

Onde as ideias ficam:

- **Netlify:** função `netlify/functions/ideas.ts` + Netlify Blobs (loja `fbc-ideas`). O celular do operador e o computador do Responsável veem os mesmos dados. O login do Responsável é conferido no servidor (token assinado, 12 horas).
- **Prévia do Claude / arquivo local / servidor sem as variáveis:** `localStorage` do aparelho (`services/ideasRepo.ts`, modo local). Serve para demonstrar; as ideias não saem daquele aparelho. O acesso do Responsável é criado no próprio aparelho e protege só a navegação.

Por que não usar `VITE_...` para a senha: tudo o que vai para o front-end pode ser lido por quem abre o site. Por isso a senha fica só nas variáveis do servidor.

Variáveis no Netlify (Site configuration > Environment variables):

| Variável | Obrigatória | Para quê |
|---|---|---|
| `FBC_AUTH_SECRET` | sim | texto aleatório com 16+ caracteres, assina o login |
| `FBC_ADMIN_EMAIL` / `FBC_ADMIN_PASSWORD` | sim | login do Responsável (senha com 8+ caracteres) |
| `FBC_ADMIN_NAME` | não | nome que aparece no histórico |
| `FBC_EVALUATOR_EMAIL` / `FBC_EVALUATOR_PASSWORD` / `FBC_EVALUATOR_NAME` | não | um avaliador, que não pode excluir ideias |
| `FBC_ENG_OPEN` | não | `on` deixa o Fale com o Engenheiro usar a IA sem o código de acesso (os outros usos da IA continuam pedindo `FBC_ACCESS_CODE`) |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | para IA | como nas seções acima |

Testar localmente com os dois modos: `npm install`, crie um arquivo `.env` com as variáveis acima (não suba esse arquivo) e rode `npx netlify dev`. Operador: `http://localhost:8888/ideias`. Responsável: `http://localhost:8888/`. Num servidor estático simples (sem funções), use `http://localhost:PORTA/?modo=ideias`: tudo funciona em modo local.

Kanban: colunas Recebida, Em análise, Em teste, Implantada, Arquivada; mova pelo seletor ou arrastando. O painel da ideia edita números e origem, marca "Números validados", grava um comentário que o autor vê pelo protocolo, e tem **Promover para Business Case completo** (abre um Make or Buy preenchido e grava `linkedBusinessCaseId`). `notifyStatusChange` é um ponto de extensão (hoje só registra no log) para um aviso futuro por e-mail ou mensagem. Os campos `processTag` e `companyId` ficam prontos para a ligação futura com a base técnica.

O motor de cálculo e o memorando de 4 páginas não mudaram.

## Fast Redução de Custo (V7.1)

Revisão do módulo de ideias de redução de custo (em inglês, Fast Cost Reduction).

- **Volume simples**: um volume anual e, se quiser, onde a peça se aplica. Saiu a tabela de produto, plataforma e mercado.
- **Custos únicos com ano de pagamento**: Desenvolvimento e P&D (horas × custo por hora), desenvolvimento do fornecedor, ferramental do fornecedor, investimento de manufatura e o botão "Criar custo único" (teste e validação, qualidade, logística ou outro). Ano em branco é o ano do SoP. Custo em branco conta como zero.
- **Metas de redução de custo**: payback alvo, anos de benefício considerados (1 a 10, padrão 3, contados a partir do SoP) e custo de oportunidade (padrão do app 14% ao ano, ou outra taxa). O plano de pagamento de capital se monta sozinho a partir do ano de cada custo.
- **PDF de uma página** (A4 deitado) no lugar do CSV e do JSON: identificação, conceito e escopo com imagem opcional, resumo, indicadores, impacto no cliente e limites, evidências e riscos, business case com custos por ano, prazos, parecer do Gerente de Projetos e do Gerente de Risco quando estiver atualizado, triagem preliminar e caixas de decisão em branco. Sai no idioma e na moeda escolhidos.
- **Ideias salvas**: botão no topo do app e na página inicial. Qualquer ideia pode ser salva, mesmo incompleta, e reaberta depois. Ficam no navegador, no próprio aparelho. "Nova ideia" guarda a atual antes de limpar.
- **Levar para um business case**: cria um caso Make or Buy já preenchido (custo atual e futuro, volume anual, lead time até o SoP, ferramental e investimentos no CAPEX, P&D, desenvolvimento do fornecedor e testes no bloco de desenvolvimento, moeda, taxa e horizonte) ou abre o mesmo caso direto na Sala da Diretoria.
- O motor `calculateCostReduction` não mudou; a tela só monta as entradas dele. Ideias salvas na V7.0 são convertidas para o novo formato ao abrir.
- Moeda SEK foi adicionada à lista do módulo. Nada do modelo de imagem usado como referência (marcas, nomes de fábricas, códigos de veículos, números de peça) foi copiado.

## Fast Cost Reduction (V7.0)

Nova opção na página inicial: um business case rápido para uma ideia de redução de custo.

- **Cálculo puro e testado** em `src/engine/costReduction.ts` (`calculateCostReduction(inputs)`), com os casos de teste em `src/engine/costReduction.test.ts` (`npm test`). Saving por unidade, saving anual, custo total, payback simples, VPL (fluxos anuais de fim de período, primeiro ano proporcional ao mês do SoP), TIR por bisseção (só com exatamente uma troca de sinal) e a triagem preliminar: Aguardando dados, Fast Track / Go, Revisão necessária ou No Go. A triagem nunca bloqueia salvar ou exportar; só erros de validação bloqueiam.
- **Ano-base fixo em 2027 por padrão**, para as ideias ficarem comparáveis entre si; dá para desligar nas premissas financeiras.
- **Taxa de desconto**: o padrão é a taxa do app (WACC 14%), ou uma taxa digitada. Ela só entra no VPL.
- **Parecer do Gerente de Projetos e do Gerente de Risco**: neste módulo eles fazem o papel crítico. O parecer vem só da IA real (dentro do Claude ou na Netlify Function com a sua chave, tarefa `fcr`). Sem IA, a tela diz isso e o cálculo continua funcionando; não há texto pronto.
- **Salvar e exportar**: as ideias ficam na lista da própria tela (no navegador) e saem em CSV ou JSON.
- Nenhuma marca, nome interno ou dado de terceiros foi copiado da ferramenta usada como referência; só a lógica.

### Ajustes no memorando PDF (V7.0)

- Pág. 2: "Payback simples" fica à esquerda da linha de M27 e "Payback descontado" à direita da linha de M31, em duas linhas quando falta espaço, os dois na mesma altura e com fundo branco.
- Págs. 3 e 4: a nota do Monte Carlo diz o que o código faz com o lead time (sem três pontos, varia pela faixa da origem, arredondado para meses inteiros; com três pontos, usa a estimativa), que os dias em trânsito ficam fixos e que as variáveis são sorteadas de forma independente. A coluna Faixa do anexo mostra o mesmo.
- Pág. 1: "Memorando de decisão & base das estimativas" fica em uma linha. O documento segue com 4 páginas.

## Rodar localmente

```bash
npm install
npm run build          # gera public/services.js
npm run typecheck
npx netlify dev        # serve public/ e as funções em /.netlify/functions/*
```

## Publicar no Netlify

O "arrastar e soltar" do Netlify (Netlify Drop) publica só arquivos estáticos e **não roda as funções**, então a IA não funcionaria. Use um destes dois caminhos:

- **Pelo GitHub (mais simples):** crie um repositório privado no GitHub, suba o conteúdo desta pasta e, no Netlify, use **Add new site > Import an existing project** e escolha o repositório. O `netlify.toml` já define `npm run build`, a pasta `public` e as funções.
- **Pelo computador, com o Netlify CLI:** nesta pasta, rode `npm install`, `npx netlify login`, `npx netlify init` e depois `npx netlify deploy --build --prod`.

1. Crie o site por um dos caminhos acima.
2. Em **Site configuration > Environment variables**, crie:

| Variável | Obrigatória | Para quê |
|---|---|---|
| `ANTHROPIC_API_KEY` | sim | sua chave da API da Anthropic |
| `ANTHROPIC_MODEL` | sim | o id do modelo Claude que você quer usar (veja a lista de modelos na documentação da Anthropic) |
| `ANTHROPIC_FALLBACKS` | não | `default` ativa o fallback do lado do servidor quando o modelo recusar um pedido |
| `FBC_WEB_SEARCH` | opcional | `off` desliga a pesquisa de mercado na web (por padrão ela fica ligada) |
| `FBC_ACCESS_CODE` | recomendada | um código que só seus amigos sabem (ex.: `mesa42`). O app pede esse código na primeira vez que a pessoa usa a IA e guarda no navegador dela. Sem ele, qualquer pessoa com o link gasta da sua chave. Para trocar, mude o valor e faça um novo deploy: quem tinha o código antigo recebe o pedido de novo |
| `FBC_ALLOWED_ORIGIN` | recomendada | domínio do seu site (ex.: `https://fastbc.netlify.app`) para a função recusar chamadas de outros sites |
| `TTS_PROVIDER` | não | `elevenlabs` ou `openai`, só se quiser voz por API |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL` | se elevenlabs | voz ElevenLabs |
| `OPENAI_API_KEY`, `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE` | se openai | voz OpenAI |
| `FBC_TTS_VOICES` | não | JSON com uma voz por cadeira, ex.: `{"vp":"id1","eng":"id2","fin":"id3"}`. Cadeira sem voz usa a voz padrão do provedor |
| `STT_PROVIDER` | não | `openai` ou `elevenlabs`, só se quiser transcrever o microfone no servidor |
| `OPENAI_STT_MODEL` / `ELEVENLABS_STT_MODEL` | não | modelo de transcrição (padrão `whisper-1` / `scribe_v1`) |

3. Faça um novo deploy. Abra `https://SEU-SITE/.netlify/functions/agent` no navegador: deve responder `{"ready":true,"code":true}` (`code` é `true` quando o código de acesso está ligado).

## Mandar para amigos testarem

1. Defina `FBC_ACCESS_CODE`, `FBC_ALLOWED_ORIGIN` e um limite de gasto mensal na sua conta da Anthropic (Console > Billing > Limits).
2. Mande o link do site e o código de acesso por mensagem separada.
3. Cada uso da IA (entrevista, diretoria, Consultor e briefing) é uma chamada cobrada na sua chave. A pesquisa na web custa um pouco mais; desligue com `FBC_WEB_SEARCH=off` se quiser economizar.
4. Os casos de cada amigo ficam salvos só no navegador dele.

Fora do Claude também funcionam: o Consultor de cada etapa (agora passa pela função, com o prompt montado no servidor), o download do relatório em HTML e a voz e o microfone do navegador.

## Como o app escolhe o modo da IA

- Dentro do Claude (artifact): usa a IA nativa do artifact, com consentimento do usuário no primeiro uso.
- Fora do Claude: faz um `GET /.netlify/functions/agent`; se responder `ready: true`, usa o modo `netlify`.
- Para forçar, coloque no `<head>` do `index.html`: `<meta name="fbc-ai" content="netlify">` (ou `artifact`, ou `off`).
- Voz por API: `<meta name="fbc-tts" content="api">`. Sem isso, usa a voz do Claude (dentro do Claude) ou a voz do navegador (Web Speech, pt-BR) e, se não houver voz, legenda com tempo.

## Conversa do entrevistador (V3.2)

- Tela no estilo WhatsApp: perguntas e respostas em balões, caixa de mensagem fixa embaixo, menus (resultado, briefing, gráfico, "e se…") dentro da conversa.
- Cada pergunta vem com respostas prontas (múltipla escolha); a pessoa pode tocar ou escrever.
- Embaixo da resposta, a IA sugere campos que costumam ser esquecidos (impostos, frete, capital de giro…). Um toque pede para incluir.
- Pesquisa de mercado: quando faltam preço ou volume, a IA pode pesquisar dados reais na web e mostra as fontes como links. No app do Claude usa a pesquisa da própria plataforma; no Netlify usa a ferramenta de pesquisa da Anthropic (`web_search`, até 3 buscas por resposta, com custo extra na sua conta da API). O número pesquisado é só referência: ele não entra no cálculo sem a pessoa confirmar.
- Barra de gravação: ao tocar no microfone aparece a barra com ponto vermelho, tempo, ondas, cancelar, parar e enviar. A tela fica acesa (Screen Wake Lock) onde o navegador permite; se a tela apagar ou a pessoa sair, a gravação para e o app avisa.

## Microfone e leitura em voz

- Cada conversa com a IA (entrevistador e Advisor) tem um botão de microfone na caixa de mensagem e um botão **Ouvir** em cada resposta. Há também a opção "Ler as respostas da IA em voz alta". Quando a mensagem foi falada, a resposta é lida sozinha.
- Dentro do Claude: usa o ditado e a voz do próprio Claude. Isso funciona no Chrome e no app do Claude para computador. **No app do Claude para celular, no Safari e no Firefox, o Claude não oferece microfone nem voz para o artifact**; o app avisa isso e o texto continua funcionando.
- Fora do Claude (Netlify): usa o reconhecimento de voz do navegador (Chrome, Edge, Safari). Para navegadores sem ele, ligue a transcrição pelo servidor com `<meta name="fbc-stt" content="api">` e `STT_PROVIDER`. `<meta name="fbc-stt" content="off">` desliga o microfone.

## Segurança e custos (sugestões)

- A função aceita só `interview`, `briefing` e `advisor`, monta o prompt no servidor, limita o corpo a 40 KB, filtra os campos de entrada e saneia a saída.
- Com `FBC_ACCESS_CODE`, as funções `agent`, `tts` e `stt` recusam (401) quem não mandar o código, antes de chamar qualquer API paga.
- Defina `FBC_ALLOWED_ORIGIN`. Para limitar uso, ative um limite de requisições (por exemplo, Netlify Rate Limiting ou um contador por IP no Netlify Blobs) antes de divulgar o link.
- Defina um limite de gasto na sua conta da Anthropic.

## V5.0: custo com subcomponentes, embalagem, logística e qualidade

- Subcomponentes entram no custo: com subcomponentes, o campo de custo vira "outros custos por unidade" e uma linha mostra o custo total por unidade logo abaixo (ex.: R$ 52,20 = R$ 2,20 + subcomponentes R$ 50,00).
- Nova etapa "Embalagem, logística e qualidade" em todos os tipos de caso: embalagem, logística interna (compra e recebimento, montagem, movimentação, estoque) e qualidade (testes, inspeção, controle, investimento). Cada linha é por unidade (vai para o custo unitário), por mês (vai com os custos fixos) ou investimento (vai para o mês 0).
- Pontos sem resposta: o caso é calculado mesmo com perguntas em branco, e o resultado, o relatório e a Sala da Diretoria listam o que ficou sem resposta, com atalho para a etapa.
- O Pessimista e o Gerente de Risco têm o mesmo botão Ativar/Desativar e o "i" azul do Diretor de Risco.
- A IA pergunta sobre embalagem, logística interna e qualidade (regra 24) e pode marcar um bloco como "não se aplica" (campo `none`).

## V5.5: o Gerente de Projetos no Novo caso

- Em todos os modos do Novo caso (abrir um negócio, make or buy, localizar ou importar, ROI), o antigo "Advisor de IA" virou uma conversa no estilo da Sala da Diretoria.
- Quem fala é o Gerente de Projetos (nos casos de indústria) ou o Consultor de Negócios (ao abrir um negócio): uma pergunta numa bolha, com as opções dentro dela. A sua pergunta aparece como sua mensagem, à direita, e a resposta volta na bolha dele, com os valores para usar dentro da bolha.
- O Gerente de Riscos (ou o Pessimista) continua opcional. Se você desligar o Gerente de Projetos na mesa, a conversa some daquela etapa.
- O prompt do assistente fala na voz desse papel, com escrita direta (até 2 frases). Sem o aviso de rodapé.

## V5.4: bolha da diretoria mais enxuta

- A pergunta aparece uma vez só, sem caixa destacada. Se a fala já traz a pergunta, ela não se repete; o prompt também pede para não repetir.
- As respostas prontas ficam dentro da bolha de quem perguntou, acima do botão Ouvir.
- Sem o aviso longo de leitura em voz: onde não há voz, o botão mostra "Sem voz aqui" por um instante.

## V5.3: mais espaço para o chat e falas mais diretas

- Depois da primeira resposta, a mesa recolhe numa faixa fina com o rosto e o nome de quem está falando e o veredito.
- O botão "Mostrar mesa de diretores" abre a mesa completa (com Ativar do Risco e o "i"); "Recolher mesa" fecha de novo.
- O prompt ganhou a regra 26 (escrita direta): sem elogios nem repetição do que o usuário disse, frases curtas, pergunta curta e respostas prontas de até 4 palavras. A fala de cada diretor é, em geral, uma frase só.
- Textos fixos da sala (boas-vindas e "i" do Risco) ficaram mais curtos.

## V5.2: mesa de reunião da diretoria

- O vice-presidente fica na cabeceira, só com o rosto pequeno.
- Os diretores sentam dos dois lados de uma mesa de reunião para 6: Engenharia, Operações e Financeiro em cima; Marketing e Riscos embaixo.
- A cadeira "Você" saiu. No centro da mesa aparece o veredito do caso e o VPL, ou um convite para contar a ideia.
- No celular as cadeiras ficam em linhas de até 3, mais largas, sem empilhar.

## V5.1: desenvolvimento e validação

- Novo bloco "Desenvolvimento e validação" na etapa de investimento, separado do CAPEX e sem depreciação: engenharia própria (horas × custo da hora), engenharia do fornecedor, teste externo ou no fornecedor e validação interna.
- Quando entra no fluxo: o desenvolvimento é dividido nos meses de desenvolvimento a partir do mês 1 (tempo digitado, ou horas ÷ 160 h por mês); os testes são pagos no mês logo depois do desenvolvimento. O CAPEX continua 100% no Mês 0.
- Aviso quando os testes terminam depois do lead time. O investimento total (CAPEX + desenvolvimento e validação) aparece na etapa, no resultado e no relatório, e o ROI usa esse total.
- "Testes e validação" saiu das sugestões do CAPEX. A IA pergunta sobre desenvolvimento e validação (regra 25) e preenche o campo `dev`.

## Regras do motor que não mudam

- Custo de capital padrão 14% a.a., editável.
- CAPEX 100% no Mês 0; o lead time atrasa os fluxos positivos.
- Horizonte de 1 a 10 anos na tela, meses no motor.
- Veredito: Verde = viável na base e em −30%. Âmbar = quebra entre −10% e −30%. Vermelho = inviável na base ou quebra antes de −10%.

## V4: Sala da Diretoria, cadeiras e regras cruzadas

- **Home enxuta:** Continuar (só com rascunho), Sala da Diretoria e Novo Caso. Meus Casos e Aprender (Guias e Treino / Missões) ficam no menu do avatar.
- **Sala da Diretoria:** chat no estilo WhatsApp com a mesa fixa (Engenharia, Operações, Financeiro, Diretoria/VP e, se ligado, Diretor de Risco). Cada rodada faz **uma** chamada de IA, que devolve em JSON quem levanta a mão (`chairs`) e de qual cadeira é cada pergunta (`qby`). O VP abre; as outras cadeiras só falam quando acham uma lacuna. Aceita texto longo (até 15 mil caracteres).
- **Cadeiras:** todas com o mesmo desenho; muda só a plaquinha e um quadrado de status (verde ok, âmbar ressalva, vermelho crítico, cinza aguardando). Quem fala ganha destaque e as outras escurecem.
- **Novo Caso:** abrir um negócio tem o Consultor de Negócios e, se quiser, O Pessimista. Casos industriais têm Gerente de Projetos e Gerente de Risco, cada um com seu botão.
- **Regras cruzadas (`src/engine/crossRules.ts`):** contas fixas, sem IA e sem custo, que rodam ao sair de um campo ou avançar: preço x custo, volume x CAPEX x equilíbrio, prazo x horizonte x payback, funil x custo fixo, estoque em trânsito, OPEX, depreciação, receita do ROI e WACC. O alerta aparece num balão acima do rodapé do passo, nunca trava. Ao responder o balão (texto ou microfone), a IA real responde com o contexto daquele passo.
- **Vozes por cadeira:** cada cadeira tem tom e velocidade próprios na voz do navegador; com voz por API, `FBC_TTS_VOICES` escolhe uma voz para cada uma.
- **Relatório:** seções Parecer Técnico, Operacional, Financeiro e Riscos, montadas pelas mesmas regras.

## Conta (login opcional)

- O login é opcional e só aparece quando a pessoa pede (menu do avatar).
- Modo `local` (padrão): a conta fica neste navegador; a senha nunca é guardada, só um hash PBKDF2. **Serve para testar, não é segurança de verdade.**
- Modo `supabase`: coloque no `<head>` `<meta name="fbc-auth" content="supabase">`, `<meta name="fbc-supabase-url" content="https://SEU-PROJETO.supabase.co">` e `<meta name="fbc-supabase-anon" content="SUA_ANON_KEY">` (a chave anon é pública por desenho; a segurança vem das regras RLS do Supabase). O botão do Google liga quando o provedor Google está ativo no Supabase.
- A sincronização dos casos na nuvem ainda **não** foi feita: os casos continuam salvos só neste aparelho, e o app diz isso.

## V5.6: mesa de reunião com cabeceiras

- Na Sala da Diretoria, o VP senta na cabeceira da esquerda e o Diretor de Risco na cabeceira da direita.
- Engenharia e Operações ficam de um lado da mesa, Finanças e Marketing do outro, com o veredito no centro.
- A mesa continua recolhendo numa faixa com quem está falando, e o botão "Mostrar mesa de diretores" abre de novo.

## V5.7: correções pontuais de tela e texto

- Payback sempre em meses inteiros ("27 meses"), nunca "2 a 3 m".
- Tela "O que você quer decidir?": selo "Novo negócio" no card de abrir um negócio, título e descrição em linhas separadas, cards em 1 coluna no celular e em 3 só a partir de 640 px.
- Sala da Diretoria: os selos de status ficam sempre de pé (só o desenho da cadeira gira), o Diretor de Risco tem mais espaço na ponta da mesa, e o VP aparece como busto na mesa, na faixa, no balão do chat e no briefing.
- Etapas do assistente: o fim da página acompanha a altura da barra Voltar/Avançar; os botões de adicionar (+ Embalagem, + Criar...) só aparecem quando o bloco está em "Sim".
- "Quem senta com você": saiu a faixa fina sob as cadeiras, que parecia uma barra de rolagem. Passo 3 do trilho agora é "Frete/Imp.".
- Chat: quando a fala termina numa pergunta e o cartão de pergunta repete a mesma ideia com outras palavras, a pergunta aparece uma vez só.
- Texto livre no chat vai sempre para o adapter de IA real (`agent.interview`), sem fluxo fixo. O aviso de privacidade muda sozinho com o adapter: `ag.m.art` ("pelo app do Claude") no modo artifact e `ag.m.net` ("pelo servidor deste site") no modo netlify, ambos em `public/i18n.js`.

## V5.8: peça atual e peça nova lado a lado

- Nos modos Importar vs local, Make or buy e ROI, as etapas de custo, frete/impostos e embalagem/logística/qualidade mostram duas colunas: a opção de hoje à esquerda e a nova à direita. Cada linha tem "Vale para" (uma das peças ou as duas), então dá para lançar o frete da peça importada e o da peça local separados.
- As linhas que valem para as duas ficam numa seção própria abaixo das colunas. Investimento único fica numa seção à parte.
- A linha entre as colunas pode ser arrastada (20% a 80%), mexida com as setas do teclado, ou voltar ao meio com dois toques. Tocar no nome de uma coluna abre ela em 70%.
- Uma faixa "Peça a peça" aparece em todas as etapas a partir da 2ª, com o custo final por peça de cada lado e quanto a nova economiza ou custa a mais. Tocar num lado leva direto para o custo dele.
- O modo Novo negócio continua igual. O motor financeiro não mudou.

## V5.9: a tela toda dividida entre a peça atual e a proposta

- Na etapa 1, os modos Importar vs local, Make or buy e ROI pedem o nome da peça atual e o da proposta. Esses nomes aparecem nos dois cabeçalhos do topo, que ficam presos na tela enquanto você rola, e em todo lugar que antes dizia "Hoje" ou "Local". Dá para trocar o nome direto no cabeçalho.
- Nas etapas de custo, frete/impostos e embalagem/logística/qualidade, a tela inteira fica dividida em dois: tudo da peça atual à esquerda, tudo da proposta à direita. Prazo e rampa ficam do lado da proposta. O volume, que vale para as duas, fica numa faixa própria.
- Uma única linha vai de cima a baixo da tela. Ela se arrasta pela alça do meio ou por qualquer vão entre as colunas, de 10% a 90%. Todas as colunas da tela acompanham a mesma linha.
- Se só souber o custo total da peça atual, basta colocar no primeiro campo e deixar o resto da coluna em branco.

## V5.10: preenchimento simples de novo, comparação no resultado

- O preenchimento voltou a ser como na V5.7: um campo por item, com Comprar e Fabricar (ou Importado e Local, Hoje e Após o projeto) lado a lado só no Custo e volume. As colunas da V5.8 e a tela dividida da V5.9 saíram.
- No resultado, o quadro "Item a item" mostra cada custo das duas opções, por peça e por mês, com a diferença. Em vermelho fica onde a nova opção sai mais cara. Tocar num valor leva direto ao campo dele para corrigir, e depois "Ver resultado" volta com tudo recalculado.
- O quadro "Achados" guarda o que você descobre no caminho (potencial de redução, ponto de atenção, boa performance), com um valor estimado por ano. Os achados não entram no cálculo e aparecem no fim do briefing.

## V6.0: abas Atual e Proposta, revisões, base das estimativas e memorando de decisão

- **Abas das opções:** em Importar ou Local, Make or Buy e ROI, duas abas no topo (`1. Atual` e `2. Proposta`) com o custo posto por peça em cada uma. A Proposta abre por padrão. Cada aba mostra as mesmas etapas com os valores daquela opção, inclusive subcomponentes da peça atual (`blocks.subsA`) e `Copiar lista do outro lado`. Montar um negócio não tem abas.
- **Barra de diferença fixa:** Δ por peça (R$ e %), economia por ano e payback no formato `27m (2a 3m)`, com `⇄ Comparar lado a lado` (janela só de leitura; tocar numa linha abre o campo na aba certa).
- **Revisões:** `Rev. 0 — Base` e `+ Simular contra-proposta / Revisão`, que copia o caso. Pílulas para trocar e tabela Revisão | CAPEX | Custo atual | Custo novo | VPL | Payback | Veredito.
- **Origem das estimativas:** seletor opcional por valor (Cotação ±10%, Histórico ±20%, Análoga ±35%, Especialista/Chute ±40%, Estimativa IA, Não informado). Valores que a IA preencher sem origem ficam marcados como Estimativa IA. Lead time em três pontos (PERT) e reservas no teto (contingência e reserva gerencial), desligados por padrão.
- **Motor (funções puras em `public/engine.js`):** `irrAnnual`, `discountedPaybackMonth`, `profitabilityIndex`, `waterfallPV`, `tornadoDrivers`, `switchoverPoints`, `estimateQualitySummary`, `monteCarloNPV` (1.000 sorteios triangulares, semente fixa), `reserves`. As regras do motor não mudaram: o caso exemplo segue VPL R$ 59.531 e payback no Mês 27.
- **Memorando de Decisão & Base das Estimativas:** substitui o Report Executivo. Três páginas A4 vetoriais com títulos que já dizem a conclusão: KPIs, status quo vs proposta, ponte do VPL, caixa acumulado; tornado, pontos de virada, cenários, cone de incerteza, qualidade da estimativa, Monte Carlo, teto com reservas, PERT; marcos, riscos com mitigação e área, blocos opcionais (radar, poder × interesse, matriz competitiva, mini-RACI) e anexo de auditoria. Gaveta `Completar Relatório` fora do PDF. `Copiar Resumo Executivo` para WhatsApp ou e-mail.
- **Componentes de gráfico reutilizáveis:** `public/report.js` (`self.FBCSVG`): waterfall, cumCash, tornado, cone, stackBar, pareto, histogram, dumbbell, timeline, radar, matrix2x2.

## V6.1: etapa 1 com as duas peças, abas mais abaixo e gráfico de barras

- Na etapa 1 (Importar ou Local, Make or Buy e ROI) entram a peça atual (nome, moeda e custo) e a peça nova (nome, moeda, horizonte e custo de capital). Se a moeda da peça atual for outra, o app pede o câmbio e converte o custo para a moeda do caso.
- As abas das etapas seguintes levam os nomes das peças e ficam logo abaixo das cadeiras, acima do quadro da etapa, sem ficar presas no topo da tela.
- Um gráfico de duas barras compara o custo por peça da atual e da nova, abaixo das abas e no comparar lado a lado. Ele acompanha a revisão aberta, inclusive uma contra-proposta.
- Abrir/Montar negócio não muda. O caso exemplo continua com VPL de R$ 59.531 e payback no mês 27.

## V6.3.1: ajustes finais do memorando

Sem mudança no motor financeiro nem na estrutura de 4 páginas.

- **Payback (pág. 2):** os rótulos "Payback simples" e "Payback descontado" ficam na parte baixa do gráfico, onde as curvas já passaram do fundo, cada um sobre um fundo branco, para nenhuma linha cruzar o texto.
- **Riscos (pág. 3):** espaçamento da pág. 3 mais justo (histograma, Pareto, linha do tempo e tabelas), com quebra forçada depois dela; o anexo de auditoria começa limpo na pág. 4.
- **Tabela comparativa (pág. 1):** valores abaixo de R$ 2 mi em "mil" (R$ 1.140,0 mil, R$ 1.166,2 mil), para a soma fechar com R$ 26,2 mil e R$ 960,0 mil. A revisão ("Rev. 0 — Base") vai numa linha própria no cabeçalho, sem "·" solto.
- **Severidade dos riscos:** Alta / Alto quando a chance de VPL negativo é de 30% ou mais (riscos de volume e de pagar o investimento), a folga de volume é de 5% ou menos, ou o CAPEX é 65% ou mais de tudo o que o caso gera; os demais são Média / Médio. O título conta os dois ("4 pontos pedem atenção (3 altos, 1 médio).") e uma nota abaixo da tabela mostra o critério.
- **Donos por tema:** ferramental/cotação → Engenharia / Compras; volume/contrato → Comercial; CAPEX e caixa em trânsito → Financeiro / Compras (no lugar de "Diretor de Risco").
- **Textos:** "−30% ou −20%"; "uma queda de 2,6%" (ou "uma alta de", quando o limite é para cima); o Pareto ganhou o subtítulo "Peso no modelo / sensibilidade (custos mutuamente excludentes não são somados como desembolso real)"; a legenda separa ±50% (classe global) de ±40% (faixa por premissa sem origem); o Monte Carlo diz que usa distribuição triangular (mínimo, valor informado como mais provável, máximo pela faixa da origem) e a estimativa de três pontos para o lead time; a nota ¹ avisa que impostos não informados (PIS/COFINS, ICMS, despachante) ficam fora do cálculo.

## V6.3: memorando em PDF revisado (3 a 4 páginas, premissas transparentes)

- **Paginação:** o memorando tem quatro blocos de página. Pág. 1: cabeçalho, KPIs, tabela comparativa e ponte do VPL. Pág. 2: curva de caixa, tornado, tabela VPL = 0 e cenários de volume lado a lado, funil de precisão. Pág. 3: origem/Pareto, Monte Carlo, linha do tempo e riscos. O anexo de auditoria segue logo depois e só começa outra página quando não cabe. Não há quebra forçada antes de cada gráfico: `break-inside: avoid` fica só em cards, tabelas e gráficos; a tabela de riscos pode quebrar entre linhas, repetindo o cabeçalho.
- **PDF no app:** em vez de uma imagem por seção, cada bloco é renderizado e encaixado na folha A4 (títulos ficam com o bloco seguinte, páginas 1 e 2 fecham no fim da seção).
- **Tornado:** rótulos numa coluna fixa (165 px, alinhados à direita); a margem esquerda do gráfico é calculada pelo maior valor mínimo, então o texto negativo nunca encosta nos rótulos.
- **Cabeçalho:** o subtítulo só aparece se for diferente do título; "Rev. 0 — Base" não quebra; o selo mostra só a decisão na cor do veredito (o nome da cor fica no `aria-label`).
- **Curva de caixa:** folga à direita, eixo Y com margem calculada pelo maior rótulo, e o texto de payback vai para a esquerda da linha tracejada quando encostaria no fim do eixo. A linha do tempo distribui os rótulos em faixas para não se sobreporem.
- **Rateio do investimento (risco):** CAPEX ÷ volume produzido depois do lead time, `volumeAnual × (horizonteMeses − leadTimeMeses) / 12`. No exemplo: R$ 350.000 ÷ 30.000 un. = R$ 11,67/un. O texto mostra a base de unidades e meses.
- **Caixa em trânsito:** a tabela da página 1 mostra custo posto, custo anual das peças, dias e valor parado em trânsito, custo anual desse caixa (× WACC), custos fixos por ano e o custo total anual de cada lado antes do delta. No exemplo: R$ 180,0 mil de diferença da peça + R$ 26,2 mil de caixa em trânsito (R$ 187,4 mil × 14%) = R$ 206,2 mil. Os dias em trânsito entram na tabela "Origem de cada premissa".
- **Notas de método:** sob o fluxo anual do anexo, o memorando explica que VPL e TIR usam o fluxo mensal depois do lead time (ex.: M7–M36) à taxa mensal efetiva `(1 + WACC)^(1/12) − 1` (1,098% ao mês para 14% a.a.), e mostra o VPL que sairia descontando os totais anuais no fim de cada ano (menor, só leitura consolidada). Uma nota de rodapé explica que o custo posto é aditivo: `custo × (1 + II + frete)` + itens por peça.
- O motor financeiro não mudou: o exemplo "Importar ou Local" segue com VPL de R$ 59.531,17 e payback no mês 27.

## V6.2: custos fixos por tipo, subcomponentes sem soma, time do caso e PDF

- **Custos fixos em dois grupos:** custos operacionais (mão de obra, engenharia, desenvolvimento de terceiros, manutenção) e custos do imóvel (luz, água, aluguel, condomínio).
- **Detalhe por tipo, escolhido pelo botão (nunca pelo texto do nome):** mão de obra por mês, por hora (horas × valor × pessoas) ou por empreitada (valor ÷ meses); aluguel com IPTU do ano (÷ 12) e condomínio; manutenção pergunta se precisa comprar ferramenta; luz e água perguntam se já está instalado. Ferramenta e instalação entram uma vez no investimento do mês 0.
- **Caixinhas da IA:** num custo com título próprio, a IA sugere de 2 a 5 caixinhas (mensais ou pagas uma vez) sem valores. Só o total delas alimenta o caso. Tarefa `boxes` em `services/aiAgent.ts` e na Netlify Function, com saída limpa por `sanitizeBoxes`. Sem IA, as caixinhas são criadas à mão.
- **Peça final × subcomponentes:** os dois nunca somam. Se a soma dos subcomponentes divergir mais de 2% do custo da peça, o Gerente de Projetos avisa e a pessoa escolhe qual valor o caso usa (`core.subUse` / `core.subUseA`, padrão: peça final).
- **Time do caso no memorando:** nomes e funções do time, responsável e prazo por ação de risco, outras ações, e quem elaborou, revisou e aprovou, com situação e data. Fica salvo no caso, no aparelho. Revisão por várias pessoas, cada uma no seu celular, precisa de login com banco compartilhado (próxima etapa). Até lá, o botão "Copiar pedido de revisão" monta a mensagem para WhatsApp ou e-mail.
- **Baixar PDF:** gera um PDF de verdade no navegador (html2canvas + jsPDF do cdnjs, carregados só no clique). Dentro do app Claude no Android, que não salva arquivos, o app avisa para abrir no navegador.
