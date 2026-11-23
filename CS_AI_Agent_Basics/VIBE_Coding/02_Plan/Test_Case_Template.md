# Test Case Template

## Document Control and How to Use

| Field | Details |
| --- | --- |
| Project / Release | [Project name, release or version] |
| Document version | [v0.1] |
| Prepared by | [Name, role] |
| Reviewed by | [QA lead] |
| Source documents | [PRD, SRS, BRD, JIRA ID, Confluence page, HLD] |

**Writing rules**

- Use only content from the source documents; do not assume unmentioned features
- Mark unclear items as "Needs clarification"
- Do not invent error messages, codes or limits; quote the source or write [as per requirement]
- One objective per test case; one action per step; expected results must be measurable

**ID convention:** `TC-[MODULE]-[001]` for test cases, `REQ-[001]` for requirements.

**Priority:** P0 blocks release, P1 major flow, P2 minor flow, P3 cosmetic or rare.

## 1. Test Suite Header

| Field | Details |
| --- | --- |
| Feature / Module | [Name] |
| Requirement IDs covered | [REQ-001 to REQ-010] |
| Environment and build | [QA / Staging, build number] |
| Test design techniques | [Equivalence partitioning, boundary value analysis, decision table, state transition] |
| Total test cases | [Count] |

## 2. Test Case Table

Category values: Functional, Negative, Boundary, Edge, Security, UI, Integration, Needs clarification.

| TID | Req ID | Category | Description | Pre-conditions | Test Data | Steps | Expected Result | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-[MOD]-001 | [REQ-001] | [Category] | [Verify that ...] | [State before the test] | [Inputs] | 1) [Action] 2) [Action] | [Measurable outcome] | P0 / P1 / P2 / P3 | Not run |
| | | | | | | | | | |
| | | | | | | | | | |

## 3. Worked Examples

Illustrative only, for a login feature. Replace values with your requirement.

| TID | Req ID | Category | Description | Pre-conditions | Test Data | Steps | Expected Result | Priority | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-LOGIN-001 | REQ-001 | Functional | Verify login with valid credentials | Registered, active user | Valid username and password | 1) Open login page 2) Enter credentials 3) Submit | User lands on the home page | P0 | Not run |
| TC-LOGIN-002 | REQ-001 | Negative | Verify login with a wrong password | Registered, active user | Valid username, wrong password | 1) Open login page 2) Enter credentials 3) Submit | Login is rejected; message as per requirement | P1 | Not run |
| TC-LOGIN-003 | REQ-002 | Boundary | Verify password at the minimum allowed length | New user setup | Password of exactly [N] characters | 1) Open sign-up 2) Enter password 3) Submit | Password is accepted | P1 | Not run |
| TC-LOGIN-004 | REQ-002 | Boundary | Verify password one character below the minimum | New user setup | Password of [N-1] characters | 1) Open sign-up 2) Enter password 3) Submit | Password is rejected | P1 | Not run |
| TC-LOGIN-005 | REQ-001 | Edge | Verify username with leading and trailing spaces | Registered, active user | Username padded with spaces | 1) Open login page 2) Enter credentials 3) Submit | Behaviour as per requirement | P2 | Not run |
| TC-LOGIN-006 | None | Needs clarification | Account lockout after repeated failures | Registered, active user | Not specified | Cannot be written | Lockout rule is not stated in the PRD; raise with author | P1 | Blocked |

## 4. Traceability Matrix

| Req ID | Requirement summary | Test case IDs | Coverage | Gap or note |
| --- | --- | --- | --- | --- |
| [REQ-001] | [Summary] | [TC-MOD-001, TC-MOD-002] | Full / Partial / None | [Note] |
| | | | | |

## 5. Execution Log

| Run | TID | Build | Result | Defect ID | Tester | Date | Comments |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [1] | [TC-MOD-001] | [Build] | Pass / Fail / Blocked / Skipped | [BUG-123] | [Name] | [DD-MMM-YYYY] | [Evidence link] |
| | | | | | | | |

## 6. Review Checklist

**Coverage**

- [ ] Happy path for every requirement
- [ ] Negative scenarios and invalid inputs
- [ ] Boundary values (minimum, maximum, just outside)
- [ ] Edge cases (empty, duplicate, concurrent, special characters)
- [ ] Roles, permissions and error handling
- [ ] Data persistence and integrations

**Quality**

- [ ] Every test case maps to a requirement ID
- [ ] No duplicate or overlapping test cases
- [ ] Steps are atomic and repeatable by someone new
- [ ] Expected results are measurable and sourced from the requirement
- [ ] Unclear items marked "Needs clarification" and raised with the author


