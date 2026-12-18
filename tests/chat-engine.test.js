// Runs sample questions through the offline chat engine and checks each answer.
const path = require("path");
const site = process.argv[2] || path.join(__dirname, "..");
const data = require(path.join(site, "js", "data.js"));
const bot = require(path.join(site, "js", "chat-engine.js"));

// [question, substring the reply text must contain]
const cases = [
  ["hi", "Hi, I'm Kazuki"],
  ["Tell me about yourself", "I'm Kazuki, a senior AI/ML"],
  ["Who are you?", "I'm Kazuki, a senior AI/ML"],
  ["What do you work on now?", "mainly on **AI training platforms**"],
  ["What are you currently working on?", "mainly on **AI training platforms**"],
  ["What have you built?", "selection of what I've built (12 projects"],
  ["Show me your AI projects", "My AI & ML projects"],
  ["Any LLM evaluation projects?", "My LLM evaluation projects"],
  ["What full stack projects have you done?", "My full-stack projects"],
  ["What's your best project?", "**AI Resume Analyzer & Document Q&A**"],
  ["Tell me about Pitch59", "**Pitch59 Web Application**"],
  ["Tell me about the LLM-as-a-Judge Arena", "conceptual case study"],
  ["tell me about the clinical nlp project", "conceptual case study"],
  ["Which projects are real?", "design exercises"],
  ["What's your tech stack?", "Here's what I work with"],
  ["Do you know PyTorch?", "Yes, I work with **PyTorch**"],
  ["Have you used next js?", "**Next.js**"],
  ["Do you have experience with fine tuning?", "**Fine-tuning**"],
  ["have you used hf", "**Hugging Face**"],
  ["Do you know Rust?", "isn't something I list"],
  ["Do you do red teaming?", "mainly on **AI training platforms**"],
  ["What AI work have you done?", "Here's where I've worked"],
  ["Where have you worked?", "Here's where I've worked"],
  ["What did you do at Cerebra?", "· Cerebra AI Technologies, Inc."],
  ["Tell me about NexaProperty", "· NexaProperty Systems K.K."],
  ["How many years of experience do you have?", "About **10 years**"],
  ["Where did you study?", "**B.Sc. in Computer Science**"],
  ["How can I reach you?", "best way to reach me is **Telegram**"],
  ["What's your Telegram?", "@Atenna110"],
  ["What's your phone number?", "don't list a phone number"],
  ["Can we schedule a call?", "@Atenna110"],
  ["Tell me about your contract work", "· Independent Contractor"],
  ["Tell me about your development team", "AI training platforms"],
  ["How big is your team?", "My development team has **about 15 engineers**"],
  ["Do you know React?", "and 5 more on the site"],
  ["Show me your backend projects", "My backend projects:"],
  ["Have you worked with Mercor?", "Mercor"],
  ["Have you worked with Snorkel?", "Snorkel"],
  ["Which AI training platforms have you worked on?", "Snorkel"],
  ["Do you know data annotation?", "Yes, I work with **Data annotation**"],
  ["Are you available for freelance?", "available for new projects"],
  ["Are you available right now?", "available for new projects"],
  ["What are your rates?", "depends on the scope"],
  ["Can you help with my startup's RAG system?", "three kinds of work"],
  ["Can I see your resume?", "Here's my résumé"],
  ["Where are you based?", "**Tottori, Japan**"],
  ["Are you a bot?", "automated"],
  ["Do you speak Japanese?", "I work in **English**"],
  ["What languages do you code in?", "Here's what I work with"],
  ["Am I talking to a human?", "automated"],
  ["What's the weather on Mars?", "don't have an answer"],
  // Project named by one distinctive word, including inside a hyphenated name
  ["Tell me about the RAG project", "**Enterprise RAG Knowledge Base**"],
  ["Tell me about the judge project", "**LLM-as-a-Judge Arena**"],
  ["Show me your AI projects", "My AI & ML projects"],
  // Skill groups by keyword, and plural skill names
  ["What databases do you use?", "PostgreSQL, MongoDB, Redis"],
  ["Do you do frontend?", "React, Next.js"],
  ["Do you work with LLMs?", "**AI / ML engineering**"],
  ["Do you do code reviews?", "**Code review**"],
  ["Where have you worked?", "Here's where I've worked"],
  // Profiles and contact details that aren't listed
  ["Can I see your GitHub?", "I don't list a GitHub profile"],
  ["What is your email?", "I don't list an email address"],
  ["How do I contact you?", "The best way to reach me is **Telegram**"],
  // FAQ and intent additions
  ["Do you sign NDAs?", "under NDA"],
  ["Are you a freelancer?", "available for new projects"],
  ["Can you make me a website like this?", "three kinds of work"],
];

let failed = 0;
for (const [question, expected] of cases) {
  const reply = bot.answer(question, data);
  const ok = reply.text.includes(expected);
  if (!ok) failed++;
  console.log((ok ? "ok   " : "FAIL ") + JSON.stringify(question) + (ok ? "" : "\n       wanted: " + expected + "\n       got:    " + JSON.stringify(reply.text.slice(0, 200))));
}
console.log("\n" + (cases.length - failed) + "/" + cases.length + " passed");
process.exit(failed ? 1 : 0);
