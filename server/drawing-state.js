const { v4: uuidv4 } = require('uuid');

class DrawingState {
  constructor() {
    // operations: { id, userId, color, width, mode, points: [], visible }
    this.operations = [];
    this.users = {}; // userId -> { username, color }
    this.redoStack = []; // operations marked invisible (simple approach)
  }

  pushOperation(op) {
    this.operations.push(op);
  }

  getVisibleOperations() {
    return this.operations.filter(o => o.visible !== false);
  }

  undo() {
    // find last visible op
    for (let i = this.operations.length - 1; i >= 0; --i) {
      if (this.operations[i].visible !== false) {
        this.operations[i].visible = false;
        this.redoStack.push(this.operations[i].id);
        return this.operations[i].id;
      }
    }
    return null;
  }

  redo() {
    if (this.redoStack.length === 0) return null;
    const opId = this.redoStack.pop();
    const op = this.operations.find(o => o.id === opId);
    if (op) {
      op.visible = true;
      return opId;
    }
    return null;
  }
}

module.exports = {
  DrawingState,
};