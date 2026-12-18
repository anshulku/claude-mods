# claude-mods

A collection of mods for Claude Code. Each folder is one mod; install only the ones you want.

| Mod | What it does |
|---|---|
| [dev-team](dev-team) | A **Dev team** pane on the right with a dropdown: **Usage** (leader context, plan usage, cost), **Devs** (each helper agent in its color, with status and a token bar) and **To-do** (the project's `TODO.md`, click to tick items off). Also gives every helper agent's row in the chat a colored border and a label like `● Builder · settings-screen`. |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install dev-team --marketplace anshulku/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user scope = every session).

From a shell:

```bash
claude plugin install dev-team --marketplace anshulku/claude-mods
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `anshulku/claude-mods`, then **Add plugin**.

## Using dev-team

- The pane opens on its own; type `/dev-team` to reopen it.
- Roles and colors come from the helper's name or description: *build/dev* → Builder (blue), *test/verify* → Tester (green), *review* → Reviewer (amber), *manager/lead* → Manager (purple); anything else gets its own steady color.
- The To-do view reads `TODO.md` in the project folder: headings (`# Settings`) and items (`- [ ] Add settings screen`). Ask your Leader to keep it up to date.

## Adding a mod

Make a new folder next to `dev-team/` with its own `.claude-plugin/plugin.json`, then add it to `.claude-plugin/marketplace.json`.

## Adding a view to dev-team

Write a file in `dev-team/hooks/views/` that exports a `View` (`id`, `label`, `draw`), and list it in `dev-team/hooks/views/views.tsx`.
