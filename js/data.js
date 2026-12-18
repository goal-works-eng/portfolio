/* ==================================================================
   Portfolio content: the single source of truth.
   The page, the chat (both the AI and the offline engine) and the
   printable résumé (resume.html) are all generated from this object.
   Merged from the previous site and résumé, updated in November 2026.
   ================================================================== */
(function (root) {
  "use strict";

  const PORTFOLIO = {
    name: "Kazuki Nagayama",
    role: "Senior AI/ML & Full-Stack Engineer",
    headline: "I build AI products, and I make sure the models behind them hold up.",
    headlineHighlights: ["AI products", "hold up"], // shown as 3D words in the headline
    tagline:
      "Ten years of shipping production software: Python model pipelines, fine-tuned language and vision models, RAG workflows and FastAPI services behind React and Next.js. These days I also evaluate model output and AI-generated code for correctness, safety and instruction adherence.",
    location: "Tottori, Japan",
    remote: "Working remotely with teams worldwide",
    availability:
      "I'm available for new projects: AI/ML engineering, LLM evaluation work, or a full-stack product that needs to work reliably.",
    email: "", // shown on the website and in the chat; leave empty to show none there
    resumeEmail: "sentercsu@gmail.com", // shown on the résumé only, in place of Telegram
    website: "", // set to the new domain (e.g. "https://example.com") once it's live; the résumé shows it
    resumeUrl: "assets/Kazuki_Nagayama_Resume.pdf",
    sourceRepo: "goal-works-eng/portfolio", // footer shows "Updated <date>" from its latest commit; "" to hide
    languages: ["English"],

    socials: [
      { label: "Telegram", url: "https://t.me/Atenna110" },
    ],

    stats: [
      { value: "10+", label: "years shipping production software" },
      { value: "~15", label: "engineers on my contract team" },
      { value: "12", label: "selected projects and case studies" },
    ],

    about: [
      "I'm Kazuki, a senior AI/ML and full-stack engineer based in Tottori, Japan. I've spent a decade shipping production software across SaaS, real estate, blockchain and AI products.",
      "My work connects model development with the products people actually use: training and fine-tuning task-specific language and vision models, building retrieval-augmented generation workflows, and serving them through authenticated, well-structured inference APIs.",
      "Since 2025 I've worked as a contractor with my development team, about 15 engineers with strong backgrounds in software development and AI, on AI training platforms such as Snorkel, Mercor and Handshake. The work is writing prompts and edge cases that stress-test model reasoning, and reviewing model output and AI-generated code against rubrics. It has made me a sharper builder: I check whether software does the job, not just whether the tests pass.",
    ],

    // "What I do" section on the site.
    services: [
      {
        title: "AI/ML engineering",
        text: "Fine-tuned language and vision models, RAG workflows and authenticated inference APIs, from data preparation and quality control through to production.",
      },
      {
        title: "LLM evaluation & AI training",
        text: "Prompts, edge cases and rubric-based review of model output and AI-generated code, delivered with my development team on leading AI training platforms.",
      },
      {
        title: "Full-stack products",
        text: "React and Next.js frontends on FastAPI, Django or Node.js backends, with the authentication, access control and performance work that production needs.",
      },
    ],

    // Used by the résumé (resume.html) and by the AI chat as a compact overview.
    summary:
      "AI/ML and full-stack engineer with 10 years of experience shipping production software, now focused on LLM evaluation and AI training. Builds and fine-tunes language and vision models, RAG workflows and authenticated inference APIs, and evaluates model output and AI-generated code against rubrics for correctness, safety and instruction adherence.",

    /* Skill groups. `keywords` (optional) are other words visitors use for a group,
       so the offline chat can answer "what databases do you use?" with that group. */
    skills: [
      {
        group: "AI / ML engineering",
        items: ["Python", "PyTorch", "Hugging Face", "Fine-tuning", "RAG", "Embeddings", "Vector search", "LangChain", "OpenCV", "Machine learning"],
        keywords: ["ai engineering", "ml engineering", "deep learning", "llms", "llm", "language models", "nlp"],
      },
      {
        group: "LLM evaluation",
        items: ["Model evaluation", "Prompt engineering", "Evaluation rubrics", "LLM red teaming", "Instruction adherence", "Code review", "Data annotation", "Functional testing"],
        keywords: ["evals", "ai evaluation", "llm testing", "model testing", "annotation", "labelling", "labeling"],
      },
      {
        group: "Full-stack",
        items: ["TypeScript", "JavaScript", "React", "Next.js", "Node.js", "FastAPI", "Django", "REST APIs", "Tailwind CSS"],
        keywords: ["frontend", "front-end", "front end", "backend", "back-end", "back end", "full stack", "fullstack", "full-stack", "web development", "web apps", "apis"],
      },
      {
        group: "Data & infrastructure",
        items: ["PostgreSQL", "MongoDB", "Redis", "Docker", "AWS", "CI/CD", "Automated testing"],
        keywords: ["database", "databases", "sql", "cloud", "devops", "infrastructure", "deployment", "hosting", "testing"],
      },
    ],

    projectCategories: [
      { id: "ai-ml", label: "AI & ML" },
      { id: "llm-eval", label: "LLM evaluation" },
      { id: "full-stack", label: "Full-stack" },
      { id: "backend", label: "Backend" },
    ],

    /* caseStudy: true marks a conceptual case study (a design exercise),
       not shipped client work. The page and the chat both say so. */
    projects: [
      {
        name: "AI Resume Analyzer & Document Q&A",
        demo: "demos/resume-analyzer/", // my working sample on this site
        aliases: ["resume analyzer", "document q&a", "document qa"],
        category: "ai-ml",
        role: "Full-stack & AI engineer",
        summary: "Scores résumés against job descriptions and answers questions about uploaded documents.",
        description:
          "An AI tool that scores résumés against job descriptions and returns specific, context-aware improvement suggestions, plus a document Q&A app where users upload files and query them through embeddings and vector search.",
        highlights: [
          "Implemented a RAG pipeline with document chunking, embeddings and vector similarity search.",
          "Built a FastAPI backend for async document processing and LLM API integration.",
          "Designed the React frontend for uploads, the chat interface and score visualisation.",
        ],
        tech: ["Python", "React", "FastAPI", "LangChain", "ChromaDB", "OpenAI API", "RAG"],
        featured: true,
      },
      {
        name: "LLM Evaluation Dashboard",
        demo: "demos/eval-dashboard/", // my working sample on this site
        aliases: ["evaluation dashboard", "eval dashboard"],
        category: "llm-eval",
        role: "AI training engineer",
        summary: "Tracks rubric scores, failure patterns and grading consistency across models.",
        description:
          "An internal dashboard for tracking LLM evaluation metrics across multiple models. It visualises rubric scores, failure patterns and grading consistency so teams can improve data quality.",
        highlights: [
          "Designed visualisation components for rubric-based scoring and response ranking.",
          "Built aggregation pipelines that surface recurring failure patterns across models.",
          "Implemented side-by-side views for comparing candidate outputs.",
        ],
        tech: ["Python", "React", "D3.js", "PostgreSQL", "FastAPI"],
        featured: true,
      },
      {
        name: "Vision Model Fine-Tuning Pipeline",
        demo: "demos/vision-pipeline/", // my working sample on this site
        aliases: ["vision pipeline", "vision fine-tuning", "computer vision"],
        category: "ai-ml",
        role: "ML engineer",
        summary: "End-to-end training pipeline for a task-specific computer vision model.",
        description:
          "A task-specific computer vision model fine-tuned for a production AI product, with the full training pipeline from data preprocessing and quality control to experiment tracking.",
        highlights: [
          "Engineered preprocessing and quality-control pipelines for labelled image data.",
          "Systematically removed inconsistent examples to make the training set more reliable.",
          "Deployed the fine-tuned model behind an authenticated FastAPI inference service.",
        ],
        tech: ["PyTorch", "Hugging Face", "OpenCV", "Weights & Biases", "Python", "Docker", "FastAPI"],
      },
      {
        name: "Pitch59 Web Application",
        aliases: ["pitch59", "pitch 59"],
        category: "full-stack",
        role: "Frontend engineer",
        summary: "Frontend features for a video business-card platform.",
        description:
          "Frontend features for a video-based business-card platform that helps professionals earn referrals through short profile videos, focused on responsive UI, smooth video playback and social sharing.",
        highlights: [
          "Built responsive UI components and tuned state management for smooth video playback.",
          "Integrated social sharing for profiles and videos.",
          "Optimised Next.js SSR/SSG for fast first loads and SEO.",
        ],
        tech: ["TypeScript", "React", "Next.js", "Tailwind CSS", "Vercel"],
        url: "https://pitch59.com/",
        featured: true,
      },
      {
        name: "Multi-Tenant Property Management SaaS",
        demo: "demos/property-saas/", // my working sample on this site
        aliases: ["property management", "property saas"],
        category: "full-stack",
        role: "Full-stack engineer",
        summary: "Subscription property-management platform with tenant-aware access control.",
        description:
          "A subscription-based property-management platform serving multiple customer groups, with client dashboards, admin tooling and a reusable component library.",
        highlights: [
          "Designed REST APIs and relational data models for property listings, search and filtering.",
          "Implemented tenant-aware access control and third-party integrations.",
          "Improved API performance with pagination, caching and targeted database indexing.",
        ],
        tech: ["React", "Node.js", "Express", "PostgreSQL", "Redis", "Docker"],
      },
      {
        name: "Codeprove Platform",
        demo: "demos/codeprove/", // my working sample on this site
        aliases: ["codeprove"],
        category: "full-stack",
        role: "Full-stack engineer",
        summary: "Learning platform with progress tracking and code submission.",
        description:
          "Full-stack features across the frontend and backend of a coding-education platform, including secure REST APIs and interactive dashboards for tracking learning progress.",
        highlights: [
          "Designed REST APIs for progress tracking and code submission.",
          "Built interactive dashboards visualising learning metrics.",
          "Implemented JWT authentication and role-based access control.",
        ],
        tech: ["JavaScript", "React", "Node.js", "Express", "PostgreSQL"],
      },
      {
        name: "Secure Authentication System",
        demo: "demos/auth-system/", // my working sample on this site
        aliases: ["authentication system", "auth system"],
        category: "backend",
        role: "Backend / security engineer",
        summary: "JWT authentication with HTTP-only cookies and Redis-backed revocation.",
        description:
          "A JWT authentication system using HTTP-only cookies to reduce XSS exposure, with backend automation for token management.",
        highlights: [
          "Implemented session management with HTTP-only, SameSite cookies.",
          "Built automatic token refresh and Redis-backed revocation lists.",
          "Ran security reviews and patched the issues they found.",
        ],
        tech: ["Python", "Django", "React", "Redis", "JWT"],
      },
      {
        name: "Blockchain Wallet Integration",
        demo: "demos/wallet/", // my working sample on this site
        aliases: ["wallet integration", "blockchain wallet", "web3"],
        category: "backend",
        role: "Software engineer",
        summary: "Wallet connections, transaction flows and smart-contract features for a Web3 product.",
        description:
          "Blockchain-enabled functionality for a Web3 product, including wallet integrations, transaction flows and smart-contract-connected features.",
        highlights: [
          "Integrated MetaMask and WalletConnect wallet connections with a React frontend.",
          "Built transaction flows for token transfers and smart-contract calls.",
          "Designed UI for balances, transaction history and gas estimates.",
        ],
        tech: ["JavaScript", "React", "Web3.js", "Ethereum", "Smart contracts"],
      },
      {
        name: "Enterprise RAG Knowledge Base",
        demo: "demos/enterprise-rag/", // my working sample on this site
        aliases: ["knowledge base", "enterprise rag"],
        category: "ai-ml",
        role: "AI/ML engineer",
        caseStudy: true,
        summary: "Design for a multi-tenant RAG system over internal documentation.",
        description:
          "A design for a multi-tenant RAG system over internal company documentation, with hybrid keyword and semantic search, metadata filtering and source citations.",
        highlights: [
          "Hybrid search combining BM25 keyword search with dense vector embeddings.",
          "Metadata filtering that limits retrieved context to each tenant's permissions.",
          "React chat interface with streaming responses and inline source citations.",
        ],
        tech: ["Python", "FastAPI", "Pinecone", "OpenAI API", "React", "TypeScript", "RAG"],
      },
      {
        name: "Clinical NLP Fine-Tuning (Llama 3)",
        demo: "demos/clinical-nlp/", // my working sample on this site
        aliases: ["clinical nlp", "medical nlp", "llama"],
        category: "ai-ml",
        role: "ML engineer",
        caseStudy: true,
        summary: "QLoRA fine-tuning and DPO alignment of Llama 3 8B on medical QA.",
        description:
          "Fine-tuning Llama-3-8B on a curated medical QA dataset with QLoRA, then applying Direct Preference Optimization (DPO) to align outputs with clinical safety guidelines.",
        highlights: [
          "Data preparation for a 50k+ sample medical instruction dataset, removing PII and inconsistencies.",
          "QLoRA fine-tuning sized to fit a single A100 GPU.",
          "DPO alignment to penalise unsafe or hallucinated medical advice.",
        ],
        tech: ["PyTorch", "Hugging Face", "QLoRA", "DPO", "Python", "AWS", "Fine-tuning"],
      },
      {
        name: "Code Generation Safety Evaluator",
        demo: "demos/code-safety/", // my working sample on this site
        aliases: ["code safety", "safety evaluator"],
        category: "llm-eval",
        role: "LLM evaluation specialist",
        caseStudy: true,
        summary: "Automated checks on AI-generated code for vulnerabilities, hangs and PII leaks.",
        description:
          "An automated pipeline that evaluates AI-generated code for security vulnerabilities, infinite loops and PII leaks before deployment.",
        highlights: [
          "Static checks with AST parsing to catch hardcoded secrets and unsafe eval() calls.",
          "Docker sandboxing to run generated code safely and catch infinite loops.",
          "Rubric-based scoring that ranks code quality and safety compliance.",
        ],
        tech: ["Python", "AST parsing", "Docker", "FastAPI"],
      },
      {
        name: "LLM-as-a-Judge Arena",
        demo: "demos/llm-judge/", // my working sample on this site
        aliases: ["llm as a judge", "llm-as-a-judge", "judge arena"],
        category: "llm-eval",
        role: "AI engineer",
        caseStudy: true,
        summary: "Automated arena that scores and ranks model outputs with an LLM judge.",
        description:
          "An evaluation arena that uses a strong LLM as a judge to score and rank outputs from several open-source models against custom rubrics, with human calibration.",
        highlights: [
          "Structured judge prompt templates for consistent scoring.",
          "Position-bias detection by randomising output order.",
          "A Streamlit UI for human reviewers to validate and calibrate automated scores.",
        ],
        tech: ["Python", "LangChain", "Streamlit", "OpenAI API"],
      },
    ],

    experience: [
      {
        role: "AI Training & Model Evaluation Engineer",
        company: "Independent Contractor",
        aliases: [ // names visitors might use in the chat
          "contract work", "contracting", "contractor", "training platform", "training platforms",
          "snorkel", "mercor", "handshake",
        ],
        type: "AI training platforms",
        location: "Remote",
        period: "Jan 2025 – Present",
        summary: "Prompt authoring, rubric-based evaluation and red teaming on AI training platforms.",
        highlights: [
          "Work with my development team of about 15 engineers, all experienced in software development and AI, on contracts for AI training platforms such as Snorkel, Mercor and Handshake.",
          "Author prompts, edge cases and evaluation examples that stress-test model reasoning, tool use and software-development ability under ambiguous instructions.",
          "Evaluate model-generated answers and code for instruction adherence, correctness, completeness, safety and factual accuracy against task-specific rubrics.",
          "Validate AI-generated code against functional requirements and expected behaviour, catching solutions that pass tests but fail the task.",
          "Compare candidate outputs side by side, document systemic failure patterns and give feedback that improves data quality and grading consistency.",
        ],
      },
      {
        role: "Senior AI/ML & Full-Stack Software Engineer",
        company: "Cerebra AI Technologies, Inc.",
        aliases: ["cerebra", "cerebra ai"],
        location: "Japan / Remote",
        period: "Jan 2023 – Dec 2024",
        summary: "End-to-end AI product features, from model training to production APIs and UI.",
        highlights: [
          "Designed and shipped end-to-end AI product features, pairing Python model pipelines and FastAPI services with React/Next.js interfaces.",
          "Built and fine-tuned task-specific language and vision models with structured training data, validation splits and repeatable evaluation procedures.",
          "Engineered preprocessing and quality-control pipelines for labelled data.",
          "Delivered production inference APIs with authenticated access.",
          "Prototyped retrieval-augmented generation workflows using embeddings, vector search and document-level context.",
        ],
      },
      {
        role: "Full-Stack Software Engineer",
        company: "NexaProperty Systems K.K.",
        aliases: ["nexaproperty", "nexa property", "nexa"],
        location: "Japan / Remote",
        period: "Jul 2019 – Dec 2022",
        summary: "Multi-tenant SaaS for subscription software and property management.",
        highlights: [
          "Built React and Node.js applications for subscription software and property-management workflows, including client dashboards, admin tooling and a reusable component library.",
          "Developed REST APIs and relational data models for property listings, search and filtering, user profiles, permissions and reporting.",
          "Added authentication, tenant-aware access control and third-party integrations for multi-tenant SaaS products.",
          "Improved API performance and maintainability with pagination, caching, targeted database indexing and automated regression tests.",
          "Worked with designers and stakeholders to ship responsive features, fix production issues and iterate in short release cycles.",
        ],
      },
      {
        role: "Software Engineer",
        company: "Sanin Digital Solutions K.K.",
        aliases: ["sanin", "sanin digital"],
        location: "Tottori, Japan",
        period: "Jul 2016 – Jun 2019",
        summary: "Web applications, backend services and early blockchain features.",
        highlights: [
          "Built and maintained JavaScript/React web applications and backend services.",
          "Drove feature planning and delivered mobile-friendly features.",
          "Prototyped blockchain-enabled functionality, including wallet integrations and smart-contract-connected features.",
        ],
      },
    ],

    education: [
      {
        degree: "B.Sc. in Computer Science",
        school: "Tottori University, Faculty of Engineering",
        location: "Tottori, Japan",
        period: "2016",
      },
    ],

    /* Optional testimonials section, shown only when this list exists:
    testimonials: [
      { quote: "…", author: "Name, role", company: "Company" },
    ],
    */

    /* Extra questions the chat should answer. A question matches when it
       contains any of the keywords (single words or short phrases). */
    faq: [
      {
        keywords: ["how many years", "how long have you", "years of experience", "how experienced", "seniority", "senior"],
        answer: "About **10 years**. I started as a software engineer in 2016, moved through full-stack SaaS work, spent 2023–2024 as a senior AI/ML and full-stack engineer, and have worked on AI training and model evaluation since 2025.",
      },
      {
        keywords: ["services", "what can you help", "help with", "what do you offer", "can you build", "can you make", "build me", "make me", "a website", "my website", "website like this", "work on my", "my project", "my startup", "my product"],
        answer: "I can help with three kinds of work:\n• **AI/ML engineering**: fine-tuning models, RAG systems and inference APIs\n• **LLM evaluation**: rubrics, red teaming, reviewing model output and AI-generated code\n• **Full-stack products**: React/Next.js frontends on FastAPI, Django or Node.js backends\n\nMessage me on Telegram with what you're working on.",
        links: [{ label: "Message me on Telegram", href: "https://t.me/Atenna110" }],
      },
      {
        keywords: ["your team", "team size", "how big", "how many engineers", "how many people", "development team", "who do you work with"],
        answer: "My development team has **about 15 engineers**, all experienced in software development and AI. Since 2025 we've worked together on contracts for AI training platforms such as Snorkel, Mercor and Handshake.",
      },
      {
        keywords: ["work on now", "working on now", "currently working", "currently doing", "current role", "current job", "do these days","red team", "red teaming", "evaluation work","evaluate models", "llm evaluation", "model evaluation", "ai training", "rlhf", "rubric", "rubrics"],
        answer: "Since 2025 I've worked as a contractor with my development team (about 15 engineers with software and AI backgrounds), mainly on **AI training platforms** such as Snorkel, Mercor and Handshake. I write prompts and edge cases that stress-test reasoning and tool use, score model answers and AI-generated code against rubrics for correctness, safety and instruction adherence, and document recurring failure patterns so data quality and grading consistency improve.",
      },
      {
        keywords: ["nda", "ndas", "non-disclosure", "confidential", "confidentiality"],
        answer: "Yes. Most of my client work has been under NDA. That's why each project here links to my own working sample with sample data rather than the client's code or data.",
      },
      {
        keywords: ["demo", "demos", "live demo", "live site", "live sites", "try it", "can i see it", "sample", "samples", "view project"],
        answer: "Every project links to **my own working sample** on this site: open any project card and click View project. My client work was under NDA, so these versions use sample data instead of the clients' data. Pitch59 links to the real live site.",
      },
      {
        keywords: ["case study", "case studies", "conceptual", "real project", "real projects", "are real", "are they real", "actually built", "client work"],
        answer: "Projects labelled **Case study** are design exercises: the Enterprise RAG Knowledge Base, Clinical NLP Fine-Tuning, the Code Generation Safety Evaluator and the LLM-as-a-Judge Arena, each with my working concept version. The others come from my client work, which was under NDA, so their samples use sample data.",
      },
      {
        keywords: ["rate", "rates", "price", "pricing", "cost", "budget", "salary", "charge", "hourly"],
        answer: "It depends on the scope and length of the work. Send me a short description on Telegram and I'll come back with a proposal.",
        links: [{ label: "Message me on Telegram", href: "https://t.me/Atenna110" }],
      },
      {
        keywords: ["do you speak", "speak japanese", "japanese", "speak english", "spoken language", "spoken languages"],
        answer: "I work in **English**.",
      },
      {
        keywords: ["telegram", "phone", "call", "whatsapp", "number"],
        answer: "The quickest way to reach me is Telegram (**@Atenna110**). I don't list a phone number here.",
        links: [{ label: "Message me on Telegram", href: "https://t.me/Atenna110" }],
      },
    ],

    chat: {
      // The AI endpoint (a Netlify Function). Leave empty to use only the
      // offline engine. If the endpoint is unreachable, the page falls back
      // to the offline engine automatically.
      endpoint: "/api/chat",
      greeting: "Hi, I'm Kazuki. Ask me anything about my AI/ML work, LLM evaluation, projects or experience.",
      suggestions: ["What do you work on now?", "Show me your AI projects", "What's your tech stack?", "Are you available?"],
    },
  };

  if (typeof module === "object" && module.exports) module.exports = PORTFOLIO;
  else root.PORTFOLIO = PORTFOLIO;
})(typeof window !== "undefined" ? window : globalThis);
