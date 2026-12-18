## Agent skills

### Issue tracker

Issues are tracked in RVAILab/whiterabbit-cafe-menu on GitHub. See `docs/agents/issue-tracker.md`.

### Triage labels

The repository uses the standard agent workflow labels. See `docs/agents/triage-labels.md`.

### Domain docs

This is a single-context repository. See `docs/agents/domain.md`.

## Checks

CI (`.github/workflows/ci.yml`, check name `player`) runs in `player/`: `npm ci && npx tsc -b && npm run lint && npm test`. Run the same before you push.
`studio-cafe-menu/` has no test or typecheck command, so nothing gates it; menu text and prices on the displays are words to people and are held for Thor.
