/**
 * javaChessWorker.js — Chess engine, iterative deepening + alpha-beta.
 * In-place make/unmake for speed, board copy only for search nodes.
 */
var W=1,B=-1;
function opp(s){return s===W?B:W;}
var PVAL={Pawn:100,Knight:320,Bishop:330,Rook:500,Queen:900,King:20000};
function mkP(n,s){
  if(n==='Pawn')return new Pawn(s);if(n==='Knight')return new Knight(s);
  if(n==='Bishop')return new Bishop(s);if(n==='Rook')return new Rook(s);
  if(n==='Queen')return new Queen(s);if(n==='King')return new King(s);return null;
}

function Pc(s,n){this.side=s;this.name=n;this.moved=0;this.x=0;this.y=0;this.b=null;}
Pc.prototype.attacks=function(){return false;};
function Pawn(s){Pc.call(this,s,'Pawn');}
Pawn.prototype=Object.create(Pc.prototype);
Pawn.prototype.attacks=function(tx,ty){var d=this.side===W?1:-1;return Math.abs(tx-this.x)===1&&ty===this.y+d;};
function Knight(s){Pc.call(this,s,'Knight');}
Knight.prototype=Object.create(Pc.prototype);
Knight.prototype.attacks=function(tx,ty){var dx=Math.abs(tx-this.x),dy=Math.abs(ty-this.y);return(dx===1&&dy===2)||(dx===2&&dy===1);};
function Bishop(s){Pc.call(this,s,'Bishop');}
Bishop.prototype=Object.create(Pc.prototype);
Bishop.prototype.attacks=function(tx,ty){return Math.abs(tx-this.x)===Math.abs(ty-this.y)&&tx!==this.x;};
function Rook(s){Pc.call(this,s,'Rook');}
Rook.prototype=Object.create(Pc.prototype);
Rook.prototype.attacks=function(tx,ty){return(tx===this.x||ty===this.y)&&!(tx===this.x&&ty===this.y);};
function Queen(s){Pc.call(this,s,'Queen');}
Queen.prototype=Object.create(Pc.prototype);
Queen.prototype.attacks=function(tx,ty){if(tx===this.x||ty===this.y)return!(tx===this.x&&ty===this.y);return Math.abs(tx-this.x)===Math.abs(ty-this.y);};
function King(s){Pc.call(this,s,'King');}
King.prototype=Object.create(Pc.prototype);
King.prototype.attacks=function(tx,ty){return Math.abs(tx-this.x)<=1&&Math.abs(ty-this.y)<=1&&!(tx===this.x&&ty===this.y);};

// ---- Board ----
function Bd(){this.g=[];for(var x=0;x<8;x++){this.g[x]=[];for(var y=0;y<8;y++)this.g[x][y]=null;}}
Bd.prototype.at=function(x,y){return(x>=0&&x<8&&y>=0&&y<8)?this.g[x][y]:null;};
Bd.prototype.set=function(x,y,p){this.g[x][y]=p;if(p){p.x=x;p.y=y;p.b=this;}};
Bd.prototype.copy=function(){
  var nb=new Bd();
  for(var x=0;x<8;x++)for(var y=0;y<8;y++){
    var p=this.g[x][y];if(p){var np=mkP(p.name,p.side);np.moved=p.moved;nb.set(x,y,np);}
  }
  return nb;
};
Bd.prototype.findKing=function(side){
  for(var y=0;y<8;y++)for(var x=0;x<8;x++){var p=this.g[x][y];if(p&&p.name==='King'&&p.side===side)return{x:x,y:y};}return null;
};
Bd.prototype.attackedBy=function(kx,ky,att){
  for(var y=0;y<8;y++)for(var x=0;x<8;x++){var p=this.g[x][y];if(p&&p.side===att&&p.attacks(kx,ky))return true;}return false;
};
Bd.prototype.inCheck=function(side){var k=this.findKing(side);return k?this.attackedBy(k.x,k.y,opp(side)):false;};

// Make/unmake: returns undo info object
Bd.prototype.make=function(fx,fy,tx,ty,epX,epY,promo){
  var u={fx:fx,fy:fy,tx:tx,ty:ty,epX:epX,epY:epY,promo:promo};
  var piece=this.g[fx][fy];
  u.pieceName=piece?piece.name:null;u.pieceSide=piece?piece.side:null;u.pieceMoved=piece?piece.moved:0;
  u.capName=null;u.capSide=null;u.capMoved=0;u.epCapName=null;u.epCapSide=null;u.epCapMoved=0;

  // capture
  if(piece){
    var cap=this.g[tx][ty];
    if(cap){u.capName=cap.name;u.capSide=cap.side;u.capMoved=cap.moved;}
    // en passant capture
    if(epX!==undefined&&epX!==null){
      var ep=this.g[epX][epY];
      if(ep){u.epCapName=ep.name;u.epCapSide=ep.side;u.epCapMoved=ep.moved;this.g[epX][epY]=null;}
    }
    // move
    this.g[tx][ty]=piece;this.g[fx][fy]=null;piece.x=tx;piece.y=ty;piece.moved++;
    // promotion
    if(promo){
      var np=mkP(promo,piece.side);np.x=tx;np.y=ty;np.b=this;np.moved=piece.moved;
      this.g[tx][ty]=np;
    }
  }
  return u;
};

Bd.prototype.unmake=function(u){
  var piece;
  if(u.promo){
    // undo promotion: remove promoted piece, restore pawn
    piece=mkP('Pawn',u.pieceSide);piece.moved=u.pieceMoved;
    piece.x=u.fx;piece.y=u.fy;piece.b=this;
    this.g[u.fx][u.fy]=piece;
    // restore captured piece at dest
    if(u.capName){var cp=mkP(u.capName,u.capSide);cp.moved=u.capMoved;cp.x=u.tx;cp.y=u.ty;cp.b=this;this.g[u.tx][u.ty]=cp;}
    else{this.g[u.tx][u.ty]=null;}
  }else{
    piece=this.g[u.tx][u.ty];
    if(piece){
      piece.x=u.fx;piece.y=u.fy;piece.moved=u.pieceMoved;
      this.g[u.fx][u.fy]=piece;
    }
    if(u.capName){var cp=mkP(u.capName,u.capSide);cp.moved=u.capMoved;cp.x=u.tx;cp.y=u.ty;cp.b=this;this.g[u.tx][u.ty]=cp;}
    else{this.g[u.tx][u.ty]=null;}
  }
  // undo en passant capture
  if(u.epCapName){
    var ep=mkP(u.epCapName,u.epCapSide);ep.moved=u.epCapMoved;ep.x=u.epX;ep.y=u.epY;ep.b=this;
    this.g[u.epX][u.epY]=ep;
  }
};

// ---- Move generation (in-place make/unmake for legality, no board copies) ----
function genMoves(b,side){
  var r=[];
  for(var y=0;y<8;y++)for(var x=0;x<8;x++){
    var p=b.g[x][y];if(!p||p.side!==side)continue;
    if(p.name==='Pawn')genPawn(b,p,x,y,side,r);else genOther(b,p,x,y,side,r);
  }
  return r;
}

function isLegal(b,fx,fy,tx,ty,side,epX,epY,promo){
  // in-place make, check, unmake
  var piece=b.g[fx][fy];if(!piece)return false;
  var cap=b.g[tx][ty];
  var epPiece=(epX!==null&&epX!==undefined)?b.g[epX][epY]:null;
  // en passant
  if(epPiece)b.g[epX][epY]=null;
  b.g[tx][ty]=piece;b.g[fx][fy]=null;piece.x=tx;piece.y=ty;piece.moved++;
  if(promo){var np=mkP(promo,piece.side);np.x=tx;np.y=ty;np.b=b;np.moved=piece.moved;b.g[tx][ty]=np;}
  var inCk=b.inCheck(side);
  // unmake
  if(promo)b.g[tx][ty]=piece;
  piece.x=fx;piece.y=fy;piece.moved--;
  b.g[fx][fy]=piece;b.g[tx][ty]=cap;
  if(epPiece)b.g[epX][epY]=epPiece;
  return !inCk;
}

function addIfLegal(b,fx,fy,tx,ty,side,epX,epY,promo,cn,cs,r){
  if(isLegal(b,fx,fy,tx,ty,side,epX,epY,promo)){
    r.push({fx:fx,fy:fy,tx:tx,ty:ty,epX:epX,epY:epY,promo:promo,capName:cn,capSide:cs});
  }
}

function genPawn(b,p,px,py,side,r){
  var dir=side===W?1:-1,upg=side===W?7:0,fy=py+dir;
  var promos=['Queen','Rook','Bishop','Knight'];
  if(fy<0||fy>=8)return;
  // forward
  if(b.at(px,fy)===null){
    if(fy===upg){for(var i=0;i<4;i++)addIfLegal(b,px,py,px,fy,side,null,null,promos[i],null,null,r);}
    else{
      addIfLegal(b,px,py,px,fy,side,null,null,null,null,null,r);
      if(p.moved===0&&b.at(px,py+2*dir)===null)
        addIfLegal(b,px,py,px,py+2*dir,side,null,null,null,null,null,r);
    }
  }
  // captures
  for(var dx=-1;dx<=1;dx+=2){
    var tx=px+dx,ty=fy;
    if(tx<0||tx>=8)continue;
    var tgt=b.at(tx,ty);
    if(tgt&&tgt.side!==side){
      if(ty===upg){for(var i=0;i<4;i++)addIfLegal(b,px,py,tx,ty,side,null,null,promos[i],tgt.name,tgt.side,r);}
      else addIfLegal(b,px,py,tx,ty,side,null,null,null,tgt.name,tgt.side,r);
    }
  }
  // en passant
  var last=b._lastMove;
  if(last&&last.from&&last.to&&Math.abs(last.to.y-last.from.y)===2&&last.to.y===py){
    for(var dx=-1;dx<=1;dx+=2){
      var epx=px+dx;
      if(epx>=0&&epx<8&&epx===last.to.x&&b.at(epx,py+dir)===null){
        var epcap=b.at(epx,py);
        if(epcap&&epcap.side!==side)
          addIfLegal(b,px,py,epx,py+dir,side,epx,py,null,epcap?epcap.name:null,epcap?epcap.side:null,r);
      }
    }
  }
}

function genOther(b,p,px,py,side,r){
  var dirs,slide=false;
  if(p.name==='Knight')dirs=[[1,2],[2,1],[-2,1],[-2,-1],[2,-1],[1,-2],[-1,-2],[-1,2]];
  else if(p.name==='King')dirs=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  else{slide=true;dirs=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1],[-1,1],[1,-1]];}
  for(var d=0;d<dirs.length;d++){
    var dx=dirs[d][0],dy=dirs[d][1],tx=px+dx,ty=py+dy;
    if(slide){
      while(tx>=0&&tx<8&&ty>=0&&ty<8){
        var t=b.at(tx,ty);
        if(t){
          if(t.side!==side)addIfLegal(b,px,py,tx,ty,side,null,null,null,t.name,t.side,r);
          break;
        }
        addIfLegal(b,px,py,tx,ty,side,null,null,null,null,null,r);
        tx+=dx;ty+=dy;
      }
    }else{
      if(tx>=0&&tx<8&&ty>=0&&ty<8){
        var t=b.at(tx,ty);
        if(!t||t.side!==side)addIfLegal(b,px,py,tx,ty,side,null,null,null,t?t.name:null,t?t.side:null,r);
      }
    }
  }
}

// ---- PST ----
var PST={
  Pawn:[[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],[5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],[5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]],
  Knight:[[-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,0,0,0,-20,-40],[-30,0,10,15,15,10,0,-30],[-30,5,15,20,20,15,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,10,15,15,10,5,-30],[-40,-20,0,5,5,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]],
  Bishop:[[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,10,10,10,10,0,-10],[-10,5,5,10,10,5,5,-10],[-10,0,10,10,10,10,0,-10],[-10,10,10,10,10,10,10,-10],[-10,5,0,0,0,0,5,-10],[-20,-10,-10,-10,-10,-10,-10,-20]],
  Rook:[[0,0,0,0,0,0,0,0],[5,10,10,10,10,10,10,5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[0,0,0,5,5,0,0,0]],
  Queen:[[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,5,5,5,0,-5],[0,0,5,5,5,5,0,-5],[-10,5,5,5,5,5,0,-10],[-10,0,5,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]],
  King:[[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-10,-20,-20,-20,-20,-20,-20,-10],[20,20,0,0,0,0,20,20],[20,30,10,0,0,10,30,20]]
};

function evaluate(b,side){
  var score=0;
  for(var y=0;y<8;y++)for(var x=0;x<8;x++){
    var p=b.g[x][y];if(!p)continue;
    var val=PVAL[p.name]||0;
    var t=PST[p.name];
    var pst=t?t[p.side===W?7-y:y][x]:0;
    score+=(p.side===side?1:-1)*(val+pst);
  }
  return score;
}

// ---- Search (in-place make/unmake) ----
var _dl=0,_to=false,_nd=0;

function ab(b,depth,side,alpha,beta){
  _nd++;if((_nd&4095)===0&&Date.now()>=_dl){_to=true;return 0;}
  var moves=genMoves(b,side);
  if(moves.length===0)return b.inCheck(side)?-99999+(20-depth):0;
  if(depth<=0)return evaluate(b,side);
  moves.sort(function(a,c){return((c.capName?PVAL[c.capName]:0))-((a.capName?PVAL[a.capName]:0));});
  for(var i=0;i<moves.length;i++){
    var m=moves[i];
    var u=b.make(m.fx,m.fy,m.tx,m.ty,m.epX,m.epY,m.promo);
    var val=-ab(b,depth-1,opp(side),-beta,-alpha);
    b.unmake(u);
    if(_to)return 0;
    if(val>=beta)return beta;
    if(val>alpha)alpha=val;
  }
  return alpha;
}

function searchRoot(b,side,maxDepth,timeMs){
  _dl=Date.now()+timeMs;_to=false;_nd=0;
  var allMoves=genMoves(b,side);
  if(allMoves.length===0)return null;
  var best=null;
  for(var depth=1;depth<=maxDepth;depth++){
    var bestScore=-999999,curBest=null;
    allMoves.sort(function(a,c){return((c.capName?PVAL[c.capName]:0))-((a.capName?PVAL[a.capName]:0));});
    for(var i=0;i<allMoves.length;i++){
      var m=allMoves[i];
      var u=b.make(m.fx,m.fy,m.tx,m.ty,m.epX,m.epY,m.promo);
      var val=-ab(b,depth-1,opp(side),Infinity,-bestScore);
      b.unmake(u);
      if(_to)break;
      if(val>bestScore){bestScore=val;curBest=m;}
    }
    if(_to)break;
    if(curBest)best=curBest;
  }
  return best;
}

// ---- Handler ----
self.onmessage=function(e){
  var data=e.data,id=data.id;
  try{
    var board=new Bd();
    for(var y=0;y<8;y++)for(var x=0;x<8;x++){
      var piece=data.state.board[x]&&data.state.board[x][y];
      if(piece){
        var side=piece.side==='white'?W:B;
        var jp=mkP(piece.type.charAt(0).toUpperCase()+piece.type.slice(1),side);
        if(jp){if(piece.moved)jp.moved=1;board.set(x,y,jp);}
      }
    }
    board._lastMove=null;
    var hist=data.state.moveHistory;
    if(hist&&hist.length>0){
      var last=hist[hist.length-1];
      board._lastMove={from:{x:last.from.x,y:last.from.y},to:{x:last.to.x,y:last.to.y}};
    }

    var side=data.aiSide==='white'?W:B;
    var best=searchRoot(board,side,data.depth||4,data.timeLimit||5000);

    if(!best){self.postMessage({id:id,move:null});return;}
    var move={from:{x:best.fx,y:best.fy},to:{x:best.tx,y:best.ty}};
    if(best.capName)move.captured={name:best.capName,side:best.capSide===W?'white':'black'};
    if(best.promo)move.promotion=best.promo.toLowerCase();
    if(best.epX!==undefined&&best.epX!==null)move.enPassant=true;
    if(!best.promo&&(best.epX===undefined||best.epX===null)){
      var p=data.state.board[best.fx]&&data.state.board[best.fx][best.fy];
      if(p&&p.type==='king'&&Math.abs(best.tx-best.fx)===2)
        move.castling=best.tx>best.fx?'kingside':'queenside';
    }
    self.postMessage({id:id,move:move});
  }catch(err){
    console.error('Chess engine error:',err.message,err.stack);
    self.postMessage({id:id,move:null,error:err.message});
  }
};
