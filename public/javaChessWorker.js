/**
 * javaChessWorker.js — Chess engine: faithful 1:1 port of Java NullProgram Chess AI.
 * Uses iterative deepening + alpha-beta negamax.
 * Board[x][y], x=col 0-7, y=row 0-7, row 0=white back rank.
 */
var W = 1, B = -1;
function opp(s) { return s === W ? B : W; }
var PVAL = { Pawn: 100, Knight: 320, Bishop: 330, Rook: 500, Queen: 900, King: 20000 };
// Java weights: material=1.0, safety=0.0, mobility=0.1 (matches ChessEngine.java default)
var W_MATERIAL = 1.0, W_SAFETY = 0.0, W_MOBILITY = 0.1;

function mkP(n, s) {
  if (n === 'Pawn') return new Pawn(s); if (n === 'Knight') return new Knight(s);
  if (n === 'Bishop') return new Bishop(s); if (n === 'Rook') return new Rook(s);
  if (n === 'Queen') return new Queen(s); if (n === 'King') return new King(s);
  return null;
}

// ---- Piece classes ----
function Pc(s, n) { this.side = s; this.name = n; this.moved = 0; this.x = 0; this.y = 0; this.b = null; }
Pc.prototype.attacks = function(tx, ty) { return false; };

function Pawn(s) { Pc.call(this, s, 'Pawn'); }
Pawn.prototype = Object.create(Pc.prototype);
Pawn.prototype.attacks = function(tx, ty) {
  var d = this.side === W ? 1 : -1;
  return Math.abs(tx - this.x) === 1 && ty === this.y + d;
};

function Knight(s) { Pc.call(this, s, 'Knight'); }
Knight.prototype = Object.create(Pc.prototype);
Knight.prototype.attacks = function(tx, ty) {
  var dx = Math.abs(tx - this.x), dy = Math.abs(ty - this.y);
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
};

function Bishop(s) { Pc.call(this, s, 'Bishop'); }
Bishop.prototype = Object.create(Pc.prototype);
Bishop.prototype.attacks = function(tx, ty) {
  return Math.abs(tx - this.x) === Math.abs(ty - this.y) && tx !== this.x;
};

function Rook(s) { Pc.call(this, s, 'Rook'); }
Rook.prototype = Object.create(Pc.prototype);
Rook.prototype.attacks = function(tx, ty) {
  return (tx === this.x || ty === this.y) && !(tx === this.x && ty === this.y);
};

function Queen(s) { Pc.call(this, s, 'Queen'); }
Queen.prototype = Object.create(Pc.prototype);
Queen.prototype.attacks = function(tx, ty) {
  if (tx === this.x || ty === this.y) return !(tx === this.x && ty === this.y);
  return Math.abs(tx - this.x) === Math.abs(ty - this.y);
};

function King(s) { Pc.call(this, s, 'King'); }
King.prototype = Object.create(Pc.prototype);
King.prototype.attacks = function(tx, ty) {
  return Math.abs(tx - this.x) <= 1 && Math.abs(ty - this.y) <= 1 && !(tx === this.x && ty === this.y);
};

// ---- Board ----
function Bd() {
  this.g = [];
  for (var x = 0; x < 8; x++) { this.g[x] = []; for (var y = 0; y < 8; y++) this.g[x][y] = null; }
}
Bd.prototype.at = function(x, y) { return (x >= 0 && x < 8 && y >= 0 && y < 8) ? this.g[x][y] : null; };
Bd.prototype.set = function(x, y, p) { this.g[x][y] = p; if (p) { p.x = x; p.y = y; p.b = this; } };

Bd.prototype.copy = function() {
  var nb = new Bd();
  for (var x = 0; x < 8; x++) for (var y = 0; y < 8; y++) {
    var p = this.g[x][y];
    if (p) { var np = mkP(p.name, p.side); np.moved = p.moved; nb.set(x, y, np); }
  }
  return nb;
};

Bd.prototype.findKing = function(side) {
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = this.g[x][y];
    if (p && p.name === 'King' && p.side === side) return { x: x, y: y };
  }
  return null;
};

Bd.prototype.attackedBy = function(kx, ky, att) {
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = this.g[x][y];
    if (p && p.side === att && p.attacks(kx, ky)) return true;
  }
  return false;
};

Bd.prototype.inCheck = function(side) {
  var k = this.findKing(side);
  return k ? this.attackedBy(k.x, k.y, opp(side)) : false;
};

// Make/unmake with undo info
Bd.prototype.make = function(fx, fy, tx, ty, epX, epY, promo) {
  var u = { fx: fx, fy: fy, tx: tx, ty: ty, epX: epX, epY: epY, promo: promo };
  var piece = this.g[fx][fy];
  u.pieceName = piece ? piece.name : null;
  u.pieceSide = piece ? piece.side : null;
  u.pieceMoved = piece ? piece.moved : 0;
  u.capName = null; u.capSide = null; u.capMoved = 0;
  u.epCapName = null; u.epCapSide = null; u.epCapMoved = 0;
  u.castlingRook = null;

  if (piece) {
    var cap = this.g[tx][ty];
    if (cap) { u.capName = cap.name; u.capSide = cap.side; u.capMoved = cap.moved; }
    // en passant capture
    if (epX !== undefined && epX !== null && epY !== undefined && epY !== null) {
      var ep = this.g[epX][epY];
      if (ep) { u.epCapName = ep.name; u.epCapSide = ep.side; u.epCapMoved = ep.moved; this.g[epX][epY] = null; }
    }
    // castling: move rook too
    if (piece.name === 'King' && Math.abs(tx - fx) === 2) {
      if (tx > fx) { // kingside
        var rk = this.g[7][fy];
        this.g[5][fy] = rk; this.g[7][fy] = null;
        if (rk) { rk.x = 5; rk.moved++; u.castlingRook = { fx: 7, fy: fy, tx: 5, ty: fy }; }
      } else { // queenside
        var rk = this.g[0][fy];
        this.g[3][fy] = rk; this.g[0][fy] = null;
        if (rk) { rk.x = 3; rk.moved++; u.castlingRook = { fx: 0, fy: fy, tx: 3, ty: fy }; }
      }
    }
    // move piece
    this.g[tx][ty] = piece; this.g[fx][fy] = null; piece.x = tx; piece.y = ty; piece.moved++;
    // promotion
    if (promo) {
      var np = mkP(promo, piece.side);
      np.x = tx; np.y = ty; np.b = this; np.moved = piece.moved;
      this.g[tx][ty] = np;
    }
  }
  return u;
};

Bd.prototype.unmake = function(u) {
  var piece;
  // undo promotion
  if (u.promo) {
    piece = mkP('Pawn', u.pieceSide); piece.moved = u.pieceMoved;
    piece.x = u.fx; piece.y = u.fy; piece.b = this;
    this.g[u.fx][u.fy] = piece;
    if (u.capName) {
      var cp = mkP(u.capName, u.capSide); cp.moved = u.capMoved;
      cp.x = u.tx; cp.y = u.ty; cp.b = this; this.g[u.tx][u.ty] = cp;
    } else { this.g[u.tx][u.ty] = null; }
  } else {
    piece = this.g[u.tx][u.ty];
    if (piece) { piece.x = u.fx; piece.y = u.fy; piece.moved = u.pieceMoved; this.g[u.fx][u.fy] = piece; }
    if (u.capName) {
      var cp = mkP(u.capName, u.capSide); cp.moved = u.capMoved;
      cp.x = u.tx; cp.y = u.ty; cp.b = this; this.g[u.tx][u.ty] = cp;
    } else { this.g[u.tx][u.ty] = null; }
  }
  // undo castling rook
  if (u.castlingRook) {
    var cr = u.castlingRook;
    var rk = this.g[cr.tx][cr.ty];
    if (rk) { rk.x = cr.fx; rk.moved--; }
    this.g[cr.fx][cr.fy] = rk; this.g[cr.tx][cr.ty] = null;
  }
  // undo en passant capture
  if (u.epCapName) {
    var ep = mkP(u.epCapName, u.epCapSide); ep.moved = u.epCapMoved;
    ep.x = u.epX; ep.y = u.epY; ep.b = this;
    this.g[u.epX][u.epY] = ep;
  }
};

// ---- Move generation ----
function genMoves(b, side) {
  var r = [];
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = b.g[x][y]; if (!p || p.side !== side) continue;
    if (p.name === 'Pawn') genPawn(b, p, x, y, side, r);
    else genOther(b, p, x, y, side, r);
  }
  return r;
}

// Legality check: in-place make, test, unmake (no board copy)
function isLegal(b, fx, fy, tx, ty, side, epX, epY, promo) {
  var piece = b.g[fx][fy]; if (!piece) return false;
  var cap = b.g[tx][ty];
  var epPiece = (epX !== null && epX !== undefined) ? b.g[epX][epY] : null;
  // en passant remove captured pawn
  if (epPiece) b.g[epX][epY] = null;
  // castling: check rook exists and path clear (already checked in genOther)
  b.g[tx][ty] = piece; b.g[fx][fy] = null; piece.x = tx; piece.y = ty; piece.moved++;
  // castling rook in legality check
  var castRook = null;
  if (piece.name === 'King' && Math.abs(tx - fx) === 2) {
    if (tx > fx) {
      castRook = b.g[7][fy];
      if (castRook) { b.g[5][fy] = castRook; b.g[7][fy] = null; castRook.x = 5; castRook.moved++; }
    } else {
      castRook = b.g[0][fy];
      if (castRook) { b.g[3][fy] = castRook; b.g[0][fy] = null; castRook.x = 3; castRook.moved++; }
    }
  }
  if (promo) { var np = mkP(promo, piece.side); np.x = tx; np.y = ty; np.b = b; np.moved = piece.moved; b.g[tx][ty] = np; }
  var inCk = b.inCheck(side);
  // unmake
  if (promo) b.g[tx][ty] = piece;
  piece.x = fx; piece.y = fy; piece.moved--;
  b.g[fx][fy] = piece; b.g[tx][ty] = cap;
  if (castRook) {
    var cr = castRook;
    // Find original position from the castling direction
    if (tx > fx) { // kingside: rook was at 7, moved to 5
      cr.x = 7; cr.moved--; b.g[7][fy] = cr; b.g[5][fy] = null;
    } else { // queenside: rook was at 0, moved to 3
      cr.x = 0; cr.moved--; b.g[0][fy] = cr; b.g[3][fy] = null;
    }
  }
  if (epPiece) b.g[epX][epY] = epPiece;
  return !inCk;
}

function addIfLegal(b, fx, fy, tx, ty, side, epX, epY, promo, cn, cs, r) {
  if (isLegal(b, fx, fy, tx, ty, side, epX, epY, promo)) {
    r.push({ fx: fx, fy: fy, tx: tx, ty: ty, epX: epX, epY: epY, promo: promo, capName: cn, capSide: cs });
  }
}

function genPawn(b, p, px, py, side, r) {
  var dir = side === W ? 1 : -1, upg = side === W ? 7 : 0, fy = py + dir;
  if (fy < 0 || fy >= 8) return;
  // forward
  if (b.at(px, fy) === null) {
    if (fy === upg) { addIfLegal(b, px, py, px, fy, side, null, null, 'Queen', null, null, r); }
    else {
      addIfLegal(b, px, py, px, fy, side, null, null, null, null, null, r);
      if (p.moved === 0 && b.at(px, py + 2 * dir) === null)
        addIfLegal(b, px, py, px, py + 2 * dir, side, null, null, null, null, null, r);
    }
  }
  // captures
  for (var dx = -1; dx <= 1; dx += 2) {
    var tx = px + dx, ty = fy;
    if (tx < 0 || tx >= 8) continue;
    var tgt = b.at(tx, ty);
    if (tgt && tgt.side !== side) {
      if (ty === upg) { addIfLegal(b, px, py, tx, ty, side, null, null, 'Queen', tgt.name, tgt.side, r); }
      else addIfLegal(b, px, py, tx, ty, side, null, null, null, tgt.name, tgt.side, r);
    }
  }
  // en passant
  var last = b._lastMove;
  if (last && last.from && last.to && Math.abs(last.to.y - last.from.y) === 2 && last.to.y === py) {
    for (var dx = -1; dx <= 1; dx += 2) {
      var epx = px + dx;
      if (epx >= 0 && epx < 8 && epx === last.to.x && b.at(epx, py + dir) === null) {
        var epcap = b.at(epx, py);
        if (epcap && epcap.side !== side)
          addIfLegal(b, px, py, epx, py + dir, side, epx, py, null, epcap.name, epcap.side, r);
      }
    }
  }
}

function genOther(b, p, px, py, side, r) {
  var dirs, slide = false;
  if (p.name === 'Knight') { dirs = [[1,2],[2,1],[-2,1],[-2,-1],[2,-1],[1,-2],[-1,-2],[-1,2]]; }
  else if (p.name === 'King') {
    dirs = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    // castling
    if (!p.moved && !b.inCheck(side)) {
      var ky = py;
      // kingside: king e1->g1, rook h1->f1
      var rkR = b.g[7][ky];
      if (rkR && rkR.name === 'Rook' && !rkR.moved && !b.g[5][ky] && !b.g[6][ky]) {
        // Must not be attacked on f1 or g1
        var oppSide = opp(side);
        if (!b.attackedBy(5, ky, oppSide) && !b.attackedBy(6, ky, oppSide)) {
          addIfLegal(b, px, py, 6, ky, side, null, null, null, null, null, r);
        }
      }
      // queenside: king e1->c1, rook a1->d1
      var rkL = b.g[0][ky];
      if (rkL && rkL.name === 'Rook' && !rkL.moved && !b.g[3][ky] && !b.g[2][ky] && !b.g[1][ky]) {
        var oppSide = opp(side);
        if (!b.attackedBy(3, ky, oppSide) && !b.attackedBy(2, ky, oppSide)) {
          addIfLegal(b, px, py, 2, ky, side, null, null, null, null, null, r);
        }
      }
    }
  } else if (p.name === 'Rook') {
    slide = true;
    dirs = [[-1,0],[1,0],[0,-1],[0,1]];
  } else if (p.name === 'Bishop') {
    slide = true;
    dirs = [[-1,-1],[1,1],[-1,1],[1,-1]];
  } else {
    // Queen
    slide = true;
    dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]];
  }
  for (var d = 0; d < dirs.length; d++) {
    var dx = dirs[d][0], dy = dirs[d][1], tx = px + dx, ty = py + dy;
    if (slide) {
      while (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) {
        var t = b.at(tx, ty);
        if (t) {
          if (t.side !== side) addIfLegal(b, px, py, tx, ty, side, null, null, null, t.name, t.side, r);
          break;
        }
        addIfLegal(b, px, py, tx, ty, side, null, null, null, null, null, r);
        tx += dx; ty += dy;
      }
    } else {
      if (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) {
        var t = b.at(tx, ty);
        if (!t || t.side !== side) addIfLegal(b, px, py, tx, ty, side, null, null, null, t ? t.name : null, t ? t.side : null, r);
      }
    }
  }
}

// ---- Evaluation (matches Java Minimax.valuate) ----
function countMoves(b, side) {
  var count = 0;
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = b.g[x][y]; if (!p || p.side !== side) continue;
    // Count pseudo-legal moves (approximate for speed)
    if (p.name === 'Pawn') {
      var dir = side === W ? 1 : -1;
      var fy = p.y + dir;
      if (fy >= 0 && fy < 8) {
        if (!b.g[p.x][fy]) count++;
        if (!p.moved && !b.g[p.x][p.y + 2 * dir]) count++;
        for (var dx = -1; dx <= 1; dx += 2) {
          var tx = p.x + dx;
          if (tx >= 0 && tx < 8) { var tg = b.g[tx][fy]; if (tg && tg.side !== side) count++; }
        }
      }
    } else if (p.name === 'Knight' || p.name === 'King') {
      var mv = p.name === 'Knight' ? [[1,2],[2,1],[-2,1],[-2,-1],[2,-1],[1,-2],[-1,-2],[-1,2]] : [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
      for (var i = 0; i < mv.length; i++) {
        var tx = p.x + mv[i][0], ty = p.y + mv[i][1];
        if (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) { var tg = b.g[tx][ty]; if (!tg || tg.side !== side) count++; }
      }
    } else {
      var slideDirs = p.name === 'Queen' ? [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]] :
                      p.name === 'Rook' ? [[-1,0],[1,0],[0,-1],[0,1]] : [[-1,-1],[1,1],[-1,1],[1,-1]];
      for (var d = 0; d < slideDirs.length; d++) {
        var sdx = slideDirs[d][0], sdy = slideDirs[d][1];
        var sx = p.x + sdx, sy = p.y + sdy;
        while (sx >= 0 && sx < 8 && sy >= 0 && sy < 8) {
          var tg = b.g[sx][sy];
          if (tg) { if (tg.side !== side) count++; break; }
          count++; sx += sdx; sy += sdy;
        }
      }
    }
  }
  return count;
}

function evaluate(b, side, skillMul) {
  // Material (matches Java Minimax.materialValue)
  var material = 0;
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var p = b.g[x][y]; if (!p) continue;
    material += (PVAL[p.name] || 0) * (p.side === side ? 1 : -1);
  }
  // King safety (matches Java Minimax.kingInsafetyValue: opp king mobility - our king mobility)
  var safety = 0;
  var ourKing = b.findKing(side);
  var oppKing = b.findKing(opp(side));
  if (ourKing) safety -= countKingMobility(b, ourKing.x, ourKing.y, side);
  if (oppKing) safety += countKingMobility(b, oppKing.x, oppKing.y, opp(side));
  // Mobility (matches Java Minimax.mobilityValue: our moves - opp moves)
  var mobility = countMoves(b, side) - countMoves(b, opp(side));

  return material * W_MATERIAL + safety * W_SAFETY + mobility * W_MOBILITY * skillMul;
}

function countKingMobility(b, kx, ky, side) {
  var count = 0;
  for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
    if (dx === 0 && dy === 0) continue;
    var tx = kx + dx, ty = ky + dy;
    if (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) {
      var t = b.g[tx][ty]; if (!t || t.side !== side) count++;
    }
  }
  return count;
}

// ---- Search (matching Java Minimax.search exactly) ----
var _dl = 0, _to = false, _nd = 0;

function ab(b, depth, side, alpha, beta, skillMul) {
  _nd++;
  if ((_nd & 4095) === 0 && Date.now() >= _dl) { _to = true; return alpha; }
  var moves = genMoves(b, side);
  // Java: returns alpha (best) when no moves — no special checkmate handling in search
  if (moves.length === 0) return alpha;
  if (depth <= 0) return evaluate(b, side, skillMul);
  // MVV-LVA move ordering for better pruning
  moves.sort(function(a, c) {
    return (c.capName ? PVAL[c.capName] : 0) - (a.capName ? PVAL[a.capName] : 0);
  });
  var best = alpha;
  for (var i = 0; i < moves.length; i++) {
    var m = moves[i];
    var u = b.make(m.fx, m.fy, m.tx, m.ty, m.epX, m.epY, m.promo);
    // Java line 148: -search(..., -beta, -best) — uses -best not -alpha
    var val = -ab(b, depth - 1, opp(side), -beta, -best, skillMul);
    b.unmake(u);
    if (_to) return best;
    if (val > best) best = val;
    // Java line 150-151: if (beta <= best) return best
    if (beta <= best) return best;
  }
  return best;
}

// ---- Iterative deepening root search (matching Java Minimax.takeTurn) ----
function searchRoot(b, side, maxDepth, timeMs, skillMul) {
  _dl = Date.now() + timeMs; _to = false; _nd = 0;
  var allMoves = genMoves(b, side);
  if (allMoves.length === 0) return null;
  // Java: Collections.shuffle(moves) then evaluate each with thread pool
  // We do sequential iterative deepening instead
  var best = null;
  for (var depth = 1; depth <= maxDepth; depth++) {
    var bestScore = -Infinity, curBest = null;
    // Re-sort with MVV-LVA
    allMoves.sort(function(a, c) {
      return (c.capName ? PVAL[c.capName] : 0) - (a.capName ? PVAL[a.capName] : 0);
    });
    for (var i = 0; i < allMoves.length; i++) {
      var m = allMoves[i];
      var u = b.make(m.fx, m.fy, m.tx, m.ty, m.epX, m.epY, m.promo);
      // Java line 110: search(..., NEGATIVE_INFINITY, beta)
      var val = -ab(b, depth - 1, opp(side), -Infinity, -bestScore, skillMul);
      b.unmake(u);
      if (_to) break;
      if (val > bestScore) { bestScore = val; curBest = m; }
    }
    if (_to) break;
    if (curBest) best = curBest;
  }
  return best;
}

// ---- Handler ----
self.onmessage = function(e) {
  var data = e.data, id = data.id;
  try {
    var board = new Bd();
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
      var piece = data.state.board[x] && data.state.board[x][y];
      if (piece) {
        var side = piece.side === 'white' ? W : B;
        var jp = mkP(piece.type.charAt(0).toUpperCase() + piece.type.slice(1), side);
        if (jp) { if (piece.moved) jp.moved = 1; board.set(x, y, jp); }
      }
    }
    board._lastMove = null;
    var hist = data.state.moveHistory;
    if (hist && hist.length > 0) {
      var last = hist[hist.length - 1];
      board._lastMove = { from: { x: last.from.x, y: last.from.y }, to: { x: last.to.x, y: last.to.y } };
    }

    var side = data.aiSide === 'white' ? W : B;
    var skillMul = data.skillMultiplier || 1.0;
    var best = searchRoot(board, side, data.depth || 4, data.timeLimit || 5000, skillMul);

    if (!best) { self.postMessage({ id: id, move: null }); return; }
    var move = { from: { x: best.fx, y: best.fy }, to: { x: best.tx, y: best.ty } };
    if (best.capName) move.captured = { name: best.capName, side: best.capSide === W ? 'white' : 'black' };
    if (best.promo) move.promotion = best.promo.toLowerCase();
    if (best.epX !== undefined && best.epX !== null) move.enPassant = true;
    if (!best.promo && (best.epX === undefined || best.epX === null)) {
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
