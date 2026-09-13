/**
 * javaTeaVMWorker.js — Web Worker wrapping the TeaVM-compiled Java chess engine.
 * Communicates via self._chessCmd / self._chessResult globals.
 */
importScripts('/java-engine/chess-engine.js');

var PIECE_CHAR = {
  'king': 'K', 'queen': 'Q', 'rook': 'R',
  'bishop': 'B', 'knight': 'N', 'pawn': 'P'
};

function boardToRows(board) {
  var rows = [];
  for (var y = 0; y < 8; y++) {
    var row = '';
    for (var x = 0; x < 8; x++) {
      var p = board[x] && board[x][y];
      if (!p) { row += '.'; continue; }
      var c = PIECE_CHAR[p.type] || '.';
      if (p.side === 'black') c = c.toLowerCase();
      row += c;
    }
    rows.push(row);
  }
  return rows;
}

self.onmessage = function(e) {
  var data = e.data, id = data.id;
  try {
    var st = data.state;
    var rows = boardToRows(st.board);
    var sideVal = data.aiSide === 'white' ? 1 : -1;
    var depth = data.depth || 4;
    var timeLimit = data.timeLimit || 5000;

    var cmd = 'findBestMove|' + sideVal + '|' + depth + '|' + timeLimit + '|' + rows.join('|');

    self._chessCmd = cmd;
    self._chessResult = undefined;

    if (typeof self.main !== 'function') {
      self.postMessage({ id: id, move: null, error: 'TeaVM main() not available' });
      return;
    }

    self.main([], function() {});

    var result = self._chessResult;
    if (!result || result === 'none' || result.indexOf('error') === 0) {
      self.postMessage({ id: id, move: null });
      return;
    }

    var parts = result.split(',');
    var fx = parseInt(parts[0]), fy = parseInt(parts[1]);
    var tx = parseInt(parts[2]), ty = parseInt(parts[3]);

    var board = st.board;
    var piece = board[fx] && board[fx][fy];
    var move = { from: { x: fx, y: fy }, to: { x: tx, y: ty } };

    if (piece && piece.type === 'king' && Math.abs(tx - fx) === 2) {
      move.castling = tx > fx ? 'kingside' : 'queenside';
    }

    if (piece && piece.type === 'pawn' && tx !== fx) {
      var target = board[tx] && board[tx][ty];
      if (!target) {
        move.enPassant = true;
        move.captured = { type: 'pawn', side: piece.side === 'white' ? 'black' : 'white' };
      }
    }

    if (parts.length >= 5) {
      move.promotion = parts[4].toLowerCase();
    } else if (piece && piece.type === 'pawn') {
      var promoRow = piece.side === 'white' ? 7 : 0;
      if (ty === promoRow) move.promotion = 'queen';
    }

    var cap = board[tx] && board[tx][ty];
    if (cap) move.captured = cap;

    self.postMessage({ id: id, move: move });
  } catch (err) {
    console.error('TeaVM engine error:', err);
    self.postMessage({ id: id, move: null, error: err.message });
  }
};
