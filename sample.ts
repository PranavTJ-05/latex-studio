// The sample owns its initial viewport. User projects never inherit these offsets.
export const sampleTabs = ['main.tex', 'sde-role.tex', 'sde-1.tex', 'microsoft.tex']
export function sampleFiles() {
  const pre = String.raw`\documentclass[10pt,letterpaper]{article}
\usepackage[margin=0.42in]{geometry}
\usepackage[T1]{fontenc}
\usepackage{newtxtext}
\usepackage{enumitem}
\usepackage{xcolor}
\usepackage{titlesec}
\usepackage[hidelinks]{hyperref}
\definecolor{navy}{HTML}{00428A}
\titleformat{\section}{\large\bfseries\color{navy}}{}{0pt}{}[\titlerule]
\titlespacing{\section}{0pt}{5pt}{3pt}
\setlist{nosep,leftmargin=1.45em}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\newenvironment{onecolentry}{\par}{\par}
\newenvironment{highlights}{\begin{itemize}}{\end{itemize}}
\newcommand{\project}[3]{\textbf{\color{navy}\href{#2}{#1}} $|$ \small\textit{#3}\par}
\newcommand{\role}[3]{\textbf{#1} $|$ \textbf{#2}\hfill #3\par}
\PackageWarningNoLine{Resume}{Replace example content before sending}

\begin{document}
\begin{center}
{\LARGE\bfseries Software Engineer}\\[3pt]
Distributed systems $\cdot$ Developer infrastructure $\cdot$ Full stack
\end{center}
\section{Summary}
Software development engineer specializing in distributed backend architecture and high-throughput systems. Experienced in designing resilient event-driven microservices, high-concurrency APIs and fault-tolerant data pipelines with a focus on reliability, testing and low latency at scale.

\section{Education}
\role{School of Engineering}{Computer Science}{2020 -- 2024}
\textit{Bachelor of Engineering, specialization in distributed computing}\hfill Honors\par
\textbf{Coursework:} Data Structures and Algorithms, Operating Systems, Database Management, Computer Networks

\section{Experience}
\role{Software Engineer}{Platform Engineering}{2025 -- Present}
\begin{highlights}
\item Designed an automated verification pipeline for \textbf{150+} software benchmarks, standardizing evaluation across multiple runtimes with deterministic test-case grading.
\item Accelerated development by \textbf{45\%} for an engineering organization of \textbf{50+ developers} through reusable command-line tooling, ephemeral test environments and automated release gates.
\end{highlights}
\role{Backend Engineer}{Cloud Services}{2024 -- 2025}
\begin{highlights}
\item Architected a multi-tenant service platform on \textbf{AWS} serving \textbf{100+ endpoints} with \textbf{99.9\% uptime}, utilizing containerized Python services, replicated databases and role-based access controls.
\item Reduced API response latency by \textbf{50\%} and query resolution time by \textbf{55\%} by deploying distributed Redis caching and a hybrid text and vector search pipeline.
\end{highlights}
\role{Full Stack Developer}{Mobility Systems}{2023 -- 2024}
\begin{highlights}
\item Engineered a telemetry platform across \textbf{three regional hubs}, building real-time map tracking, sensor polling services and REST APIs for mobile clients.
\item Delivered reliable payment reconciliation by implementing an automated transaction pipeline with webhook validation, idempotency keys and \textbf{40+} edge cases verified by integration tests.
\end{highlights}

\section{Projects}
\project{Version Control for Databases}{https://example.org}{Next.js, Node.js, PostgreSQL, Redis, AWS}
\begin{highlights}
\item Reduced schema rollback time from \textbf{30 minutes to under 5 seconds} across \textbf{1,000+} changes by building a version control engine with staging for row and schema diffs, three-way merge and conflict detection.
\end{highlights}
\project{Distributed Incident Observability}{https://example.org}{Python, OpenTelemetry, Prometheus, Loki, Grafana}
\begin{highlights}
\item Reduced on-call incident resolution time by correlating distributed trace queries across \textbf{seven telemetry sources}, improving diagnostic accuracy on a benchmark of simulated outages.
\end{highlights}`
  const tail = String.raw`\project{Event Archive with Integrity Checks}{https://example.org/archive}{Python, Linux, OpenTelemetry, Event Streaming, SIEM, Storage}
\begin{onecolentry}
\begin{highlights}
    \item Captured activity across \textbf{1,000+ simulated sessions} using an isolated event collector, recording timestamps, payloads, and command histories; streamed events to a dashboard in \textbf{under 1 second} and archived forensic logs using \textbf{immutable storage}.
\end{highlights}
\end{onecolentry}

% \project{Studio -- Multi-Tenant Property Platform}{https://example.org/studio}{Next.js, Node.js, PostgreSQL, Redis, Kafka, AWS, Docker}
% \begin{onecolentry}
% \begin{highlights}
%    \item Engineered a production multi-tenant property management platform with \textbf{payment processing} and \textbf{Kafka} event streaming for \textbf{200+ monthly active users}; optimized PostgreSQL queries and implemented Redis caching on \textbf{AWS}, reducing cloud infrastructure costs by \textbf{15\%} while sustaining \textbf{99.5\% uptime} monitored via CloudWatch alarms.
% \end{highlights}
% \end{onecolentry}

\project{Data Quality -- Automated Database Remediation Engine}{https://example.org/quality}{PostgreSQL, OpenMetadata, ChromaDB, Testcontainers}
\begin{onecolentry}
\begin{highlights}
    \item Cut incident resolution time from \textbf{45 minutes to under 2 minutes} by developing an automated remediation engine for \textbf{500+} schema and data violations with a \textbf{70\%} fix acceptance rate; validated queries inside isolated \textbf{Testcontainers} PostgreSQL sandboxes with automatic rollback and human approvals.
\end{highlights}
\end{onecolentry}

%%%%%%%%%%%%%%%% Technical Skills %%%%%%%%%%%%%%%%%
\section{Technical Skills}

\begin{onecolentry}
    \textbf{Languages:} Python, Java, Go, C++, SQL, JavaScript, TypeScript
\end{onecolentry}
\vspace{0.04 cm}
\begin{onecolentry}
    \textbf{Backend \& Distributed Systems:} FastAPI, Django, Node.js, Express, Kafka, Redis, RESTful APIs, Microservices, WebSockets, GraphQL, Jenkins
\end{onecolentry}
\textbf{Databases \& Cloud Infrastructure:} PostgreSQL, MongoDB, Docker, Kubernetes, AWS, Terraform, Prometheus, OpenTelemetry, CI/CD, Pytest\par
\textbf{Certifications:} Cloud Application Development, Database Administration, Distributed Tracing\par
\textbf{Honors \& Awards:} First place in a national engineering challenge and finalist in a systems design competition.
\end{document}`
  const lines = pre.split('\n')
  // Leave space in the template for optional experience entries.
  lines.splice(20, 0, ...Array(183 - lines.length).fill(''))
  return Object.fromEntries(
    sampleTabs.map((k, i) => [
      k,
      lines
        .join('\n')
        .replace(
          'Software Engineer}',
          ['Software Engineer', 'Backend Engineer', 'Software Developer', 'Platform Engineer'][i] + '}',
        ) +
        '\n' +
        tail,
    ]),
  )
}
