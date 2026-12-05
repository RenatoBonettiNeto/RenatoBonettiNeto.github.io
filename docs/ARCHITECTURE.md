# Decisões arquiteturais

## Aplicação estática

React e TypeScript com Vite, Tailwind CSS e CSS para composição visual. A aplicação não usa backend, autenticação, banco de dados ou analytics. Inter e JetBrains Mono são distribuídas localmente pelo Fontsource, sem requisições a provedores de fontes em execução. Ícones são do Lucide React.

Os componentes recebem dados já validados. `schemas/content.ts` define os esquemas Zod, e as tipagens são inferidas deles. O serviço carrega os sete JSONs em paralelo, valida, filtra `visible: false` e ordena por `order` sem alterar a entrada. Dados opcionais vazios não geram seções ou links.

A carga é atômica: se um arquivo falhar, a página apresenta erro e permite tentar novamente. Isso evita publicar um perfil parcialmente carregado sem indicar a falha. Requests são cancelados quando o componente é desmontado.

## Pré-renderização da Home

No build, `npm run prerender` gera um bundle SSR de `src/entry-server.tsx` e grava o HTML da Home em `dist/index.html`, com os mesmos JSONs publicados em `dist/data`. O conteúdo aparece antes do JavaScript e fica legível para quem não executa scripts. O `<div id="root">` recebe `data-content-version`, um hash dos dados publicados.

No navegador, a Home continua buscando os sete JSONs, o que preserva a carga atômica e a tela de erro. Com os dados carregados:

- se a versão coincide com a do HTML e a rota ainda é a Home, o React hidrata o HTML existente e reaproveita os nós;
- se os JSONs servidos mudaram depois do build, a Home é redesenhada do zero com os dados novos, sem erro de hidratação;
- se a carga falha, a tela de erro substitui o HTML estático.

Só a Home é pré-renderizada. Links diretos para outras rotas (`/#/projects/…`) são renderizados no cliente; um script no `<head>` oculta a Home estática até o React assumir, para que ela não pisque. O servidor usa um roteador estático com a mesma regra de `href` do HashRouter (`#/…`): a hidratação não corrige atributos, e um link `/projects/…` levaria ao 404 do Pages. O ano do rodapé vem do build (`__BUILD_YEAR__`), para que servidor e cliente gerem o mesmo texto. O atributo `data-app="ready"` no `<html>` indica que o React assumiu a página; os testes E2E esperam esse sinal antes de interagir.

## Animações

**Inspetor do Playwright.** Um contorno no estilo do inspetor destaca pontos importantes da página, com o locator que encontra o alvo e uma asserção aprovada:

| Onde          | Alvo                                 | Asserção                                        |
| ------------- | ------------------------------------ | ----------------------------------------------- |
| Hero          | título e "Explorar projetos"         | `toBeVisible()`, `toBeEnabled()`                |
| Sobre         | foto, achada pelo texto alternativo  | `toHaveAttribute('loading', 'lazy')`            |
| Competências  | primeiro card, achado pelo título    | `toContainText(…)` com o primeiro item          |
| Experiência   | empresa do vínculo atual             | `toHaveAttribute('aria-expanded', …)`           |
| Certificações | primeiro "Verificar credencial"      | `toHaveAttribute('rel', 'noopener noreferrer')` |
| Projetos      | título do primeiro projeto           | `toBeInViewport()`                              |
| Contato       | link de e-mail que mostra o endereço | `toHaveAttribute('href', /^mailto:/)`           |

Os nomes vêm dos JSONs e a asserção da experiência acompanha o estado do botão. Cada card de competência tem o título como nome acessível (`aria-labelledby`). Na foto, o locator usa só o nome do perfil quando o texto alternativo o cita (o `name` do `getByRole` aceita um trecho). Os testes E2E leem o código exibido, executam o locator (que precisa encontrar um único elemento, o contornado; na foto, a parte visível dentro da moldura) e a asserção. As etiquetas ficam em uma linha quando cabem; nomes longos quebram a linha, e os testes conferem que nenhuma sai da tela em 320px.

`useInspection` decide quando cada destaque toca: ao entrar na tela, a cada retorno a ela e ao chegar à seção pela navegação (menu, logo, "Voltar ao início"), mesmo que ela já esteja visível. `ScrollManager` avisa a chegada com o evento `portfolio:navigate`. Cada inspeção dura menos de 5 segundos e não recomeça por cima de si mesma. Só a Hero se repete sozinha, a cada 6 segundos, enquanto está na tela. Por isso há o botão "Pausar inspetor" (WCAG 2.2.2), que vale para a página toda e fica salvo no `localStorage`. Ele fica no cabeçalho fixo da Home, ao alcance em qualquer ponto da página: à direita do GitHub no desktop e ao lado do menu no mobile. São duas instâncias, e o CSS exibe uma por tamanho de tela, para que a ordem de foco siga a ordem visual. O botão só tem ícone: o tooltip é o nome dele (`aria-labelledby`). Um script no `<head>` aplica `html[data-inspector='off']` antes da primeira pintura, e o React lê a preferência com `useSyncExternalStore`, sem divergência na hidratação. Os destaques da Hero vêm no HTML pré-renderizado e tocam uma vez mesmo sem JavaScript; os demais só existem depois da primeira inspeção. A animação é só CSS. Cada nova inspeção recria o destaque, o que reinicia a animação. O destaque fica fora do alvo, com `aria-hidden` e `pointer-events: none`: não altera nomes acessíveis nem bloqueia cliques. Com `prefers-reduced-motion`, não há destaques nem botão de pausa.

**Linha do tempo da rolagem.** Na borda inferior do cabeçalho da Home, uma barra no estilo da linha do tempo do Trace Viewer se preenche conforme a rolagem, com uma marca por seção do menu, que acende quando a rolagem chega a ela. O preenchimento e as marcas acesas são só CSS (`animation-timeline: scroll(root)`), sem JavaScript na rolagem. `TraceTimeline` só mede onde cada seção começa (o ponto em que a navegação a deixa, descontado o `scroll-margin-top`) e refaz a medida quando a página muda de tamanho. É decorativa (`aria-hidden`), só se move quando o visitante rola (não precisa de pausa) e some sem suporte a animações ligadas à rolagem ou com `prefers-reduced-motion`.

**Cards "Na prática".** O código é digitado linha a linha quando o card entra na tela, e o resultado aparece no lugar de "› executando…". O card do bug avança sozinho por Bug, Correção (`$ git diff`) e Reteste (`$ npx playwright test`). Escolher uma etapa interrompe a animação, e durante o avanço automático o `role="status"` fica com `aria-live="off"` para não fazer anúncios sem ação do usuário.

`usePlayOnView` controla o estado em `data-play`. Sem o atributo, o card é estático: HTML pré-renderizado, sem JavaScript, movimento reduzido ou depois de um clique. Com `waiting`, a animação está preparada e parada no início, fora da tela. Com `playing`, ela roda. `utils/terminal.ts` calcula os tempos como função pura e o componente os expõe em variáveis CSS (`--at`, `--chars`, `--typing`). O texto continua idêntico ao do JSON, apenas dividido por linha, então a hidratação não diverge e leitores de tela recebem o conteúdo completo.

**Do caos ao ✓.** No Contato, 1.330 agentes começam espalhados e vermelhos, como bugs. Cada um segue regras simples: vaga por um instante, procura o seu lugar e freia ao chegar (o "arrive" de Reynolds), e foge do ponteiro. O ✓ verde e pixelado surge do conjunto. A animação começa quando a seção entra na tela e termina em menos de 5 segundos, porque quem ainda não chegou assume o lugar aos 4,5 s (WCAG 2.2.2). Depois disso, nenhum quadro é desenhado. O ponteiro abre um buraco no ✓, e os agentes voltam quando ele sai. Num toque, o empurrão dura 300 ms depois de o dedo sair, já que um toque rápido termina antes do próximo quadro. Chegar ao Contato pelo menu espalha os agentes de novo.

`utils/swarm.ts` só calcula: usa passo fixo de 1/60 s e sorteio com semente, então os testes reproduzem cada quadro. `ContactCheck` desenha num canvas e interrompe o laço quando a seção sai da tela. A simulação é um chunk separado, baixado só quando o Contato chega a menos de 600 px da tela. O ✓ estático vem no HTML como SVG, com a mesma forma e a mesma grade (`utils/checkMark.ts`). Ele fica no lugar sem JavaScript, sem canvas 2D, com `prefers-reduced-motion` ou com o inspetor pausado; nesses casos, a simulação nem é baixada. O canvas e o ✓ são decorativos (`aria-hidden`) e não capturam cliques, então os links do Contato continuam funcionando por cima deles.

## Roteamento no GitHub Pages

O [HashRouter](https://reactrouter.com/api/declarative-routers/HashRouter) mantém a rota no fragmento da URL, que não é enviado ao servidor. Assim, o Pages precisa servir apenas `index.html`. Não há redirecionamento por 404 ou configuração remota de fallback.

| Destino             | URL pública               |
| ------------------- | ------------------------- |
| Home                | `/` ou `/#/`              |
| Projeto             | `/#/projects/qa-recorder` |
| Seção da Home       | `/#/#about`               |
| Página desconhecida | `/#/qualquer-rota`        |

As âncoras simples das seções do menu, como `/#about`, são normalizadas na entrada para `/#/#about`; a lista vem da mesma definição que monta o menu. Os links gerados já usam o formato canônico do roteador. O primeiro `#` separa o fragmento HTTP; o segundo é a âncora interna interpretada pelo React Router. `ScrollManager` posiciona a seção abaixo do cabeçalho fixo e move o foco para manter a navegação por teclado previsível.

O endereço `/projects/qa-recorder/` sem `#` é apenas um link de compartilhamento: redes sociais como o LinkedIn descartam o fragmento da URL, então o arquivo estático `public/projects/qa-recorder/index.html` traz os metadados Open Graph do projeto e redireciona para `/#/projects/qa-recorder`, sem carregar a aplicação. Para outro projeto compartilhável, crie um arquivo equivalente. URLs desconhecidas dentro do roteador mostram a página 404 personalizada; caminhos HTTP desconhecidos continuam sujeitos à página 404 do GitHub Pages.

`base: '/'` no Vite é adequado ao repositório de usuário `RenatoBonettiNeto.github.io`. Para hospedar em um subdiretório, seria necessário revisar base, caminhos dos assets e URLs públicas.

## SEO e compartilhamento

O HTML inicial contém título, descrição, canonical, Open Graph e o conteúdo da Home pré-renderizado. O script de build atualiza esses valores a partir do perfil, além de gerar sitemap (apenas a URL raiz) e robots. `public/social-card.png` é uma imagem PNG 1200 × 630 para compartilhamento. O browser atualiza o título e a descrição ao abrir um projeto.

Os crawlers de redes sociais normalmente não executam JavaScript nem consideram fragmentos como páginas independentes. Com a pré-renderização, a Home é legível sem JavaScript; os detalhes dos projetos continuam renderizados no cliente e compartilham os metadados estáticos da Home, sem previews individuais. O sitemap não lista fragmentos. SEO independente por projeto exigiria HTML por rota em URLs sem fragmento (como `/projects/qa-recorder/`), o que implica trocar o HashRouter por rotas de caminho.

## Segurança

O GitHub Pages não permite cabeçalhos HTTP próprios (ele já envia HSTS). Por isso, o build insere uma Content-Security-Policy em `<meta http-equiv>`; o plugin vem de `scripts/csp.ts` e só atua no build. Tudo vem da própria origem, e scripts inline só rodam com o hash SHA-256 calculado do HTML final. Não há `unsafe-eval`: o Zod valida em modo `jitless`, sem gerar código com `new Function`. Atributos `style` continuam liberados (`style-src-attr`), porque o HTML pré-renderizado usa variáveis CSS nas animações. Diretivas que só funcionam como cabeçalho (`frame-ancestors`, `report-uri`) ficam de fora, já que em `<meta>` gerariam erro no console. O site não tem ações sensíveis que exijam proteção contra clickjacking. Um teste E2E percorre o site exigindo zero violações e confirma que um script injetado no DOM não executa.

Os schemas aceitam apenas URLs HTTPS e caminhos locais sem `..`, e links externos abrem com `rel="noopener noreferrer"`. As actions do workflow são fixadas pelo SHA do commit, com a versão em comentário. O Dependabot propõe atualizações semanais de npm e actions, esperando 7 dias por versões recém-publicadas. Os alertas e as atualizações de segurança do Dependabot precisam ser ativados nas configurações do repositório.

## Qualidade e entrega

Vitest cobre schemas, datas, ordenação, visibilidade, carregamento e falhas, além da hidratação do HTML pré-renderizado sem divergências, dos tempos e estados das animações e da simulação dos agentes do Contato. React Testing Library cobre seções e menu. Playwright verifica o build de produção em Chromium desktop e mobile, rotas, refresh, links, teclado, ausência de erros críticos, a Home sem JavaScript, a escolha entre hidratar e redesenhar, a CSP e as animações (com relógio controlado e Web Animations API, sem esperas fixas), inclusive se cada locator exibido pelo inspetor encontra o elemento destacado, se a linha do tempo acende a marca de cada seção ao chegar a ela e se os agentes do Contato formam o ✓, param e voltam depois do ponteiro (lendo os pixels do canvas); traces e screenshots são preservados em falhas. Isso cobre requisitos fundamentais, mas não substitui uma auditoria completa de acessibilidade nem testes em todos os navegadores.

O workflow valida o código e o conteúdo, gera o build e testa esse mesmo artefato com Playwright antes de disponibilizá-lo ao deploy. Somente `main` pode publicar. Pull requests apenas validam. O job de validação tem leitura do repositório; somente o deploy recebe `pages: write` e `id-token: write`. Não há branch `gh-pages`.

O override de `minimatch` para `11.0.8` corrige o advisory GHSA-g3hv-75wg-m249 nas dependências de desenvolvimento do ESLint/TypeScript ESLint. A versão é fixada no lockfile; lint, tipos e testes verificam a compatibilidade. Reavaliar o override quando as dependências atualizarem seus próprios intervalos.
