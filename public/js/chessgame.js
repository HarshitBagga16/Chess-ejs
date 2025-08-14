// import { Chess } from "chess.js";

const socket = io();
const chess = new Chess();
const boardElement = document.querySelector(".chessboard");
const turnIndicator = document.getElementById("turnIndicator");
const moveList = document.getElementById("moveList");

let draggedPiece = null;
let sourceSquare = null;
let playerRole = null;
let selectedSquare = null;
let legalMoves = [];
let moveHistory = [];
let gameMoves = [];

const updateTurnIndicator = () => {
    const currentTurn = chess.turn();
    const turnText = currentTurn === 'w' ? "White's Turn" : "Black's Turn";
    turnIndicator.textContent = turnText;
    turnIndicator.style.color = currentTurn === 'w' ? '#ffffff' : '#000000';
    turnIndicator.style.textShadow = currentTurn === 'w' ? '1px 1px 2px rgba(0,0,0,0.8)' : '1px 1px 2px rgba(255,255,255,0.8)';
};

const updateMoveHistory = () => {
    moveList.innerHTML = "";
    const history = chess.history({ verbose: true });
    
    for (let i = 0; i < history.length; i += 2) {
        const moveNumber = Math.floor(i / 2) + 1;
        const whiteMove = history[i];
        const blackMove = history[i + 1];
        
        // Move number
        const moveNumberDiv = document.createElement("div");
        moveNumberDiv.className = "move-number";
        moveNumberDiv.textContent = `${moveNumber}.`;
        moveList.appendChild(moveNumberDiv);
        
        // White move
        const whiteMoveDiv = document.createElement("div");
        whiteMoveDiv.className = "move-item";
        whiteMoveDiv.textContent = formatMove(whiteMove);
        moveList.appendChild(whiteMoveDiv);
        
        // Black move (if exists)
        if (blackMove) {
            const blackMoveDiv = document.createElement("div");
            blackMoveDiv.className = "move-item";
            blackMoveDiv.textContent = formatMove(blackMove);
            moveList.appendChild(blackMoveDiv);
        }
    }
    
    // Scroll to bottom
    moveList.scrollTop = moveList.scrollHeight;
};

const formatMove = (move) => {
    let notation = move.san;
    
    // Add special symbols for check and checkmate
    if (move.san.includes('#')) {
        notation = move.san.replace('#', '');
    } else if (move.san.includes('+')) {
        notation = move.san.replace('+', '');
    }
    
    return notation;
};

const renderBoard = () => {
  const board = chess.board();
  boardElement.innerHTML = "";
  board.forEach((row, rowindex) => {
    row.forEach((column, columnIndex) => {
      const squareElement = document.createElement("div");
      squareElement.classList.add(
        "square",
        (rowindex + columnIndex) % 2 === 0 ? "light" : "dark"
      );
      squareElement.dataset.row = rowindex;
      squareElement.dataset.col = columnIndex;

      // Add highlighting for selected square
      if (selectedSquare && selectedSquare.row === rowindex && selectedSquare.col === columnIndex) {
        squareElement.classList.add("selected");
      }

      // Add highlighting for legal moves
      const isLegalMove = legalMoves.some(move => {
        const targetRow = 8 - parseInt(move.to[1]);
        const targetCol = move.to.charCodeAt(0) - 97;
        return targetRow === rowindex && targetCol === columnIndex;
      });
      
      if (isLegalMove) {
        squareElement.classList.add("legal-move");
      }

      if (column) {
        const pieceElement = document.createElement("div");
        pieceElement.classList.add(
          "piece",
          column.color === "w" ? "white" : "black"
        );
        pieceElement.innerText = getPieceUnicode(column);
        pieceElement.draggable = playerRole === column.color;
        
        // Add click handler for piece selection
        pieceElement.addEventListener("click", (e) => {
          if (playerRole === column.color && chess.turn() === column.color) {
            handlePieceClick(rowindex, columnIndex, column);
          }
        });

        pieceElement.addEventListener("dragstart", (e) => {
          if (pieceElement.draggable && chess.turn() === column.color) {
            draggedPiece = pieceElement;
            sourceSquare = {
              row: rowindex,
              col: columnIndex,
            };
            e.dataTransfer.setData("text/plain" , "");
          }
        });

        pieceElement.addEventListener("dragend" , (e) => {
            draggedPiece = null;
            sourceSquare = null;
        });
        squareElement.appendChild(pieceElement)
      }

      // Add click handler for square selection
      squareElement.addEventListener("click", (e) => {
        if (selectedSquare && playerRole === chess.turn()) {
          const targetSource = {
            row: rowindex,
            col: columnIndex,
          };
          handleMove(selectedSquare, targetSource);
        }
      });

      squareElement.addEventListener("dragover" , (e) => {
        e.preventDefault();
      })

      squareElement.addEventListener("drop" , (e) => {
        e.preventDefault();
        if(draggedPiece && sourceSquare)
        {
            const targetSource = {
                row : Number(squareElement.dataset.row),
                col : Number(squareElement.dataset.col),
            };

            handleMove(sourceSquare , targetSource);
        }
      })
      boardElement.appendChild(squareElement)
    });
  });

  if(playerRole === 'b')
  {
    boardElement.classList.add('flipped')
  }
  else
  {
     boardElement.classList.remove('flipped')
  }

  // Update turn indicator and move history
  updateTurnIndicator();
  updateMoveHistory();
};

const handlePieceClick = (row, col, piece) => {
  // Clear previous selection
  selectedSquare = null;
  legalMoves = [];
  
  // Select new piece
  selectedSquare = { row, col };
  
  // Get legal moves for this piece
  const from = `${String.fromCharCode(97 + col)}${8 - row}`;
  legalMoves = chess.moves({ square: from, verbose: true });
  
  renderBoard();
};

const handleMove = (source , target) => {
    const move = {
        from : `${String.fromCharCode(97 + source.col)}${8 - source.row}`,
        to : `${String.fromCharCode(97 + target.col)}${8 - target.row}`,
        promotion : 'q',
    };
    
    // Check if move is legal
    const legalMoves = chess.moves({ square: move.from, verbose: true });
    const isLegal = legalMoves.some(legalMove => legalMove.to === move.to);
    
    if (isLegal) {
        // Store move in history before making it
        const fenBeforeMove = chess.fen();
        moveHistory.push(fenBeforeMove);
        
        socket.emit("move" , move);
        
        // Clear selection after move
        selectedSquare = null;
        legalMoves = [];
    }
};

const undoMove = () => {
    if (moveHistory.length > 0) {
        const previousFen = moveHistory.pop();
        socket.emit("undo", { fen: previousFen });
    }
};

const resetGame = () => {
    if (confirm("Are you sure you want to reset the game?")) {
        socket.emit("resetGame");
        moveHistory = [];
        selectedSquare = null;
        legalMoves = [];
    }
};

const showGameEnd = (result) => {
    let message = "";
    if (result.type === "checkmate") {
        message = `Checkmate! ${result.winner} wins!`;
    } else if (result.type === "draw") {
        message = "Game ended in a draw!";
    }
    
    if (message) {
        setTimeout(() => {
            alert(message);
        }, 100);
    }
};

const getPieceUnicode = (piece) => {
    const unicodePieces = {
    p: "♙", // Black Pawn 
    r: "♜",  // Black Rook
    n: "♞",  // Black Knight
    b: "♝",  // Black Bishop
    q: "♛",  // Black Queen
    k: "♚",  // Black King
    P: "♙",  // White Pawn 
    R: "♖",  // White Rook
    N: "♘",  // White Knight
    B: "♗",  // White Bishop
    Q: "♕",  // White Queen
    K: "♔"   // White King
};

return unicodePieces[piece.type] || "";

};

// Add keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        undoMove();
    }
});

// Make undoMove globally accessible for the button
window.undoMove = undoMove;

socket.on("playerRole" , (role) => {
    playerRole = role;
    renderBoard();
});

socket.on("spectatorRole" , () => {
    playerRole = null;
    renderBoard();
});

socket.on("boardState" , (fen) => {
    chess.load(fen);
    selectedSquare = null;
    legalMoves = [];
    renderBoard();
});

socket.on("move" , (move) => {
    chess.load(move);
    selectedSquare = null;
    legalMoves = [];
    renderBoard();
});

socket.on("undo", (data) => {
    chess.load(data.fen);
    selectedSquare = null;
    legalMoves = [];
    renderBoard();
});

socket.on("invalidMove", (move) => {
    console.log("Invalid move:", move);
    // You could show a toast notification here
});

socket.on("gameEnd", (result) => {
    showGameEnd(result);
});

socket.on("check", (color) => {
    console.log(`${color === 'w' ? 'White' : 'Black'} is in check!`);
    // You could show a visual indicator here
});

// renderBoard();
