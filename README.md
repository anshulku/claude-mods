# claude-mods

A collection of mods for Claude Code. Each folder is one mod; install only the ones you want.

| Mod | What it does |
|---|---|
| [dev-team](dev-team) | For a Manager session that runs a team of devs. Every dev gets **its own color and dot** (🔵 🟢 🟡 🟣 🟠 🔴 🟤 ⚪ ⚫), whether it is a subagent or a session of its own. When a dev reports back, its words appear in the Manager's chat **in its color**, under `🟢 Krishna replied`; a session dev's report, which the app hands the Manager hidden, is shown this way too. A **Dev team** pane on the right has a dropdown: **Usage** (leader context, plan usage with the day and time each limit resets, cost estimate), **Devs** (every dev in its color), **Replies** (every dev's reports, newest first, in its color) and **To-do** (the project's `TODO.md`, click to tick items off). |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install dev-team --marketplace anshulku/claude-mods
```

From a shell:

```bash
claude plugin marketplace add anshulku/claude-mods
claude plugin install dev-team@claude-mods --scope user
```

Then start a new session. To update later:

```bash
claude plugin marketplace update claude-mods
claude plugin update dev-team@claude-mods
```

## Using dev-team

- The pane opens by itself in the Manager's session (not in a dev's worktree); type `/dev-team` to reopen it.
- **Colors and dots.** A session dev whose title starts with a dot (`🟠 Krishna: rerun tests`) takes that dot's color, so the sidebar and the chat match. Otherwise the first dev of each role gets the role's dot (Builder 🔵, Tester 🟢, Reviewer 🟡, Manager 🟣), and every other dev the first dot no dev has yet.
- **Roles** come from the first role word in the dev's name or title: *review* → Reviewer, *test/verify* → Tester, *manager/lead* → Manager, *build/dev/implement/fix* → Builder; none → Helper.
- **Session devs** show in the Devs view by name and color; their token use lives in their own session, which a mod cannot read.
- The sidebar itself belongs to the app: a mod cannot color it, which is why the dot goes in the title.
- **Est. cost** is what the tokens would cost at API prices (as `/cost` shows), not a bill: on a subscription the usage bars and their reset times are what count.
- The To-do view reads `TODO.md` in the project folder: headings (`# Settings`) and items (`- [ ] Add settings screen`).

### A line for your Manager's prompt

```text
Give every dev a dot no other dev has, from 🔵 🟢 🟡 🟣 🟠 🔴 🟤 ⚪ ⚫ (Builder 🔵, Tester 🟢,
Reviewer 🟡 for the first of each), and start its session title with it and its name,
e.g. "🟢 Krishna: rerun the login tests". Keep a dev's dot for as long as it works for us.
```

## Adding a mod

Make a new folder next to `dev-team/` with its own `.claude-plugin/plugin.json`, then add it to `.claude-plugin/marketplace.json`.

## Adding a view to dev-team

Write a file in `dev-team/hooks/views/` that exports a `View` (`id`, `label`, `draw`), and list it in `dev-team/hooks/views/views.tsx`.
