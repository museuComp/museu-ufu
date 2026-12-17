# Museu Virtual da FACOM/UFU

## **Museu Virtual da Faculdade de Computação (FACOM) - Universidade Federal de Uberlândia (UFU)**

---

## 1. Descrição
Este projeto é uma plataforma web dedicada a preservar e apresentar a história da Faculdade de Computação (FACOM) da Universidade Federal de Uberlândia (UFU). A aplicação oferece uma experiência interativa, permitindo que visitantes explorem o acervo digital, conheçam a trajetória da faculdade e acessem exposições virtuais temáticas.

---

## 2. Motivação e Contexto
O Museu Virtual foi criado com o objetivo de resgatar, organizar e compartilhar a memória da computação na UFU e região. A iniciativa busca valorizar o legado de professores, alunos e técnicos que contribuíram para a evolução da tecnologia, além de servir como uma ferramenta educacional para a comunidade acadêmica e o público geral. Este projeto beneficia:
- **Alunos e ex-alunos:** ao conectar gerações e preservar a história da instituição.
- **Pesquisadores e historiadores:** como fonte de consulta sobre a evolução da computação.
- **Comunidade externa:** oferecendo acesso à cultura, ciência e tecnologia de forma interativa.

---

## 3. Funcionalidades Principais
- **Exposição Digital de Itens:** Visualização do acervo com descrições detalhadas.
- **Visitas Virtuais Temáticas:** Navegação por exposições organizadas por temas.
- **Busca no Acervo:** Ferramenta para pesquisar itens específicos da coleção.
- **Linha do Tempo Interativa:** Apresentação cronológica dos marcos da FACOM.
- **Jogos Educativos:** Quizzes e jogos da memória para engajamento do público.
- **Notícias e Eventos:** Seção para divulgação de novidades relacionadas ao museu.
- **Formulário de Doação:** Canal para a comunidade contribuir com o acervo.
- **[Sugestões de melhoria](docs/sugestoes.md)** — Configuração do Formspree e do Firebase Storage para receber sugestões com imagem.

---

## 4. Como Começar
Siga os passos abaixo para instalar e executar o projeto localmente.

### Pré-requisitos
- **Node.js:** (versão 18 ou superior)
- **Angular CLI:** (versão 19.2.8 ou compatível)
- **Git**

### Instalação e Execução
1. **Clone o repositório:**
   ```bash
   git clone [https://github.com/seu-usuario/museu-ufu.git](https://github.com/seu-usuario/museu-ufu.git)
   cd museu-ufu
1. **Instale as dependências:**
   ```bash
   npm install

1. **Inicie o servidor de desenvolvimento:**
   ```bash
   ng serve
   


### Uso Básico
1. **Gerar um novo componente:**
   ```bash
   ng generate component nome-do-componente
1. **Build de produção:**
   ```bash
   ng build

1. **Executar testes unitários:**
   ```bash
   ng test
## 6. Funcionalidades Principais
- **src/app/core/:** Contém serviços e interceptadores globais (autenticação, tratamento de erros HTTP).
- **src/app/features/:** Módulos de funcionalidades principais, como home, login e not-found.
- **src/app/pages/:** Módulos de páginas específicas, como about, games, news e donations.
- **src/app/shared/:** Componentes, diretivas, pipes e serviços reutilizáveis.
- **src/public/:** Ativos estáticos, como imagens, ícones e logos.
- **Tecnologias utilizadas:** Frontend: Angular, TypeScript, SCSS || UI/UX: Angular Material, Font Awesome || Backend (Notícias): Firebase (Firestore)


## 5. Referências Externas
**Página do Museu da FACOM/UFU:** https://museu.facom.ufu.br/home

**Documento Projeto:** https://docs.google.com/document/d/1vX-5Be_FuXJ3O5pexzls_60_ckg--HiQ9KqpVe77rVI/

**Artigo do Projeto:** https://drive.google.com/file/d/1k3hgdpcdYazdfjlk_soKI6Q-uNNZ7_jM/view?usp=sharing

**Notion do Projeto:** https://stupendous-walk-485.notion.site/2a37d2ae7bf5801d8551e02940e4f63a?v=2a37d2ae7bf5806c8d6a000c935c05b0&pvs=74
