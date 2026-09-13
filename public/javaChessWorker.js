/**
 * javaChessWorker.js
 *
 * Chess engine: alpha-beta with iterative deepening, MVV-LVA ordering,
 * piece-square tables. No linked-list moves — flat move objects only.
 *
 * Message protocol:
 *   incoming: { id, state, aiSide, depth, timeLimit }
 *   outgoing: { id, move } or { id, move: null }
 */

var W = 1, B = -1;
function opp(s) { return s === W ? B : W; }
var PVAL = { Pawn:100, Knight:320, Bishop:330, Rook:500, Queen:900, King:20000 };

function mkP(n, s) {
  if (n === 'Pawn') return new Pawn(s);
  if (n === 'Knight') return new Knight(s);
  if (n === 'Bishop') return new Bishop(s);
  if (n === 'Rook') return new Rook(s);
  if (n === 'Queen') return new Queen(s);
  if (n === 'King') return new King(s);
  return null;
}

// ============================================================
// Board
// ============================================================
function Board() {
  this.g = [];
  for (var x = 0; x < 8; x++) { this.g[x] = []; for (var y = 0; y < 8; y++) this.g[x][y] = null; }
}
Board.prototype.at = function(x, y) { return (x >= 0 && x < 8 && y >= 0 && y < 8) ? this.g[x][y] : null; };
Board.prototype.set = function(x, y, p) { this.g[x][y] = p; if (p) { p.x = x; p.y = y; p.b = this; } };

Board.prototype.copyGrid = function() {
  var nb = new Board();
  for (var x = 0; x < 8; x++) for (var y = 0; y < 8; y++) {
    var p = this.g[x][y];
    if (p) { var np = mkP(p.name, p.side); np.moved = p.moved; nb.set(x, y, np); }
  }
  return nb;
};

Board.prototype.findKing = function(side) {
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = this.g[x][y];
    if (p && p.name === 'King' && p.side === side) return { x: x, y: y };
  }
  return null;
};

Board.prototype.attackedBy = function(kx, ky, attackerSide) {
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = this.g[x][y];
    if (p && p.side === attackerSide && p.attacks(kx, ky)) return true;
  }
  return false;
};

Board.prototype.inCheck = function(side) {
  var k = this.findKing(side);
  return k ? this.attackedBy(k.x, k.y, opp(side)) : false;
};

// Flat move: make/unmake stores everything needed for undo
// m = { fx,fy,tx,ty, capName,capSide,capMoved, promo, epX,epY, epCapName,epCapSide,epCapMoved }
Board.prototype.make = function(m) {
  // save undo info
  var piece = this.g[m.fx][m.fy];
  if (m.capName) {
    var cp = this.g[m.tx][m.ty];
    m._capSaved = { name: cp.name, side: cp.side, moved: cp.moved };
  } else {
    m._capSaved = null;
  }
  // execute
  m._pawnMoved = piece ? piece.moved : 0;
  this.g[m.tx][m.ty] = piece;
  this.g[m.fx][m.fy] = null;
  if (piece) { piece.x = m.tx; piece.y = m.ty; piece.moved++; }
  // promotion
  if (m.promo) {
    var np = mkP(m.promo, piece.side);
    this.g[m.tx][m.ty] = np; np.x = m.tx; np.y = m.ty; np.b = this;
  }
  // en passant capture
  if (m.epX !== undefined) {
    var ep = this.g[m.epX][m.epY];
    m._epSaved = { name: ep.name, side: ep.side, moved: ep.moved };
    this.g[m.epX][m.epY] = null;
  } else {
    m._epSaved = null;
  }
};

Board.prototype.unmake = function(m) {
  // undo en passant
  if (m.epX !== undefined) {
    var ep = mkP(m._epSaved.name, m._epSaved.side);
    ep.moved = m._epSaved.moved;
    this.g[m.epX][m.epY] = ep; ep.x = m.epX; ep.y = m.epY; ep.b = this;
  }
  // move piece back
  var piece;
  if (m.promo) {
    piece = mkP('Pawn', this.g[m.tx][m.ty].side);
    piece.moved = m._pawnMoved;
  } else {
    piece = this.g[m.tx][m.ty];
  }
  this.g[m.fx][m.fy] = piece;
  if (piece) { piece.x = m.fx; piece.y = m.fy; if (!m.promo) piece.moved--; }
  // restore captured piece
  if (m._capSaved) {
    var cp = mkP(m._capSaved.name, m._capSaved.side);
    cp.moved = m._capSaved.moved;
    this.g[m.tx][m.ty] = cp; cp.x = m.tx; cp.y = m.ty; cp.b = this;
  } else {
    this.g[m.tx][m.ty] = null;
  }
};

// ============================================================
// Pieces
// ============================================================
function Piece(s, n) { this.side = s; this.name = n; this.moved = 0; this.x = 0; this.y = 0; this.b = null; }
Piece.prototype.attacks = function() { return false; };

function Pawn(s) { Piece.call(this, s, 'Pawn'); }
Pawn.prototype = Object.create(Piece.prototype);
Pawn.prototype.attacks = function(tx, ty) {
  var d = this.side === W ? 1 : -1;
  return Math.abs(tx - this.x) === 1 && ty === this.y + d;
};

function Knight(s) { Piece.call(this, s, 'Knight'); }
Knight.prototype = Object.create(Piece.prototype);
Knight.prototype.attacks = function(tx, ty) {
  var dx = Math.abs(tx - this.x), dy = Math.abs(ty - this.y);
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
};

function Bishop(s) { Piece.call(this, s, 'Bishop'); }
Bishop.prototype = Object.create(Piece.prototype);
Bishop.prototype.attacks = function(tx, ty) {
  return Math.abs(tx - this.x) === Math.abs(ty - this.y) && tx !== this.x;
};

function Rook(s) { Piece.call(this, s, 'Rook'); }
Rook.prototype = Object.create(Piece.prototype);
Rook.prototype.attacks = function(tx, ty) {
  return (tx === this.x || ty === this.y) && !(tx === this.x && ty === this.y);
};

function Queen(s) { Piece.call(this, s, 'Queen'); }
Queen.prototype = Object.create(Piece.prototype);
Queen.prototype.attacks = function(tx, ty) {
  if (tx === this.x || ty === this.y) return !(tx === this.x && ty === this.y);
  return Math.abs(tx - this.x) === Math.abs(ty - this.y);
};

function King(s) { Piece.call(this, s, 'King'); }
King.prototype = Object.create(Piece.prototype);
King.prototype.attacks = function(tx, ty) {
  return Math.abs(tx - this.x) <= 1 && Math.abs(ty - this.y) <= 1 && !(tx === this.x && ty === this.y);
};

// ============================================================
// Move generation — returns flat move objects
// ============================================================
function genMoves(b, side) {
  var r = [];
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = b.g[x][y];
    if (!p || p.side !== side) continue;
    if (p.name === 'Pawn') genPawn(b, p, x, y, r);
    else genOther(b, p, x, y, r);
  }
  return r;
}

function addIfLegal(b, m, side, r) {
  var piece = b.g[m.fx][m.fy];
  // save state
  var atDest = b.g[m.tx][m.ty];
  var epPiece = null;
  if (m.epX !== undefined) epPiece = b.g[m.epX][m.epY];

  // make
  b.g[m.tx][m.ty] = piece;
  b.g[m.fx][m.fy] = null;
  if (piece) { piece.x = m.tx; piece.y = m.ty; }
  if (m.promo) {
    var np = mkP(m.promo, side);
    b.g[m.tx][m.ty] = np; np.x = m.tx; np.y = m.ty; np.b = b;
  }
  if (m.epX !== undefined) b.g[m.epX][m.epY] = null;

  var legal = !b.inCheck(side);

  // unmake
  if (m.epX !== undefined) b.g[m.epX][m.epY] = epPiece;
  if (m.promo) { b.g[m.tx][m.ty] = piece; }
  else { b.g[m.tx][m.ty] = atDest; }
  b.g[m.fx][m.fy] = piece;
  if (piece) { piece.x = m.fx; piece.y = m.fy; }

  if (legal) r.push(m);
}

function genPawn(b, p, px, py, r) {
  var side = p.side, dir = side === W ? 1 : -1;
  var upg = side === W ? 7 : 0;
  var fy = py + dir;
  var promoNames = ['Queen','Rook','Bishop','Knight'];

  // forward
  if (b.isFree(px, fy)) {
    if (fy === upg) {
      for (var i = 0; i < 4; i++)
        addIfLegal(b, { fx:px,fy:py,tx:px,ty:fy,promo:promoNames[i] }, side, r);
    } else {
      addIfLegal(b, { fx:px,fy:py,tx:px,ty:fy }, side, r);
      if (p.moved === 0 && b.isFree(px, py + 2*dir))
        addIfLegal(b, { fx:px,fy:py,tx:px,ty:py+2*dir }, side, r);
    }
  }
  // captures
  for (var dx = -1; dx <= 1; dx += 2) {
    var tx = px + dx, ty = py + dir;
    if (tx < 0 || tx >= 8 || ty < 0 || ty >= 8) continue;
    var target = b.g[tx][ty];
    if (target && target.side !== side) {
      if (ty === upg) {
        for (var i = 0; i < 4; i++)
          addIfLegal(b, { fx:px,fy:py,tx:tx,ty:ty,promo:promoNames[i],capName:target.name,capSide:target.side }, side, r);
      } else {
        addIfLegal(b, { fx:px,fy:py,tx:tx,ty:ty,capName:target.name,capSide:target.side }, side, r);
      }
    }
  }
  // en passant
  var last = b._lastMove;
  if (last && last.tx !== undefined) {
    var ldy = Math.abs(last.ty - last.fy);
    if (ldy === 2 && last.ty === py) {
      for (var dx = -1; dx <= 1; dx += 2) {
        if (px + dx === last.tx && b.isFree(px+dx, py+dir)) {
          addIfLegal(b, { fx:px,fy:py,tx:px+dx,ty:py+dir,epX:last.tx,epY:last.ty }, side, r);
        }
      }
    }
  }
}

function isFree(x, y) { return x >= 0 && x < 8 && y >= 0 && y < 8; }

function genOther(b, p, px, py, r) {
  var side = p.side;
  var dirs, slide = false;
  if (p.name === 'Knight') dirs = [[1,2],[2,1],[-2,1],[-2,-1],[2,-1],[1,-2],[-1,-2],[-1,2]];
  else if (p.name === 'King') dirs = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  else { slide = true; dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]]; }

  for (var d = 0; d < dirs.length; d++) {
    var dx = dirs[d][0], dy = dirs[d][1];
    var tx = px + dx, ty = py + dy;
    if (slide) {
      while (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) {
        var t = b.g[tx][ty];
        if (t) {
          if (t.side !== side) addIfLegal(b, {fx:px,fy:py,tx:tx,ty:ty,capName:t.name,capSide:t.side}, side, r);
          break;
        }
        addIfLegal(b, {fx:px,fy:py,tx:tx,ty:ty}, side, r);
        tx += dx; ty += dy;
      }
    } else {
      if (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) {
        var t = b.g[tx][ty];
        if (!t || t.side !== side)
          addIfLegal(b, {fx:px,fy:py,tx:tx,ty:ty,capName:t?t.name:null,capSide:t?t.side:null}, side, r);
      }
    }
  }
}

Board.prototype.isFree = function(x, y) { return x >= 0 && x < 8 && y >= 0 && y < 8 && this.g[x][y] === null; };

// ============================================================
// Evaluation
// ============================================================
var PST = {
  Pawn:[[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],[5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],[5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]],
  Knight:[[-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,0,0,0,-20,-40],[-30,0,10,15,15,10,0,-30],[-30,5,15,20,20,15,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,10,15,15,10,5,-30],[-40,-20,0,5,5,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]],
  Bishop:[[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,10,10,10,10,0,-10],[-10,5,5,10,10,5,5,-10],[-10,0,10,10,10,10,0,-10],[-10,10,10,10,10,10,10,-10],[-10,5,0,0,0,0,5,-10],[-20,-10,-10,-10,-10,-10,-10,-20]],
  Rook:[[0,0,0,0,0,0,0,0],[5,10,10,10,10,10,10,5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[0,0,0,5,5,0,0,0]],
  Queen:[[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,5,5,5,0,-5],[0,0,5,5,5,5,0,-5],[-10,5,5,5,5,5,0,-10],[-10,0,5,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]],
  King:[[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-10,-20,-20,-20,-20,-20,-20,-10],[20,20,0,0,0,0,20,20],[20,30,10,0,0,10,30,20]]
};

function evaluate(b, side) {
  var score = 0;
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = b.g[x][y];
    if (!p) continue;
    var val = PVAL[p.name] || 0;
    var t = PST[p.name];
    var pst = t ? t[p.side === W ? 7-y : y][x] : 0;
    score += (p.side === side ? 1 : -1) * (val + pst);
  }
  return score;
}

// ============================================================
// Search
// ============================================================
var _dl = 0, _to = false, _nd = 0;

function ab(b, depth, side, alpha, beta) {
  _nd++;
  if ((_nd & 4095) === 0 && Date.now() >= _dl) { _to = true; return 0; }
  var moves = genMoves(b, side);
  if (moves.length === 0) return b.inCheck(side) ? -99999 + (20-depth) : 0;
  if (depth <= 0) return evaluate(b, side);
  moves.sort(function(a,c){ return ((c.capName?PVAL[c.capName]:0)) - ((a.capName?PVAL[a.capName]:0)); });
  for (var i = 0; i < moves.length; i++) {
    b.make(moves[i]);
    var val = -ab(b, depth-1, opp(side), -beta, -alpha);
    b.unmake(moves[i]);
    if (_to) return 0;
    if (val >= beta) return beta;
    if (val > alpha) alpha = val;
  }
  return alpha;
}

function searchRoot(b, side, maxDepth, timeMs) {
  _dl = Date.now() + timeMs;
  _to = false; _nd = 0;
  var allMoves = genMoves(b, side);
  if (allMoves.length === 0) return null;
  var best = null;
  for (var depth = 1; depth <= maxDepth; depth++) {
    var bestScore = -999999, curBest = null;
    allMoves.sort(function(a,c){ return ((c.capName?PVAL[c.capName]:0)) - ((a.capName?PVAL[a.capName]:0)); });
    for (var i = 0; i < allMoves.length; i++) {
      b.make(allMoves[i]);
      var val = -ab(b, depth-1, opp(side), Infinity, -bestScore);
      b.unmake(allMoves[i]);
      if (_to) break;
      if (val > bestScore) { bestScore = val; curBest = allMoves[i]; }
    }
    if (_to) break;
    if (curBest) best = curBest;
  }
  return best;
}

// ============================================================
// Handler
// ============================================================
self.onmessage = function(e) {
  var data = e.data, id = data.id;
  try {
    var board = new Board();
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      var piece = data.state.board[x] && data.state.board[x][y];
      if (piece) {
        var side = piece.side === 'white' ? W : B;
        var jp = mkP(piece.type.charAt(0).toUpperCase() + piece.type.slice(1), side);
        if (jp) { if (piece.moved) jp.moved = 1; board.set(x, y, jp); }
      }
    }
    // replay move history for en passant
    board._lastMove = null;
    var hist = data.state.moveHistory;
    if (hist && hist.length > 0) board._lastMove = hist[hist.length - 1];

    var side = data.aiSide === 'white' ? W : B;
    var best = searchRoot(board, side, data.depth || 4, data.timeLimit || 5000);

    if (!best) { self.postMessage({ id: id, move: null }); return; }
    var move = { from: { x: best.fx, y: best.fy }, to: { x: best.tx, y: best.ty } };
    if (best.capName) move.captured = { name: best.capName, side: best.capSide === W ? 'white' : 'black' };
    if (best.promo) move.promotion = best.promo.toLowerCase();
    if (best.epX !== undefined) { move.enPassant = true; }
    if (!best.promo && best.epX === undefined) {
      var p = data.state.board[best.fx] && data.state.board[best.fx][best.fy];
      if (p && p.type === 'king' && Math.abs(best.tx - best.fx) === 2)
        move.castling = best.tx > best.fx ? 'kingside' : 'queenside';
    }
    self.postMessage({ id: id, move: move });
  } catch (err) {
    console.error('Chess engine error:', err.message, err.stack);
    self.postMessage({ id: id, move: null, error: err.message });
  }
};
