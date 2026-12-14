# The mind map

Shows the panel's arguments as they emerge. For each debate it reads two files: the **cleaned messages** (`map-table/examples/debate-2/CleanedMessages-debate2.csv`: one row per argument, already merged) and the **reactions** (`Reactions-debate2.csv`: every 👍/👎, joined on the row `id`). Both are re-read every 20 seconds, so new rows appear on the map. Static web page, no build step: plain JavaScript modules and SVG.

## Run it

```
python3 mindmap/serve.py
```

Then open **http://localhost:8765/mindmap/** and choose:

- **Manager view** (`?view=manager`): every setting in a panel on the left.
- **Audience view** (`?view=audience`): the same map, with no controls. It follows the manager's choices.

`serve.py` (Python standard library only) serves the repository and shares the manager's settings with every audience screen at `/api/settings`. With `--host 0.0.0.0`, phones and laptops on the same network can open the audience view. Opened from any other static server, the settings are shared only between tabs of one browser.

## What it shows

| Requirement | How |
|---|---|
| Each issue has a colour from a configuration file | `config.json` → `issueColors`, by issue id |
| Sub-issues are shades of their parent | Worked out from the parent's colour (`js/colors.js`), unless `issueColors` lists the sub-issue |
| Arguments are anonymous | The map reads no names. Neither file holds any |
| Panel arguments are square, audience arguments oval | Rectangle / ellipse |
| The label is the `name` column | Yes, in the high level of detail |
| Audience arguments are listed under the most relevant panel argument | The first argument it `links` to; otherwise the panel argument made before it that shares the most issues (weighted by rank); otherwise directly under its main issue |
| Ⓟ for a panelist, another symbol for the audience | Ⓟ, and a person in a dashed circle |
| Microphone when said out loud | Panelists always. Audience members from the moment they got the mic: a reaction to an `audience statement` in the reactions file, with its `at_mic_started` (or `mic_handed_at` in the export) |
| Several issues: a line to the main issue, dashed lines to the others | Exactly one solid line, to `main_issue`; dashed lines to the other ids in `issues`, all in the main issue's colour. An audience argument listed under the argument it builds on is joined to it by a grey dotted line, never a coloured one |

**Manager view.** The debate's name is the page title. On the left, the manager has:

- **Debate**: which debate to map.
- **Map: Static or Dynamic.** Static shows the whole map. Dynamic centres on the branch of the issue being discussed (the main issue of the latest argument) and fades the rest, with nothing to set. There are no levels of detail: the cleaned messages already merge similar arguments, so every row is drawn as it is.
- **Layout**, three choices:
  - **Under issues:** each argument listed under its main issue, in columns. The number of columns is chosen to fill the screen's shape.
  - **Free (forces):** issues and arguments float together. Springs pull each argument toward its main issue (strongly), the argument it builds on, and its other issues (weakly), and no two nodes overlap.
  - **Issues around, arguments in the centre:** the issues are the frame. Their labels, made smaller, sit fixed on an ellipse in the usual order, with a faint arc in each family's colour. The arguments, made bigger, fill the middle. Each is pulled toward the average place of its issues (the main issue counts most), so an argument about two issues settles between them. Builds-on links pull arguments together.

  In the two free layouts the manager can drag an argument to place it (double-click it to let it go). **Reset the layout** starts over. Dragged positions stay in the manager's browser; audience screens run the same layout without them.
- **Show**: **high detail**, the claim in each bubble under its name; lines to the other issues (dashed); the audience arguments; and the issues the audience proposed.
- **Map analytics**: one switch turns the whole group on or off; it shows grey when only some are on. Defaults: likes/dislikes on, issue metrics on, debate winner off.
  - **Likes / dislikes** under each argument.
  - **Debate winner**: a bar at the top of the map, the debate's first aspect on the left and the second on the right, the side in favour in green. Only the arguments about one aspect count (`aspect` is `A` or `B`, not `both` or `neither`): a 👍 on an argument counts for its aspect, a 👎 for the other one.
  - **Issue metrics**: a small chip by each issue with the arguments connected to it (main issue or one of its issues), the audience messages about it (from the export: its issue tags, or the Panel Backchannel's `argument_issue`; filtered messages left out), and the likes + dislikes on its arguments. Each issue counts only itself, not its sub-issues. The chip sits right of the issue in *Under issues*, under it in *Free*, and outside the rim in *Issues around*, where the arguments keep clear of it. The issue's tooltip gives the details.
- **Replay**: plays the debate back at 1–30× speed, because the sample data is past. Audience screens follow the replay too.

**Audience view.** The map the manager chose, static or dynamic, with a status chip. There are no controls.

Hover any bubble or issue for the full claim, its issues, what it builds on, and the time. **Drag** the map to move it, **scroll** to zoom, and use **+ − Fit** at the bottom right; double-click empty space to fit the whole map again. Panning and zooming are each viewer's own, audience included: they change nothing for anyone else.

## Files

| File | What it does |
|---|---|
| `config.json` | Per debate: `messages`, `reactions` and an optional `export`. Also the issue colours, Instit-Action's two colours, and the default settings |
| `js/model.js` | Builds the data model: issues, arguments, reactions, proposals, clock, listing |
| `js/layout.js` | Mind-map layout: one branch per top-level issue, in columns |
| `js/force.js` | The two free layouts: a small force simulation over the same nodes |
| `js/render.js` | SVG drawing |
| `js/app.js` | Loading, sync every 20 s, the manager panel, camera, replay |
| `js/settings.js` | Shares the manager's settings |
| `serve.py` | Static server and `/api/settings` |

The **export** (`sample-data/`) is optional. It adds the issues the audience proposed, how many people follow each issue, and the mic for an audience member nobody reacted to. Debate 1 has no cleaned-messages or reactions file yet, so it still reads `map-table.csv` and the export's reactions.

## Known limits

- **Mic from reactions:** without the export, an audience member who got the mic shows the mic only if someone reacted while they spoke.
- Branches can **move between columns** as the map grows, because the columns are rebalanced. The view jumps rather than animating the move.
