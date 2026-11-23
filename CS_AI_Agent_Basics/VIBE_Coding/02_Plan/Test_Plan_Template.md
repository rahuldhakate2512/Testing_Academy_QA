# Test Plan Template

## Document Control

> **Status:** DRAFT. Not approved until the QA owner signs off in Section 12.

| Field | Details |
| --- | --- |
| Project / Release | [Project name, release or version] |
| Ticket / Epic ID | [JIRA-KEY] |
| Document version | [v0.1] |
| Prepared by | [Name, role] |
| Reviewed by | [QA lead, Dev lead, Product owner] |
| Last updated | [DD-MMM-YYYY] |
| Reference documents | [Test Strategy, PRD / BRD, design, API spec] |

## 1. Introduction, Objectives and Scope

**Purpose:** [One or two lines on what is being tested and why.]

**Test objectives**

- [What "tested" means for this release, for example all P0 and P1 scenarios pass]
- [Business outcome the testing protects]

| In scope | Out of scope |
| --- | --- |
| [Feature, module or user story] | [Feature or integration not covered] |
| [Platform, browser, device or API] | [Reason: unchanged, deferred or third-party] |

## 2. Requirement Review: Gaps and Questions

| # | Req / AC ID | Area | Finding | Severity | Question for author | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | [AC-1] | [Module] | [Ambiguity, missing AC or conflict] | High / Medium / Low | [Question] | [Name] | Open |
| 2 | | | | | | | |

## 3. Test Approach

| Test type | Applies | Coverage focus | Execution | Tool |
| --- | --- | --- | --- | --- |
| Smoke / Sanity | Yes / No | [Build stability checks] | Manual / Automated | [Tool] |
| Functional | Yes / No | [Features and acceptance criteria] | Manual / Automated | [Tool] |
| Regression | Yes / No | [Impacted existing modules] | Manual / Automated | [Tool] |
| Integration / API | Yes / No | [Services, contracts, data flow] | Manual / Automated | [Tool] |
| Compatibility | Yes / No | [Browsers, OS, devices] | Manual / Automated | [Tool] |
| Performance | Yes / No | [Load, response time targets] | Automated | [Tool] |
| Security | Yes / No | [Auth, roles, input validation] | Manual / Automated | [Tool] |
| Accessibility | Yes / No | [WCAG level] | Manual / Automated | [Tool] |
| Data / Migration | Yes / No | [Data integrity, volume] | Manual / Automated | [Tool] |

**Test design techniques:** equivalence partitioning, boundary value analysis, decision tables, state transition, error guessing.

**Automation scope:** [Which scenarios are automated in this cycle and which stay manual.]

## 4. Test Scenarios

Priority: **P0** blocks release, **P1** major flow, **P2** minor flow, **P3** cosmetic or rare.

| ID | Priority | Type | Scenario | Maps to (AC / Gap) | Test case IDs |
| --- | --- | --- | --- | --- | --- |
| TS-01 | P0 | Positive | [Main success flow] | [AC-1] | [TC-001 to TC-003] |
| TS-02 | P1 | Negative | [Invalid input or unauthorised action] | [AC-2] | |
| TS-03 | P1 | Boundary | [Min, max and just-outside limits] | [AC-3] | |
| TS-04 | P2 | Edge | [Rare state, concurrency, empty data] | [Gap #1] | |

## 5. Test Data, Environment and Access

| Item | Details |
| --- | --- |
| Test data | [Source, volume, masking, how it is refreshed] |
| Environment and URL | [QA / Staging, URL] |
| Build / version | [Build number or branch] |
| Feature flags / config | [Flag names and required state] |
| Integrations | [Real, stubbed or mocked services] |
| Browsers / devices | [List with versions] |

| Role | Permissions | Test account |
| --- | --- | --- |
| [Admin] | [Access summary] | [Account ID, no passwords] |
| [End user] | [Access summary] | [Account ID, no passwords] |

## 6. Entry, Exit and Suspension Criteria

**Entry criteria**

- Requirements reviewed and gaps in Section 2 answered or accepted
- Build deployed to the test environment and smoke test passed
- Test data, accounts and access ready
- Test cases reviewed and approved

**Exit criteria**

- 100% of P0 and [95]% of P1 test cases executed and passed
- No open Critical or High defects; Medium defects have an agreed plan
- Regression suite passed with no new failures
- Test summary report shared and signed off

**Suspension and resumption**

- Suspend when [blocker defect, environment down, unstable build]
- Resume when [fix verified, environment restored, new build passes smoke test]

## 7. Resource Allocation

| Role | Name | Responsibility | Allocation | Availability |
| --- | --- | --- | --- | --- |
| QA Lead | [Name] | [Plan, review, reporting] | [%] | [Dates] |
| QA Engineer | [Name] | [Test design and execution] | [%] | [Dates] |
| Automation Engineer | [Name] | [Automation scripts] | [%] | [Dates] |
| Developer contact | [Name] | [Defect fixes, build support] | [%] | [Dates] |

## 8. Timelines and Sprint Details

| Activity | Owner | Sprint | Start | End | Dependency |
| --- | --- | --- | --- | --- | --- |
| Requirement review | [Name] | [Sprint] | [Date] | [Date] | [Final requirements] |
| Test scenario and case design | [Name] | [Sprint] | [Date] | [Date] | [Review complete] |
| Environment and data setup | [Name] | [Sprint] | [Date] | [Date] | [Build available] |
| Execution cycle 1 | [Name] | [Sprint] | [Date] | [Date] | [Entry criteria met] |
| Defect retest and regression | [Name] | [Sprint] | [Date] | [Date] | [Fixes delivered] |
| Test summary and sign-off | [Name] | [Sprint] | [Date] | [Date] | [Exit criteria met] |

## 9. Defect Management

Lifecycle, severity definitions and fix SLAs follow the Test Strategy.

- **Defect tool and project key:** [Jira project key]
- **Triage cadence:** [Daily or twice weekly, attendees]
- **Mandatory fields:** summary, steps, expected vs actual, severity, environment, build, evidence

## 10. Risks, Assumptions and Dependencies

| ID | Risk | Likelihood | Impact | Mitigation | Owner |
| --- | --- | --- | --- | --- | --- |
| R1 | [Late requirement change] | High / Medium / Low | High / Medium / Low | [Action] | [Name] |
| R2 | [Unstable environment] | High / Medium / Low | High / Medium / Low | [Action] | [Name] |

**Assumptions**

- [Assumption made while planning]

**Dependencies**

- [Team, service, data or approval the plan depends on]

## 11. Deliverables and Reporting

| Deliverable | Owner | Due | Audience |
| --- | --- | --- | --- |
| Test cases and traceability matrix | [Name] | [Date] | [QA, Product] |
| Daily execution status | [Name] | [Daily] | [Project team] |
| Defect report | [Name] | [Date] | [Dev, Product] |
| Test summary report | [Name] | [Date] | [Client, Stakeholders] |

## 12. Review Gate and Sign-off

- **Assumed:** [What was assumed]
- **Could not confirm:** [What is unverified]
- **Open questions blocking sign-off:** [List, with owners]

Approve or edit this plan before test cases and automation are written.

| Role | Name | Decision | Date | Signature |
| --- | --- | --- | --- | --- |
| QA Lead | [Name] | Approved / Approved with conditions / Rejected | [Date] | |
| Product Owner | [Name] | Approved / Approved with conditions / Rejected | [Date] | |
| Development Lead | [Name] | Approved / Approved with conditions / Rejected | [Date] | |
