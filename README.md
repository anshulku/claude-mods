# claude-mods

A collection of mods for Claude Code. Each folder is one mod; install only the ones you want.

| Mod | What it does |
|---|---|
| [dev-team](dev-team) | A **Dev team** pane on the right with a dropdown: **Usage** (leader context, plan usage, cost), **Devs** (each helper agent in its color, with status and a token bar) and **To-do** (the project's `TODO.md`, click to tick items off). In the chat, every dev gets **its own color**: its call row shows `● Builder · settings-screen`, and when it reports back, its reply shows `↩ Builder · settings-screen replied` in the same color, so you can tell which dev answered at a glance. |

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
- Roles come from the dev's name or description: *build/dev* → Builder, *test/verify* → Tester, *review* → Reviewer, *manager/lead* → Manager. The first dev of each role gets that role's color (Builder blue, Tester green, Reviewer amber, Manager purple); every other dev gets its own unused color, so no two devs in a session share one.
- Name your devs (the Agent tool's `name`, e.g. `builder-login`) so their labels are clear.
- The To-do view reads `TODO.md` in the project folder: headings (`# Settings`) and items (`- [ ] Add settings screen`). Ask your Leader to keep it up to date.

## Adding a mod

Make a new folder next to `dev-team/` with its own `.claude-plugin/plugin.json`, then add it to `.claude-plugin/marketplace.json`.

## Adding a view to dev-team

Write a file in `dev-team/hooks/views/` that exports a `View` (`id`, `label`, `draw`), and list it in `dev-team/hooks/views/views.tsx`.
