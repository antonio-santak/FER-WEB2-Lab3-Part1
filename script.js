/*
    (c) 2026 - Antonio Šantak
*/

// elementi kanvasa i konteksta
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d", { alpha: false });


// === konfiguracija ===

// stringovi (za potencijalni prijevod)
const strings = {
    title: "BREAKOUT",
    press_space_to_begin: "Press SPACE to begin",
    game_over: "GAME OVER",
    you_win: "YOU WIN"
};

// simboličke konstante
const bricks_row_count = 5;
const bricks_column_count = 10;
const initial_speed = 5;

// glavna strukturalna konfiguracija (položaj, pomaci, boje cigli, palice i slično)
const composition_config = {
    bricks: {
        dimensions: {
            width: 60,
            height: 30
        },
        distance: {
            vertical: 15,
            horizontal: 30
        },
        colors: [
            "rgb(255,255,153)", "rgb(0,255,0)", "rgb(255,153,204)", "rgb(255,0,0)", "rgb(153,51,0)"
        ]
    },
    ball: {
        size: 30,
        color: "white"
    },
    paddle: {
        width: 90,
        height: 15,
        color: "rgb(153,153,153)"
    },
    screen: {
        padding: 20,
        right_txt_offset: 100
    },
    free_vertical_space: 400,
    score_text_height: 30,
    score_text_bottom_margin: 10
};

// konfiguracija igre (prikaz 3d efekta, promjena brzine, najveća brzina, broj tickova u sekundi)
const game_config = {
    enable_3d_effect: true,
    speed: {
        increment: 0.25,
        max: 15
    },
    skip_initial_screen: false,
    tps: 60,
    sfx_enabled: true
};

// stanja igre
let game_state = 0;
// GAME STATES:
// 0 - press start to begin
// 1 - active gameplay
// 2 - game end (game over / you win)

// trenutna igra
const game = {
    current_score: 0,
    high_score: 0,
    won: false
}

// interval tickova za izračun fizike (u slučaju kraja igre, briše se)
let tickInterval;

// objekt koji čuva pritisnute tipke
const key = {
    left: false, right: false, space: false
}


// === klase i objekti ===

// klasa cigle s bitnim obilježjima
class Brick{
    constructor(x, y, color, score=1){
        this.x = x;
        this.y = y;
        this.width = composition_config.bricks.dimensions.width;
        this.height = composition_config.bricks.dimensions.height;
        this.color = color;
        this.score = score;
    }
}

// klasa palice s bitnim obilježjima i funkcijom pomaka
class Paddle{
    constructor(x, y){
        this.x = x;
        this.y = y;
        this.width = composition_config.paddle.width;
        this.height = composition_config.paddle.height;
    }

    move(dx){
        this.x += dx;

        if(this.x < 0) this.x = 0;
        if(this.x + this.width > canvas.width) this.x = canvas.width - this.width;
    }
}

// klasa palice s bitnim obilježjima i funkcijom pomaka, provjere kolizije, provjera udara u kut i odbijanja o drugi objekt
class Ball{
    top_vertical_screen_offset = composition_config.score_text_height + composition_config.score_text_bottom_margin + composition_config.screen.padding;

    constructor(x, y){
        this.x = x;
        this.y = y;
        this.speed = initial_speed;
        this.size = composition_config.ball.size;
        this.direction = 0;
    }

    move(){
        let prev_x = this.x, prev_y = this.y;
        this.x += this.speed*Math.cos(this.direction);
        this.y += -this.speed*Math.sin(this.direction);
        this.collision_check(prev_x, prev_y);
    }

    // provjera sudara i izračun novog odbijenog smjera
    collision_check(prev_x, prev_y){
        // komponente vektora smjera
        let vx = Math.cos(this.direction);
        let vy = -Math.sin(this.direction);

        if(this.x < 0){
            this.x = -this.x;
            vx = Math.abs(vx);
            // zvučni efekt udarca o zid
            if(game_config.sfx_enabled) sfx_box_hit.play();
        }

        if(this.x+this.size > canvas.width-1){
            this.x = 2*(canvas.width-1 - this.size) - this.x;
            vx = -Math.abs(vx);
            // zvučni efekt udarca o zid
            if(game_config.sfx_enabled) sfx_box_hit.play();
        }

        if(this.y < this.top_vertical_screen_offset){
            this.y = 2*this.top_vertical_screen_offset - this.y;
            vy = Math.abs(vy);
            // zvučni efekt udarca o zid
            if(game_config.sfx_enabled) sfx_box_hit.play();
        }

        // glavni slučaj završetka igre: gubitak - loptica je ispala
        if(this.y+this.size > canvas.height-1){
            //this.y = 2*(canvas.height-1 - this.size) - this.y;
            //vy = -Math.abs(vy);
            // zvučni efekt udarca o zid
            //if(sfx_enabled) sfx_box_hit.play();
            game_state = 2;
            game.won = false;
        }

        if(paddle != undefined){
            // provjera koja strana je detektirana za koliziju palice
            const side = this.hit_side(paddle, prev_x, prev_y);
            if(side != null){
                // provedba odbijanja o palicu
                [vx, vy] = this.bounce(paddle, side, vx, vy);

                // zvučni efekt udarca o palicu
                if(game_config.sfx_enabled) sfx_box_hit.play();
            }
        }

        const hits = {};
        let corner_hit = false;
        let hit_count = 0;

        // iteracija po svim ciglama
        for(let brick of [...bricks]){
            // provjera koja strana je detektirana za koliziju s ciglom
            const side = this.hit_side(brick, prev_x, prev_y);

            // ako je detektirana kolizija s ciglom, ažuriraju se bodovi, provede se odbijanje i briše se cigla
            if(side != null){
                // provjera ako je loptica udarila u kut cigle
                if(this.is_corner_hit(brick, side)) corner_hit = true;
                hit_count++;
                if(!hits[side]) hits[side] = brick;
                bricks.splice(bricks.indexOf(brick), 1);

                // zvučni efekt uništavanja cigle
                if(game_config.sfx_enabled) sfx_brick_destroy.play();

                // uvećavanje bodova i spremanja najvećeg rezultata u lokalnu pohranu
                game.current_score++;
                if(game.current_score > game.high_score){
                    game.high_score = game.current_score;
                    localStorage.setItem("highscore", game.high_score); 
                }

                // zvučni efekt za svakih 10 bodova
                if(game.current_score % 10 === 0 && game_config.sfx_enabled){
                    sfx_score_milestone.play();
                }
            }
        }

        // glavni slučaj završetka igre: pobjeda - sve cigle su srušene
        if(bricks.length === 0){
            game_state = 2;
            game.won = true;
        }

        for(let side in hits){
            // dobivanje novih komponenti vektora smjera nakon odbijanja sa svih detektiranih strana
            [vx, vy] = this.bounce(hits[side], side, vx, vy);
        }

        // uvećavanje brzine ako je detektiran udarac u kut cigle
        if(corner_hit && hit_count === 1){
            if(this.speed < game_config.speed.max) this.speed += game_config.speed.increment;
            if(this.speed > game_config.speed.max) this.speed = game_config.speed.max;
        }

        // normiranje: raspon kuta vektora smjera od 0 do 2pi
        this.direction = (Math.atan2(-vy, vx) + 2*Math.PI) % (2*Math.PI);
    }

    // metoda kojom provjeravamo stranu kolizije na temelju pravokutnog objekta, sadašnje i prošle pozicije loptice
    hit_side(rect, prev_x, prev_y){
        return collision_check_rectangle_side({x: rect.x, y: rect.y}, {x: rect.x+rect.width, y: rect.y+rect.height}, {x: this.x, y: this.y}, {x: this.x+this.size, y: this.y+this.size}, {x: prev_x, y: prev_y});
    }

    // provjera udaraca o kut pravokutnika
    is_corner_hit(rect, side){
        if(side === 'left' || side === 'right') return (this.y < rect.y || this.y + this.size > rect.y + rect.height);
        else return (this.x < rect.x || this.x + this.size > rect.x + rect.width);
    }

    // metoda kojom se odbija loptica o drugi pravokutni objekt i vraćaju se nove komponente vektora smjera
    bounce(rect, side, vx, vy){
        switch(side){
            case 'left':
                this.x = 2*(rect.x + rect.width) - this.x;
                return [Math.abs(vx), vy];
            case 'right':
                this.x = 2*(rect.x - this.size) - this.x;
                return [-Math.abs(vx), vy];
            case 'top':
                this.y = 2*(rect.y + rect.height) - this.y;
                return [vx, Math.abs(vy)];
            case 'bottom':
                this.y = 2*(rect.y - this.size) - this.y;
                return [vx, -Math.abs(vy)];
        }
        return [vx, vy];
    }
}

// klasa za zvučne efekte
class sfx {
    constructor(src) {
        this.sound = document.createElement("audio");
        this.sound.src = src;

        this.sound.setAttribute("controls", "none");
        this.sound.setAttribute("preload", "auto");
        this.sound.style.display = "none";

        document.body.appendChild(this.sound);
    }

    play(){
        this.sound.play();
    }

    stop(){
        this.sound.stop();
    }
}

// glavna tri objekta koje koriste klase (njihova definicija je unutar funkcije init())
let bricks = new Array();
let paddle;
let ball;

// zvučni efekti
let sfx_box_hit = new sfx("hit.wav");
let sfx_brick_destroy = new sfx("destroy.wav");
let sfx_score_milestone = new sfx("score.wav");


// === glavne funkcije ===

// funkcija kojom provjeravamo ako se dva pravokutnika sijeku te koja stranica druge točke dira prvu točku
function collision_check_rectangle_side(p1, p2, q1, q2, prev){
    const [pMinX, pMaxX] = [Math.min(p1.x, p2.x), Math.max(p1.x, p2.x)];
    const [pMinY, pMaxY] = [Math.min(p1.y, p2.y), Math.max(p1.y, p2.y)];
    const [qMinX, qMaxX] = [Math.min(q1.x, q2.x), Math.max(q1.x, q2.x)];
    const [qMinY, qMaxY] = [Math.min(q1.y, q2.y), Math.max(q1.y, q2.y)];

    if (pMinX >= qMaxX || qMinX >= pMaxX || pMinY >= qMaxY || qMinY >= pMaxY) return null;

    const w = qMaxX - qMinX, h = qMaxY - qMinY;
    const dx = qMinX - prev.x, dy = qMinY - prev.y;

    const tx = dx > 0 ? (pMinX - (prev.x + w)) / dx : dx < 0 ? (pMaxX - prev.x) / dx : -Infinity;
    const ty = dy > 0 ? (pMinY - (prev.y + h)) / dy : dy < 0 ? (pMaxY - prev.y) / dy : -Infinity;

    if (tx > ty) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'bottom' : 'top';
}

// izračun i promjena veličine kanvasa na temelju veličina svih objekata i praznina
function resize_canvas(){
    const c = composition_config;

    let width = 2*c.screen.padding + (c.bricks.dimensions.width+c.bricks.distance.horizontal)*bricks_column_count - c.bricks.distance.horizontal;
    const horizontal_fix = 0;   // ako je potrebno zbog nesimetričnosti (nema potrebe jer je veličina predefinirana)
    width += horizontal_fix;

    let height = 2*c.screen.padding + c.score_text_height + c.score_text_bottom_margin + (c.bricks.dimensions.height+c.bricks.distance.vertical)*bricks_row_count + c.free_vertical_space + c.paddle.height;

    canvas.width = width;
    canvas.height = height;
}

// funkcija za ispis banner teksta (nad cijelim kanvasom) kada igra započinje i završava
function showText(type){
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    switch(type){
        case "initial":
            ctx.fillStyle="white";

            ctx.font = "bold 36px Helvetica";
            const titleDescent = ctx.measureText(strings.title).actualBoundingBoxDescent;
            ctx.fillText(strings.title, canvas.width/2, canvas.height/2, canvas.width);

            ctx.font = "bold italic 18px Helvetica";
            const subAscent = ctx.measureText(strings.press_space_to_begin).actualBoundingBoxAscent;
            ctx.fillText(strings.press_space_to_begin, canvas.width/2, canvas.height/2 + titleDescent + 10 + subAscent, canvas.width);
            break;
        case "game_over":
            ctx.fillStyle="yellow";
            ctx.font = "bold 40px Helvetica";
            ctx.fillText(strings.game_over, canvas.width/2, canvas.height/2, canvas.width);
            break;
        case "you_win":
            ctx.fillStyle="green";
            ctx.font = "bold 40px Helvetica";
            ctx.fillText(strings.you_win, canvas.width/2, canvas.height/2, canvas.width);
            break;
    }
}

// funkcija kojom se iscrtava trenutni i najveći postignuti rezultat
function drawScores(){
    ctx.fillStyle="white";
    ctx.font = "30px Helvetica";
    ctx.textBaseline = "top";

    ctx.textAlign = "left";
    ctx.fillText(game.current_score.toString(), composition_config.screen.padding, composition_config.screen.padding, canvas.width/2 - composition_config.screen.padding);

    ctx.textAlign = "right";
    ctx.fillText(game.high_score.toString(), canvas.width - 100, composition_config.screen.padding, canvas.width/2 - 100);
}

// funkcija kojom se icrtava pravokutnik s 3d efektom sjenčanja
function draw_3d(ctx, x, y, w, h, color, shadow="#ffffff"){
    const px = 4;

    const r = parseInt(shadow.slice(1, 3), 16);
    const g = parseInt(shadow.slice(3, 5), 16);
    const b = parseInt(shadow.slice(5, 7), 16);

    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = 'rgba(' + r + ', ' + g + ', ' + b + ', 0.9)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x+w, y);
    ctx.lineTo(x+w-px, y+px);
    ctx.lineTo(x+px, y+px);
    ctx.fill();

    ctx.fillStyle = 'rgba(' + r + ', ' + g + ', ' + b + ', 0.65)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x+px, y+px);
    ctx.lineTo(x+px, y+h-px);
    ctx.lineTo(x, y+h);
    ctx.fill();

    ctx.fillStyle = 'rgba(' + r + ', ' + g + ', ' + b + ', 0.4)';
    ctx.beginPath();
    ctx.moveTo(x+w, y);
    ctx.lineTo(x+w, y+h);
    ctx.lineTo(x+w-px, y+h-px);
    ctx.lineTo(x+w-px, y+px);
    ctx.fill();

    ctx.fillStyle = 'rgba(' + r + ', ' + g + ', ' + b + ', 0.2)';
    ctx.beginPath();
    ctx.moveTo(x, y+h);
    ctx.lineTo(x+px, y+h-px);
    ctx.lineTo(x+w-px, y+h-px);
    ctx.lineTo(x+w, y+h);
    ctx.fill();
}

// funkcija za iscrtavanje cigli
function drawBricks(){
    if(!bricks || bricks.length === 0) return;

    for(let b of bricks){
        if(game_config.enable_3d_effect){
            draw_3d(ctx, b.x, b.y, b.width, b.height, b.color, "#ffffff");
        }
        else{
            ctx.fillStyle=b.color;
            ctx.fillRect(b.x, b.y, b.width, b.height);
        }
    }
}

// funkcija za iscrtavanje loptice
function drawBall(){
    if(!ball) return;

    if(game_config.enable_3d_effect){
        draw_3d(ctx, ball.x, ball.y, ball.size, ball.size, composition_config.ball.color, '#000000');
    }
    else{
        ctx.fillStyle = composition_config.ball.color;
        ctx.fillRect(ball.x, ball.y, composition_config.ball.size, composition_config.ball.size);
    }
    
}

// funkcija za iscrtavanje palice
function drawPaddle(){
    if(!paddle) return;

    if(game_config.enable_3d_effect){
        draw_3d(ctx, paddle.x, paddle.y, paddle.width, paddle.height, composition_config.paddle.color, '#ffffff');
    }
    else{
        ctx.fillStyle = composition_config.paddle.color;
        ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
    }
}

// glavna iterativna funkcija iscrtavanja: briše kanvas i ponovno icrtava sve postojeće objekte i elemente
function draw(){
    ctx.clearRect(0,0,canvas.width,canvas.height);

    if(game_state === 0 && !game_config.skip_initial_screen){
        showText("initial");
    }
    if(game_state === 2){
        if(game.won) showText("you_win");
        else showText("game_over");
        return;
    }
    // iscrtavanje svih važnih elemenata tijekom igre
    if(game_state === 1){
        drawBricks();
        drawPaddle();
        drawBall();
        drawScores();
    }

    // ponovni poziv iscrtavanja što je prije moguće (nije fiksna vrijednost FPS-a)
    requestAnimationFrame(draw);
}

// glavna funkcija fizikalnih akcija (pomicanje objekta i inicijalno postavljanje smjera loptice)
function tick(){
    let c = composition_config;
    if(game_state === 0 && (key.space === true || game_config.skip_initial_screen)){
        game_state = 1;
        if(ball != undefined){
            if(Math.floor(Math.random()*2)){
                ball.direction = Math.PI/4;
            }
            else ball.direction = 3*Math.PI/4;

            ball.x = canvas.width/2 - c.ball.size/2;
            ball.y = canvas.height - c.screen.padding - c.paddle.height - c.ball.size;
        }
        return;
    }
    // brisanje intervala na kraju igre
    if(game_state === 2){
        clearInterval(tickInterval);
        return;
    }

    if(paddle != undefined){
        const constFactor = 0.75;
        const paddleSpeed = 5 + (ball!==undefined?ball.speed*constFactor:1);        // ovisnost brzine palice o brzini lopte
        if(!key.left || !key.right){
            if(key.left){
                paddle.move(-paddleSpeed);
            }
            if(key.right){
                paddle.move(paddleSpeed);
            }
        }
    }

    if(ball != undefined){
        ball.move();
    }
}

// inicijalizacijska funkcija: postavlja inicijalne vrijednosti svih važnih elemenata i poziva glavne funkcije iscrtavanja i fizike
function init(){
    let c = composition_config;

    // promjena veličine kanvasa
    resize_canvas();

    // stvaranje cigli
    for(let i=0; i<bricks_row_count; i++){
        if(i >= c.bricks.colors.length) break; // ovo se neće nikada dogoditi, ali za svaki slučaj

        for(let j=0; j<bricks_column_count; j++){
            bricks.push(new Brick(c.screen.padding + j*(c.bricks.dimensions.width+c.bricks.distance.horizontal), c.screen.padding + c.score_text_height + c.score_text_bottom_margin + i*(c.bricks.dimensions.height+c.bricks.distance.vertical), c.bricks.colors[c.bricks.colors.length-1-i]));
        }
    }

    // postavljanje palice
    paddle = new Paddle(canvas.width/2 - c.paddle.width/2, canvas.height - c.screen.padding - c.paddle.height);

    // postavljanje loptice
    ball = new Ball(canvas.width/2 - c.ball.size/2, canvas.height - c.screen.padding - c.paddle.height - c.ball.size);

    let highscore = localStorage.getItem("highscore");
    if(highscore != null) game.high_score = highscore;
    else game.high_score = 0;

    // iterativna funkcija kojom se ažuriraju fizika i pomicanje elemenata
    tickInterval = setInterval(tick, 1000 / game_config.tps);

    // iscrtavanje elemenata
    draw();
}

// === event listeneri i ostale funkcije ===

// event listener za podizanje tipke
window.addEventListener("keyup", (e)=> {
    if(e.key === 'a' || e.key === "ArrowLeft"){
        key.left = false;
    }
    if(e.key === 'd' || e.key === "ArrowRight"){
        key.right = false;
    }
    if(e.key === ' '){
        key.space = false;
    }
});

// event listener za pritisak tipke
window.addEventListener("keydown", (e)=>{
    if(e.key === 'a' || e.key === "ArrowLeft"){
        key.left = true;
    }
    if(e.key === 'd' || e.key === "ArrowRight"){
        key.right = true;
    }
    if(e.key === ' '){
        key.space = true;
    }
});

// onemogućavanje desnog klika nad kanvasom
canvas.addEventListener("contextmenu", (e)=>e.preventDefault());

// početna točka koja inicijalizira igru
window.onload=()=>init();

// EOF