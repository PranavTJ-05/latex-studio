const style = String.raw`\usepackage[margin=0.82in]{geometry}
\usepackage[T1]{fontenc}
\usepackage{tgheros}
\renewcommand{\familydefault}{\sfdefault}
\usepackage{xcolor,enumitem,titlesec,hyperref}
\definecolor{ink}{HTML}{182C47}
\definecolor{accent}{HTML}{087F79}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlist[itemize]{leftmargin=1.3em,itemsep=3pt,topsep=5pt}
\titleformat{\section}{\large\bfseries\color{accent}}{}{0pt}{\MakeUppercase}[\vspace{2pt}\titlerule]
\titlespacing{\section}{0pt}{15pt}{9pt}
\newcommand{\role}[4]{%
  {\large\textbf{#1}}\hfill{\small #2}\\[3pt]
  \textit{#3}\hfill\textit{#4}\par}
`
const main = String.raw`\documentclass[11pt,letterpaper]{article}

% Packages and formatting
\input{preamble}

\begin{document}
\color{ink}

% Personal information
{\fontsize{32}{38}\selectfont
 \textbf{Alex Morgan}}\\[5pt]
{\Large\color{accent} Software Engineer}\\[10pt]
\small
San Francisco, CA \quad | \quad
alex@morgan.dev \quad | \quad
github.com/alexmorgan
\normalsize

\section{Summary}
Software engineer with 5+ years of experience
building scalable web applications and distributed
systems. Passionate about developer tools,
performance, and thoughtful product design.

\section{Experience}
\input{sections/experience}

\section{Education}
\input{sections/education}

\section{Technical Skills}
\input{sections/skills}

\section{Projects}
\input{sections/projects}

\end{document}
`
const experience = String.raw`\role{Senior Software Engineer}{2023 -- Present}
     {Meridian Labs}{San Francisco, CA}
\begin{itemize}
  \item Led a team of four engineers building a real-time analytics platform serving 80,000 monthly active users.
  \item Reduced API latency by 42\% through query optimization and Redis caching.
  \item Built a shared React component library adopted by six product teams.
\end{itemize}
\vspace{5pt}
\role{Software Engineer}{2020 -- 2023}
     {Atlas Systems}{Seattle, WA}
\begin{itemize}
  \item Developed event-driven services processing over two million requests per day.
  \item Cut deployment times from 25 minutes to 8 minutes with automated CI/CD pipelines.
\end{itemize}
`
export const templates = ['Modern', 'ATS', 'Academic', 'Technical', 'Blank']
export function template(kind = 'Modern'): Record<string, string> {
  if (kind === 'Blank')
    return {
      'main.tex': String.raw`\documentclass{article}
\usepackage{graphicx}

\begin{document}
Hello, world!
\end{document}
`,
    }
  let body = main,
    pre = style
  if (kind === 'ATS') pre = style.replace('087F79', '111111').replace('182C47', '111111')
  if (kind === 'Academic') {
    pre = style.replace('087F79', '723351').replace(/\\renewcommand.*/, '')
    body = main
      .replace('Software Engineer', 'Computer Science Researcher')
      .replace('Summary', 'Research Interests')
      .replace('Experience', 'Research Experience')
      .replace('Projects', 'Selected Publications')
  }
  if (kind === 'Technical') {
    pre = style.replace('087F79', '4642B5')
    const skills = String.raw`\section{Technical Skills}
\input{sections/skills}

`
    body = main.replace(skills, '').replace('\\section{Summary}', skills + '\\section{Summary}')
  }
  return {
    'main.tex': body,
    'preamble.tex': pre,
    'sections/experience.tex': experience,
    'sections/education.tex': String.raw`\role{B.S. in Computer Science}{2016 -- 2020}
     {University of Washington}{Seattle, WA}`,
    'sections/skills.tex': String.raw`\textbf{Languages:} TypeScript, Python, Go, SQL, Java\\[4pt]
\textbf{Tools:} React, Node.js, PostgreSQL, Docker, Kubernetes, AWS`,
    'sections/projects.tex':
      kind === 'Academic'
        ? 'A. Morgan. Efficient indexing for streaming data. Systems Workshop, 2024.'
        : String.raw`\textbf{Tracekit} \quad Open-source distributed tracing toolkit for Go microservices.`,
  }
}
