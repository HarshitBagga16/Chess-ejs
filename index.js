import express from "express"
import http from "http"
import {Server} from "socket.io"
import { Chess } from "chess.js"
import path from "path";
import { fileURLToPath } from "url";
import { title } from "process";
import dotenv from "dotenv"

dotenv.config({});

const __filename = fileURLToPath(import.meta.url); // file ka pura path
const __dirname = path.dirname(__filename); // sirf folder ka path

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 8080;

const io = new Server(server);

const chess = new Chess();

let players = {};
let currentPlayer = "w";
let moveHistory = [];

app.set('view engine' , "ejs");
app.use(express.static(path.join(__dirname , "public")));

app.get("/" , (req,res) => {
    res.render("index" , {title : "Chess Game"})
});

io.on("connection" , (socket) => {  //jab hi koi connect hoga to show krega
    //(jab bhi koi user connect hota h to browser automatically ek "connection naam ka function bnata h")
    console.log(`User connected id : ${socket.id}`);

    if(!players.white)
    {
        players.white = socket.id;
        socket.emit("playerRole","w");
    }
    else if(!players.black)
    {
        players.black = socket.id;
        socket.emit("playerRole" , "b");
    }
    else
    {
        socket.emit("spectatorRole")
    }

    // Send current board state to new players
    socket.emit("boardState", chess.fen());

    socket.on("move" , (move) => {
        try {
            
            if(chess.turn() === 'w' && socket.id !== players.white) return ;
            if(chess.turn() === 'b' && socket.id !== players.black) return ;

            // Validate move before making it
            const legalMoves = chess.moves({ square: move.from, verbose: true });
            const isLegal = legalMoves.some(legalMove => legalMove.to === move.to);
            
            if (!isLegal) {
                socket.emit("invalidMove", "Illegal move");
                return;
            }

            // Store the current state before making the move
            const fenBeforeMove = chess.fen();
            moveHistory.push(fenBeforeMove);

            const result = chess.move(move);
            if(result)
            {
                currentPlayer = chess.turn();
                io.emit("move" , move);
                io.emit("boardState" , chess.fen());
                
                // Check for game end conditions
                if (chess.isCheckmate()) {
                    io.emit("gameEnd", { type: "checkmate", winner: chess.turn() === 'w' ? 'black' : 'white' });
                } else if (chess.isDraw()) {
                    io.emit("gameEnd", { type: "draw" });
                } else if (chess.isCheck()) {
                    io.emit("check", chess.turn());
                }
            }
            else
            {
                console.log("error while making a move\n" , move);
                socket.emit("invalidMove" , move);   
            }

        } catch (error) {
            console.log(error);
            socket.emit("invalidMove" , move);
        }
    })

    socket.on("undo", (data) => {
        // Only allow undo if there are moves to undo
        if (moveHistory.length > 0) {
            const previousFen = moveHistory.pop();
            chess.load(previousFen);
            currentPlayer = chess.turn();
            io.emit("undo", { fen: previousFen });
            io.emit("boardState", previousFen);
        }
    });

    socket.on("resetGame", () => {
        // Reset the game to initial state
        chess.reset();
        moveHistory = [];
        currentPlayer = "w";
        io.emit("gameReset");
        io.emit("boardState", chess.fen());
    });

    socket.on("getLegalMoves", (square) => {
        if (chess.turn() === 'w' && socket.id !== players.white) return;
        if (chess.turn() === 'b' && socket.id !== players.black) return;
        
        const legalMoves = chess.moves({ square: square, verbose: true });
        socket.emit("legalMoves", { square: square, moves: legalMoves });
    });

    //io.emit maltb sabko
    //socket.emit sirf ek ko
    //io maltb connect karo
    //emit matlb data bhejo

    // socket.on("Hello" , () => {  //Hello function from frontend
    //     console.log("Hello frontend ki taraf se");
    //     //option 1 sabko bhejna data
    //     io.emit("Hello papii");
    // })

    //(jab bhi koi user disconnect hota h to browser automatically ek "disconnect naam ka function bnata h")
    socket.on("disconnect" , () => {   
        console.log(`User disconnected id : ${socket.id}`);
        if(socket.id === players.white)
        {
            delete players.white;
            console.log("Black wins")
        }
        else if(socket.id === players.black)
        {
            delete players.black;
            console.log("White wins");
        }
    })
})



server.listen(PORT , () => {
    console.log(`Server is running on ${PORT}`);
});