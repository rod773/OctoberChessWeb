'use client';

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { motion } from 'framer-motion';
import { RotateCcw, Swords, Trophy, AlertTriangle } from 'lucide-react';
import useChessScene from './useChessScene';

export default function ChessScene() {
  const {
    canvasRef,
    gameStatus,
    isThinking,
    moveHistory,
    gameState,
    handleNewGame,
    handleUndo,
  } = useChessScene();

  return (
    <div className="flex flex-col lg:flex-row gap-6 p-4 max-w-7xl mx-auto">
      {/* 3D Board */}
      <div className="flex-1">
        <Card className="overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-amber-600 to-orange-600 text-white">
            <CardTitle className="flex items-center gap-2">
              <Swords className="w-5 h-5" />
              Tablero de Ajedrez 3D - Babylon.js
            </CardTitle>
            <CardDescription className="text-amber-100">
              Haz click en una pieza para mover
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="aspect-square w-full bg-gradient-to-b from-sky-100 to-sky-200">
              <canvas ref={canvasRef} className="w-full h-full" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Game Info Panel */}
      <div className="w-full lg:w-80 space-y-4">
        {/* Status */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              {gameStatus.includes('mate') || gameStatus.includes('Empate') ? (
                gameStatus.includes('mate') ? (
                  <>
                    <Trophy className="w-5 h-5 text-yellow-500" />
                    <span>{gameStatus}</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-5 h-5 text-gray-500" />
                    <span>{gameStatus}</span>
                  </>
                )
              ) : (
                <>
                  <div className={`w-3 h-3 rounded-full ${gameState.turn === 'white' ? 'bg-white border-2 border-gray-300' : 'bg-gray-900'}`} />
                  <span>{gameStatus}</span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isThinking && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center gap-2 text-amber-600"
              >
                <div className="animate-spin w-4 h-4 border-2 border-amber-600 border-t-transparent rounded-full" />
                <span className="text-sm">La IA está calculando...</span>
              </motion.div>
            )}
          </CardContent>
        </Card>

        {/* Controls */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Controles</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              onClick={handleNewGame}
              className="w-full bg-amber-600 hover:bg-amber-700"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Nueva Partida
            </Button>
            <Button
              onClick={handleUndo}
              variant="outline"
              className="w-full"
              disabled={gameState.moveHistory.length < 2 || isThinking}
            >
              Deshacer Movimiento
            </Button>
          </CardContent>
        </Card>

        {/* Move History */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Historial</CardTitle>
            <CardDescription>{moveHistory.length} movimientos</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-h-48 overflow-y-auto font-mono text-sm space-y-1">
              {moveHistory.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">
                  No hay movimientos aún
                </p>
              ) : (
                moveHistory.map((move, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="flex items-center gap-2"
                  >
                    <Badge variant={i % 2 === 0 ? 'default' : 'secondary'} className="w-8 justify-center">
                      {Math.floor(i / 2) + 1}
                    </Badge>
                    <span className={i % 2 === 0 ? 'text-amber-700' : 'text-gray-600'}>
                      {move}
                    </span>
                  </motion.div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Instructions */}
        <Card className="bg-amber-50 border-amber-200">
          <CardContent className="pt-6">
            <ul className="text-sm text-amber-800 space-y-2">
              <li>• Click en una pieza blanca para seleccionarla</li>
              <li>• Los cuadros verdes indican movimientos válidos</li>
              <li>• Arrastra para rotar el tablero</li>
              <li>• Scroll para zoom</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
