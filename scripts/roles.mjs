// Role relevance for items from BROAD feeds (generic tags like dev.to/automation, Hacker News...).
// Specialist feeds (Playwright releases, Krebs on Security...) keep the role their feed is assigned to.
export const BROAD = /^DEV ·|^Hacker News|^Stack Overflow|^InfoQ|^The New Stack|^GitHub Blog/;

const KW = {
  qa: /\b(test|tests|testing|tester|qa|quality|playwright|selenium|cypress|appium|automation|bug|bugs|flaky|e2e|end-to-end|regression|jest|vitest|pytest|k6|jmeter|coverage|mutation|assertion)\b/i,
  se: /\b(code|coding|api|apis|backend|frontend|framework|library|rust|python|java|kotlin|typescript|javascript|node|\.net|c#|react|vue|angular|database|sql|architecture|refactor|git|programming|developer|developers|software|compiler|runtime|microservice|microservices)\b/i,
  ui: /\b(css|html|design|ux|ui|figma|accessibility|a11y|layout|front-end|frontend|react|vue|angular|animation|typography|responsive|tailwind|component|components|web)\b/i,
  devops: /\b(devops|docker|container|containers|kubernetes|k8s|terraform|ci\/cd|pipeline|pipelines|deploy|deployment|cloud|aws|azure|gcp|infrastructure|observability|monitoring|helm|linux|sre|github actions|serverless)\b/i,
  pm: /\b(agile|scrum|project|projects|product manager|product management|roadmap|sprint|stakeholder|stakeholders|team|teams|leadership|kanban|okr|okrs|productivity|estimation|planning|management|retrospective)\b/i,
  ba: /\b(requirement|requirements|user story|user stories|business analyst|business analysis|stakeholder|stakeholders|process|bpmn|acceptance criteria|use case|use cases|documentation|discovery|domain|specification)\b/i,
  'data-ai': /\b(ai|llm|llms|machine learning|ml|model|models|gpt|data|pandas|neural|embedding|embeddings|rag|agent|agents|prompt|prompts|analytics|dataset|inference|training)\b/i,
  security: /\b(security|secure|vulnerability|vulnerabilities|cve|exploit|malware|phishing|authentication|encryption|breach|zero-day|owasp|privacy|ransomware|attack|attacks|threat)\b/i,
};

/** Roles that actually fit this item. AI-assigned roles win; otherwise keyword match; otherwise none. */
export function refineRoles(item) {
  if (!BROAD.test(item.source)) return item.roles;
  if (item.ai && item.ai.roles && item.ai.roles.length) return item.ai.roles;
  const text = `${item.title} ${item.summary || ''} ${(item.techs || []).join(' ')}`;
  return item.roles.filter(r => KW[r] && KW[r].test(text));
}
