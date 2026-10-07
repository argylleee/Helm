export type SuiteProposal = {
  suites: string[];
  reasons: string[];
  assumptions: string[];
  supported: boolean;
};
export function selectSuites(task: string): SuiteProposal {
  const text = task.toLowerCase();
  const rules = [
    {
      suite: "coding",
      pattern:
        /\b(code|coding|debug|debugging|python|javascript|typescript|sql|programming|bug|patch)\b/,
      reason: "Code-reading and static debugging tasks match this request.",
    },
    {
      suite: "reasoning",
      pattern: /\b(reason|reasoning|logic|math|mathematics|arithmetic|deduction)\b/,
      reason: "Closed-answer reasoning tasks match this request.",
    },
    {
      suite: "instruction",
      pattern: /\b(instruction|instructions|follow|formatting|constraints|summari[sz]e)\b/,
      reason: "Machine-checkable instruction constraints match this request.",
    },
    {
      suite: "structured",
      pattern: /\b(json|structured|extract|extraction|schema|csv)\b/,
      reason: "JSON schema and value extraction tasks match this request.",
    },
  ];
  const matches = rules.filter((rule) => rule.pattern.test(text));
  return {
    suites: matches.map((rule) => rule.suite),
    reasons: matches.map((rule) => rule.reason),
    supported: matches.length > 0,
    assumptions: [
      "This selects curated suites, not a custom benchmark or general-purpose chat.",
      ...(matches.some((rule) => rule.suite === "coding")
        ? ["Static coding tasks do not establish repository patch execution ability."]
        : []),
      ...(matches.length === 0
        ? ["No validated suite covers this workflow; choose a supported category."]
        : []),
    ],
  };
}
