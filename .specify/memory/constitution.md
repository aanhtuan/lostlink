# LostLink Constitution

## Core Principles

### I. Specify User Outcomes First

Each feature MUST start with a specification that identifies its users, their problem,
in-scope and out-of-scope behavior, testable requirements, and measurable acceptance
criteria. Business rules MUST come from user-provided requirements or documented
assumptions. Material uncertainty about scope or permissions MUST be resolved before
implementation. This keeps implementation tied to an identifiable user outcome.

### II. Keep Architecture Simple

Each technical plan MUST choose the smallest architecture that satisfies the feature
specification. Modules MUST have clear responsibilities. New frameworks, services,
infrastructure, and abstractions MUST have a stated need and documented tradeoffs.
Technology selection MUST follow requirements rather than the project name.

### III. Verify Behavior in Proportion to Risk

Every implemented acceptance criterion MUST have recorded verification evidence.
Business rules, authorization, data integrity, and regression fixes MUST receive
appropriate automated checks when executable application code exists. Changes to
component contracts MUST include integration verification. Reversible documentation
and cosmetic changes MAY use focused inspection instead of new automated tests.
Failures and checks that could not run MUST be reported explicitly.

### IV. Protect Data and Existing Work

Secrets MUST remain outside versioned files and diagnostic output. Features that
handle user data MUST define access boundaries, validate inputs, and minimize data
collection. Existing files, local edits, and stored data MUST be preserved during
setup and migration. Destructive changes MUST have an explicit recovery plan and
the authorization appropriate to the operation.

### V. Report Evidence and Keep Artifacts Current

Specifications, plans, tasks, and implementation MUST describe the same behavior.
Scope changes MUST update affected artifacts. Completion reports MUST distinguish
implemented behavior from verified behavior, and local verification from deployed
verification. Task completion MUST be supported by evidence; passing a build alone
MUST NOT be reported as proof of a working user journey.

## Scope and Architecture Constraints

- The project name is **LostLink**; its repository slug is `lostlink`.
- The product brief is the existing LostLink plan: a cross-platform, AI-assisted
  lost-and-found application. Feature scope and technical decisions MUST be traced
  to that brief and the corresponding feature plan.
- Product capabilities MUST NOT be inferred from the project name.
- Each feature MUST keep its specification, plan, tasks, and supporting artifacts
  together under `specs/NNN-feature-name/`, using Spec Kit's sequential numbering.
- Spec Kit templates and installed skills MUST remain reusable. Project governance
  belongs in this constitution rather than edits to installed template sources.

## Development Workflow

1. Establish or amend this constitution with `$speckit-constitution`.
2. Create one feature specification with `$speckit-specify` from a product or feature brief.
3. Use `$speckit-clarify` when material requirements remain ambiguous.
4. Produce the technical plan with `$speckit-plan`, including a constitution check.
5. Generate dependency-ordered work with `$speckit-tasks`.
6. Run `$speckit-analyze` before implementation and resolve critical inconsistencies.
7. Execute the defined tasks with `$speckit-implement`, recording verification results.
8. Run `$speckit-converge`; address remaining work until the feature converges.

Review MUST check scope, constitution compliance, and acceptance evidence at the
specification, planning, and completion stages. An existing user instruction to proceed
authorizes routine work within that scope; review does not create an additional
approval requirement. Publishing, deployment, and destructive operations MUST follow
the user's applicable authorization boundaries.

## Governance

This constitution governs project development within the user's instructions.
Amendments MUST state the reason, affected principles, version change, and impact on
existing specifications, plans, tasks, or code. Existing applicable requirements MUST
be preserved or explicitly migrated.

Versions follow semantic versioning: MAJOR for incompatible principle changes or
removals; MINOR for added principles or materially expanded obligations; PATCH for
clarifications that do not change obligations. Changes MUST update the last-amended
date, keep the original ratification date, and include a temporary Sync Impact Report
for review. That report MUST be removed before committing the constitution.

Feature plans and completion reviews MUST identify applicable constitution checks
and document any deviations with their rationale and mitigation.

**Version**: 1.0.1 | **Ratified**: 2026-11-24 | **Last Amended**: 2026-11-24
