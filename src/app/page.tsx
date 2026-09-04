import ChessScene from '@/components/ChessScene';

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100 via-amber-50 to-orange-100">
      <header className="text-center py-6">
        <h1 className="text-4xl font-bold text-amber-800 mb-2">
          October Chess 3D
        </h1>
        <p className="text-amber-600">
          Ajedrez con IA en 3D - Minimax con poda alfa-beta
        </p>
      </header>
      
      <ChessScene />
      
      <footer className="text-center py-4 text-amber-600 text-sm">
        <p>Inspirado en OctoberChess - Three.js + React</p>
      </footer>
    </div>
  );
}
