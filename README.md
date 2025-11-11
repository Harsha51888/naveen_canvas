# Real-Time Collaborative Drawing Canvas


## Quick setup (VSCode)


1. Clone or create the project folder and paste files exactly as in the repo structure.
2. In the project root run:
   ```bash
   npm install
   npm start
````

3. Open a browser to `http://localhost:3000`.
4. Open multiple browser windows/tabs (or devices) to test multi-user drawing.

## What to test

* Draw with brush, change colors, change stroke width.
* Eraser mode toggles.
* See other users' cursors and live strokes.
* Global Undo / Redo (undo pops the last global operation; redo restores it if available).

## Known limitations

* Undo/Redo implemented as global operation stack (undo removes *last* global op). This is simpler but means a user's "undo" affects global history, possibly removing someone else’s last stroke.
* No persistence across server restarts.
* Simple conflict resolution: last-op-wins by ordering on the server.

## Time spent

Estimated: 6-10 hours to design, implement, and write docs.