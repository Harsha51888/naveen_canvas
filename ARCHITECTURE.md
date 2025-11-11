---


### ARCHITECTURE.md


```md
# Architecture


## Data flow
- Client captures pointer events, packages them as "stroke" events (batched points) and sends to server.
- Server collects strokes (each stroke = one logical drawing operation) and appends to a room's operation list in order.
- Server broadcasts strokes to all clients in the room.
- Clients immediately render local strokes for low-latency responsiveness (client-side prediction) and also apply remotely received strokes.
- For undo/redo: server maintains an ordered array `operations[]` with each operation having an `id` and `visible` flag. Undo sets the last visible operation's `visible=false`; redo restores it.


## WebSocket protocol
Messages from client -> server:
- `join_room`: { roomId, username }
- `begin_stroke`: { id, userId, color, width, mode }
- `stroke_chunk`: { id, points: [{x,y}], final: boolean }
- `end_stroke`: { id }
- `cursor_move`: { x, y }
- `undo`: {}
- `redo`: {}


Messages server -> client:
- `room_state`: { users, operations } (full state on join)
- `user_joined` / `user_left`
- `stroke`: { operation }
- `remove_op`: { opId } (undo result)
- `restore_op`: { opId } (redo result)
- `cursor`: { userId, x, y }


## Undo/Redo strategy
- Server-side ordered log of operations. Each op has `visible` boolean.
- Undo finds the last `visible` operation, marks it `visible=false`, and broadcasts `remove_op`.
- Redo finds the last `visible===false` operation after the last visible index and marks `visible=true`, broadcasts `restore_op`.
- Clients re-render on receiving `remove_op`/`restore_op` by clearing canvas and replaying all `visible` operations in order.


## Conflict resolution
- Ordering is authoritative on server (single source of truth). Clients accept server ordering and replay.
- For overlapping strokes, the layering order (time order) determines which stroke appears on top. Eraser strokes are applied with composite mode `destination-out` so they visually remove earlier content.


## Performance decisions
- Send stroke points in small batches to reduce message frequency (e.g., every 40-80ms).
- Clients draw immediately (optimistic) and correct if later server ordering differs.
- Replaying on every undo/redo rebuilds the canvas from the operations array — acceptable for moderate operation counts. For large histories, a checkpoint / tile strategy should be used.