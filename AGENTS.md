# Project Overview
A guitar songwriting notebook. Refer to `docs/INITIAL_PLAN.md` for more details


# Setup
- If possible try to recreate everything using docker-compose so that it is easy to run across device without any dependencies.

# Sub-agents

- For code-review tasks, delegate to `code_reviewer`, defined in `.codex/agents/code_reviewer.toml`.
- Use this agent only to review code and report findings. Implementation, fixes, and other tasks remain with the main agent.

## Frontend

Use Watermelon UI as the first choice for shared UI components. Reuse components
already in the repo and import missing ones from the official Watermelon registry
with the shadcn CLI. Build the interactive fretboard as a custom component.


# Git commit messages

When writing a commit, use `<label>: <summary>` (e.g., `fix: preserve muted strings`). Choose one label for the main change from `feat`, `fix`, `docs`, `refactor`, `test`, `perf`, `style`, `build`, `ci`, `chore`, or `revert`. Start the summary with a lowercase imperative verb, keep the subject under 72 characters, and omit the trailing period. For changes that need explanation, add a blank line and explain why in the body.
