# Plan: close the gaps in the guide

Status: not started. Found on 2026-12-23 by testing in a scratch copy. Delete this file, and its line in `CLAUDE.md`, once all five are done.

## 1. Warn that the engine writes files (do first)

`penguin.py` saves after every command, `help` included: `main()` ends with `w.save()` and `export(w.st)`. That rewrites the committed `state.json` and `viewer.html`, and the next `export_world.py` then changes `game/world.js`, which is live.

- In `CLAUDE.md`, under Commands: say that every `./pg` command writes these files, and to try commands in a copy of the repository or undo with `git checkout -- state.json viewer.html journal.md`.
- Check: in a copy, `./pg help` then `git status --short` shows what the warning says.

Optional, ask the owner first: make commands that only read (`help`, `recipes`) skip saving.

## 2. Add the engine commands

In `CLAUDE.md`, under Commands:

```bash
./pg look                  # what is nearby
./pg map                   # explored map
./pg help                  # every command
./pg do "goto copper; harvest copper 4"
./pg new [seed]            # overwrites state.json with a new world
```

Note that `./pg computer ...` makes real web requests. Warn that `new` also changes the home island, whose tiles older saves are matched against (see "World data").

## 3. Fix the `npm install` note

Change "only for api/mind.mjs" to say `tools/webtest.mjs` needs it too.
Check: without `node_modules`, `node tools/webtest.mjs api` fails with `ERR_MODULE_NOT_FOUND`; after `npm install` it passes.

## 4. The `publish/` copies

`publish/penguin.py.txt` and `publish/export_world.py.txt` duplicate the two Python files, for the Claude artifact. They matched on 2026-12-23.

- In `CLAUDE.md`, under Deployment: after editing either Python file, copy it to its `publish/*.txt`.
- Check: `cmp penguin.py publish/penguin.py.txt && cmp export_world.py publish/export_world.py.txt`

## 5. Old paths in `ROADMAP.md`

"How each scheduled run works" and its path map use `/home/user/penguin_world`.

- Replace with paths relative to the repository root (`game/`, `tools/`, the root itself).
- In the same map, add `web.js` as Vercel-only, and `engine/STAGE.txt` stays mapped to `STAGE.txt`.
- Check: `grep -n penguin_world ROADMAP.md` prints nothing.

## Finishing

No game code changes are needed for 1 to 5. Open a draft pull request; merging to `main` redeploys the site.
