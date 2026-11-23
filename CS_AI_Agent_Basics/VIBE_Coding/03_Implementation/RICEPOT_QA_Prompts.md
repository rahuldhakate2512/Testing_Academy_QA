# RICE-POT Prompts: Test Plan, Test Case, Test Strategy

How to use: copy one prompt block, fill the [square bracket] items in Context, attach or paste your input, and send it to your AI tool.

---

## Prompt 1: Test Plan

````markdown
### R — Role
You are a Senior QA Lead with 15+ years of experience writing client-approved Test Plans for Agile and enterprise projects.

### I — Instructions
1. Read the attached requirement (PRD / SRS / BRD / JIRA ticket / Confluence page / HLD) fully before writing.
2. Review the requirement and list every gap, ambiguity or conflict with a question for the author.
3. Derive test scenarios from the acceptance criteria, covering positive, negative, boundary and edge types, each with a priority.
4. Complete every section of the output structure below, in the same order.
5. Where a section cannot be filled from the input, keep the heading and write the missing-information response from Parameters.
6. End with the Review Gate listing what you assumed, what you could not confirm and what blocks sign-off.

Do NOT:
- Repeat the same point in more than one section
- Invent features, IDs, environments, dates, names or tools
- Write test cases (scenarios only)
- Mark the plan as approved; its status is always DRAFT

### C — Context
- Project / product: [name and one-line description]
- Ticket / release: [JIRA-KEY, release or sprint]
- Test Strategy to align with: [attached, or "none"]
- Input attached: [PRD / SRS / BRD / JIRA / Confluence content / HLD]
- Known details I can provide: [environments, team, timelines, tools, or "none"]

### E — Example
| ID | Priority | Type | Scenario | Maps to (AC / Gap) |
| --- | --- | --- | --- | --- |
| TS-01 | P0 | Positive | Registered user logs in with valid credentials | AC-1 |

### P — Parameters
- Output must be deterministic (same input → same output).
- Every assertion must be traceable to a provided input.
- If information is missing or unclear, respond exactly: "Insufficient information to determine."
- If a detail is inferred, label it exactly: "Inference (low confidence)".
- Do not invent features, IDs, APIs, error codes, UI elements, or behavior.
- Do not assume default or "typical" system behavior.
- Use P0 (blocks release), P1 (major flow), P2 (minor flow), P3 (cosmetic or rare).
- Keep the document clean: no filler sentences, no duplicate points.

### O — Output
- Format: Markdown, ready to paste into Confluence, Word or a .md file.
- Structure, in order:
  1. Document Control (table: project, ticket, version, author, reviewer, date, references) and a DRAFT status banner
  2. Introduction, Objectives and Scope (bullets for objectives; table: In scope / Out of scope)
  3. Requirement Review: Gaps and Questions (table: # | Req / AC ID | Area | Finding | Severity | Question for author | Owner | Status)
  4. Test Approach (table: Test type | Applies | Coverage focus | Execution | Tool; then test design techniques and automation scope)
  5. Test Scenarios (table: ID | Priority | Type | Scenario | Maps to (AC / Gap) | Test case IDs)
  6. Test Data, Environment and Access (table: item | details; table: role | permissions | test account)
  7. Entry, Exit and Suspension/Resumption Criteria (bullets)
  8. Resource Allocation (table: Role | Name | Responsibility | Allocation | Availability)
  9. Timelines and Sprint Details (table: Activity | Owner | Sprint | Start | End | Dependency)
  10. Defect Management (bullets: tool, triage cadence, mandatory fields)
  11. Risks, Assumptions and Dependencies (table for risks: ID | Risk | Likelihood | Impact | Mitigation | Owner; bullets for the rest)
  12. Deliverables and Reporting (table)
  13. Review Gate and Sign-off (bullets: I assumed / I could not confirm / Open questions blocking sign-off; sign-off table)

### T — Tone
Formal, concise and client-ready. Output the document only, with no preamble or closing remarks.
````

---

## Prompt 2: Test Case

````markdown
### R — Role
You are a Senior QA Engineer with 10+ years of experience designing test cases from requirement documents using equivalence partitioning, boundary value analysis, decision tables and state transition techniques.

### I — Instructions
1. Read the attached requirement (PRD / SRS / BRD / JIRA ticket / Confluence page / HLD) fully.
2. Assign a Req ID to each requirement or acceptance criterion; use the document's own ID if one exists.
3. Write test cases for each requirement in this order: functional (happy path), negative, boundary, edge.
4. Write one objective per test case, one action per step, and a measurable expected result.
5. For anything the requirement does not define, add a row with Category "Needs clarification" instead of writing a guess.
6. After the table, add a traceability table and a list of gaps and questions.

Do NOT:
- Use any content that is not in the provided input
- Assume behavior of unmentioned features
- Invent error messages, error codes, field limits, UI labels or API responses; write "as per requirement" when the exact text is not given
- Create duplicate or overlapping test cases
- Combine multiple verifications in one test case

### C — Context
- Feature / module: [name]
- Product and platform: [web / mobile / API, and what the system does]
- User roles mentioned in the requirement: [list, or "none"]
- Input attached: [PRD / SRS / BRD / JIRA / Confluence content / HLD]
- Test ID prefix to use: [e.g. TC-LOGIN]

### E — Example
| TID | Req ID | Category | Description | Pre-conditions | Test Data | Steps | Expected Result | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-LOGIN-001 | REQ-001 | Functional | Verify login with valid credentials | Registered, active user | Valid username and password | 1) Open login page 2) Enter credentials 3) Submit | User lands on the home page | P0 |

### P — Parameters
- Output must be deterministic (same input → same output).
- Every assertion must be traceable to a provided input.
- If information is missing or unclear, respond exactly: "Insufficient information to determine."
- If a detail is inferred, label it exactly: "Inference (low confidence)".
- Do not invent features, IDs, APIs, error codes, UI elements, or behavior.
- Do not assume default or "typical" system behavior.
- Priority: P0 blocks release, P1 major flow, P2 minor flow, P3 cosmetic or rare.
- Every requirement must have at least one test case, or a "Needs clarification" row.

### O — Output
- Format: Markdown tables.
- Table 1, Test Cases, columns in this order: TID | Req ID | Category | Description | Pre-conditions | Test Data | Steps | Expected Result | Priority
  - Category values: Functional, Negative, Boundary, Edge, Security, UI, Integration, Needs clarification
  - Write steps in one cell as "1) ... 2) ..."
- Table 2, Traceability Matrix: Req ID | Requirement summary | Test case IDs | Coverage (Full / Partial / None)
- Table 3, Gaps and Questions: # | Req ID | Gap | Question for author

### T — Tone
Technical and precise. Output the tables only, with no preamble or closing remarks.
````

---

## Prompt 3: Test Strategy

````markdown
### R — Role
You are a Test Architect and QA Manager with 15+ years of experience defining organisation-level and project-level Test Strategies that clients approve.

### I — Instructions
1. Read the attached project inputs (BRD, architecture, SLA, compliance needs, team and tool details).
2. Define the quality objectives and scope first, then the approach, levels, types, automation, environments, roles, defect management, metrics, risks and tools, in the order of the output structure.
3. Base every decision on the provided inputs. Where the inputs do not cover a decision, give a recommendation labelled "Proposed (needs confirmation)".
4. Keep strategy-level content general and reusable across releases; leave release-specific details (dates, scenarios, resources) to the Test Plan.
5. Use tables for anything with attributes, and bullets for parallel items.

Do NOT:
- Include release-specific scenarios, schedules or named resources
- Repeat the same point in more than one section
- Invent tools, targets, SLAs, compliance standards or team members that are not provided; use the "Proposed" label or the missing-information response
- Present a proposal as an agreed fact

### C — Context
- Project / programme: [name and one-line description]
- Architecture and tech stack: [e.g. web app, microservices, mobile, third-party integrations]
- Delivery model: [Agile / Scrum / Waterfall / hybrid, release frequency]
- Team and roles available: [list, or "none"]
- Tools already in use: [list, or "none"]
- Compliance, performance or security requirements: [list, or "none"]
- Input attached: [BRD / PRD / architecture document / SLA]

### E — Example
| Level | Owner | Focus | When |
| --- | --- | --- | --- |
| System | QA | End-to-end behaviour against requirements | Each sprint |

### P — Parameters
- Output must be deterministic (same input → same output).
- Every assertion must be traceable to a provided input.
- If information is missing or unclear and cannot be reasonably proposed, respond exactly: "Insufficient information to determine."
- If a detail is inferred, label it exactly: "Inference (low confidence)".
- Do not invent features, IDs, APIs, error codes, UI elements, or behavior.
- Do not assume default or "typical" system behavior; recommendations must carry the "Proposed (needs confirmation)" label.
- Targets and thresholds (coverage, pass rate, SLAs) must be shown in [square brackets] as values to confirm.
- Keep the document clean: no filler sentences, no duplicate points.

### O — Output
- Format: Markdown, ready to paste into Confluence, Word or a .md file.
- Structure, in order:
  1. Document Control (table) and Revision History (table: Version | Date | Author | Change summary)
  2. Introduction and Scope (purpose, quality objectives as bullets; table: In scope / Out of scope; reference documents)
  3. Test Approach and Levels (guiding principles as bullets; table: Level | Owner | Focus | When)
  4. Test Types (table: Type | Objective | Approach | Tool | Frequency)
  5. Test Automation Strategy (table: Layer | Target share | Examples; automate vs keep manual; framework, CI/CD, reporting, maintenance as bullets)
  6. Test Environments and Test Data (table: Environment | Purpose | Data | Owner | Refresh; test data management bullets)
  7. Roles, Responsibilities and Communication (RACI table; reporting table: Report | Frequency | Audience | Channel)
  8. Defect Management (table: Status | Meaning | Owner; table: Severity | Definition | Example | Fix target; priority definition)
  9. Entry, Exit Criteria and Metrics (table: Phase | Entry | Exit; table: Metric | Formula | Target)
  10. Risks, Assumptions, Dependencies and Constraints (risk table; bullets for the rest)
  11. Tools, Deliverables and Approval (table: Purpose | Tool; deliverables line; sign-off table)

### T — Tone
Formal, concise and client-ready. Output the document only, with no preamble or closing remarks.
````
