import "./styles.css";
import { useState, useEffect, useRef } from 'react';
import { Wifi, WifiOff, Clock } from 'lucide-react';

function App() {
  const [board, setBoard] = useState(Array(25).fill(0));
  const [player, setPlayer] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('CONNECTING');
  const [gameOver, setGameOver] = useState(false);
  const [winner, setWinner] = useState(null);
  const [winningLine, setWinningLine] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');
  const wsRef = useRef(null);

  useEffect(() => {
    // Connect to WebSocket server
    const ws = new WebSocket('ws://localhost:5001');
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('Connected to server');
      setConnectionStatus('CONNECTED');
      setStatusMessage('Connected to server');
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log('Received:', data);

      switch (data.type) {
        case 'PLAYER_ASSIGNED':
          setPlayer(data.player);
          setBoard(data.board);
          setStatusMessage(`You are ${data.player} player`);
          // If board is empty, we're waiting for second player
          if (!data.board.some(v => v > 0)) {
            setConnectionStatus('WAITING');
          }
          break;

        case 'GAME_START':
          setConnectionStatus('CONNECTED');
          setStatusMessage(data.message);
          setTimeout(() => setStatusMessage(''), 3000);
          break;

        case 'UPDATE':
          // Server sent us the new value for a square
          setBoard(prev => {
            const newBoard = [...prev];
            newBoard[data.square] = data.value;
            return newBoard;
          });
          break;

        case 'GAME_OVER':
          setGameOver(true);
          setWinner(data.winner);
          setWinningLine(data.winningLine || []);
          setStatusMessage(`${data.winner} player wins!`);
          break;

        case 'PLAYER_DISCONNECTED':
          setConnectionStatus('DISCONNECTED');
          setStatusMessage(data.message);
          setGameOver(true);
          break;

        case 'ERROR':
          alert(data.message);
          setConnectionStatus('DISCONNECTED');
          break;

        default:
          console.log('Unknown message type:', data.type);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      setConnectionStatus('DISCONNECTED');
      setStatusMessage('Connection error');
    };

    ws.onclose = () => {
      console.log('Disconnected from server');
      setConnectionStatus('DISCONNECTED');
      setStatusMessage('Disconnected from server');
    };

    // Cleanup on unmount
    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, []);

  const handleSquareClick = (index) => {
    if (gameOver || connectionStatus !== 'CONNECTED' || !player) {
      return;
    }

    // Send INCREMENT operation to server (Operational Transform!)
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'INCREMENT',
        square: index
      }));
      console.log(`Sent INCREMENT for square ${index}`);
    }
  };

  const resetGame = () => {
    // Note: In production, you'd need to tell the server to reset
    // For now, just refresh the page to reconnect
    window.location.reload();
  };

  const getSquareColor = (value) => {
    if (value === 0) return 'bg-gray-100';
    if (value % 2 === 1) return 'bg-blue-100 border-blue-400';
    return 'bg-green-100 border-green-400';
  };

  const getStatusIcon = () => {
    if (connectionStatus === 'CONNECTED') return <Wifi className="w-5 h-5 text-green-500" />;
    if (connectionStatus === 'WAITING') return <Clock className="w-5 h-5 text-yellow-500" />;
    return <WifiOff className="w-5 h-5 text-red-500" />;
  };

  const getStatusColor = () => {
    if (connectionStatus === 'CONNECTED') return 'text-green-600';
    if (connectionStatus === 'WAITING') return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <div className="container">
      <div className="max-w-2xl w-full">
        {/* Header */}
        <div className="bg-white rounded-t-2xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">Odd vs Even</h1>
              <p className="text-gray-600 text-sm mt-1">Distributed Systems Challenge</p>
            </div>
            <div className="flex items-center gap-2">
              {getStatusIcon()}
              <span className={`text-sm font-medium ${getStatusColor()}`}>
                {connectionStatus === 'CONNECTING' && 'Connecting...'}
                {connectionStatus === 'WAITING' && 'Waiting for opponent...'}
                {connectionStatus === 'CONNECTED' && 'Connected'}
                {connectionStatus === 'DISCONNECTED' && 'Disconnected'}
              </span>
            </div>
          </div>

          {/* Status Message */}
          {statusMessage && (
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800">{statusMessage}</p>
            </div>
          )}

          {/* Player Assignment */}
          {player && (
            <div className={`p-4 rounded-lg ${player === 'ODD' ? 'bg-blue-50 border-2 border-blue-400' : 'bg-green-50 border-2 border-green-400'}`}>
              <p className="text-lg font-bold text-gray-800">
                You are the <span className={player === 'ODD' ? 'text-blue-600' : 'text-green-600'}>{player} Player</span>
              </p>
              <p className="text-sm text-gray-600 mt-1">
                {player === 'ODD' ? 'Win by making any line all odd numbers' : 'Win by making any line all even numbers'}
              </p>
            </div>
          )}
        </div>

        {/* Game Board */}
        <div className="bg-white p-6 shadow-xl">
          <div className="grid grid-cols-5 gap-2 max-w-md mx-auto">
            {board.map((value, index) => (
              <button
                key={index}
                onClick={() => handleSquareClick(index)}
                disabled={gameOver || connectionStatus !== 'CONNECTED' || !player}
                className={`
                  aspect-square flex items-center justify-center
                  text-2xl font-bold rounded-lg border-2
                  transition-all duration-200
                  ${getSquareColor(value)}
                  ${winningLine.includes(index) ? 'ring-4 ring-yellow-400 ring-opacity-50' : ''}
                  ${gameOver || connectionStatus !== 'CONNECTED' || !player
                    ? 'cursor-not-allowed opacity-50'
                    : 'hover:scale-105 hover:shadow-lg cursor-pointer active:scale-95'}
                `}
              >
                {value}
              </button>
            ))}
          </div>

          {/* Game Instructions */}
          {!gameOver && connectionStatus === 'CONNECTED' && (
            <div className="mt-6 text-center text-gray-600 text-sm">
              <p>Click any square to increment its value</p>
              <p className="mt-1">First to get 5 in a row (horizontal, vertical, or diagonal) wins!</p>
            </div>
          )}

          {/* Waiting Message */}
          {connectionStatus === 'WAITING' && (
            <div className="mt-6 text-center">
              <div className="inline-block animate-pulse">
                <Clock className="w-12 h-12 text-yellow-500 mx-auto mb-2" />
                <p className="text-lg font-semibold text-gray-700">Waiting for opponent...</p>
                <p className="text-sm text-gray-500 mt-1">Share this URL with a friend to play!</p>
              </div>
            </div>
          )}
        </div>

        {/* Game Over Modal */}
        {gameOver && (
          <div className="bg-white rounded-b-2xl p-6 shadow-xl">
            <div className="text-center">
              <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full mb-4 ${
                winner === 'ODD' ? 'bg-blue-100' : 'bg-green-100'
              }`}>
                <span className="text-3xl">🎉</span>
              </div>
              <h2 className="text-3xl font-bold text-gray-800 mb-2">Game Over!</h2>
              <p className="text-xl text-gray-700 mb-6">
                <span className={winner === 'ODD' ? 'text-blue-600' : 'text-green-600'}>
                  {winner} Player
                </span> wins!
              </p>
              {winner === player && (
                <p className="text-lg text-green-600 font-semibold mb-4">🎊 You won! 🎊</p>
              )}
              {winner !== player && player && (
                <p className="text-lg text-gray-600 mb-4">Better luck next time!</p>
              )}
              <button
                onClick={resetGame}
                className="px-6 py-3 bg-slate-800 text-white rounded-lg font-semibold hover:bg-slate-700 transition-colors"
              >
                New Game (Refresh)
              </button>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="mt-4 bg-white rounded-b-2xl p-4 shadow-xl flex justify-center gap-8 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-blue-100 border-2 border-blue-400 rounded"></div>
            <span className="text-gray-700">Odd Numbers</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-green-100 border-2 border-green-400 rounded"></div>
            <span className="text-gray-700">Even Numbers</span>
          </div>
        </div>

      
      </div>
    </div>
  );
}

export default App;